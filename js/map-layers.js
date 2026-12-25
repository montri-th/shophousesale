/**
 * Area layers on the MapLibre map: เขต/อำเภอ choropleth and HTML area labels.
 *
 * The district outlines arrive per province (js/frames.js); the source holds the merged frames loaded so far
 * and is re-set when a province arrives (setFrames). Every update only writes feature-state for the loaded
 * frames, so recolouring never re-tiles. Fill = a sample of the 41-sample ramp of the measure per district within
 * scopeRows (median asking price per unit → LDS `price`, on the one fixed ramp of the file; listings → LDS `count`, ranked
 * among the districts read), inserted beneath the basemap's first line layer so roads and labels stay readable above an
 * exact, opaque data colour; it switches off at zoom ≥ FILL_MAX_ZOOM (hard switch) where pins and buildings
 * carry the reading.
 *
 * Every loaded frame stays a click target at every zoom (`area-hit`, a transparent fill without maxzoom):
 * from a selected เขต/อำเภอ a click on the next one moves there. Hover draws a thin outline.
 *
 * Province view: with a จังหวัด filter, that province's frames carry feature-state `province` and are drawn
 * from PROVINCE_VIEW_MIN_ZOOM, so the whole province fits with its choropleth; every other frame still starts
 * at AREA_MIN_ZOOM (below it the province frames of js/provinces.js carry the reading).
 *
 * EVID-05 per frame, count: measured (ramp sample) · measured_zero (the cohort has listings in the district and the
 * other filters leave them out → lowest fill + zero outline) · out_of_scope (the cohort has no listing there: bare
 * basemap, nothing drawn — the register was collected town by town, so a district without a listing was not found to
 * be empty and is never drawn as zero).
 * Price: measured (the median of its listings' prices per unit, from one up) — its outline says how many stand behind it,
 * a cue that is not a colour: dashed below PRICE_FEW_N, solid from there up · no_data (listings, but no price per unit:
 * hatch, the reason in its title and the panel) · out_of_scope (no listing).
 */
import {summarizeAreas} from './areas.js';
import {buildMetricRamp, classify} from './scales.js';
import {valueOf, unitWords, noUnitPrice, PRICE_FEW_N, DEFAULT_METRIC} from './model.js';
import {T} from './words.js';

export const FILL_MAX_ZOOM = 14.5;
let fillSwitch = FILL_MAX_ZOOM;
/**
 * The zoom where the choropleth switches off — a hard switch, never a fade (data colours keep their opacity):
 * FILL_MAX_ZOOM, or TERRAIN.minZoom while terrain mode shows the relief of a hilly site (js/shell/terrain.js).
 */
export const fillSwitchZoom = () => fillSwitch;
/**
 * maxzoom of every GeoJSON source the page adds. MapLibre 5.6.2 throws in SourceCache._updateRetainedTiles
 * (“reading 'key'”) when a pitched camera sits between maxzoom − 1 and maxzoom of a GeoJSON source and a near
 * tile of the level-of-detail cover reaches maxzoom before it has data (CityMETER · Shopping centers, seen
 * 2026-10-25 with the two-point camera at zoom 17.7 and the default maxzoom 18). Under the eye preset the near
 * tiles of the cover sit up to about half a level above the camera (calculateTileZoom), so every building camera
 * zoom (≤ js/shell/camera.js#BUILDING_MAX_ZOOM, 21) stays two levels below 24 — the most geojson-vt allows.
 */
export const GEOJSON_MAXZOOM = 24;
export const AREA_MIN_ZOOM = 8;
/** Lowest zoom at which the frames of the selected จังหวัด are drawn (the country fit never goes below 4). */
export const PROVINCE_VIEW_MIN_ZOOM = 4;
const SOURCE = 'areas', HATCH = 'nodata-hatch';
export const AREA_LAYERS = Object.freeze({hit: 'area-hit', fill: 'area-fill', hatch: 'area-nodata', zero: 'area-zero-outline', outline: 'area-outline', few: 'area-few-outline', many: 'area-many-outline', hover: 'area-hover', selected: 'area-selected'});

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

