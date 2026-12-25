/**
 * Listing pins: one mark per row that carries a point, never clustered or aggregated.
 *
 * Only rows with a point are drawn: every point the research sheet records for a listing (row.pointKind), which the
 * data file carries only for a row whose facts may be published. A mark stands where js/model.js#markerOf says: on the
 * listing's own point, or — once the map has found the building its street camera faces — at the front of that building
 * (js/listing-building.js). Filled = the listing's own pin, or a listing tied to a building of the map; HOLLOW (the
 * family's open-outline variant of the same cue: a shape, never another colour or an opacity) = a point on the road the
 * sheet has not verified and no building found for it; its label says “ตำแหน่งยังไม่ยืนยัน / position not verified”. A mark that
 * stands beside the building it is tied to (rule `near`) is joined to it by a thin dashed line. A point at area level is
 * never in the file. The map legend and the panels say so; a district total never depends on the pins.
 *  - focus: rows that carry detail (the focused districts, the selected district/station/building), one symbol per
 *    row: the shape is the listing's status (the LDS cue of its series, js/cues.js, DATAVIZ-05), outlined in the marker
 *    stroke. The colour follows the measure (`look`): on the price measure the sample of the listing's price per unit on
 *    the one ramp of the file — the colour the same price has on an area, a tag, a list and the chart — or the no-data
 *    grey when it has none; on the count measure the series colour of its status. Every listing is drawn at one size
 *    (js/model.js#pinRadius: a listing can be one unit or a row of them, so none is drawn larger than another);
 *  - context: the whole filtered scope as quiet grey dots under the focus symbols, at about half the focus size and at
 *    most CONTEXT_MAX_RADIUS, not focusable and not a click target (a click there selects the district); re-sent only
 *    when the filters change.
 * From DETAIL_MIN_ZOOM the focus rows inside the viewport (≤ MAX_DETAIL_PINS, nearest the centre first) become HTML
 * buttons: keyboard-reachable (roving tabindex, arrow keys); co-located rows get bounded screen-space slots around
 * their own anchor (the point never moves; a leader line joins a hovered/selected pin to it). The accessible name is
 * the row's words (type, floors, road), its price per unit and the date of its evidence.
 */
import {hasPoint, isPlaced, markerOf, unitPriceOf, evidenceText, pinSizeOf, pinRadius, pinSizeExpression} from './model.js';
import {sampleOf} from './scales.js';
import {T} from './words.js';
import {cueImage, cueMarkup} from './cues.js';
import {GEOJSON_MAXZOOM} from './map-layers.js';
import {isApproximate} from './listing-building.js';

export const DETAIL_MIN_ZOOM = 15.5;
/** Largest quiet context dot (px of radius): context stays quiet at every zoom. */
export const CONTEXT_MAX_RADIUS = 6;
export const MAX_DETAIL_PINS = 320;
export const PIN_LAYERS = Object.freeze({context: 'listing-context', tie: 'listing-tie', focus: 'listing-focus', selected: 'listing-selected'});
const SOURCES = {context: 'listing-context', tie: 'listing-tie', focus: 'listing-focus', selected: 'listing-selected'};

const intersects = (a, b, gap = 0) => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
const inside = (p, b) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
const pointBox = (x, y, size) => ({left: x - size / 2, right: x + size / 2, top: y - size / 2, bottom: y + size / 2});
export const isSourceVisible = (point, bounds) => inside(point, bounds) && !(bounds.exclusions || []).some(b => inside(point, b));

function cssVar(name, fallback) {
  const value = typeof getComputedStyle === 'function' && typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  return value || fallback;
}

const contextPaint = () => {
  const muted = cssVar('--text-muted', '#7B877D');
  return {'circle-color': ['case', ['>', ['get', 'r'], 0], muted, 'rgba(0,0,0,0)'], 'circle-stroke-color': muted};
};
const ICON_PX = 16;
/** How marks are coloured: {metric, ramp} — `ramp` is the one price ramp of the file (js/scales.js#buildFixedRamp). */
export const COUNT_LOOK = Object.freeze({metric: 'count', ramp: null});
/**
 * The colour key of a mark: `p<sample>` = its price per unit on the ramp · `none` = no price per unit (no-data grey) · '' =
 * the series colour of its status (count measure).
 */