/** First basemap line layer id, so data fills stay under roads and labels. */
export function firstLineLayerId(map) {
  const layers = map.getStyle()?.layers || [];
  return (layers.find(l => l.type === 'line') || layers.find(l => l.type === 'symbol'))?.id;
}

export function featureBounds(feature, LngLatBounds) {
  const b = new LngLatBounds();
  const walk = v => { if (typeof v[0] === 'number') b.extend(v); else v.forEach(walk); };
  walk(feature.geometry.coordinates);
  return b;
}

/** 135° hatch (EVID-05 no_data): data-no-data ground with border-emphasis strokes, 8 px tile. */
export function hatchImage(ground = '#D5DAD6', stroke = '#7D877F', size = 8) {
  const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [gr, gg, gb] = parse(ground), [sr, sg, sb] = parse(stroke);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const onLine = ((x + y) % size) < 1.5;
    const o = (y * size + x) * 4;
    data[o] = onLine ? sr : gr; data[o + 1] = onLine ? sg : gg; data[o + 2] = onLine ? sb : gb; data[o + 3] = 255;
  }
  return {width: size, height: size, data};
}

/**
 * Per-area model for the layer, the legend, the labels and the ranking colours. Every frame of the index
 * (optionally one province) is listed; `cohortAreas` is the set of districts where the cohort on view has a row before
 * the other filters (a district outside it is out of the dataset's coverage, never a zero); `noDataIds` (optional)
 * marks frames the source does not cover. `priceRamp`: the fixed ramp of the file (js/scales.js#buildFixedRamp).
 */
export function buildAreaModel(rows, index, {province = '', noDataIds = null, metric = DEFAULT_METRIC, cohortAreas = null, priceRamp = null} = {}) {
  const summaries = summarizeAreas(rows, index, {includeEmpty: true, province});
  const unit = unitWords(metric).one;
  // Prices: the one ramp of the file, whatever is filtered. Listings: a 41-sample rank ramp over the เขต/อำเภอ being read
  // (js/scales.js#buildRamp). The legend, the labels and the charts read the same ramp.
  const ramp = metric === 'price' && priceRamp ? priceRamp : buildMetricRamp(summaries.map(s => valueOf(s, metric)), {metric, unit});
  const areas = summaries.map(s => {
    const value = valueOf(s, metric);
    let c, reason = '';
    const outside = !s.count && !(cohortAreas?.has(s.id));
    if (noDataIds?.has(s.id)) c = classify(null, ramp, 'no_data');
    else if (outside) { c = classify(null, ramp, 'out_of_scope'); reason = T('ชุดข้อมูลยังไม่มีประกาศในพื้นที่นี้', 'The dataset holds no listing here'); }
    else if (metric !== 'price') c = classify(value, ramp);
    else if (!s.count) { c = classify(null, ramp, 'out_of_scope'); reason = T('ไม่มีประกาศในตัวกรองนี้', 'No listing in this selection'); }
    else if (value == null) { c = classify(null, ramp, 'no_data'); reason = noUnitPrice(); }
    else c = classify(value, ramp);
    return {id: s.id, name: s.name, nameEn: s.nameEn, province: s.province,
      value, count: s.count, priceN: s.priceN, priceMedian: s.priceMedian, priceMin: s.priceMin, priceMax: s.priceMax, amountOnly: s.amountOnly, km2: s.km2, reason,
      few: metric === 'price' && s.priceN > 0 && s.priceN < PRICE_FEW_N,
      state: c.state, fill: c.fill, ink: c.ink, outline: c.outline || null, label: s.label, bbox: s.bbox};
  });
  return {metric, unit, areas, byId: new Map(areas.map(a => [a.id, a])), ramp, zeroCount: areas.filter(a => a.state === 'measured_zero').length,
    noDataCount: areas.filter(a => a.state === 'no_data').length, outCount: areas.filter(a => a.state === 'out_of_scope').length};
}