export function colourKey(row, look = COUNT_LOOK) {
  if (look.metric !== 'price') return '';
  const v = unitPriceOf(row);
  return v == null || !look.ramp ? 'none' : `p${sampleOf(v, look.ramp)}`;
}
/** Icon id of a mark: the shape of its status, its colour key, filled or hollow. */
export const iconOf = (row, look = COUNT_LOOK) => ['listing-cue', row.series, colourKey(row, look), isPlaced(row) ? '' : 'hollow'].filter(x => x !== '').join('-');
/** The fill of a mark as a colour value. */
export function fillOf(row, look = COUNT_LOOK) {
  const key = colourKey(row, look);
  return key === '' ? cssVar(`--series-${row.series}-fill`, '#8AA4AA') : key === 'none' ? cssVar('--data-no-data', '#D5DAD6') : look.ramp.lut[Number(key.slice(1))];
}

/** GeoJSON points for rows, each where its mark stands; `r` 1 = filled, 0 = hollow; `i` its icon. */
export function pointCollection(rows, look = COUNT_LOOK) {
  const features = [];
  for (const r of rows) {
    if (!hasPoint(r)) continue;
    features.push({type: 'Feature', geometry: {type: 'Point', coordinates: markerOf(r)},
      properties: {k: r.id, s: r.series, z: pinSizeOf(r), r: isPlaced(r) ? 1 : 0, i: iconOf(r, look)}});
  }
  return {type: 'FeatureCollection', features};
}

/** A mark nearer its building than this (m) needs no line. */
export const TIE_MIN_M = 1.5;
/** GeoJSON lines from the marks that stand beside their building to the nearest point of its outline. */
export const tieCollection = rows => ({type: 'FeatureCollection', features: rows.filter(r => hasPoint(r) && r.link?.rule === 'near' && Array.isArray(r.link.edge) && r.link.distanceM >= TIE_MIN_M)
  .map(r => ({type: 'Feature', geometry: {type: 'LineString', coordinates: [markerOf(r), r.link.edge]}, properties: {k: r.id}}))});

/** Compact display-only slots for co-located anchors (bounded offset; caller supplies visible anchors). */
export function separatePins(points, bounds, spacing = 8, {minSpacing = 0.5, maxOffset = 36} = {}) {
  if (!points.length) return [];
  const sorted = [...points].sort((a, b) => a.id.localeCompare(b.id));
  for (let pitch = spacing; pitch >= minSpacing; pitch = pitch > 2 ? pitch - 1 : pitch / 2) {
    const offsets = [], used = new Map(), placed = [];
    const ring = Math.ceil(maxOffset / pitch);
    for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) {
      const x = dx * pitch, y = dy * pitch, d = x * x + y * y;
      if (d <= maxOffset * maxOffset + 0.001) offsets.push({x, y, d});
    }
    offsets.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
    const collision = (x, y) => {
      const cx = Math.floor(x / pitch), cy = Math.floor(y / pitch);
      for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) {
        for (const q of used.get(`${a},${b}`) || []) if (Math.abs(x - q.x) < pitch - 0.001 && Math.abs(y - q.y) < pitch - 0.001) return true;
      }
      return false;
    };
    for (const p of sorted) {
      let found = null;
      for (const o of offsets) {
        const x = p.x + o.x, y = p.y + o.y, box = pointBox(x, y, pitch);
        if (box.left < bounds.left || box.right > bounds.right || box.top < bounds.top || box.bottom > bounds.bottom ||
            (bounds.exclusions || []).some(b => intersects(box, b)) || collision(x, y)) continue;
        found = {...p, x, y, anchorX: p.x, anchorY: p.y, spacing: pitch};
        break;
      }
      if (!found) break;
      placed.push(found);
      const key = `${Math.floor(found.x / pitch)},${Math.floor(found.y / pitch)}`;
      if (!used.has(key)) used.set(key, []);
      used.get(key).push(found);
    }
    if (placed.length === sorted.length) return placed;
  }
  throw new Error('Local viewport is too small for individual pins');
}