const fs = (key, on, off = 0) => ['case', ['boolean', ['feature-state', key], false], on, off];
/**
 * Below AREA_MIN_ZOOM only the frames of the selected จังหวัด (feature-state `province`) are drawn; from the fill
 * switch (terrain mode) nothing is filled. Pure: an expression for the given switch zoom.
 */
export const gateExpression = (expr, switchZoom = FILL_MAX_ZOOM) => (switchZoom < FILL_MAX_ZOOM
  ? ['step', ['zoom'], fs('province', expr), AREA_MIN_ZOOM, expr, switchZoom, 0]
  : ['step', ['zoom'], fs('province', expr), AREA_MIN_ZOOM, expr]);
const FILL_PAINT = Object.freeze([[AREA_LAYERS.fill, 'fill-opacity', 'filled'], [AREA_LAYERS.hatch, 'fill-opacity', 'nodata'], [AREA_LAYERS.zero, 'line-opacity', 'zero'],
  [AREA_LAYERS.few, 'line-opacity', 'few'], [AREA_LAYERS.many, 'line-opacity', 'many']]);
/** The outline that says how many prices stand behind a median (dashes cannot follow feature-state: two layers, one shown). */
export const FEW_DASH = Object.freeze([2.6, 1.8]);
/**
 * It runs just inside the area it belongs to (`line-offset`), in the ink that reads on that area's own colour (feature-state `ink`,
 * js/scales.js#inkFor): two neighbours each keep their own line, and the dashes read on every sample in both themes.
 */
export const priceOutlinePaint = (key, colour, gate) => ({'line-color': ['coalesce', ['feature-state', 'ink'], colour], 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.3, 8, 1.8], 'line-offset': ['interpolate', ['linear'], ['zoom'], 5, 1, 8, 1.4], 'line-opacity': gate, ...(key === 'few' ? {'line-dasharray': [...FEW_DASH]} : {})});

/** Move the hard switch of the choropleth (terrain mode on → TERRAIN.minZoom; off → FILL_MAX_ZOOM). */
export function setFillSwitchZoom(map, zoom = FILL_MAX_ZOOM) {
  fillSwitch = Math.min(FILL_MAX_ZOOM, zoom);
  for (const [id, prop, key] of FILL_PAINT) if (map?.getLayer?.(id)) map.setPaintProperty(id, prop, gateExpression(fs(key, 1), fillSwitch));
}