/** Nearest-first subset of rows inside the viewport (screen space), bounded. */
export function detailCandidates(rows, project, bounds, limit = MAX_DETAIL_PINS) {
  const cx = (bounds.left + bounds.right) / 2, cy = (bounds.top + bounds.bottom) / 2;
  const out = [];
  for (const r of rows) {
    if (!hasPoint(r)) continue;
    const p = project(markerOf(r));
    if (!isSourceVisible(p, bounds)) continue;
    out.push({row: r, x: p.x, y: p.y, d: (p.x - cx) ** 2 + (p.y - cy) ** 2});
  }
  out.sort((a, b) => a.d - b.d || a.row.id.localeCompare(b.row.id));
  return out.slice(0, limit);
}

/**
 * Mount the pin layers on a MapLibre map (call after style.load) and the HTML
 * detail overlay on its container. options.onSelect(row) on activation;
 * options.onLayout(stats) after each layout; options.amountText(row) the words of its price.
 */
export function installBranchPins(map, container, {onSelect, onLayout, onHover, reservedBottom = () => 90, amountText = () => ''} = {}) {
  let focusRows = [], contextRows = [], focusById = new Map(), contextById = new Map(), selectedId = '', hoveredId = '', activeId = '', entries = [], frame = 0, detailKeys = [], look = COUNT_LOOK;
  const rowOf = id => focusById.get(id) || contextById.get(id);
  // One icon per shape, colour and state in use, drawn when a row first needs it (a page of a few dozen listings uses a few).
  const icons = new Map();
  function drawIcon(id, {series, fill, hollow}) {
    const image = cueImage(series, {size: ICON_PX, pixelRatio: 2, fill, stroke: cssVar('--map-marker-stroke', '#182327'), hollow});
    if (map.hasImage(id)) map.updateImage(id, image); else map.addImage(id, image, {pixelRatio: 2});
  }
  function ensureIcons(rows) {
    for (const r of rows) {
      const id = iconOf(r, look);
      if (icons.has(id) && map.hasImage(id)) continue;
      icons.set(id, {series: r.series, fill: fillOf(r, look), hollow: !isPlaced(r), key: colourKey(r, look)});
      drawIcon(id, icons.get(id));
    }
  }

  map.addSource(SOURCES.context, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SOURCES.tie, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SOURCES.focus, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM});
  map.addSource(SOURCES.selected, {type: 'geojson', data: {type: 'FeatureCollection', features: []}, maxzoom: GEOJSON_MAXZOOM});
  // Quiet context: grey (a UI tone, not a data colour) at about half the focus size and never above
  // CONTEXT_MAX_RADIUS px (quiet).
  map.addLayer({id: PIN_LAYERS.context, type: 'circle', source: SOURCES.context,
    layout: {'circle-sort-key': ['-', 0, ['get', 'r']]},
    paint: {'circle-radius': pinSizeExpression(0.55, 0, CONTEXT_MAX_RADIUS), ...contextPaint(),
      'circle-stroke-width': ['case', ['>', ['get', 'r'], 0], 0, 1],
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.35, 13, 0.55], 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.45, 13, 0.7]}});
  // The line from a mark to the building beside it, under the marks: from the zoom where buildings are told apart.
  map.addLayer({id: PIN_LAYERS.tie, type: 'line', source: SOURCES.tie, minzoom: 15, layout: {'line-cap': 'butt'},
    paint: {'line-color': cssVar('--map-selected-stroke', '#176B82'), 'line-width': 2, 'line-dasharray': [2, 1.4]}});
  // One symbol per row: its own icon (shape, colour, filled or hollow: iconOf), never clustered; overlap allowed so no row is hidden.
  // One size for every listing (icon px = 2 × radius); zoom stays the top-level input (MapLibre rule).
  map.addLayer({id: PIN_LAYERS.focus, type: 'symbol', source: SOURCES.focus,
    layout: {'icon-image': ['get', 'i'],
      'icon-size': pinSizeExpression(2 / ICON_PX),
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-padding': 0, 'symbol-sort-key': ['-', 0, ['get', 'r']], 'symbol-z-order': 'source'}});
  // The selection ring sits 3.5 px outside the symbol at every size.
  map.addLayer({id: PIN_LAYERS.selected, type: 'circle', source: SOURCES.selected,
    paint: {'circle-radius': pinSizeExpression(1, 3.5), 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': cssVar('--map-selected-stroke', '#176B82'), 'circle-stroke-width': 2.5}});

  const overlay = document.createElement('div');
  overlay.className = 'store-pin-overlay';
  overlay.setAttribute('aria-label', T('หมุดประกาศ ใช้ลูกศรเลือกหมุดถัดไป', 'Listing pins: use the arrow keys to move to the next pin'));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('pin-leaders');
  svg.setAttribute('aria-hidden', 'true');
  const leader = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  anchor.setAttribute('r', '3');
  svg.append(leader, anchor);
  overlay.append(svg);
  container.append(overlay);

  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };
  // While the camera moves, pins keep their last slot (offset from their own anchor) and only follow the
  // map: no candidate search, slot separation or chrome measuring per frame (an
  // area-to-area move stays one smooth animation). The full layout runs again when the move ends.
  let moving = false, placement = new Map();
  const onMoveStart = () => { moving = true; };
  const onMoveEnd = () => { moving = false; schedule(); };
  function followLayout() {
    if (map.getZoom() < DETAIL_MIN_ZOOM) return false;
    const w = container.clientWidth, h = container.clientHeight;
    for (const e of entries) {
      const slot = placement.get(e.row.id);
      if (!slot) { e.button.hidden = true; continue; }
      const p = map.project(markerOf(e.row));
      const x = p.x + slot.dx, y = p.y + slot.dy, off = !(x > 0 && y > 0 && x < w && y < h);
      e.button.hidden = off;
      if (!off) { e.button.style.left = `${x}px`; e.button.style.top = `${y}px`; }
      if (e.row.id === (hoveredId || selectedId)) {
        for (const [k, v] of Object.entries({x1: p.x, y1: p.y, x2: x, y2: y})) leader.setAttribute(k, v);
        anchor.setAttribute('cx', p.x); anchor.setAttribute('cy', p.y);
      }
    }
    return true;
  }

  function bounds() {
    const width = container.clientWidth, height = container.clientHeight;
    const panel = container.closest('.map-panel'), rect = container.getBoundingClientRect();
    const obstacle = e => { const b = e.getBoundingClientRect(); return {left: b.left - rect.left - 3, right: b.right - rect.left + 3, top: b.top - rect.top - 3, bottom: b.bottom - rect.top + 3}; };
    const blockers = panel ? [...panel.querySelectorAll('.map-toolbar button, .area-label:not([hidden]), .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left')]
      .filter(e => e.offsetWidth && e.offsetHeight).map(obstacle) : [];
    return {left: 5, right: width - 5, top: 5, bottom: Math.max(6, height - reservedBottom()), exclusions: blockers};
  }

  function clearDetail() {
    for (const e of entries) e.button.remove();
    entries = [];
    placement = new Map();
    if (detailKeys.length) { detailKeys = []; if (map.getLayer(PIN_LAYERS.focus)) map.setFilter(PIN_LAYERS.focus, null); }
  }

  function layout() {
    if (moving && entries.length && placement.size && followLayout()) return;
    const zoom = map.getZoom();
    const b = bounds();
    if (zoom < DETAIL_MIN_ZOOM) {
      clearDetail();
      svg.style.display = 'none';
      report(0, b);
      return;
    }
    const picked = detailCandidates(focusRows, p => map.project(p), b);
    const keys = picked.map(p => p.row.id);
    // Rebuild buttons only when the set changes; positions update every frame.
    if (keys.join('|') !== entries.map(e => e.row.id).join('|')) {
      for (const e of entries) e.button.remove();
      entries = picked.map(p => makeEntry(p.row));
      detailKeys = keys;
      map.setFilter(PIN_LAYERS.focus, keys.length ? ['!', ['in', ['get', 'k'], ['literal', keys]]] : null);
    }
    const projected = entries.map(e => { const p = map.project(markerOf(e.row)); return {id: e.row.id, x: p.x, y: p.y, entry: e}; });
    let placed;
    const pitch = zoom >= 16.5 ? 13 : 11;
    try { placed = separatePins(projected, b, pitch, {minSpacing: 0.25, maxOffset: 44}); }
    catch { placed = projected.map(p => ({...p, anchorX: p.x, anchorY: p.y, spacing: 1})); }
    const ids = placed.map(p => p.id);
    if (!ids.includes(activeId)) activeId = ids[0] || '';
    for (const p of placed) {
      const {button} = p.entry;
      button.hidden = false;
      button.style.left = `${p.x}px`;
      button.style.top = `${p.y}px`;
      // The HTML pin keeps the size of its symbol (bounded so a co-located slot never overlaps its neighbour).
      const own = Math.max(8, Math.min(40, 2 * pinRadius(p.entry.row, zoom)));
      button.style.setProperty('--pin-size', `${p.spacing > 1 && p.spacing < own ? Math.max(6, p.spacing) : own}px`);
      button.tabIndex = p.id === activeId ? 0 : -1;
      button.dataset.displaced = String(Math.hypot(p.x - p.anchorX, p.y - p.anchorY) > 2);
    }
    placement = new Map(placed.map(p => [p.id, {dx: p.x - p.anchorX, dy: p.y - p.anchorY}]));
    const focus = placed.find(p => p.id === (hoveredId || selectedId));
    svg.style.display = focus ? '' : 'none';
    if (focus) {
      for (const [k, v] of Object.entries({x1: focus.anchorX, y1: focus.anchorY, x2: focus.x, y2: focus.y})) leader.setAttribute(k, v);
      anchor.setAttribute('cx', focus.anchorX); anchor.setAttribute('cy', focus.anchorY);
    }
    report(placed.length, b);
  }

  function report(htmlPins, b) {
    let inView = 0;
    const view = map.getBounds?.();
    if (view) for (const r of focusRows) { const [x, y] = markerOf(r); if (x >= view.getWest() && x <= view.getEast() && y >= view.getSouth() && y <= view.getNorth()) inView++; }
    overlay.dataset.visiblePins = String(htmlPins);
    onLayout?.({focusInView: inView, htmlPins, contextRows: contextOnly, zoom: map.getZoom()});
  }

  function makeEntry(row) {
    const button = document.createElement('button'), dot = document.createElement('span');
    button.type = 'button';
    button.className = 'store-pin';
    button.dataset.storeId = row.id;
    button.dataset.category = String(row.series);
    button.dataset.size = String(pinSizeOf(row));
    const hollow = !isPlaced(row);
    const text = [row.name || '', amountText(row), evidenceText(row), hollow ? (isApproximate(row) ? T('ตำแหน่งโดยประมาณ', 'approximate position') : T('ตำแหน่งยังไม่ยืนยัน', 'position not verified')) : ''].filter(Boolean).join(' · ');
    button.setAttribute('aria-label', text);
    button.title = text;
    button.classList.toggle('is-hollow', hollow);
    button.dataset.point = hollow ? (isApproximate(row) ? 'approximate' : 'unverified') : 'pin';
    button.style.setProperty('--pin-fill', fillOf(row, look));
    dot.className = 'pin-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.innerHTML = cueMarkup(row.series, {fill: fillOf(row, look)});
    button.append(dot);
    button.classList.toggle('is-selected', row.id === selectedId);
    button.onclick = () => { select(row.id); onSelect?.(row); };
    button.onmouseenter = () => { hoveredId = row.id; schedule(); onHover?.(row, button); };
    button.onmouseleave = () => { hoveredId = ''; schedule(); onHover?.(null); };
    button.onfocus = () => { activeId = row.id; hoveredId = row.id; for (const e of entries) e.button.tabIndex = e.row.id === activeId ? 0 : -1; schedule(); onHover?.(row, button); };
    button.onblur = () => { hoveredId = ''; schedule(); onHover?.(null); };
    button.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const visible = entries.filter(e => !e.button.hidden), i = visible.findIndex(e => e.row.id === row.id);
      const j = event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 : (i + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + visible.length) % visible.length;
      visible[j]?.button.focus();
    };
    overlay.append(button);
    return {row, button};
  }

  /**
   * focus = rows with detail; context = the whole filtered scope as quiet dots (not in the tab
   * order, not clickable). Focus symbols are drawn above and cover their own dot, so the context
   * only changes with the filters: a selection (area, building, listing) re-sends the focus
   * rows only and never the context points (smooth area-to-area moves).
   * On the first draw a large context is handed to the worker a moment after the focus, so the
   * focused pins and the area fills are not queued behind its index build.
   */
  let contextTimer = 0, firstContext = true, sentContext = null, contextOnly = 0;
  function update(focus, {context = [], look: nextLook = look} = {}) {
    look = nextLook;
    focusRows = focus.filter(hasPoint);
    ensureIcons(focusRows);
    focusById = new Map(focusRows.map(r => [r.id, r]));
    // Only rows with a published point are drawn as context dots (most rows have none).
    if (context !== contextRows) { contextRows = context; contextById = new Map(contextRows.filter(hasPoint).map(r => [r.id, r])); }
    contextOnly = Math.max(0, contextById.size - focusRows.filter(r => contextById.has(r.id)).length);
    map.getSource(SOURCES.focus)?.setData(pointCollection(focusRows, look));
    map.getSource(SOURCES.tie)?.setData(tieCollection(focusRows));
    clearTimeout(contextTimer);
    const sendContext = () => { firstContext = false; sentContext = contextRows; map.getSource(SOURCES.context)?.setData(pointCollection(contextRows)); };
    if (sentContext !== contextRows) {
      if (firstContext && contextRows.length > 5000) contextTimer = setTimeout(sendContext, 900);
      else sendContext();
    }
    clearDetail();
    schedule();
  }

  function select(id) {
    selectedId = id || '';
    const r = rowOf(selectedId);
    map.getSource(SOURCES.selected)?.setData(r ? pointCollection([r]) : {type: 'FeatureCollection', features: []});
    for (const e of entries) e.button.classList.toggle('is-selected', e.row.id === selectedId);
    schedule();
  }

  /**
   * The focus row under a screen point, or null. Quiet context dots are not targets: a click in
   * the quiet context goes to the district underneath (move to that เขต/อำเภอ), never to a random row.
   * `{context: true}` also tests the dots (diagnostics only).
   */
  function hitTest(point, {radius = 6, context = false} = {}) {
    const box = [[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]];
    const hits = map.queryRenderedFeatures(box, {layers: [PIN_LAYERS.focus, ...(context ? [PIN_LAYERS.context] : [])].filter(id => map.getLayer(id))});
    let best = null, bestD = Infinity;
    for (const f of hits) {
      const r = f.layer.id === PIN_LAYERS.focus ? focusById.get(f.properties?.k) : contextById.get(f.properties?.k);
      if (!r) continue;
      const p = map.project(markerOf(r)), d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2 + (f.layer.id === PIN_LAYERS.focus ? 0 : 4);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  function retheme() {
    for (const [id, icon] of icons) drawIcon(id, {...icon, fill: icon.key === '' ? cssVar(`--series-${icon.series}-fill`, '#8AA4AA') : icon.key === 'none' ? cssVar('--data-no-data', '#D5DAD6') : icon.fill});
    if (map.getLayer(PIN_LAYERS.context)) for (const [k, v] of Object.entries(contextPaint())) map.setPaintProperty(PIN_LAYERS.context, k, v);
    if (map.getLayer(PIN_LAYERS.selected)) map.setPaintProperty(PIN_LAYERS.selected, 'circle-stroke-color', cssVar('--map-selected-stroke', '#176B82'));
    if (map.getLayer(PIN_LAYERS.tie)) map.setPaintProperty(PIN_LAYERS.tie, 'line-color', cssVar('--map-selected-stroke', '#176B82'));
  }

  map.on('move', schedule);
  map.on('resize', schedule);
  map.on('movestart', onMoveStart);
  map.on('moveend', onMoveEnd);
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  resize?.observe(container);
  function dispose() {
    cancelAnimationFrame(frame);
    clearTimeout(contextTimer);
    map.off('move', schedule); map.off('resize', schedule); map.off('movestart', onMoveStart); map.off('moveend', onMoveEnd); resize?.disconnect(); overlay.remove();
    for (const id of Object.values(PIN_LAYERS)) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of Object.values(SOURCES)) if (map.getSource(id)) map.removeSource(id);
    for (const id of icons.keys()) if (map.hasImage(id)) map.removeImage(id);
  }
  return {update, select, layout: schedule, hitTest, retheme, dispose, layerIds: PIN_LAYERS, bounds};
}