export function installAreaLayers(map, {areas}) {
  const beforeId = firstLineLayerId(map);
  const ground = cssVar('--data-no-data', '#D5DAD6'), emphasis = cssVar('--border-emphasis', '#7D877F');
  if (!map.hasImage(HATCH)) map.addImage(HATCH, hatchImage(ground, emphasis));
  map.addSource(SOURCE, {type: 'geojson', data: areas, maxzoom: GEOJSON_MAXZOOM, promoteId: 'id',
    attribution: `${T('ขอบเขตปกครอง', 'Administrative boundaries')}: <a href="https://landometer.com/v3/citymeter" target="_blank" rel="noopener">CityMETER</a>`});
  fillSwitch = FILL_MAX_ZOOM;
  const gate = expr => gateExpression(expr, fillSwitch);
  // Click target only (never drawn): every loaded frame from PROVINCE_VIEW_MIN_ZOOM; below AREA_MIN_ZOOM the
  // app accepts a hit only inside the selected จังหวัด (js/app.js#onMapClick).
  map.addLayer({id: AREA_LAYERS.hit, type: 'fill', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM,
    paint: {'fill-color': '#000000', 'fill-opacity': 0}}, beforeId);
  map.addLayer({id: AREA_LAYERS.fill, type: 'fill', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-color': ['coalesce', ['feature-state', 'fill'], '#000000'], 'fill-opacity': gate(fs('filled', 1)), 'fill-antialias': true}}, beforeId);
  map.addLayer({id: AREA_LAYERS.hatch, type: 'fill', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM, maxzoom: FILL_MAX_ZOOM,
    paint: {'fill-pattern': HATCH, 'fill-opacity': gate(fs('nodata', 1))}}, beforeId);
  map.addLayer({id: AREA_LAYERS.zero, type: 'line', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM, maxzoom: FILL_MAX_ZOOM,
    paint: {'line-color': cssVar('--data-zero-outline', '#7D877F'), 'line-width': 2, 'line-opacity': gate(fs('zero', 1))}}, beforeId);
  map.addLayer({id: AREA_LAYERS.outline, type: 'line', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM,
    paint: {'line-color': ['case', ['boolean', ['feature-state', 'quiet'], false], cssVar('--border-default', '#C9D0CB'), cssVar('--border-emphasis', '#7D877F')],
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 12, 1.1, 16, 1.6],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], PROVINCE_VIEW_MIN_ZOOM, fs('province', 0.35), AREA_MIN_ZOOM - 0.01, fs('province', 0.5), AREA_MIN_ZOOM, 0.5, 11, 0.9, 16, 0.6]}});
  for (const key of ['few', 'many']) map.addLayer({id: AREA_LAYERS[key], type: 'line', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM, maxzoom: FILL_MAX_ZOOM,
    layout: {'line-join': 'round'}, paint: priceOutlinePaint(key, cssVar('--text-primary', '#182327'), gate(fs(key, 1)))});
  map.addLayer({id: AREA_LAYERS.hover, type: 'line', source: SOURCE, minzoom: PROVINCE_VIEW_MIN_ZOOM,
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': 2, 'line-opacity': fs('hover', 0.7)}});
  map.addLayer({id: AREA_LAYERS.selected, type: 'line', source: SOURCE,
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': 3, 'line-opacity': fs('selected', 1)}});

  let current = null, lastArgs = null;
  let ids = (areas.features || []).map(f => String(f.id ?? f.properties.id));

  /** A province arrived: re-set the source and re-apply the last state to every loaded frame. */
  function setFrames(nextAreas) {
    map.getSource(SOURCE)?.setData(nextAreas);
    ids = (nextAreas.features || []).map(f => String(f.id ?? f.properties.id));
    if (lastArgs) update(lastArgs);
  }

  /**
   * model = buildAreaModel(scopeRows…); focus + quiet: with a selected district or a
   * district focus only those frames keep their fill; the rest stay outline-only.
   * outlineFocus: draw the selection stroke around the focused frames (the top-three focus).
   * provinceCode: the จังหวัด filter — its frames (the model then holds only them) are drawn at every zoom.
   */
  function update(args = {}) {
    const {model, selectedId = '', focusIds = [], outlineFocus = true, visible = true, provinceCode = ''} = args;
    if (!model) return current;
    lastArgs = args;
    current = model;
    const focus = new Set(selectedId ? [selectedId] : focusIds);
    const focusMode = focus.size > 0;
    const byId = model.byId;
    for (const id of ids) {
      const a = byId.get(id);
      const focused = !focusMode || focus.has(id);
      const filled = Boolean(a) && focused;
      map.setFeatureState({source: SOURCE, id}, {
        fill: a?.fill || null, ink: a?.ink || null, filled: filled && (a.state === 'measured' || a.state === 'measured_zero'),
        zero: filled && a.state === 'measured_zero', nodata: filled && a.state === 'no_data',
        few: filled && a.state === 'measured' && a.few, many: filled && a.state === 'measured' && model.metric === 'price' && !a.few,
        quiet: focusMode && !focused, selected: id === selectedId || (!selectedId && outlineFocus && focusIds.includes(id)),
        province: Boolean(provinceCode) && a?.province === provinceCode,
      });
    }
    for (const id of Object.values(AREA_LAYERS)) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    return current;
  }

  function retheme() {
    const g = cssVar('--data-no-data', '#D5DAD6'), e = cssVar('--border-emphasis', '#7D877F');
    if (map.hasImage(HATCH)) map.updateImage(HATCH, hatchImage(g, e));
    if (map.getLayer(AREA_LAYERS.zero)) map.setPaintProperty(AREA_LAYERS.zero, 'line-color', cssVar('--data-zero-outline', '#7D877F'));
  }

  /** The loaded frame under a screen point (any zoom ≥ PROVINCE_VIEW_MIN_ZOOM), as its id, or ''. */
  function hitTest(point) {
    if (!map.getLayer(AREA_LAYERS.hit) || map.getLayoutProperty?.(AREA_LAYERS.hit, 'visibility') === 'none') return '';
    const f = map.queryRenderedFeatures([point.x, point.y], {layers: [AREA_LAYERS.hit]})[0];
    return f ? String(f.id ?? f.properties?.id) : '';
  }
  let hovered = '';
  /** Thin outline on the frame under the pointer ('' clears). */
  function hover(id = '') {
    if (id === hovered) return;
    if (hovered) map.setFeatureState({source: SOURCE, id: hovered}, {hover: false});
    hovered = id;
    if (hovered) map.setFeatureState({source: SOURCE, id: hovered}, {hover: true});
  }

  function dispose() {
    for (const id of Object.values(AREA_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);
    if (map.hasImage(HATCH)) map.removeImage(HATCH);
  }

  return {update, setFrames, retheme, dispose, hitTest, hover, model: () => current, layerIds: AREA_LAYERS};
}

const boxesOverlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** How far off its anchor a chip may stand: the gap between the anchor and the chip's edge (px), nearest first. */
export const LABEL_GAPS = Object.freeze([12, 24, 38, 54, 72, 92, 114, 138, 164]);
/** What a place costs beside the length of its line (px): a colour it hides, a mark it hides, a line or a chip its own line crosses. */
export const LABEL_COST = Object.freeze({own: 30, core: 34, mark: 44, cross: 60, stay: 14});
/** Places of a chip {w, h} round its anchor: [dx, dy, gap] of its centre — on it, then above, below, beside and at the corners. */
export function chipPlaces({w, h}, reach) {
  const out = [[0, 0, 0]];
  for (const g of LABEL_GAPS) {
    if (g > reach) break;
    const v = h / 2 + g, s = w / 2 + g, k = g * 0.72;
    out.push([0, -v, g], [0, v, g], [s, 0, g], [-s, 0, g], [w * 0.3, -v, g], [-w * 0.3, -v, g], [w * 0.3, v, g], [-w * 0.3, v, g],
      [w / 2 + k, -(h / 2 + k), g], [-(w / 2 + k), -(h / 2 + k), g], [w / 2 + k, h / 2 + k, g], [-(w / 2 + k), h / 2 + k, g]);
  }
  return out;
}
const chipBox = (x, y, {w, h}) => ({left: x - w / 2 - 3, right: x + w / 2 + 3, top: y - h / 2 - 3, bottom: y + h / 2 + 3});
const within = (b, o) => b.left >= o.left && b.right <= o.right && b.top >= o.top && b.bottom <= o.bottom;
const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const cuts = (a, b, box) => {
  const inBox = p => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom;
  const c = [{x: box.left, y: box.top}, {x: box.right, y: box.top}, {x: box.right, y: box.bottom}, {x: box.left, y: box.bottom}];
  return inBox(a) || inBox(b) || c.some((p, i) => cross(a, b, p, c[(i + 1) % 4]));
};
/**
 * Pure: where the labels of a map stand. items, best first: {anchor: {x, y}, size: {w, h}, small?: {w, h}, core?: box, box?: box, last?:
 * [dx, dy]} — `core`: the middle of the area it names on screen, `box` the whole of it, `small`: its size as a bare figure.
 * Every item gets the cheapest place: the length of its line, the colours it would hide (`core` of every area), the marks
 * (`soft`), the lines it would cross. A place that costs more than `limit` is refused: the item then stands as a bare figure on its
 * own area when it fits there, else not at all — a figure is never tied to its area by a line across the map. Nothing ever
 * overlaps another label or a box of `taken` (the map's controls). → [{i, x, y, box, small, moved}] (centre of the label).
 */
export function placeLabels(items, bounds, taken = [], {reach = 114, limit = 88, max = Infinity, soft = []} = {}) {
  const cores = items.map(it => it.core).filter(Boolean), spots = items.map(() => null), places = items.map(it => chipPlaces(it.size, reach));
  const best = i => {
    const it = items[i], others = spots.filter((s, j) => s && j !== i), roomy = it.box && it.box.right - it.box.left > it.size.w * 1.15 && it.box.bottom - it.box.top > it.size.h * 2.4;
    let found = null;
    for (const [dx, dy, gap] of places[i]) {
      if (found && gap >= found.cost) break;                          // the gap alone already costs more
      const x = it.anchor.x + dx, y = it.anchor.y + dy, box = chipBox(x, y, it.size);
      if (!within(box, bounds) || taken.some(b => boxesOverlap(box, b)) || others.some(o => boxesOverlap(box, o.box))) continue;
      let cost = gap + (it.last && Math.abs(it.last[0] - dx) < 1 && Math.abs(it.last[1] - dy) < 1 ? -LABEL_COST.stay : 0);
      for (const c of cores) if (boxesOverlap(box, c)) cost += c === it.core ? (roomy ? 0 : LABEL_COST.own) : LABEL_COST.core;
      for (const m of soft) if (boxesOverlap(box, m)) cost += LABEL_COST.mark;
      if (gap) {
        const from = leaderStart({x, y}, it.size, it.anchor);
        for (const o of others) if ((o.line && (cross(from, it.anchor, o.line, items[o.i].anchor) || cuts(o.line, items[o.i].anchor, box))) || cuts(from, it.anchor, o.box)) cost += LABEL_COST.cross;
      } else for (const o of others) if (o.line && cuts(o.line, items[o.i].anchor, box)) cost += LABEL_COST.cross;
      if (cost <= limit && (!found || cost < found.cost)) found = {i, x, y, box, cost, small: false, moved: gap, line: gap ? leaderStart({x, y}, it.size, it.anchor) : null};
    }
    return found;
  };
  let shown = 0;
  for (let i = 0; i < items.length && shown < max; i++) { spots[i] = best(i); if (spots[i]) shown++; }
  // Once every label has its place, the dearest ones look again: a place taken early may have pushed a line across another.
  for (let round = 0; round < 2; round++) {
    for (const s of spots.filter(Boolean).sort((a, b) => b.cost - a.cost)) { spots[s.i] = null; spots[s.i] = best(s.i) || s; }
  }
  for (let i = 0; i < items.length && shown < max; i++) {
    const it = items[i];
    if (spots[i] || !it.small || !it.box || it.box.right - it.box.left < it.small.w * 0.72 || it.box.bottom - it.box.top < it.small.h) continue;
    for (const [dx, dy] of [[0, 0], [0, -9], [0, 9], [9, 0], [-9, 0], [0, -17], [0, 17]]) {
      const x = it.anchor.x + dx, y = it.anchor.y + dy, box = chipBox(x, y, it.small);
      if (!within(box, bounds) || taken.some(b => boxesOverlap(box, b)) || soft.some(b => boxesOverlap(box, b)) || spots.some(o => o && (boxesOverlap(box, o.box) || (o.line && cuts(o.line, items[o.i].anchor, box))))) continue;
      spots[i] = {i, x, y, box, cost: 0, small: true, moved: 0, line: null}; shown++;
      break;
    }
  }
  return spots.filter(Boolean);
}
/** Where a leader leaves a chip for its anchor: the point of the chip's edge on the way there. */
export function leaderStart({x, y}, {w, h}, anchor) {
  const dx = anchor.x - x, dy = anchor.y - y, k = Math.min(1, Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9)));
  return {x: x + dx * k, y: y + dy * k};
}

/**
 * HTML labels (ink chips: name + value badge, and beside a price the number of listings behind it), collision-managed
 * against each other and the map chrome. Used for เขต/อำเภอ (a bounded set: the focus, the selection and the frames with
 * the most of the measure in view) and for the province frames. A chip larger than its area stands beside it, so the
 * colour of the area stays in view, with a thin line to the area it names (`reach`: the longest line; placeLabels says what a
 * place costs; `marks`: the listing marks it keeps off). Where the map is too full for that, the area carries its figure alone
 * (`is-compact`); its name and the number of listings are in the label's title and accessible name, and its outline says how
 * many listings stand behind it. While the map moves the labels follow their areas; they are placed again when it stops.
 */
export function installAreaLabels(map, container, {onSelect, reservedBottom = () => 0, className = 'area-label', hostId = 'area-labels', hostLabel = T('พื้นที่บนแผนที่', 'Areas on the map'), minZoom = 0, maxZoom = Infinity, verb = T('กดเพื่อสำรวจ', 'press to explore'), detailZoomClass = true, maxLabels = 40, avoid = '', reach = () => 40, compact = true, marks = () => []} = {}) {
  const host = document.createElement('div');
  host.id = hostId;
  host.className = 'area-labels';
  host.setAttribute('aria-label', hostLabel);
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.classList.add('label-leaders');
  lines.setAttribute('aria-hidden', 'true');
  container.append(host);
  let labels = [], frame = 0, placed = [], moving = false;
  const sizes = new Map();        // a label's two sizes by its words: measured once, with one style pass for all of them
  const NS = 'http://www.w3.org/2000/svg', shape = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

  function measure(list) {
    const fresh = list.filter(e => !sizes.has(e.key));
    if (!fresh.length) return;
    for (const e of fresh) { e.button.hidden = false; e.button.classList.remove('is-compact'); }
    const full = fresh.map(e => ({w: e.button.offsetWidth, h: e.button.offsetHeight}));
    for (const e of fresh) e.button.classList.add('is-compact');
    fresh.forEach((e, i) => { const size = full[i]; if (size.w) sizes.set(e.key, {size, small: {w: e.button.offsetWidth, h: e.button.offsetHeight}}); });
  }
  const put = (e, x, y) => { e.button.style.left = `${x}px`; e.button.style.top = `${y}px`; };
  function drawLines(list) {
    lines.replaceChildren(...list.flatMap(({e, x, y, p, size, moved}) => {
      if (!(moved > 0)) return [];
      const from = leaderStart({x, y}, size, p);
      return [shape('path', {d: `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`}), shape('circle', {cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 2.5})];
    }));
  }
  const inWindow = zoom => zoom >= minZoom && zoom < maxZoom;

  function layout() {
    const width = container.clientWidth, height = container.clientHeight - reservedBottom();
    const panel = container.closest('.map-panel'), rect = container.getBoundingClientRect();
    // `avoid`: chips of another label host this one must not cover (province chips keep clear of district chips).
    const chrome = [...panel.querySelectorAll(`.map-toolbar, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right${avoid ? `, ${avoid}` : ''}`)]
      .filter(e => e.offsetWidth && e.offsetHeight)
      .map(e => { const b = e.getBoundingClientRect(); return {left: b.left - rect.left - 4, right: b.right - rect.left + 4, top: b.top - rect.top - 4, bottom: b.bottom - rect.top + 4}; });
    const zoom = map.getZoom(), on = [];
    if (detailZoomClass) panel.classList.toggle('is-detail-zoom', zoom >= fillSwitch);
    for (const e of labels) {
      const p = map.project(e.center);
      if (!(e.visible && inWindow(zoom) && p.x > 0 && p.x < width && p.y > 48 && p.y < height)) { e.button.hidden = true; e.last = null; continue; }
      on.push({e, p});
    }
    measure(on.map(x => x.e));
    const items = on.map(({e, p}) => {
      const s = sizes.get(e.key) || {size: {w: 0, h: 0}, small: null}, it = {anchor: p, size: s.size, small: compact ? s.small : null, last: e.last};
      if (e.box) {
        const a = map.project([e.box[0], e.box[3]]), b = map.project([e.box[2], e.box[1]]), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, w = Math.abs(b.x - a.x) / 2, h = Math.abs(b.y - a.y) / 2;
        it.box = {left: cx - w, right: cx + w, top: cy - h, bottom: cy + h};
        it.core = {left: cx - w * 0.72, right: cx + w * 0.72, top: cy - h * 0.72, bottom: cy + h * 0.72};
      }
      return it;
    });
    const far = reach(), spots = placeLabels(items, {left: 4, right: width - 4, top: 48, bottom: height}, chrome, {reach: far, max: maxLabels, soft: inWindow(zoom) ? marks() : []});
    placed = [];
    for (const {e} of on) { e.button.hidden = true; e.last = null; }
    for (const s of spots) {
      const {e, p} = on[s.i], size = s.small ? items[s.i].small : items[s.i].size;
      e.button.hidden = false;
      e.button.classList.toggle('is-compact', s.small);
      put(e, s.x, s.y);
      e.last = s.small ? null : [s.x - p.x, s.y - p.y];
      placed.push({e, p, x: s.x, y: s.y, dx: s.x - p.x, dy: s.y - p.y, size, moved: s.moved});
    }
    drawLines(placed);
  }
  /** While the map moves: the same labels at the same distance from their areas; none is ranked or placed again. */
  function follow() {
    const width = container.clientWidth, height = container.clientHeight - reservedBottom(), shown = inWindow(map.getZoom()), list = [];
    if (detailZoomClass) container.closest('.map-panel').classList.toggle('is-detail-zoom', map.getZoom() >= fillSwitch);
    for (const l of placed) {
      l.p = map.project(l.e.center); l.x = l.p.x + l.dx; l.y = l.p.y + l.dy;
      const off = !shown || l.x - l.size.w / 2 < 0 || l.x + l.size.w / 2 > width || l.y - l.size.h / 2 < 48 || l.y + l.size.h / 2 > height;
      l.e.button.hidden = off;
      if (!off) { put(l.e, l.x, l.y); list.push(l); }
    }
    drawLines(list);
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => (moving && placed.length ? follow() : layout())); };
  const onMoveStart = () => { moving = true; }, onMoveEnd = () => { moving = false; schedule(); };

  /** items: [{id, name, value, note?, title, state, quiet, selected, swatch?, box?: [w, s, e, n], center: [lng, lat]}] in priority order. */
  function update(items, {visible = true} = {}) {
    const before = new Map(labels.filter(e => e.last).map(e => [e.id, e.last]));      // a label that stays keeps its side
    host.replaceChildren(lines);
    labels = [];
    placed = [];
    for (const a of items) {
      if (!Array.isArray(a.center)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `area-label ${className} is-${a.state || 'measured'}${a.selected ? ' is-selected' : ''}${a.quiet ? ' is-quiet' : ''}`;
      button.innerHTML = `<span class="label-name"></span><span class="label-count data-number" aria-hidden="true"></span>${a.note ? '<small class="label-note" aria-hidden="true"></small>' : ''}`;
      button.querySelector('.label-name').textContent = a.name;
      button.querySelector('.label-count').textContent = a.value;
      if (a.note) button.querySelector('.label-note').textContent = a.note;
      button.setAttribute('aria-label', `${a.title} · ${verb}`);
      button.title = a.title;
      button.setAttribute('aria-pressed', String(Boolean(a.selected)));
      if (a.swatch) button.style.setProperty('--label-swatch', a.swatch);
      button.onclick = () => onSelect?.(a.id);
      host.append(button);
      labels.push({button, center: a.center, visible, box: Array.isArray(a.box) ? a.box : null, key: [a.name, a.value, a.note || '', button.className].join('|'), last: before.get(a.id) || null, id: a.id});
    }
    schedule();
  }
  // Sizes follow the web fonts: measured again when one arrives.
  const onFonts = () => { sizes.clear(); schedule(); };
  document.fonts?.addEventListener?.('loadingdone', onFonts);
  map.on('movestart', onMoveStart);
  map.on('move', schedule);
  map.on('moveend', onMoveEnd);
  map.on('resize', schedule);
  return {update, layout: schedule, dispose() { cancelAnimationFrame(frame); document.fonts?.removeEventListener?.('loadingdone', onFonts); map.off('movestart', onMoveStart); map.off('move', schedule); map.off('moveend', onMoveEnd); map.off('resize', schedule); host.remove(); }};
}
