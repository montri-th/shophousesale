/**
 * CityMETER · Shophouse for Sale — application orchestration.
 *
 * One committed selection drives everything. Three row scopes, named the same way everywhere:
 *   scopeRows — rows after the search/status/floors/province filters, BEFORE any district selection or district
 *               focus: the comparison base for the Aha, the choropleth, the charts and every rank. The status filter
 *               (`cohort`) has a default: '' is EVERY listing of the register (at the owner's request the page shows
 *               them all); `listed` the listings that pass the sheet's count rule, `review` those that wait, and
 *               `review:<reason>` one reason. A duplicate (a second listing of a building another row stands for) is
 *               in no scope and no total: lists, the table and the map show it under the row it repeats
 *               (js/model.js withDuplicates).
 *   baseRows  — scopeRows narrowed by the selected เขต/อำเภอ (if any).
 *   rows      — baseRows narrowed by the district focus (if any): pins with detail, counters, the table.
 *
 * Measure (DATA_METHOD.md §5, state.metric): `price` (default) = the asking price per unit (คูหา) of a listing, and the
 * median of an area's listings from one price up, always with how many (LDS `price`); `count` = listings (“ประกาศ”, LDS
 * `count`). The map, the legend, the tags, the Aha, the ranks and the chart read the same measure. Prices take their colour
 * from ONE ramp built from every listing of the file (state.priceRamp): the same price has the same colour on an area, a
 * mark, a tag, a list and the chart, whatever is filtered. The switch shows only when the data carries a price per unit.
 *
 * First view: the country, framed to the provinces that hold listings, each with its price tag — every area comparable, none
 * quiet. A district focus is a choice (state.focusAreaIds / state.autoFocus):
 *   none     — default.
 *   auto     — ?focus=top, “โฟกัส” on the count measure: up to three เขต/อำเภอ with the most listings in the one province that
 *              holds the most at district level (a tie joins while the focus stays ≤ 4).
 *   explicit — ?focus=a,b,c chosen by the user.
 *
 * National scale: the area index (data/area-index.json) has every district without geometry, so ranks, panels,
 * charts and camera fits work at once; outlines arrive per province (js/frames.js) for the provinces that hold a row
 * of the dataset — the provinces the selection needs, and the provinces under the map once it is zoomed in to
 * district level. A district where the cohort has no row is outside the dataset's coverage (EVID-05 out_of_scope):
 * the register was collected town by town, so nothing there is drawn as zero.
 *
 * Focus + quiet on the map: data fills, cue pins and rounded focus massing only for the focused part; everything
 * else stays visible but quiet (outline-only districts, grey dots, pale city massing). Below PROVINCE_FILL_MAX_ZOOM
 * the province frames carry the reading — except with a จังหวัด filter: that province shows its own เขต/อำเภอ at every
 * zoom (province view) and is fitted whole.
 *
 * Buildings: each listing on view is tied to one building the map draws (js/listing-building.js): the building the street
 * camera that saw its sign faces — a ray from the camera along its heading — or the one its point stands in or nearest to
 * within a short reach; none otherwise. The buildings are the focus tier's (js/massing.js): OpenStreetMap first, CityMETER
 * Building V4 where OpenStreetMap has none, read through the building-unit files CityMETER · Office publishes on the same
 * site (UNITS_FROM), round every listing on view. The reading is display only: it moves the listing's marker to the front of
 * the building, draws the building in the data colour, makes it a click target (its one listing, else the building panel) and
 * is said in the record with how it was found; it is never stored, never an address and never changes a count. The building
 * being looked at is drawn over every other building (x-ray, js/shell/venue-xray.js), the focus buildings in front of it turn
 * see-through, and the camera looks at it in two-point perspective, zoomed to fit the free part of the map, from every way in
 * (frameFocus; the family's building camera). A listing no building is found for keeps its mark on its point, in plan view.
 *
 * Map clicks, in order: focus pin → the building being looked at (x-ray: frame again) → focus building → below
 * PROVINCE_FILL_MAX_ZOOM a เขต/อำเภอ of the selected จังหวัด, else a province → เขต/อำเภอ (`area-hit`, every zoom from
 * AREA_MIN_ZOOM). Quiet context dots are never targets.
 * Panel modes: overview | area | building | listing (with a back stack). URL state (own names, inside): filters,
 * metric, area, areas, view, listing, view3d — written in the shared grammar d · at · e · m · f.* · focus · view · v3d
 * by citymeter-shell (js/shell/url.js), with a browser history entry per level (the back button goes up a level).
 *
 * Text is written in the page's language where it is written (js/words.js `T`); the words that stand in index.html are
 * translated by the shell from js/lang-en.js.
 */
import {registerDataNames} from './lang.js';
import {provinces as provinceList, provinceByCode, provinceCodeFrom, provinceName, setProvinces, decodeDataset, filterRows, summarize, hasPoint, isUnverifiedPoint, isPlaced, markerOf, unitPriceOf, evidenceText, fromListings, noUnitPrice, withDuplicates, checkStatus, COHORTS, unitWords, SIZE_BANDS, pinRadius, priceStats, PRICE_FEW_N, DEFAULT_METRIC} from './model.js';
import {buildAreaIndex, areaLabel, areaLabelTh, areaLocator, recordBounds} from './areas.js';
import {summarizeAreaInsight, filterAreaRows} from './area-insight.js';
import {renderInsightChart} from './charts.js';
import {loadMapLibrary} from './shell/vendors.js';
import {installBranchPins, fillOf, DETAIL_MIN_ZOOM} from './pins.js';
import {installAreaLayers, installAreaLabels, buildAreaModel, setFillSwitchZoom, fillSwitchZoom, AREA_MIN_ZOOM, PROVINCE_VIEW_MIN_ZOOM, FILL_MAX_ZOOM} from './map-layers.js';
import {installProvinceLayers, buildProvinceModel, PROVINCE_FILL_MAX_ZOOM, PROVINCE_LABEL_MAX_ZOOM} from './provinces.js';
import {createFrameStore, provinceLocator} from './frames.js';
import {comparePrices} from './price-compare.js';
import {buildOverview, buildAreaProfile, buildListingDetail, buildBuildingProfile, checkMixOf, listOrder} from './profile-model.js';
import {renderOverview, renderArea, renderBuilding, renderListing, renderFilterChips, nameHTML, siteShort, listings, cohortNoun, REGISTER_NOUN, UNVERIFIED, HOUSE_NOT_CONFIRMED, esc, num, words, amountText, amountHTML, madeText, buildingText, rangeText, APPROXIMATE} from './panel.js';
import {joinBuildings, interiorOf} from './shell/building-join.js';
import {linkListings, canLink, isApproximate, searchPoints} from './listing-building.js';
import {createBuildingUnitStore, cmTileUrl, CM_ATTRIBUTION} from './shell/building-units.js';
import {buildMapStyle, basemapPalette, TILEJSON_URL, MASSING_BEFORE, VENUE_XRAY_BEFORE} from './shell/map-style.js';
import {installMassing, outerRings} from './massing.js';
import {presetFor, applyPreset, fitPitched, fitBuilding, twoPointBearing, screenBounds, groundAt} from './shell/camera.js';
import {installVenueXray} from './shell/venue-xray.js';
import {guardRetainedTiles, guardElevationFreeze, mapBudget, budgetPixelRatio, watchContext, mapTrouble} from './shell/maplibre-guard.js';
import {buildBreadcrumb, renderBreadcrumb, breadcrumbText} from './breadcrumb.js';
import {buildFixedRamp, rampLegendHTML, sampleOf} from './scales.js';
import {cueMarkup} from './cues.js';
import {installListingLabels, TAG_MIN_ZOOM} from './labels.js';
import {installTerrain, TERRAIN} from './shell/terrain.js';
import {createCodec, createNavigator} from './shell/url.js';
import {LANG} from './shell/i18n.js';
import {trendAt, contextFile, contextDoc, validTrend, trendBlocks, trendSource, trendLabel} from './trend-view.js';
import {pageTitle} from './shell/title.js';
import {installFinder} from './shell/finder.js';
import {installLitPlaces} from './shell/lit-places.js';
import {LOOK} from './look.js';
import * as FIND from './find.js';
import {createMarket} from './shell/market.js';
import {pageFreshness} from './shell/fresh-line.js';
import {DATASET} from './dataset.js';
import {T, EN, plural, dec, shortBaht} from './words.js';

const freshness = pageFreshness();        // which source waits for its next round (data/freshness.json)

const $ = id => document.getElementById(id);
const FIELDS = ['search', 'cohort', 'group', 'size', 'province'];
/** Filters that remove rows from a district within the cohort on view (the province does not narrow its own districts). */
const NARROWING = ['search', 'group', 'size'];
const BANGKOK = {center: [100.56, 13.735], zoom: 11.5};
/** Release tag of this module (index.html import map) — also versions the province frame files. */
const RELEASE = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const THEME_KEY = 'citymeter-shophousesale-theme';
const COLLATOR = new Intl.Collator('th');
/**
 * Which อปท. draw CityMETER Building V4 (js/shell/building-units.js): the files CityMETER · Office publishes, read by relative
 * URL as every data fetch is — the demos stand side by side on the CityMETER Pages site and on GitHub Pages. This
 * repository carries no copy. A site without them (a 404) draws OpenStreetMap buildings alone and says nothing.
 */
const UNITS_FROM = '../office/data/building-units/';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobilePortrait = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;

const state = {
  data: null, index: null, provincesGeo: null, frames: null,
  scopeRows: [], baseRows: [], rows: [], insight: null,
  // The cohort on view before the other filters: its rows, and the districts and provinces that hold one (the
  // dataset's coverage: an area outside it is out of scope, never a zero).
  cohortKey: null, cohortRows: [], cohortAreas: new Set(), cohortProvinces: new Set(), checkMix: null,
  view: 'areas', page: 0, metric: DEFAULT_METRIC, priceRamp: null,
  focusAreaIds: [], autoFocus: false, focusIds: [], selectedArea: '', selectedId: '',
  panel: {mode: 'overview', id: ''}, history: [],
  map: null, loaded: false, mapTheme: '', popup: null, initialCameraDone: false, tileTemplate: '',
  view3d: true, showAreas: true,
  pins: null, massing: null, areaLayers: null, labels: null, areaModel: null,
  provinceLayers: null, provinceLabels: null, provinceModel: null, rowById: new Map(),
  scopeKey: '', join: null, buildingSel: null, labelView: new Map(), renderedSig: '', locateArea: null, locateProvince: null,
  blueBuildings: false, lastPreset: '', buildingUnits: null,
  // Listings × buildings: the rows the focus tier was last asked to surround, and those its last result answers for.
  massingRows: new Set(), readRows: new Set(), byBuilding: new Map(),
  // Building camera: the x-ray solid, what was framed last ({id, key, refits}) and whether the user moved the map since.
  xray: null, framed: null, userCamera: false,
  // The area's context series (js/trend-view.js): documents by file, the files that failed, the chosen range.
  trend: {docs: new Map(), failed: new Set(), loading: new Set(), chip: ''},
};

/* ---------- address (citymeter-shell, js/shell/url.js) ---------- */
// The page keeps its own parameter names inside (saveURL / restoreFromURL); the shell writes them in the shared
// grammar d · at · e · m · f.* · focus · view · v3d, and opening an area or an item adds one browser history entry,
// so the back button goes up a level. `d` and the `e` kind are this repository's proposal until the dataset registry
// declares them (production has no dataset of this kind yet).
const nav = createNavigator(createCodec({
  dataset: DATASET.key, levels: ['P', 'D'], place: {province: 'province', D: 'area'},
  items: {listing: 'listing'}, filters: FIELDS,
  provinceOf: code => state.index?.byId.get(code)?.province || '',
}), {onPop: restoreFromHistory});

/* ---------- helpers ---------- */
const values = () => Object.fromEntries(FIELDS.map(k => [k, $(k).value]));
const unit = () => unitWords(state.metric);
const rowById = id => state.rowById.get(id) || null;
const areaById = id => state.index.byId.get(id) || null;
const provinceRecord = code => state.index.provinceById.get(code) || null;
// Null-safe: an embedding page or extension may detach the tray while map callbacks are still queued.
const bottomSpace = () => ($('insights')?.getBoundingClientRect().height ?? 0) + 12;
/** How much of the map's foot an open phone sheet covers (px; 0 without one): no label is placed under it. */
const sheetSpace = () => (sheetOpen() ? Math.max(0, $('map').getBoundingClientRect().bottom - (window.innerHeight - $('panel').offsetHeight) + 6) : 0);
/** Area/province labels also keep clear of the map attribution (its live height is --attrib-height on .map-panel). */
const labelBottomSpace = () => { const panel = document.querySelector('.map-panel'); return Math.max(sheetSpace(), bottomSpace() + (panel ? parseFloat(getComputedStyle(panel).getPropertyValue('--attrib-height')) || 0 : 0)); };
/** Every label host places its labels again (the free part of the map changed: a tray, a sheet). */
function layoutLabels() { for (const k of ['pins', 'labels', 'provinceLabels', 'listingLabels']) state[k]?.layout(); }
const activeFilterCount = f => FIELDS.filter(k => f[k]).length;
const overviewPanel = () => ({mode: 'overview', id: ''});
const announce = text => { $('announcement').textContent = text; };
const theme = () => document.documentElement.dataset.theme;
const focusMode = () => (state.focusAreaIds.length ? 'explicit' : state.focusIds.length ? 'auto' : 'none');
const sheetOpen = () => mobilePortrait() && $('panel').classList.contains('is-open');
const animate = () => !reduced();
const cssVar = (name, fallback = '') => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
/** The building being looked at (building mode): {key, kind, footprint, rows, height}. */
const currentBuilding = () => (state.panel.mode === 'building' ? state.buildingSel : null);
/** How marks are coloured on the measure (js/pins.js). */
const look = () => ({metric: state.metric, ramp: state.priceRamp});
/** The colour of a listing in a list, a tag or its record: the one its mark has. */
const fillOfRow = r => (state.metric === 'price' ? fillOf(r, look()) : '');
/** A listing the map has read round and found no building for. */
const noBuilding = r => Boolean(r) && !r.link && state.readRows.has(r.id);
/**
 * A building, and a listing whose building is known or still being read, are looked at in two-point perspective (eye),
 * framed to the free part of the map (the family's building camera: the building on view is always shown in two-point
 * perspective, zoomed to fit). A listing without a building is looked at on its point, from above.
 */
const twoPoint = () => { if (state.panel.mode === 'building') return true; const r = state.panel.mode === 'listing' ? rowById(state.panel.id) : null; return Boolean(r) && canLink(r) && !noBuilding(r); };
const cameraPreset = () => presetFor({view3d: state.view3d, mode: state.panel.mode === 'overview' ? 'overview' : 'detail', twoPoint: twoPoint()});

function saveURL() {
  const f = values(), p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  if (state.metric !== DEFAULT_METRIC) p.set('metric', state.metric);
  if (state.selectedArea) p.set('area', state.selectedArea);
  if (state.focusAreaIds.length) p.set('areas', state.focusAreaIds.join(','));
  else if (state.autoFocus) p.set('areas', 'top');
  if (state.view !== 'areas') p.set('view', state.view);
  if (state.panel.mode === 'listing' && state.panel.id) p.set('listing', state.panel.id);
  if (!state.view3d) p.set('view3d', '0');
  // A building view has no address of its own: the address stays on what it was opened from.
  if (state.panel.mode !== 'building') nav.commit(p);
}

/* ---------- theme ---------- */
function applyTheme() {
  const value = $('theme').value;
  const next = value === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, value); } catch {}
  if (state.map && next !== state.mapTheme) {
    state.loaded = false;
    disposeSpatial();
    state.mapTheme = next;
    state.map.setStyle(buildMapStyle(next), {diff: false});
  }
  if (state.data) drawChart();
}

function disposeSpatial() {
  for (const k of ['listingLabels', 'terrain', 'xray', 'massing', 'pins']) { try { state[k]?.dispose(); } catch (e) { console.warn('dispose', k, e); } state[k] = null; }
  state.areaLayers = null; state.provinceLayers = null; state.join = null; state.readRows = new Set(); state.byBuilding = new Map(); refreshJoin.key = ''; syncFocusBuilding.key = '';
}

/* ---------- selection ---------- */
/** A row the selection shows: a row of the scope, or a duplicate of one (shown under it, never counted). */
const inView = r => Boolean(r) && (state.scopeRows.includes(r) || (Boolean(r.dupOf) && state.scopeRows.some(x => x.id === r.dupOf)));
/** `rows` with the duplicates the sheet groups under them: what a list, the table and the map show. */
const shown = rows => withDuplicates(rows, state.data.dups);

/** The cohort on view before the other filters: its rows and the areas that hold one (kept while the cohort stands). */
function syncCohort(cohort) {
  if (state.cohortKey === cohort) return;
  state.cohortKey = cohort;
  state.cohortRows = filterRows(state.data.rows, {cohort});
  state.cohortAreas = new Set(state.cohortRows.map(r => r.area).filter(Boolean));
  state.cohortProvinces = new Set(state.cohortRows.map(r => r.province).filter(Boolean));
  refreshOptionCounts();
}

function update({fit = false} = {}) {
  // The cohort first: the options of the other filters count the cohort on view.
  syncCohort($('cohort').value);
  const f = values();
  // The scope only changes with the filters: a selection reuses it (and the pins keep their context).
  const scopeKey = JSON.stringify(f);
  if (scopeKey !== state.scopeKey) {
    state.scopeRows = filterRows(state.data.rows, f); state.scopeKey = scopeKey;
    // The status of every listing under the same other filters, whatever the status filter says: how many pass the
    // sheet's count rule, how many wait by reason, and the duplicates (shown under the row they repeat, never counted).
    const every = f.cohort ? filterRows(state.data.rows, {...f, cohort: ''}) : state.scopeRows;
    const everyIds = new Set(every.map(r => r.id));
    state.checkMix = checkMixOf(every, state.data.reviewReasons, state.data.rows.filter(r => r.dupOf && everyIds.has(r.dupOf)).length);
  }
  const area = state.selectedArea ? areaById(state.selectedArea) : null;
  state.baseRows = area ? state.scopeRows.filter(r => r.area === area.id) : state.scopeRows;
  state.insight = summarizeAreaInsight(state.scopeRows, state.index, {metric: state.metric});
  state.focusIds = state.focusAreaIds.length ? state.focusAreaIds : (state.autoFocus && !area ? state.insight.areaIds : []);
  state.rows = state.focusIds.length ? filterAreaRows(state.baseRows, new Set(state.focusIds)) : state.baseRows;
  state.page = 0;
  if (update.modelScope !== state.scopeRows || update.modelProvince !== f.province || update.modelMetric !== state.metric) {
    state.areaModel = buildAreaModel(state.scopeRows, state.index, {province: f.province, metric: state.metric, cohortAreas: state.cohortAreas, priceRamp: state.priceRamp});
    update.modelScope = state.scopeRows; update.modelProvince = f.province; update.modelMetric = state.metric;
  }

  // Keep the panel honest: drop a listing or building that left the filtered scope.
  const fallback = () => (area ? {mode: 'area', id: area.id} : overviewPanel());
  if (state.panel.mode === 'listing' && !inView(rowById(state.panel.id))) { state.panel = fallback(); state.history = []; }
  if (state.panel.mode === 'building') {
    // The building keeps its key: its list follows the filters (the join is redone for the new scope; without a map
    // the rows it had are narrowed by the scope); none left → back to the district.
    const b = state.buildingSel;
    refreshJoin();
    const rows = !b ? [] : state.join ? buildingRows(b.key) : b.rows.filter(r => state.scopeRows.includes(r));
    if (rows.length) state.buildingSel = {...b, rows};
    else { state.panel = fallback(); state.history = []; state.buildingSel = null; }
  }
  if (state.panel.mode === 'area' && !area) state.panel = overviewPanel();
  if (state.panel.mode === 'overview' && area) state.panel = fallback();
  if (state.panel.mode !== 'listing') { state.selectedId = ''; state.pins?.select(''); state.popup?.remove(); state.popup = null; }
  else state.selectedId = state.panel.id;
  ensureFrames();

  const s = summarize(state.rows);
  $('filter-count').textContent = activeFilterCount(f) ? String(activeFilterCount(f)) : '';
  $('filter-chips').innerHTML = renderFilterChips(f, {
    group: Object.fromEntries(state.data.groups.map(g => [g.id, g.label])), cohort: cohortLabels(),
    size: Object.fromEntries(SIZE_BANDS.map(b => [b.id, T(b.th, b.en)])),
    province: Object.fromEntries(provinceList().map(p => [p.code, provinceName(p.code)]))});
  renderPanel(s);
  renderLegend();
  syncMetricSwitch();
  if (state.loaded) {
    updatePins();
    updateSpatialLayers();
    if (fit) fitMap();
    else if (state.lastPreset && cameraPreset() !== state.lastPreset) applyPreset(state.map, cameraPreset(), {animate: animate()});
    state.lastPreset = cameraPreset();
  }
  drawChart();
  syncList();
  saveURL();
  announce(T(`พบ ${listings(s.count)}${s.priceN ? ` · ${DATASET.medianTh} ${num(Math.round(s.priceMedian))} ${DATASET.perUnitTh} ${fromListings(s.priceN)}` : ''}`,
    `${listings(s.count)} found${s.priceN ? `, ${DATASET.medianEn} ${num(Math.round(s.priceMedian))} ${DATASET.perUnitEn} ${fromListings(s.priceN)}` : ''}`));
}

/** Rows with full detail on the map, in the counter and in the table: the open building's rows, else the focused rows. */
function detailRows() {
  const b = currentBuilding();
  if (b) return b.rows;
  return state.rows;
}

/** Counter + table follow the rows that carry detail. */
function syncList() {
  const rows = detailRows(), b = currentBuilding();
  $('result-count').textContent = num(rows.length);
  $('results-title').textContent = b ? T('ประกาศที่ผูกกับแนวอาคารนี้', 'Listings tied to this building row')
    : values().cohort ? T(`${cohortNoun(values().cohort)} ตามตัวกรอง`, `${cap(cohortNoun(values().cohort))} in the selection`) : T('ประกาศตามตัวกรอง', 'Listings in the selection');
  const sig = rows.map(r => r.id).join(',');
  if (syncList.sig !== sig) state.page = 0;
  syncList.sig = sig;
  renderTable();
}

function updatePins() {
  if (!state.pins) return;
  // The pins of the rows on view, each with the duplicates the sheet groups under it (a duplicate has a point of its own).
  const focus = currentBuilding() ? detailRows() : shown(detailRows());
  const selected = state.selectedId ? rowById(state.selectedId) : null;
  const ids = new Set(focus.map(r => r.id));
  const list = selected && !ids.has(selected.id) ? [...focus, selected] : focus;
  // Context = the whole scope (same array while the filters are unchanged → not re-sent); focus symbols cover their own dot.
  if (updatePins.scope !== state.scopeRows) { updatePins.scope = state.scopeRows; updatePins.context = shown(state.scopeRows); }
  state.pins.update(list, {context: updatePins.context, look: look()});
  if (state.selectedId) state.pins.select(state.selectedId);
  // The price tags follow the same rows.
  state.listingLabels?.update(list, {selectedId: state.selectedId});
}

/* ---------- province frames on demand ---------- */
/** Provinces the current selection needs outlines for (fills, massing regions, hit targets). */
function wantedProvinces() {
  const codes = new Set();
  const f = $('province').value;
  if (f) codes.add(f);
  const area = state.selectedArea && areaById(state.selectedArea);
  if (area) codes.add(area.province);
  for (const id of state.focusIds) { const a = areaById(id); if (a) codes.add(a.province); }
  if (state.panel.mode === 'listing') { const r = rowById(state.panel.id); if (r?.province) codes.add(r.province); }
  return [...codes].filter(Boolean).slice(0, 8);
}
function ensureFrames() { state.frames?.ensureMany(wantedProvinces()); }

/** Once the map shows districts, load the provinces under it (nearest the centre first, bounded). */
function ensureFramesInView() {
  const map = state.map;
  if (!map || !state.frames || !state.provincesGeo?.features?.length || map.getZoom() < AREA_MIN_ZOOM - 0.5) return;
  state.locateProvince ||= provinceLocator(state.provincesGeo);
  const el = map.getContainer(), w = el.clientWidth, h = el.clientHeight;
  const found = new Map();
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const sx = ((i + 0.5) / 5) * w, sy = ((j + 0.5) / 4) * h;
    const code = state.locateProvince(map.unproject([sx, sy]).toArray());
    if (!code) continue;
    const d = Math.hypot(sx - w / 2, sy - h / 2);
    if (!found.has(code) || d < found.get(code)) found.set(code, d);
  }
  state.frames.ensureMany([...found].sort((a, b) => a[1] - b[1]).slice(0, 6).map(([code]) => code));
}

function onFramesLoaded() {
  state.locateArea = null;
  refreshLabelView.key = '';
  if (!state.loaded) return;
  state.areaLayers?.setFrames(state.frames.areas());
  updateSpatialLayers();
  scheduleLabelView();
}

/* ---------- breadcrumb ---------- */
/** A district's label as HTML: a name the index has no English for stays Thai on an English page, marked so. */
const areaNameHTML = a => (EN() && !a.nameEn ? `<span lang="th" translate="no">${esc(areaLabelTh(a))}</span>` : esc(areaLabel(a)));
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

function renderCrumbs() {
  const {mode, id} = state.panel;
  let area = null, province = '';
  if (mode === 'listing' || mode === 'building') {
    const r = mode === 'listing' ? rowById(id) : currentBuilding()?.rows[0];
    area = r?.area ? areaById(r.area) : null; province = r?.province || '';
  } else {
    province = $('province').value; area = state.selectedArea ? areaById(state.selectedArea) : null;
  }
  const crumbs = buildBreadcrumb({area, province});
  $('crumbs').innerHTML = renderBreadcrumb(crumbs);
  // Tab title: what the view shows, then the product, ≤ 60 characters (LDS FAVICON-01, js/shell/title.js). The place
  // is named in the page's language; in English a separator stands before it, so a name that stays Thai reads as one.
  const place = area ? areaLabel(area) : (area?.province || province) ? provinceName(area?.province || province) : T('ประเทศไทย', 'Thailand');
  const at = text => T(`${text} ${place}`, `${cap(text)} · ${place}`);
  document.title = pageTitle(mode === 'listing' ? rowById(id)?.name || place : mode === 'building' ? at(T('อาคาร', 'building')) : at(unit().subject));
  return crumbs;
}

/* ---------- panel ---------- */
const countClassOf = a => state.areaModel?.byId.get(a.id)?.fill || 'var(--scale-count-3)';

function panelCtx() {
  const f = values(), meta = state.data.meta || {};
  const countRule = T(meta.countRule?.th || '', meta.countRule?.en || '');
  return {meta, unit: unit(), index: state.index, filtered: NARROWING.some(k => f[k]), cohort: f.cohort,
    hasPrices: state.data.hasPrices, hasPoints: state.data.hasPoints, hasFloors: state.data.hasFloors, fill: fillOfRow,
    fillOf: state.metric === 'price' && state.priceRamp ? v => state.priceRamp.lut[sampleOf(v, state.priceRamp)] : null,
    // What the count of a view is: every listing shown (the default), or the sheet's own count rule.
    countRule, countNote: !f.cohort ? T(meta.show?.th || '', meta.show?.en || '') : f.cohort === 'listed' ? countRule : '',
    passing: state.scopeRows.reduce((n, r) => n + (r.cohort === 'listed' ? 1 : 0), 0),
    checkMix: state.checkMix, reasons: state.data.reviewReasons, sources: state.data.sources,
    reasonLabel: id => state.data.reviewReasons.find(x => x.id === id)?.label || id};
}
/* ---------- the area's context over time (js/trend-view.js) ---------- */
/** The name a reading's area reads under: ประเทศไทย, the province, the district (English where the data has it). */
function trendName(at) {
  if (at === 'TH') return T('ประเทศไทย', 'Thailand');
  const [code, , district] = String(at).split('/');
  if (!district) return provinceName(code);
  const a = areaById(district);
  return a ? areaLabel(a) : at;
}
/**
 * Read the pack of a place once. A site that does not carry the shared files (a 404: a site that publishes only some
 * of the demos) does not offer the section and says nothing; any other failure is said once (PARTIAL.trend).
 */
function ensureTrend(at) {
  const file = contextFile(at);
  if (state.trend.docs.has(file) || state.trend.failed.has(file) || state.trend.loading.has(file)) return;
  state.trend.loading.add(file);
  fetchJSON(file, {timeout: 45000}).then(json => {
    const doc = contextDoc(json);
    if (!validTrend(doc)) throw new Error(`Invalid trend file ${file}`);
    state.trend.docs.set(file, doc);
  }).catch(error => {
    state.trend.failed.add(file);
    if (error?.status !== 404) partial('trend');
    console.warn('Area context unavailable', error);
  }).finally(() => {
    state.trend.loading.delete(file);
    if (['overview', 'area'].includes(state.panel.mode)) renderPanel();
  });
}
/**
 * The reading for the overview (the country, or the province of the filter) or a district, with the source for the
 * provenance line. The listing filters do not change it: it is the area's context, never a figure about a listing.
 */
function trendCtx(area) {
  const at = trendAt({province: area ? '' : values().province, area});
  const doc = state.trend.docs.get(contextFile(at));
  if (!doc) { ensureTrend(at); return null; }
  const html = trendBlocks(doc, at, {chip: state.trend.chip, nameOf: trendName, lang: LANG});
  return html ? {html, source: trendSource(doc, LANG), label: trendLabel(LANG)} : null;
}
/** Rows for the province frames: current filters WITHOUT the province filter, so every frame keeps its own count. */
function provinceScopeRows() {
  const f = {...values(), province: ''}, key = JSON.stringify(f);
  if (key !== provinceScopeRows.key) { provinceScopeRows.key = key; provinceScopeRows.rows = filterRows(state.data.rows, f); }
  return provinceScopeRows.rows;
}
/** The prices of what the panel shows — a listing, a district, a province — against its province and the country (js/price-compare.js). */
function compareCtx() {
  if (!state.data.hasPrices) return null;
  const {mode, id} = state.panel, row = mode === 'listing' ? rowById(id) : null, area = mode === 'area' ? areaById(id) : null;
  if (row) return comparePrices(provinceScopeRows(), {row, area: row.area, province: row.province});
  if (area) return comparePrices(provinceScopeRows(), {area: area.id, province: area.province});
  return mode === 'overview' && values().province ? comparePrices(provinceScopeRows(), {province: values().province}) : null;
}
function provinceSummaries() {
  try {
    const current = state.provinceModel?.metric === state.metric ? state.provinceModel : null;
    const list = current?.provinces || (state.provincesGeo?.features?.length ? buildProvinceModel(provinceScopeRows(), state.provincesGeo, {metric: state.metric, cohortProvinces: state.cohortProvinces, priceRamp: state.priceRamp}).provinces : []);
    // On the price measure the provinces without a price per unit follow, said as such: they hold listings.
    return list.filter(p => (state.metric === 'price' ? p.count > 0 : p.value > 0)).sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.count - a.count || COLLATOR.compare(a.name, b.name));
  } catch { return []; }
}

/** The Aha of a user-chosen focus: the chosen districts and the rows in them. */
function explicitInsight() {
  const areas = state.focusAreaIds.map(areaById).filter(Boolean).map(a => {
    const rs = state.rows.filter(r => r.area === a.id), price = priceStats(rs);
    return {...a, count: rs.length, priceN: price.n, priceMedian: price.median,
      value: state.metric === 'price' ? price.median : rs.length};
  });
  return {...state.insight, areas, areaIds: areas.map(a => a.id), count: state.rows.length, value: areas.reduce((s, a) => s + (a.value || 0), 0)};
}

// Reading the market (shared shell, js/shell/market.js): the area on screen, or the whole country without one, or the listing that is open.
const market = createMarket({fetchJSON, dataset: 'shophousesale'});
function marketView() {
  const {mode, id} = state.panel, r = mode === 'listing' ? rowById(id) : mode === 'building' ? currentBuilding()?.rows.find(hasPoint) : null, a = mode === 'area' && areaById(id);
  if (r) return hasPoint(r) ? {lon: r.longitude, lat: r.latitude, province: r.province, district: r.area || ''} : {code: r.area ? `${r.province}/D/${r.area}` : r.province};
  return a ? {code: `${a.province}/D/${a.id}`} : mode === 'overview' ? {code: values().province || 'TH'} : null;
}

function renderPanel(summary = summarize(state.rows)) {
  const view = $('panel-view');
  const {mode, id} = state.panel;
  renderCrumbs();
  const groups = state.data.groups, ctx = panelCtx(), metric = state.metric, reasons = state.data.reviewReasons;
  if (mode === 'area' || mode === 'overview') ctx.trend = trendCtx(mode === 'area' ? areaById(id) : null);
  ctx.compare = compareCtx();
  let html = '';
  const dups = state.data.dups;
  if (mode === 'area') html = renderArea(buildAreaProfile(state.scopeRows, id, state.index, groups, {metric, cohortAreas: state.cohortAreas, reasons, dups}), countClassOf, ctx);
  else if (mode === 'building') html = renderBuilding(buildBuildingProfile(currentBuilding(), state.index, groups, {dups}), ctx);
  else if (mode === 'listing') { const r = rowById(id); html = renderListing(buildListingDetail(r, {scopeRows: state.scopeRows, index: state.index, groups, building: listingBuilding(id), dups, parent: r?.dupOf ? rowById(r.dupOf) : null}), ctx); }
  state.renderedSig = panelSpatialSig();
  if (!html) {
    const f = values();
    const overview = buildOverview(state.scopeRows, state.index, {province: f.province, groups, metric, reasons});
    const insight = focusMode() === 'explicit' ? explicitInsight() : state.insight;
    html = renderOverview({insight, summary, overview, focusMode: focusMode(), classOf: countClassOf, provinces: f.province ? [] : provinceSummaries(),
      unknownProvince: f.province ? 0 : state.scopeRows.filter(r => !r.province).length, province: f.province, ctx});
    renderMapAha(insight);
  } else {
    $('map-aha').hidden = true;
  }
  view.innerHTML = html;
  market.mount(view, marketView(), {fold: '.trend-section'});
  view.dataset.mode = mode;
  $('panel').dataset.mode = mode;
  const key = `${mode}:${id}:${$('province').value}:${$('cohort').value}`;
  $('sheet-back').hidden = state.panel.mode === 'overview';
  // A new subject opens the phone sheet at its resting height (short for an item or an area).
  if (key !== renderPanel.lastKey) { $('panel').scrollTop = 0; setSheet(restSheet()); state.readerPitch = false; state.readerMovedAt = 0; }
  renderPanel.lastKey = key;
}

/** The first finding on the map (the phone dock): the same numerator and denominator as the panel's Aha. */
function renderMapAha(insight) {
  const el = $('map-aha');
  const mode = focusMode(), price = state.metric === 'price';
  if (price && mode !== 'explicit') {
    // The price finding: the same median, range and number of listings as the panel's Aha.
    const s = insight.stats, code = $('province').value, unitText = T(DATASET.perUnitTh, DATASET.perUnitEn);
    if (!s?.n) { el.hidden = true; return; }
    el.hidden = $('panel').classList.contains('is-open');
    el.innerHTML = `<div><p class="map-aha-crumb">${esc(breadcrumbText(buildBreadcrumb({province: code})))}</p><h2><span class="nowrap"><b class="data-number">${num(Math.round(s.median))}</b> ${esc(unitText)}</span> <span class="nowrap">${esc(T(`ค่ากลาง${DATASET.priceTh}`, `median ${DATASET.priceEn}`))}</span> <span class="nowrap">${esc(fromListings(s.n))}</span></h2><p>${esc(rangeText(s))}</p></div><button type="button" class="btn" data-action="open-charts">${esc(T('เทียบ', 'Compare'))}</button>`;
    return;
  }
  if (!insight.areas.length) { el.hidden = true; return; }
  el.hidden = $('panel').classList.contains('is-open');
  const crumb = `<p class="map-aha-crumb">${esc(breadcrumbText(buildBreadcrumb({province: insight.home || $('province').value})))}</p>`;
  const n = insight.areas.length, home = provinceName(insight.home);
  const names = insight.areas.map(areaNameHTML).join(' · ');
  const action = mode === 'none' ? `<button type="button" class="btn primary" data-action="explore-top">${esc(T('โฟกัส', 'Focus'))}</button>`
    : `<button type="button" class="btn" data-action="clear-focus">${esc(T('ดูทุกพื้นที่', 'All areas'))}</button>`;
  if (mode === 'explicit') {
    el.innerHTML = `<div>${crumb}<h2>${esc(T(`โฟกัส ${num(n)} ${words(insight.areas)}`, `Focus: ${num(n)} ${plural(n, 'district', 'districts')}`))}</h2><p>${esc(listings(insight.count))}</p></div>${action}`;
    return;
  }
  const where = n === 1 ? areaNameHTML(insight.areas[0]) : `<span class="nowrap">${esc(T(`${num(n)} ${words(insight.areas)}นี้`, `these ${num(n)} districts`))}</span>`;
  const noun = cohortNoun(values().cohort);
  if (!values().cohort) {
    // The default view: both numbers first (the register's listings · those that pass the sheet's count rule), then where.
    const passing = state.scopeRows.reduce((k, r) => k + (r.cohort === 'listed' ? 1 : 0), 0);
    el.innerHTML = `<div>${crumb}<h2><span class="nowrap">${num(insight.total)} ${esc(REGISTER_NOUN())}</span> · <span class="nowrap">${esc(T(`ตรวจแล้ว ${num(passing)}`, `${num(passing)} checked`))}</span></h2><p><span class="nowrap">${num(insight.value)} ${esc(T(`จาก ${num(insight.total)}`, `of ${num(insight.total)}`))}</span> ${esc(T('อยู่ใน', `${plural(insight.value, 'is', 'are')} in`))} ${where}${n > 1 ? ` · ${names}` : `${T(' ', ', ')}${esc(home)}`}</p></div>${action}`;
    return;
  }
  el.innerHTML = `<div>${crumb}<h2><span class="nowrap">${num(insight.value)} ${esc(T(`จาก ${num(insight.total)}`, `of ${num(insight.total)}`))}</span> ${esc(T(`${noun} อยู่ใน`, `${noun} ${plural(insight.value, 'is', 'are')} in`))} ${where}</h2><p>${n > 1 ? names : esc(home)}</p></div>${action}`;
}

function pushHistory() {
  state.history.push({...state.panel, area: state.selectedArea, building: state.buildingSel, province: $('province').value});
  if (state.history.length > 20) state.history.shift();
}

function goBack() {
  // Every level change is a browser history entry (citymeter-shell): go up the way the browser's button does.
  if (state.panel.mode !== 'building' && nav.canGoBack()) { nav.back(); return; }
  const previous = state.history.pop();
  if (!previous) { state.selectedArea = ''; state.panel = overviewPanel(); update({fit: true}); return; }
  // Leaving or reaching a building view always moves the camera.
  const fromView = twoPoint();
  const fit = fromView || ['building', 'listing'].includes(previous.mode) || previous.area !== state.selectedArea || previous.province !== $('province').value;
  if (previous.province !== $('province').value) $('province').value = previous.province || '';
  state.selectedArea = previous.area || '';
  if (previous.mode === 'building') state.buildingSel = previous.building || null;
  state.panel = {mode: previous.mode, id: previous.id};
  update({fit});
}

/** A selection in another province moves the จังหวัด filter with it (the scope stays one coherent province). */
function alignProvince(code) {
  const current = $('province').value;
  if (current && code && current !== code) $('province').value = code;
}

function selectArea(id, {fromMap = false} = {}) {
  const area = areaById(id);
  if (!area) return;
  if (state.panel.mode !== 'area' || state.panel.id !== id) pushHistory();
  alignProvince(area.province);
  state.selectedArea = id;
  state.focusAreaIds = [];
  state.panel = {mode: 'area', id};
  update();
  if (!fromMap) openMobilePanel();
  if (state.loaded && !fitListings(shown(state.baseRows))) fitRecord(area, {maxZoom: 16});
}

function listingPopup(r) {
  const wrap = document.createElement('div');
  wrap.className = 'popup-card';
  const place = r.link ? `${T('แนวอาคาร', 'Building row')}: ${buildingText(r.link, r)} · ${HOUSE_NOT_CONFIRMED()}` : isPlaced(r) ? '' : isApproximate(r) ? APPROXIMATE() : UNVERIFIED();
  wrap.innerHTML = `<div class="popup-identity">${cueMarkup(r.series, {fill: fillOfRow(r)})}<div><h3>${amountHTML(r)}</h3><p class="popup-name">${nameHTML(r)}</p></div></div>
    <p class="popup-meta">${esc([evidenceText(r), checkStatus(r, state.data.reviewReasons).short].filter(Boolean).join(' · '))}</p>${place ? `<p class="popup-meta">${esc(place)}</p>` : ''}`;
  return wrap;
}

/** A listing no building is found for: the map goes to its point in plan view. */
function flyToPoint(r, {instant = false} = {}) {
  // A point estimated from the listing's words shows the streets round it, never one roof.
  const target = {center: markerOf(r), zoom: Math.max(state.map.getZoom(), isApproximate(r) ? 15.5 : 17), pitch: 0, bearing: 0};
  if (animate() && !instant) state.map.easeTo({...target, duration: 650}); else state.map.jumpTo(target);
}

/**
 * Open a listing. A listing with a point is looked at like a building: the building it is tied to — or, while the buildings
 * round it are being read, a 90 m box round its point — in two-point perspective, zoomed to fit, from every way in (mark,
 * tag, building, list, table, chart, search, URL). When the reading finds none, the map looks at the point from above. A
 * listing without a point frames its district.
 */
function selectListing(id, {fly = true, showPopup = false, fromPin = false} = {}) {
  const r = rowById(id);
  if (!r) return;
  // The family's rule: a record with a point opens the 2-point view of a 3D building mass.
  if (canLink(r) && !noBuilding(r)) ensure3d();
  if (state.panel.mode !== 'listing') pushHistory();
  // A listing outside the filters: clear them — the default view shows every listing (a duplicate under its row).
  const outside = !inView(r);
  if (outside) { for (const k of FIELDS) $(k).value = ''; state.selectedArea = ''; }
  state.panel = {mode: 'listing', id};
  state.selectedId = id;
  if (outside) update();
  else {
    ensureFrames();
    renderPanel();
    syncList();
    saveURL();
    if (state.loaded) { updatePins(); updateSpatialLayers(); state.pins?.select(id); }
  }
  state.popup?.remove(); state.popup = null;
  if (!fromPin || mobilePortrait()) openMobilePanel({frame: false});
  if (state.loaded) {
    state.framed = null;
    if (hasPoint(r)) {
      if (!frameFocus() && fly) flyToPoint(r);
      if (showPopup && !mobilePortrait()) state.popup = new maplibregl.Popup({maxWidth: '300px', offset: 14, closeButton: true}).setLngLat(markerOf(r)).setDOMContent(listingPopup(r)).addTo(state.map);
    } else if (fly) {
      // No pin: frame the district (or province) the row is counted in.
      const record = r.area ? areaById(r.area) : r.province ? provinceRecord(r.province) : null;
      if (record) fitRecord(record, {maxZoom: 15});
    }
    state.lastPreset = cameraPreset();
  }
  announce(T(`เลือก ${r.name || ''}`, `Selected · ${r.name || ''}`));
}

/** Where the tallest drawn piece of a building gets its height: an OpenStreetMap tag, or the CityMETER model's estimate. */
function heightFromOf(refs = []) {
  const ids = new Set(refs), mine = (state.massing?.buildings() || []).filter(p => ids.has(p.id)).sort((a, b) => (b.height || 0) - (a.height || 0));
  return !mine.length ? '' : mine[0].source === 'cm' || mine[0].heightSource === 'cm' ? 'cm' : 'osm';
}

/** A building the map draws, opened from a click (or from a listing panel): the listings tied to it. */
function selectBuilding(key) {
  const b = state.join?.buildings.get(key);
  const rows = buildingRows(key);
  if (!b || !rows.length) return;
  ensure3d();
  if (state.panel.mode !== 'building' || state.panel.id !== key) pushHistory();
  state.buildingSel = {key, kind: b.kind, footprint: b, rows, height: b.height, heightFrom: heightFromOf(b.refs)};
  state.panel = {mode: 'building', id: key};
  state.selectedId = '';
  state.pins?.select('');
  state.popup?.remove(); state.popup = null;
  renderPanel();
  syncList();
  saveURL();
  if (state.loaded) { updatePins(); updateSpatialLayers(); }
  openMobilePanel({frame: false});
  state.framed = null;
  if (state.loaded) { frameFocus(); state.lastPreset = cameraPreset(); }
  announce(T(`อาคาร · ${listings(rows.length)}`, `Building · ${listings(rows.length)}`));
}

/* ---------- listings × drawn buildings (js/listing-building.js) ---------- */

/**
 * Tie the listings on view to the buildings the focus tier draws. Recomputed only when either side changes, or a new result
 * answers for other rows. A listing keeps the building and the place of its mark it was given while the tier looks elsewhere;
 * it loses them only when the tier has read round it and found none. A duplicate the sheet groups with another listing
 * stands at that listing's building when its own evidence finds none: the sheet says it is the same building.
 * → true when a mark or a record changes.
 */
function refreshJoin() {
  if (!state.loaded) return false;
  const pieces = state.massing?.buildings() || [], open = state.panel.mode === 'listing' ? rowById(state.panel.id) : null;
  const key = `${state.massing?.version ?? 0}|${state.scopeKey}|${open?.id || ''}|${[...state.readRows].join(',')}`;
  if (key === refreshJoin.key && state.join) return false;
  refreshJoin.key = key;
  const rows = [...new Set([...shown(state.scopeRows), ...(open ? [open] : [])])].filter(canLink);
  const links = linkListings(rows, pieces), byPiece = new Map(pieces.map(p => [p.id, p]));
  // The shell's join groups the pieces of one building (cut by a tile edge, mapped in parts); each listing is handed to it at
  // a point inside the piece it is tied to, so pieces standing there together count as one.
  const stand = [...links].map(([id, l]) => { const [longitude, latitude] = interiorOf(byPiece.get(l.id).outer); return {id, longitude, latitude}; });
  state.join = joinBuildings(pieces, stand, []);
  state.byBuilding = new Map();
  let changed = false;
  const say = r => `${r.link?.key || ''}|${r.link?.rule || ''}|${r.at?.map(v => v.toFixed(6)).join(',') || ''}`;
  const give = (r, l) => { const before = say(r); r.link = l; r.at = l?.rule === 'camera' ? l.at : null; if (say(r) !== before) changed = true; };
  for (const r of rows) {
    const l = links.get(r.id), k = l && state.join.keyOfPiece.get(l.id);
    if (k) give(r, {...l, key: k, kind: k.startsWith('cm:') ? 'cm' : 'osm'});
    else if (state.readRows.has(r.id)) give(r, null);
  }
  for (const r of rows) { const parent = r.dupOf ? rowById(r.dupOf) : null; if (!r.link && parent?.link) give(r, {...parent.link, rule: 'same'}); }
  for (const r of rows) if (r.link && !r.dupOf) { const at = state.byBuilding.get(r.link.key); if (at) at.push(r); else state.byBuilding.set(r.link.key, [r]); }
  return changed;
}

/** The listings tied to a drawn building (display only — never an area count). */
function buildingRows(key) {
  return (state.byBuilding.get(key) || []).filter(r => state.scopeRows.includes(r) || r.id === state.panel.id);
}

/** Listing panel: the building the listing is tied to and by what, how many other listings share it, or that none was found. */
function listingBuilding(id) {
  const r = rowById(id);
  if (!r?.link) return noBuilding(r) ? {link: null, none: true, others: 0, key: ''} : null;
  return {key: r.link.key, link: r.link, others: Math.max(0, buildingRows(r.link.key).filter(x => x.id !== id && x.id !== r.dupOf).length)};
}

/** What the open panel shows from the join — re-render only when this changes. */
function panelSpatialSig() {
  const {mode, id} = state.panel;
  if (mode === 'listing') { const b = listingBuilding(id); return b ? `${b.key}|${b.others}|${b.link?.rule || 'none'}|${b.link?.distanceM ?? ''}` : ''; }
  return '';
}

/** Refits of one frame: the building may arrive in steps and the ground may move once when its DEM tile arrives; never after
 *  the user has moved the map. */
const MAX_REFITS = 3;

/**
 * The building being looked at: the open building, or the one the open listing is tied to.
 * {id, key, refs, anchor: [lon, lat], near, heading} — key/refs are null/[] while no building is known (tiles still loading);
 * `near`: the building stands beside the listing's point, so the point is framed with it; `heading`: the way the street camera
 * was turned, the side the building is looked at from; null for a listing without a building to look at.
 */
function focusTarget() {
  const {mode, id} = state.panel, j = state.join;
  const of = key => ({key: key || null, refs: key ? j?.buildings.get(key)?.refs || [] : []});
  if (mode === 'building') {
    const b = state.buildingSel;
    if (!b) return null;
    const [w, s, e, n] = b.footprint.bbox;
    return {id: `building:${b.key}`, ...of(b.key), anchor: [(w + e) / 2, (s + n) / 2], near: false};
  }
  if (mode === 'listing') {
    const r = rowById(id);
    if (!r || !twoPoint()) return null;
    return {id: `listing:${r.id}`, ...of(r.link?.key), anchor: markerOf(r), near: r.link?.rule === 'near', heading: r.link?.rule === 'camera' ? r.hd : null};
  }
  return null;
}

/**
 * Focus buildings drawn in the data colour: the building being looked at (every piece of it); with a district or the map open,
 * the building of every listing on view, so each mark is seen to belong to one.
 */
function highlightIds() {
  if (twoPoint()) return focusTarget()?.refs || [];
  const buildings = state.join?.buildings;
  return buildings ? [...new Set(shown(detailRows()).flatMap(r => (r.link ? buildings.get(r.link.key)?.refs || [] : [])))] : [];
}

/**
 * Drawn shape of the building being looked at: x-ray features, outer rings with heights, and fit points — the
 * pieces as the focus tier draws them at building zoom (≥ 18), not as drawn at the zoom the camera starts from.
 */
function focusShape(target = focusTarget()) {
  const features = target?.refs.length ? state.massing?.featuresOf(target.refs) || [] : [];
  const rings = features.flatMap(f => outerRings(f).map(ring => ({ring, height: Number(f.properties.height) || 3})));
  // On terrain each piece stands on the ground as drawn (pieceGrounds: its roof on the ground at its centroid, its
  // walls down to the lowest ground under it, as the x-ray draws it): its fit points carry that ground (4th value,
  // js/shell/camera.js#fitBuilding) — the base at the low ground, the roof at the centroid's.
  const map = state.map, terrain = Boolean(map?.terrain) && state.view3d;
  const pinGround = terrain && target ? groundAt(map, target.anchor) : 0;
  let points = features.flatMap(f => {
    const pts = state.massing?.fitPointsOf([f.id], 18) || [];
    if (!terrain) return pts;
    const {g, low} = pieceGrounds(f, pinGround);
    return pts.map(q => [q[0], q[1], q[2], q[2] ? g : low]);
  });
  if (!points.length) points = rings.flatMap(({ring, height}) => ring.flatMap(([lng, lat]) => [[lng, lat, 0], [lng, lat, height]]));
  // The building nearest the pin is framed with the pin, so the listing's symbol stays in view beside it.
  if (points.length && target?.near) points = [...points, terrain ? [target.anchor[0], target.anchor[1], 0, pinGround] : [target.anchor[0], target.anchor[1], 0]];
  if (!points.length && target) {
    // Not known yet: a 90 m box round the point (12 m tall), framed the same way.
    const [lon, lat] = target.anchor, dLat = 45 / 110574, dLng = 45 / (111320 * Math.cos((lat * Math.PI) / 180));
    points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [[lon + a * dLng, lat + b * dLat, 0], [lon + a * dLng, lat + b * dLat, 12]]);
  }
  return {features, rings, points, key: features.length ? features.map(f => f.id).sort((a, b) => a - b).join(',') : 'point'};
}

/** Theme colours of the x-ray: LDS map.activeLayer faces, map.selectedStroke edges (context, not a data scale). */
const xrayColors = () => ({fill: cssVar('--map-active-layer', '#347DA8'), stroke: cssVar('--map-selected-stroke', '#176B82')});

/**
 * Highlight, eye-view scene and x-ray of the building being looked at (after every join or selection change).
 * No other building may hide the building on view (the family's rule): it is drawn over every
 * other building (js/shell/venue-xray.js) and the focus buildings standing in front of it turn see-through
 * (js/massing.js#setScene, SCENE.eye).
 */
function syncFocusBuilding() {
  if (!state.loaded) return;
  const shape = focusShape();
  const eye = state.view3d && twoPoint() && shape.features.length > 0;
  state.massing?.setScene(eye ? 'eye' : 'default', eye ? shape.rings : []);
  // On terrain every piece stands on the ground at its centroid, as MapLibre lifts fill-extrusions; the x-ray is drawn
  // over the ground, so its walls go down to the lowest ground under the piece (0.3.2: a fixed 10 m into the slope
  // showed below the ground on a hillside), never deeper.
  const grounds = shape.features.map(f => (state.view3d ? pieceGrounds(f) : {g: 0, low: 0}));
  const key = `${state.view3d}|${shape.key}|${state.massing?.version ?? 0}|${theme()}|${grounds.map(x => `${x.g.toFixed(1)}/${x.low.toFixed(1)}`).join(',')}`;
  if (key !== syncFocusBuilding.key) {
    syncFocusBuilding.key = key;
    state.xray?.update(state.view3d ? shape.features.map((f, i) => {
      const base = Number(f.properties.base) || 0, top = Number(f.properties.height) || 3, {g, low} = grounds[i];
      return {type: 'Feature', geometry: f.geometry, properties: {display_height_m: top + g, display_base_m: base > 0 ? base + g : low}};
    }) : [], {colors: xrayColors()});
  }
  state.xray?.setEnabled(state.view3d);
}
/**
 * Ground of a drawn piece on terrain (0 without): `g` at its centroid — where MapLibre lifts a fill-extrusion, so its
 * roof is at height + g — and `low`, the lowest ground under its outline's vertices, where its walls meet the slope.
 * A sample whose DEM tile has not arrived (0 while the other samples are not) is left out; `fallback` stands in for a
 * missing centroid sample.
 */
function pieceGrounds(f, fallback = 0) {
  const map = state.map;
  if (!map?.terrain) return {g: 0, low: 0};
  const g = groundAt(map, centroidOf(f)) || fallback;
  const ring = outerRings(f)[0] || [];
  let low = g;
  for (let i = 0; i < ring.length - 1; i++) { const e = groundAt(map, ring[i]); if (e && e < low) low = e; }
  return {g, low};
}

/** Vertex mean of a feature's first outer ring ([lon, lat]): where MapLibre samples the ground of a fill-extrusion. */
function centroidOf(f) {
  const ring = outerRings(f)[0] || [];
  const n = Math.max(1, ring.length - 1);
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) { x += ring[i]?.[0] || 0; y += ring[i]?.[1] || 0; }
  return [x / n, y / n];
}

/**
 * The free part of the map in container pixels: below the toolbar, above whatever covers the bottom (Aha card,
 * legend, chart tray, table, open phone sheet), left of the zoom control.
 */
function visibleBox() {
  const el = $('map'), r = el.getBoundingClientRect();
  const W = el.clientWidth, H = el.clientHeight;
  const shown = x => x && !x.hidden && x.offsetHeight > 0 && getComputedStyle(x).display !== 'none';
  let top = document.querySelector('.map-toolbar').getBoundingClientRect().bottom - r.top + 10;
  let bottom = H - 10;
  for (const x of [$('insights'), $('results'), $('map-legend'), $('map-aha')]) if (shown(x)) bottom = Math.min(bottom, x.getBoundingClientRect().top - r.top - 10);
  if (sheetOpen()) bottom = Math.min(bottom, window.innerHeight - $('panel').offsetHeight - r.top - 10);
  let right = W - 12;
  // The map controls hold the top-right corner only: they bound the box on the right only where they reach into it
  // (a phone keeps the compass alone, beside the toolbar).
  const nav = el.querySelector('.maplibregl-ctrl-top-right');
  if (nav?.offsetWidth && nav.getBoundingClientRect().bottom - r.top > top) right = Math.min(right, nav.getBoundingClientRect().left - r.left - 8);
  const left = 12;
  if (bottom - top < 140) top = Math.max(4, bottom - 140); // very short screens borrow the toolbar strip
  return {left, top, right: Math.max(left + 120, right), bottom: Math.max(top + 120, bottom)};
}

/**
 * Building camera (the CityMETER · Shopping centers venue camera the family carries): the eye camera turns
 * corner-on to the building — the diagonal where the drawn focus buildings hide least of it, then the one nearest
 * the current bearing — and every footprint and roof vertex fills the free part of the map. While the building is
 * not known a 90 m box round the point is framed the same way; the camera turns to the building when it arrives
 * (at most twice, never after the user has moved the map). 3D off: the same box, flat. Returns false when the
 * open panel has nothing to frame.
 */
/**
 * How an opened building is framed: it takes at most about a third of the free map and the camera stops at FOCUS_MAX_ZOOM, so the
 * row beside it and the street stay in view — a building that fills the map says nothing about where it stands.
 */
const FOCUS_MAX_ZOOM = 17.6, FOCUS_FILL = 0.32;
function frameFocus({instant = false} = {}) {
  const map = state.map;
  if (!map || !state.loaded || !twoPoint()) return false;
  const target = focusTarget();
  const shape = focusShape(target);
  if (!target || !shape.points.length) return false;
  const box = visibleBox();
  state.userCamera = false;
  // The ground the frame was computed on (0 off terrain or before its DEM tile arrives): onGroundChange refits when it moves.
  state.framed = {id: target.id, key: shape.key, refits: state.framed?.id === target.id ? state.framed.refits : 0, ground: groundAt(map, target.anchor), box};
  if (!state.view3d) {
    const [q0] = shape.points;
    const b = shape.points.reduce((acc, q) => acc.extend([q[0], q[1]]), new maplibregl.LngLatBounds([q0[0], q0[1]], [q0[0], q0[1]]));
    const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
    fitPitched(map, b, {preset: 'plan', padding: {top: box.top, left: box.left, right: W - box.right, bottom: H - box.bottom}, maxZoom: FOCUS_MAX_ZOOM, minZoom: 14, animate: animate() && !instant});
    return true;
  }
  const known = shape.rings.length > 0;
  const obstacles = known ? state.massing?.obstaclesNear(target.anchor, 400, target.refs) || [] : [];
  // A building found by a street camera is looked at from the side that camera saw.
  const from = Number.isFinite(target.heading) ? target.heading : map.getBearing();
  const bearing = known ? twoPointBearing(shape.rings.map(t => t.ring), from, obstacles) : from;
  // The other corners, opposite first (downhill of a building on a slope), when MapLibre lifts the camera out of the terrain.
  const alternates = known ? [180, 90, -90].map(d => bearing + d) : [];
  fitBuilding(map, shape.points, {box, bearing, alternates, fill: FOCUS_FILL, maxZoom: FOCUS_MAX_ZOOM, animate: animate() && !instant});
  return true;
}

/**
 * The ground changed under the building being looked at (terrain on or off, its DEM tiles arrived): the x-ray moves
 * with it, and the building camera frames it again on the ground as drawn — unless the user moved the map (the
 * refits of refitOnNewBuilding count here too).
 */
function onGroundChange() {
  if (!state.loaded) return;
  syncFocusBuilding();
  const target = twoPoint() ? focusTarget() : null;
  if (!target || !state.framed || state.framed.id !== target.id || state.userCamera || state.framed.refits >= MAX_REFITS) return;
  if (Math.abs(groundAt(state.map, target.anchor) - (state.framed.ground || 0)) < 3) return; // the frame still holds
  state.framed.refits++;
  frameFocus();
}

/**
 * The free box changed after the building was framed — the legend re-rendered for the new zoom (an area's ramp gives
 * way to the listing's keys; found in Hotel 0.3.2, where a building filled 86 % of the box instead of 94 %), a tray or a sheet: frame
 * it again in the box it now has, unless the user moved the map (the refits count here too).
 */
function refitOnNewBox() {
  const target = twoPoint() ? focusTarget() : null;
  const framed = state.framed;
  if (!target || !framed?.box || framed.id !== target.id || state.userCamera || framed.refits >= MAX_REFITS) return;
  const b = visibleBox(), f = framed.box;
  if (Math.max(Math.abs(b.top - f.top), Math.abs(b.bottom - f.bottom), Math.abs(b.left - f.left), Math.abs(b.right - f.right)) < 8) return;
  framed.refits++;
  frameFocus();
}

/** The building arrived (or changed) after the target was framed: turn to it, unless the user moved the map. */
function refitOnNewBuilding() {
  const target = focusTarget();
  if (!target || !state.framed || state.framed.id !== target.id || state.userCamera || state.framed.refits >= MAX_REFITS) return;
  if (focusShape(target).key === state.framed.key) return;
  state.framed.refits++;
  frameFocus();
}

function applyJoin() {
  const moved = refreshJoin();
  if (moved) {
    updatePins.scope = null;      // the quiet dots move with their marks
    updatePins();
    if (state.popup) state.popup.setLngLat(markerOf(rowById(state.panel.id) || {}));
  }
  const n = state.massing?.setHighlight(highlightIds()) || 0;
  state.blueBuildings = (state.lit?.features() || []).length > 0 || n > 0;
  document.querySelector('.map-panel')?.classList.toggle('has-open-building', state.blueBuildings);
  const label = $('legend-building-label');
  if (label) label.textContent = twoPoint() ? T('แนวอาคารที่เปิด', 'Open building row') : T('แนวอาคารที่มีประกาศ', 'Building rows with a listing');
  if (panelSpatialSig() !== state.renderedSig) renderPanel();
  syncFocusBuilding();
  refitOnNewBuilding();
  // The buildings round the open listing were read and none is its own: look at its point from above, unless the user moved.
  const open = state.panel.mode === 'listing' ? rowById(state.panel.id) : null;
  if (noBuilding(open) && hasPoint(open) && state.framed?.id === `listing:${open.id}`) { state.framed = null; if (!state.userCamera) flyToPoint(open); state.lastPreset = cameraPreset(); }
}

/** Focus the districts with the most listings (count measure; ?focus=top). */
function exploreTop() { state.autoFocus = true; state.focusAreaIds = []; update({fit: true}); closeMobilePanel(); }
/** Show every district with detail (no quiet context), the default. */
function clearFocus() { state.autoFocus = false; state.focusAreaIds = []; update({fit: true}); }

function selectProvince(code) {
  const c = provinceCodeFrom(code);
  if (!c) return;
  $('province').value = c;
  state.selectedArea = '';
  state.focusAreaIds = [];
  state.panel = overviewPanel();
  state.history = [];
  update({fit: true});
  announce(provinceName(c));
}

function resetToOverview({fit = true} = {}) {
  state.focusAreaIds = [];
  state.selectedArea = '';
  state.panel = overviewPanel();
  state.history = [];
  update({fit});
}

function clearFilter(key) {
  if (key === 'all') { $('filters').reset(); resetToOverview(); return; }
  if (FIELDS.includes(key)) $(key).value = '';
  update({fit: key !== 'search'});
}

/** A status bar in a panel: filter to it, staying in the open district. */
function filterBy(field, id) {
  if (![...$(field).options].some(o => o.value === id)) return;
  $(field).value = id;
  state.focusAreaIds = [];
  state.history = [];
  const keep = state.panel.mode === 'area';
  if (!keep) state.panel = overviewPanel();
  update({fit: !keep});
}

/** The status filter from a panel: the listings that pass the sheet's count rule, those that wait (all, or one reason), or the duplicates. */
function filterCohort(value) {
  if (![...$('cohort').options].some(o => o.value === value)) return;
  $('cohort').value = value;
  state.selectedArea = '';
  state.focusAreaIds = [];
  state.panel = overviewPanel();
  state.history = [];
  update({fit: true});
  $('panel').scrollTop = 0;
}

/**
 * The measure (ราคาต่อคูหา | ประกาศ): the map, legend, tags, Aha, ranks and the first chart switch together, in the frame the
 * reader has: the same places recoloured. The price measure exists only when the data carries a price per unit.
 */
function setMetric(value) {
  const next = value === 'price' && state.data.hasPrices ? 'price' : 'count';
  if (next === state.metric) { syncMetricSwitch(); return; }
  const focused = focusMode() === 'auto';
  state.metric = next;
  state.listingLabels?.refresh();
  update({fit: focused && state.panel.mode === 'overview'});
  announce(next === 'price' ? T(`วัดด้วย${DATASET.medianTh} (${DATASET.perUnitTh})`, `Measured by the ${DATASET.medianEn} (${DATASET.perUnitEn})`) : T('วัดด้วยจำนวนประกาศ', 'Measured by the number of listings'));
}
function syncMetricSwitch() {
  const box = $('metric-switch');
  if (box) box.hidden = !state.data?.hasPrices;
  for (const b of document.querySelectorAll('[data-metric]')) {
    const on = b.dataset.metric === state.metric;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
}

function onPanelAction(event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const {action, id, value} = target.dataset;
  switch (action) {
    case 'select-area': selectArea(id); break;
    case 'select-listing': selectListing(id); break;
    case 'select-building': selectBuilding(id); break;
    case 'select-province': selectProvince(id); break;
    case 'filter-group': filterBy('group', value); break;
    case 'filter-cohort': filterCohort(value); break;
    case 'set-metric': setMetric(value); break;
    case 'back': goBack(); break;
    case 'explore-top': exploreTop(); break;
    case 'clear-focus': clearFocus(); break;
    // An empty selection under the filters: keep the filters, leave the district, fit to where they match.
    case 'leave-area': resetToOverview(); announce(T('แสดงทุกพื้นที่ตามตัวกรอง', 'Showing every area of the selection')); break;
    case 'open-charts': if (value) { state.view = value; saveURL(); } openInsights(true); closeMobilePanel(); break;
    case 'open-table': $('results').hidden = false; if (renderTable.stale) renderTable(); closeMobilePanel(); $('toggle-table').focus({preventScroll: true}); break;
    case 'clear-filter': clearFilter(id); break;
    case 'crumb-country': $('province').value = ''; resetToOverview(); break;
    case 'crumb-province': { const c = provinceCodeFrom(id); if (c) $('province').value = c; resetToOverview(); break; }
    case 'crumb-area': selectArea(id); break;
    case 'crumb-expand': { const ol = target.closest('.crumbs'); ol.classList.add('is-expanded'); target.setAttribute('aria-expanded', 'true'); ol.querySelector('.crumb:not(.crumb-more)')?.focus({preventScroll: true}); break; }
    default: break;
  }
}

/* ---------- legend ---------- */
/** Hillshade in the theme's basemap tones (foundation colours, never data colours). */
function terrainColors() {
  const dark = theme() === 'dark';
  return dark
    ? {shadow: cssVar('--basemap-sky') || '#0D1418', highlight: cssVar('--basemap-label-quiet') || '#8D9D99', accent: cssVar('--basemap-sky') || '#0D1418', dark}
    : {shadow: cssVar('--basemap-label') || '#5F635A', highlight: cssVar('--basemap-halo') || '#F6F7F3', accent: cssVar('--basemap-label-quiet') || '#7B877D', dark};
}

/** Symbol key: one listing symbol at the SIZE_KEY_ZOOM size (every listing is drawn at one size). */
const SIZE_KEY_ZOOM = 13;
function sizeKeyHTML() {
  const d = Math.max(4, Math.round(2 * pinRadius(null, SIZE_KEY_ZOOM)));
  return `<span class="size-step"><i class="size-dot" style="--d:${d}px" aria-hidden="true"></i><span>${esc(T('1 ประกาศ', '1 listing'))}</span></span>`;
}
/**
 * The help's paragraph on the sources' rights says what the data says today (meta.rights: the sheet's gate as it stands,
 * or the facts shown for unchecked sources at the owner's request) — never a sentence fixed in the page.
 */
function fillHelpRights() {
  const el = $('help-rights'), rights = state.data?.meta?.rights;
  const words = T(rights?.th || '', rights?.en || '');
  if (el && words) el.textContent = `${words} · ${T('หน้านี้ไม่คัดลอกรูป ข้อความ หรือข้อมูลติดต่อจากประกาศ', 'No photograph, text or contact is copied from a listing.')}`;
}
/** The key of a point the sheet has not verified: the same mark as an open outline. */
function hollowKeyHTML() {
  const d = Math.max(4, Math.round(2 * pinRadius(null, SIZE_KEY_ZOOM)));
  // One open outline, two readings: a camera's place still to be tied to a building, and an approximate position that never is.
  const hollow = (state.data?.rows || []).filter(isUnverifiedPoint), approx = hollow.some(isApproximate), other = hollow.some(r => !isApproximate(r));
  const label = approx && other ? T('ตำแหน่งยังไม่ยืนยัน/โดยประมาณ', 'position not verified/approximate') : approx ? APPROXIMATE() : UNVERIFIED();
  return `<span class="size-step"><i class="size-dot is-hollow" style="--d:${d}px" aria-hidden="true"></i><span>${esc(label)}</span></span>`;
}

/** Map status: pin + number in view (icons instead of long text on the map); the sentence is the title. */
function renderMapStatus(stats) {
  const el = $('map-status');
  const text = T(`ประกาศที่มีจุดบนแผนที่ในจอ ${num(stats.focusInView)}${stats.contextRows ? ` · นอกโฟกัส ${num(stats.contextRows)}` : ''}`,
    `${num(stats.focusInView)} ${plural(stats.focusInView, 'listing', 'listings')} with a point in view${stats.contextRows ? ` · ${num(stats.contextRows)} outside the focus` : ''}`);
  el.innerHTML = `<i class="pictogram pic-maps" aria-hidden="true"></i><span class="data-number">${num(stats.focusInView)}</span> ${esc(T('ในจอ', 'in view'))}`;
  el.title = text;
  el.setAttribute('aria-label', text);
  // Without a publishable pin in the data the line has nothing to count.
  el.hidden = !state.data?.hasPoints;
}
/** Below district zoom (the province frames' window), whether or not a จังหวัด is selected. */
const belowAreaZoom = () => Boolean(state.provinceLayers) && (state.map?.getZoom?.() ?? 12) < PROVINCE_FILL_MAX_ZOOM;
/** The province frames carry the reading: below district zoom with no จังหวัด filter (else: province view). */
const provinceZoom = () => belowAreaZoom() && !$('province').value;
function renderLegend() {
  const u = unit(), atProvince = provinceZoom(), steps = $('legend-steps');
  if (renderLegend.metric !== state.metric) { renderLegend.metric = state.metric; renderShapeKey(); }
  const m = atProvince ? state.provinceModel : state.areaModel;
  $('legend-title').textContent = u.id === 'price' ? `${cap(T(DATASET.priceTh, DATASET.priceEn))} · ${u.one}` : `${atProvince ? T('จังหวัด', 'Provinces') : T('เขต/อำเภอ', 'Districts')} · ${u.label}`;
  // All 41 LDS samples with value ticks (the family's standing rule). Listings: the measured-zero swatch when zero occurs.
  // Prices: the one ramp of the file with its lowest, median and highest price, then the outlines that say how many listings
  // stand behind an area's median, and the hatch of an area that holds listings without a price per unit.
  const price = u.id === 'price', areas = atProvince ? m?.provinces : m?.areas;
  const mark = (on, cls, icon, text, title) => (on ? `<span class="legend-step ${cls}" title="${esc(title)}"><i class="${icon}" aria-hidden="true"></i>${esc(text)}</span>` : '');
  const cues = !price ? '' : `<span class="legend-cues">${mark(areas?.some(a => a.state === 'measured' && a.few), 'ramp-few', 'legend-few', T(`จาก 1–${num(PRICE_FEW_N - 1)} ประกาศ`, `from 1–${num(PRICE_FEW_N - 1)} listings`), T('ค่ากลางของพื้นที่มาจากประกาศน้อยกว่า 5 รายการ', 'The area’s median stands on fewer than 5 listings'))}${
    mark(areas?.some(a => a.state === 'measured' && !a.few), 'ramp-many', 'legend-many', T(`${num(PRICE_FEW_N)} ขึ้นไป`, `${num(PRICE_FEW_N)} or more`), T('ค่ากลางของพื้นที่มาจากประกาศ 5 รายการขึ้นไป', 'The area’s median stands on 5 listings or more'))}${
    mark(m?.noDataCount, 'ramp-nodata', 'legend-nodata', noUnitPrice(), T('มีประกาศ แต่ยังไม่มีรายการใดที่รู้ทั้งราคาและจำนวนคูหา', 'Listings, but none with both an amount and a known number of units'))}</span>`;
  steps.innerHTML = m?.ramp?.levels.length
    ? rampLegendHTML(m.ramp, {zero: !price && m.zeroCount > 0, zeroTitle: T(`0 ${u.one} ในตัวกรองนี้`, `0 ${u.one} in this selection`)}) + cues
    : `<span class="hint">${esc(price ? T(`${noUnitPrice()}ในตัวกรองนี้`, `This selection: ${noUnitPrice()}`) : T('ไม่มีประกาศในตัวกรองนี้', 'No listing in this selection'))}</span>`;
  spaceTicks(steps);
  $('legend-areas').title = price
    ? T(`${DATASET.unitPriceTh} (${DATASET.perUnitTh}) · สีเดียวกัน = ราคาเดียวกันทุกที่บนหน้า: พื้นที่ (ค่ากลาง) หมุด ป้าย รายการ และกราฟ`,
      `${cap(DATASET.unitPriceEn)} (${DATASET.perUnitEn}) · one colour = one price everywhere on the page: areas (median), marks, tags, lists and the chart`)
    : atProvince ? T('ประกาศรวมต่อจังหวัด · สีเข้ม = มาก · ซูมเข้าเพื่อดูรายเขต/อำเภอ', 'Listings by province · darker = more · zoom in for districts')
      : T('ประกาศรวมต่อเขต/อำเภอ · สีเข้ม = มาก · ไม่มีสี = ชุดข้อมูลยังไม่มีประกาศที่นั่น', 'Listings by district · darker = more · no colour = the dataset holds no listing there');
  $('legend-pin-label').innerHTML = sizeKeyHTML();
  // The pin keys show only when the data carries a point that may be published; the hollow key only with an unverified one.
  const pins = Boolean(state.data?.hasPoints);
  $('legend-pin').hidden = !pins;
  const hollow = $('legend-unverified');
  if (hollow) { hollow.hidden = !state.data?.hasUnverified; hollow.innerHTML = hollowKeyHTML(); hollow.title = T('จุดกล้องของภาพถนนที่เห็นป้ายซึ่งยังไม่พบอาคาร (ซูมเข้าเพื่อให้แผนที่หาอาคาร) · หรือตำแหน่งโดยประมาณ: จุดระดับถนน จุดจากชื่อถนนหรือสถานที่ใกล้เคียงที่ประกาศระบุ หรือพิกัดหยาบ ซึ่งไม่ผูกกับอาคาร', 'The camera position of a street image that shows the sign, with no building found yet (zoom in and the map looks for it); or an approximate position: a point at road level, one from a road or a nearby place the listing names, or a coarse coordinate, which is tied to no building'); }
  const contextItem = document.querySelector('.legend-context-item');
  if (contextItem) contextItem.hidden = !pins;
  const terrainItem = $('legend-terrain');
  if (terrainItem) terrainItem.hidden = !state.terrainActive;
  const buildingItem = document.querySelector('.legend-building-item');
  if (buildingItem) buildingItem.title = T('แนวอาคารที่ประกาศผูกอยู่ · ขอบอาคารจาก OpenStreetMap หรือ CityMETER Building V4 ที่ OpenStreetMap ยังไม่มี · ยังไม่ยืนยันเลขที่อาคาร', 'The building row a listing is tied to · outline from OpenStreetMap, or CityMETER Building V4 where OpenStreetMap has none · house number not confirmed');
  const panel = document.querySelector('.map-panel');
  panel.dataset.metric = state.metric;
  panel.classList.toggle('is-3d', state.view3d);
  panel.classList.toggle('has-open-building', Boolean(state.blueBuildings));
  panel.classList.toggle('is-province-zoom', atProvince);
}

/* ---------- charts ---------- */
let chartDispose = null;
function drawChart() {
  if (!state.data) return;
  chartDispose?.(); chartDispose = null;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-selected', String(b.dataset.view === state.view));
  $('chart').setAttribute('aria-labelledby', 'tab-' + state.view);
  const u = unit();
  const narrowed = state.selectedArea || state.focusIds.length;
  $('chart-scope').textContent = T(`${num(state.scopeRows.length)} ${cohortNoun(values().cohort)}${narrowed ? ' · ทุกพื้นที่' : ''}`, `${num(state.scopeRows.length)} ${cohortNoun(values().cohort)}${narrowed ? ' · every area' : ''}`);
  if ($('insight-content').hidden) return;
  chartDispose = renderInsightChart({elementId: 'chart', view: state.view, rows: state.scopeRows, index: state.index, groups: state.data.groups, theme: theme(),
    selectedAreaId: state.selectedArea, unit: u, national: !$('province').value, priceRamp: state.priceRamp},
  ({type, id}) => { if (type === 'area') selectArea(id, {fromMap: true}); else if (type === 'province') selectProvince(id); else if (type === 'listing') selectListing(id); });
}

function openInsights(open) {
  $('insight-content').hidden = !open;
  $('insights').classList.toggle('is-collapsed', !open);
  $('toggle-insights').setAttribute('aria-expanded', String(open));
  $('toggle-insights').textContent = open ? T('ย่อกราฟ', 'Fold the chart') : T('เปิดกราฟ', 'Open the chart');
  requestAnimationFrame(() => { syncBottomPanel(); drawChart(); });
}

function syncBottomPanel() {
  const tray = $('insights');
  if (!tray) return;
  document.documentElement.style.setProperty('--bottom-panel-height', `${tray.getBoundingClientRect().height}px`);
  layoutLabels();
}

/* ---------- table ---------- */
function areaCell(r) {
  const a = r.area ? areaById(r.area) : null;
  const province = r.province ? provinceName(r.province) : '';
  if (a) return `${areaNameHTML(a)}<small>${esc(province)}</small>`;
  return province ? esc(province) : `<span class="hint">${esc(T('ไม่ระบุ', 'not stated'))}</span>`;
}

function renderTable() {
  if ($('results').hidden && renderTable.done) { renderTable.stale = true; return; }
  renderTable.done = true; renderTable.stale = false;
  const pageSize = 25, start = state.page * pageSize;
  // The table lists the rows of the view, each followed by the duplicates the sheet groups under it (marked, never counted).
  const counted = detailRows();
  if (!renderTable.sorted || renderTable.source !== counted) { renderTable.sorted = shown([...counted].sort(listOrder)); renderTable.source = counted; }
  const list = renderTable.sorted, extra = list.length - counted.length;
  const rs = list.slice(start, start + pageSize);
  const hint = text => `<span class="hint">${esc(text)}</span>`;
  // A value a row does not carry is said as what it is: the listing does not state it, or the row's tier does not publish it.
  const absent = r => (r.tier === 'facts' ? T('ประกาศไม่บอก', 'not stated') : T('ยังไม่เผยแพร่', 'not published'));
  const swatch = r => (unitPriceOf(r) != null ? `<i class="price-swatch" style="background:${fillOf(r, {metric: 'price', ramp: state.priceRamp})}" aria-hidden="true"></i>` : '');
  $('result-rows').innerHTML = rs.map(r => `<tr>
      <td><button type="button" class="row-name brand-row" data-id="${esc(r.id)}">${cueMarkup(r.series, {className: 'row-cue', fill: fillOfRow(r)})}<span>${r.dupOf ? esc(T('↳ ซ้ำ · ', '↳ Duplicate · ')) : ''}${nameHTML(r)}</span></button><small>${esc(checkStatus(r, state.data.reviewReasons).label)}</small></td>
      <td class="price-cell">${unitPriceOf(r) != null ? `${swatch(r)}<span class="data-number">${num(r.unitAsk)}</span><small>${esc(madeText(r))}</small>` : r.ask ? `<span>${esc(amountText(r))}</span>` : hint(absent(r))}</td>
      <td>${esc(evidenceText(r)) || hint(T('ไม่มีวันที่', 'no date'))}<small>${esc(state.data.groups[r.group]?.short || '')}</small></td>
      <td>${areaCell(r)}</td>
      <td class="num">${r.floors ? `<span class="data-number">${dec(r.floors)}</span>` : hint(absent(r))}</td>
      <td>${esc(siteShort(r))}</td></tr>`).join('') ||
    `<tr><td colspan="6">${esc(T('ไม่พบประกาศตามตัวกรอง', 'No listing matches the filters'))}</td></tr>`;
  $('page-label').textContent = list.length ? `${num(start + 1)}–${num(Math.min(start + pageSize, list.length))} / ${num(list.length)}${extra ? T(` (รวมประกาศซ้ำ ${num(extra)})`, ` (${num(extra)} ${plural(extra, 'duplicate', 'duplicates')} included)`) : ''}` : listings(0);
  $('prev-page').disabled = state.page === 0;
  $('next-page').disabled = start + pageSize >= list.length;
  for (const b of $('result-rows').querySelectorAll('[data-id]')) b.onclick = () => { selectListing(b.dataset.id); $('panel').scrollTop = 0; };
}

/* ---------- map ---------- */
function cameraPadding() {
  const height = $('map').clientHeight, panel = $('insights').getBoundingClientRect().height;
  const edge = Math.min(48, Math.max(12, (height - panel) / 6));
  const mapTop = $('map').getBoundingClientRect().top, toolbar = document.querySelector('.map-toolbar').getBoundingClientRect();
  const aha = $('map-aha'), legend = $('map-legend');
  const chromeTop = !aha.hidden && aha.offsetHeight ? aha.getBoundingClientRect().top : legend.offsetHeight ? legend.getBoundingClientRect().top : null;
  let bottom = chromeTop != null ? height - (chromeTop - mapTop) + 12 : panel + edge;
  if (mobilePortrait() && $('panel').classList.contains('is-open')) bottom = Math.max(bottom, Math.round($('panel').getBoundingClientRect().height) - (window.innerHeight - height - mapTop) + 8);
  return {top: Math.max(edge, toolbar.bottom - mapTop + 12), left: edge, right: edge, bottom: Math.min(height * 0.7, bottom)};
}

/** Padding for pitched fits: the legend is ignored (foreshortening already lifts the content). */
function pitchedPadding() {
  const mapTop = $('map').getBoundingClientRect().top, toolbar = document.querySelector('.map-toolbar').getBoundingClientRect();
  return {top: Math.round(toolbar.bottom - mapTop + 12), bottom: Math.round($('insights').getBoundingClientRect().height + 40), left: 24, right: 24};
}

/**
 * Padding of a plan view: a wide map has two free rectangles, above the legend across its width and beside the legend down to
 * the tray; the box takes the one it fills larger. `side`: room kept at both sides for the tags that stand beside the areas.
 */
function planPadding(bounds, side = 0) {
  const above = cameraPadding();
  const room = p => ({...p, left: p.left + side, right: p.right + side});
  const legend = $('map-legend');
  if (mobilePortrait() || !legend.offsetHeight) return room(above);
  const beside = {...above, left: Math.round(legend.getBoundingClientRect().right - $('map').getBoundingClientRect().left + 16), bottom: Math.round($('insights').getBoundingClientRect().height + 48)};
  const zoomOf = padding => { try { return state.map.cameraForBounds(bounds, {padding, bearing: 0, pitch: 0})?.zoom ?? -1; } catch { return -1; } };
  const [a, b] = [room(above), room(beside)];
  return zoomOf(b) > zoomOf(a) ? b : a;
}

function vertices(features) {
  const out = [];
  const walk = v => { if (typeof v[0] === 'number') out.push(v); else v.forEach(walk); };
  for (const f of features) walk(f.geometry.coordinates);
  return out;
}
/** Containment points of a record: its outline when loaded, else its bbox corners (the index has every bbox). */
function recordPoints(record) {
  if (record?.feature) return vertices([record.feature]);
  const b = recordBounds(record);
  return b ? [[b[0][0], b[0][1]], [b[1][0], b[0][1]], [b[1][0], b[1][1]], [b[0][0], b[1][1]]] : [];
}
/** LngLatBounds around [[w, s], [e, n]] boxes, or null. */
function boundsOf(boxes) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const b of boxes) if (b) { w = Math.min(w, b[0][0]); s = Math.min(s, b[0][1]); e = Math.max(e, b[1][0]); n = Math.max(n, b[1][1]); }
  return Number.isFinite(w) ? new maplibregl.LngLatBounds([w, s], [e, n]) : null;
}
const countryBox = () => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of state.index.provinces) if (p.bbox) { w = Math.min(w, p.bbox[0]); s = Math.min(s, p.bbox[1]); e = Math.max(e, p.bbox[2]); n = Math.max(n, p.bbox[3]); }
  return Number.isFinite(w) ? [[w, s], [e, n]] : [[97.34, 5.61], [105.64, 20.47]];
};

/** Frame one district or province (plan while the mobile sheet covers the map; 3D preset when it closes). */
function fitRecord(record, {maxZoom = 16, instant = false} = {}) {
  const bounds = boundsOf([recordBounds(record)]);
  if (!bounds) return;
  const wide = bounds.getNorth() - bounds.getSouth() > 0.3 || bounds.getEast() - bounds.getWest() > 0.3;
  const preset = sheetOpen() || wide ? 'plan' : cameraPreset();
  const pitched = preset !== 'plan' && !mobilePortrait();
  fitPitched(state.map, bounds, {preset, padding: pitched ? pitchedPadding() : planPadding(bounds), maxZoom, minZoom: 5, animate: animate() && !instant, points: recordPoints(record), shift: mobilePortrait() ? -0.08 : null});
}

/** The country view: framed to the provinces that hold listings of the selection (every province when it has none). */
function fitCountry({instant = false} = {}) {
  const held = new Set(state.scopeRows.map(r => r.province).filter(Boolean));
  const bounds = (held.size ? boundsOf([...held].map(code => recordBounds(provinceRecord(code)))) : null) || boundsOf([countryBox()]);
  // The tags stand beside the provinces they name: room for them at the sides on a wide map.
  fitPitched(state.map, bounds, {preset: 'plan', padding: planPadding(bounds, mobilePortrait() ? 0 : 60), maxZoom: 8.5, minZoom: 4, animate: animate() && !instant});
}

/**
 * A district opened: its listings fill the free part of the map (at least FRAME_MIN_M across), so their marks, tags and
 * buildings read — tilted when they stand close enough for buildings to be seen (FRAME_3D_ZOOM), flat when they are spread
 * over a town. → false when none of them has a point.
 */
const FRAME_MIN_M = 900, FRAME_3D_ZOOM = 14;
function fitListings(rows, {instant = false} = {}) {
  const points = rows.filter(hasPoint).map(markerOf);
  if (!points.length) return false;
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), lat = (Math.min(...ys) + Math.max(...ys)) / 2;
  const grow = (lo, hi, metre) => { const least = FRAME_MIN_M / metre, extra = Math.max(0, least - (hi - lo)) / 2; return [lo - extra, hi + extra]; };
  const [w, e] = grow(Math.min(...xs), Math.max(...xs), 111320 * Math.cos((lat * Math.PI) / 180)), [s, n] = grow(Math.min(...ys), Math.max(...ys), 110574);
  const box = new maplibregl.LngLatBounds([w, s], [e, n]), flat = planPadding(box, mobilePortrait() ? 30 : 60);
  const close = (state.map.cameraForBounds(box, {padding: flat, bearing: 0, pitch: 0})?.zoom ?? 0) >= FRAME_3D_ZOOM;
  const preset = sheetOpen() || !close ? 'plan' : cameraPreset(), pitched = preset !== 'plan' && !mobilePortrait(), padding = pitched ? pitchedPadding() : flat;
  // Tags stand above and beside their marks.
  if (pitched) { padding.left = Math.max(padding.left, 90); padding.right = Math.max(padding.right, 90); }
  padding.top += 34;
  fitPitched(state.map, box, {preset, padding, maxZoom: 16.5, minZoom: 9, animate: animate() && !instant, points: [[w, s], [e, s], [e, n], [w, n]], shift: mobilePortrait() ? -0.08 : null});
  return true;
}

function fitMap({instant = false} = {}) {
  if (!state.loaded) return;
  // A building, or a listing tied to one (or whose building is still being read): the building camera (two-point, zoomed to
  // fit) — before the district it was opened from. A listing without a building: its point. Without a point: its district.
  if (frameFocus({instant})) return;
  if (state.panel.mode === 'listing') {
    const r = rowById(state.panel.id), record = r?.area ? areaById(r.area) : r?.province ? provinceRecord(r.province) : null;
    if (hasPoint(r)) { flyToPoint(r, {instant}); return; }
    if (record) { fitRecord(record, {maxZoom: 15, instant}); return; }
  }
  const area = state.selectedArea ? areaById(state.selectedArea) : null;
  if (area) { if (!fitListings(shown(state.baseRows), {instant})) fitRecord(area, {instant}); return; }
  // A focus (count measure, or chosen by the user) frames its districts; a province filter its province; else the country.
  const focus = state.focusIds.map(areaById).filter(Boolean);
  const province = $('province').value ? provinceRecord($('province').value) : null;
  if (!focus.length && !province) { fitCountry({instant}); return; }
  const b = boundsOf((focus.length ? focus : [province]).map(recordBounds));
  if (!b) return;
  const wide = b.getNorth() - b.getSouth() > 0.3 || b.getEast() - b.getWest() > 0.3;
  const preset = wide ? 'plan' : cameraPreset();
  const pitched = preset !== 'plan' && !mobilePortrait();
  const target = fitPitched(state.map, b, {preset, padding: pitched ? pitchedPadding() : planPadding(b, mobilePortrait() ? 0 : 40), maxZoom: 15, minZoom: 4.5, apply: false,
    points: focus.length ? focus.flatMap(recordPoints) : null, shift: mobilePortrait() && !wide ? -0.12 : null});
  if (!target) return;
  // A province is fitted whole: its เขต/อำเภอ are drawn at every zoom (province view), so no zoom floor is needed.
  if (animate() && !instant) state.map.easeTo({...target, duration: 650}); else state.map.jumpTo(target);
}

/**
 * Labels: the selection and the focus first (from AREA_MIN_ZOOM), then — once the map is close enough to read
 * them — the other districts of the scope with the most of the measure as quiet chips (bounded: fewer on a phone).
 * Each chip carries the value, a swatch of its ramp colour (the legend link) and, beside a price, how many listings it
 * stands on.
 */
function areaLabelItems() {
  const m = state.areaModel;
  if (!m) return [];
  const u = unit(), zoom = state.map?.getZoom?.() ?? 12;
  // Below district zoom only the province view labels districts (its focus / selection; quiet chips need zoom ≥ 9).
  if (zoom < AREA_MIN_ZOOM && !$('province').value) return [];
  const focus = new Set(state.selectedArea ? [state.selectedArea] : state.focusIds);
  const quietOK = zoom >= 9 || Boolean($('province').value);
  const price = u.id === 'price';
  // A building fills the view: the only price on it is the listing's own.
  if (price && zoom >= 16 && twoPoint()) return [];
  const pool = m.areas.filter(a => (price ? a.value != null : a.value > 0));
  // A median that stands on more listings is placed first; then the higher value.
  const byRank = (a, b) => (price ? b.priceN - a.priceN : 0) || b.value - a.value || b.count - a.count;
  // Navigating (a district, building or listing is open): the frames on screen keep their label first,
  // so the neighbouring เขต/อำเภอ is one click away (refreshed on moveend).
  const navigating = Boolean(state.selectedArea) || ['building', 'listing'].includes(state.panel.mode);
  const near = navigating && quietOK ? pool.filter(a => !focus.has(a.id) && state.labelView.has(a.id)).sort(byRank).slice(0, mobilePortrait() ? 4 : 16) : [];
  const nearIds = new Set(near.map(a => a.id));
  const quietLimit = !quietOK ? 0 : focus.size ? (mobilePortrait() ? 0 : 12) : (mobilePortrait() ? 10 : 30);
  const others = quietLimit ? pool.filter(a => !focus.has(a.id) && !nearIds.has(a.id)).sort(byRank).slice(0, quietLimit) : [];
  const ordered = [...pool.filter(a => focus.has(a.id)), ...near, ...others];
  return ordered.map(a => ({id: a.id, name: EN() && a.nameEn ? a.nameEn : a.name, value: price ? shortBaht(a.value) : num(a.value), note: price ? tagNote(a.priceN) : '', state: a.state, quiet: focus.size > 0 && !focus.has(a.id),
    selected: a.id === state.selectedArea, center: navigating && state.labelView.has(a.id) ? state.labelView.get(a.id) : a.label, box: navigating ? null : a.bbox, swatch: a.fill || '',
    title: priceTitle(areaLabel(a), a, price ? '' : listings(a.value))}));
}
/** The marks with a price in view as boxes (px), the district chips keep off them where they can: from the zoom tags are drawn at. */
function markBoxes() {
  const map = state.map;
  if (!map || state.metric !== 'price' || map.getZoom() < TAG_MIN_ZOOM) return [];
  return shown(detailRows()).filter(r => hasPoint(r) && unitPriceOf(r) != null).slice(0, 80).map(r => { const p = map.project(markerOf(r)); return {left: p.x - 34, right: p.x + 34, top: p.y - 32, bottom: p.y + 10}; });
}
/** The number beside a tag's price: how many listings the median stands on, in the shortest words. */
const tagNote = n => T(`จาก ${num(n)}`, `from ${num(n)}`);
/** A tag in full: the place, its median with the unit and the listings behind it, the range, the listings in all. */
function priceTitle(name, a, first = '') {
  const range = a.priceN > 1 ? rangeText({n: a.priceN, min: a.priceMin, max: a.priceMax}) : '';
  return [name, first, a.priceN ? `${T(DATASET.medianTh, DATASET.medianEn)} ${num(Math.round(a.priceMedian))} ${T(DATASET.perUnitTh, DATASET.perUnitEn)} ${fromListings(a.priceN)}` : '', range, first ? '' : listings(a.count)].filter(Boolean).join(' · ');
}

/**
 * Frames on screen and a visible anchor for each (after every camera move): its own label point when that is
 * on screen, else the grid point over the free part of the map that lies in the frame and is nearest its label
 * point. A neighbour whose centre is off screen still gets a label where it is visible.
 */
function refreshLabelView() {
  const map = state.map, m = state.areaModel;
  if (!map || !m || !state.index) return;
  state.locateArea ||= areaLocator(state.index);
  const el = map.getContainer(), w = el.clientWidth, h = el.clientHeight, zoom = map.getZoom();
  const top = 56, bottom = Math.min(h * 0.45, labelBottomSpace() + 8), left = 16, right = w - 16;
  // A label never sits on the building being looked at (its chip is ~140 × 30 px round its anchor).
  const avoid = buildingScreenBox();
  const onBuilding = q => avoid && q.x > avoid.minX - 70 && q.x < avoid.maxX + 70 && q.y > avoid.minY - 18 && q.y < avoid.maxY + 18;
  const free = q => q.x >= left && q.x <= right && q.y >= top && q.y <= h - bottom && !onBuilding(q);
  const best = new Map();
  if (zoom >= AREA_MIN_ZOOM) {
    const vb = map.getBounds(), W = vb.getWest(), E = vb.getEast(), S = vb.getSouth(), N = vb.getNorth();
    for (const a of m.areas) {
      if (!a.count || !Array.isArray(a.label)) continue;
      const [x, y] = a.label;
      if (x < W || x > E || y < S || y > N) continue;
      if (free(map.project(a.label))) best.set(a.id, {center: a.label, d: 0});
    }
    const cols = 9, rows = 6;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const sx = left + ((i + 0.5) / cols) * (right - left), sy = top + ((j + 0.5) / rows) * (h - bottom - top);
      if (onBuilding({x: sx, y: sy})) continue;
      const ll = map.unproject([sx, sy]).toArray();
      const id = state.locateArea(ll);
      const a = id && best.get(id)?.d !== 0 ? areaById(id) : null;
      if (!a) continue;
      const lp = Array.isArray(a.label) ? map.project(a.label) : {x: sx, y: sy};
      const d = Math.hypot(lp.x - sx, lp.y - sy);
      if (!best.has(id) || d < best.get(id).d) best.set(id, {center: ll, d});
    }
  }
  const bucket = `${zoom >= AREA_MIN_ZOOM ? 1 : 0}${zoom >= 9 ? 1 : 0}`;
  const key = `${bucket}|${[...best].map(([id, b]) => `${id}:${b.center.map(v => v.toFixed(5)).join(',')}`).sort().join('|')}`;
  if (key === refreshLabelView.key) return;
  refreshLabelView.key = key;
  state.labelView = new Map([...best].map(([id, b]) => [id, b.center]));
  state.labels?.update(state.showAreas ? areaLabelItems() : [], {visible: state.showAreas});
  state.provinceLabels?.layout();
  // The district chips moved: the listing names (placed a frame later, reading the chips as blockers) follow.
  state.listingLabels?.layout();
}
/** Screen box of the building being looked at (null when none is known or no building view is open). */
function buildingScreenBox() {
  if (!state.map || !twoPoint()) return null;
  const shape = focusShape();
  return shape.features.length ? screenBounds(state.map, shape.points) : null;
}
function scheduleLabelView() {
  clearTimeout(scheduleLabelView.timer);
  scheduleLabelView.timer = setTimeout(() => { if (state.loaded) { syncMapFocus(); refreshLabelView(); ensureFramesInView(); renderLegend(); if (state.panel.mode === 'overview' && !state.focusIds.length) updateMassing(); } }, 60);
}

/**
 * National scale: the AUTOMATIC focus quiets the map only while one of its districts is on screen. Panned or
 * zoomed to another part of the country, the map fills every loaded frame (the panel keeps the Aha); a
 * user-chosen focus or a selected district never releases.
 */
function mapFocusIds() {
  if (focusMode() !== 'auto' || !state.map || !state.loaded) return state.focusIds;
  const b = state.map.getBounds(), w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth();
  const onScreen = state.focusIds.some(id => { const box = areaById(id)?.bbox; return Array.isArray(box) && !(box[2] < w || box[0] > e || box[3] < s || box[1] > n); });
  return onScreen ? state.focusIds : [];
}
/** After a camera move: re-apply the area layers only when the released/kept focus flips. */
function syncMapFocus() {
  const key = mapFocusIds().join(',');
  if (key !== syncMapFocus.key) updateSpatialLayers();
}

/** A small square (lon/lat ring) around a point: the massing region of a listing. */
function squareAround(lon, lat, metres = 250) {
  const dy = metres / 110574, dx = metres / (111320 * Math.cos((lat * Math.PI) / 180));
  return [[lon - dx, lat - dy], [lon + dx, lat - dy], [lon + dx, lat + dy], [lon - dx, lat + dy], [lon - dx, lat - dy]];
}
/** How far round a listing the buildings are drawn in detail (± m): the one being looked at, and the others on view — a street
 *  camera's ray (60 m) and the whole building it meets lie inside it. */
const REGION_OPEN_M = 300, REGION_M = 150;
/** The most listings the buildings are read round at once (nearest the middle of the map first), and the zoom they are read from. */
const REGION_ROWS = 60, REGION_MIN_ZOOM = 12;
const metresApart = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110574);

/**
 * The listings the focus tier surrounds: the open one and its neighbours, the listings of the district or focus on view, or —
 * on the open map from REGION_MIN_ZOOM — those on screen. Detail stands round the listings only; the rest of the town is the
 * quiet city tier (focus + quiet).
 */
function rowsToSurround() {
  const map = state.map, open = state.panel.mode === 'listing' ? rowById(state.panel.id) : null;
  if (state.panel.mode === 'building') return state.buildingSel?.rows.filter(hasPoint) || [];
  const at = hasPoint(open) ? [open.longitude, open.latitude] : map.getCenter().toArray();
  const distance = r => metresApart(at, [r.longitude, r.latitude]);
  let list = shown(state.rows).filter(r => hasPoint(r) && canLink(r));
  if (open) list = hasPoint(open) ? [open, ...list.filter(r => r !== open && distance(r) < 1500)] : [];
  else if (!state.selectedArea && !state.focusIds.length) {
    if (map.getZoom() < REGION_MIN_ZOOM) return [];
    const b = map.getBounds(), w = b.getWest(), e = b.getEast(), s = b.getSouth(), n = b.getNorth();
    list = list.filter(r => r.longitude >= w && r.longitude <= e && r.latitude >= s && r.latitude <= n);
  }
  return list.sort((a, b) => (b === open) - (a === open) || distance(a) - distance(b)).slice(0, REGION_ROWS);
}

/**
 * Massing focus regions: a square round every listing on view (its street camera and its point), wider round the open one;
 * round the open building; the outline of a selected district whose listings have no point.
 */
function massingRegions(rows) {
  if (state.panel.mode === 'building' && state.buildingSel?.footprint?.bbox) {
    const [w, s, e, n] = state.buildingSel.footprint.bbox, lat = (s + n) / 2;
    const half = Math.max((e - w) * 111320 * Math.cos((lat * Math.PI) / 180), (n - s) * 110574) / 2;
    return [squareAround((w + e) / 2, lat, Math.max(300, half + 150))];
  }
  if (rows.length) {
    return rows.flatMap(r => {
      const m = r.id === state.panel.id ? REGION_OPEN_M : REGION_M, point = [r.longitude, r.latitude];
      return r.cam && metresApart(r.cam, point) > 40 ? [squareAround(...r.cam, m), squareAround(...point, m)] : [squareAround(...(r.cam || point), m)];
    });
  }
  const r = state.panel.mode === 'listing' ? rowById(state.panel.id) : null;
  const records = r?.area ? [areaById(r.area)] : state.selectedArea ? [areaById(state.selectedArea)] : state.focusIds.map(areaById);
  return records.map(a => a?.feature).filter(Boolean).flatMap(outerRings);
}

/**
 * Ask the focus tier for the buildings round the listings on view, from the right source: the unit files of their provinces
 * first (they say where CityMETER Building V4 is read), then the tier once — OpenStreetMap, and CityMETER where it has none.
 */
function updateMassing() {
  if (!state.loaded || !state.massing) return;
  const rows = rowsToSurround(), regions = massingRegions(rows);
  const codes = [...new Set([...rows.map(r => r.province), ...(regions.length && !rows.length ? wantedProvinces() : [])].filter(Boolean))];
  state.buildingUnits?.ensureMany(codes);
  if (state.buildingUnits && !codes.every(c => state.buildingUnits.settled(c))) return;   // asked again when they arrive (init: onLoad)
  const target = twoPoint() ? focusTarget() : null;
  const anchorPoints = target ? [target.anchor] : rows.length ? rows.map(markerOf)
    : (state.selectedArea ? [areaById(state.selectedArea)] : state.focusIds.map(areaById)).filter(Boolean).map(r => r.label).filter(Array.isArray);
  state.massingRows = new Set(rows.map(r => r.id));
  const zones = regions.length ? state.buildingUnits?.zonesFor(regions) || [] : [];
  state.massing.update({regions, hosts: litRings(), anchors: anchorPoints.length ? anchorPoints : [state.map.getCenter().toArray()], zones, venues: searchPoints(rows), enabled: true, city: state.view3d,
    zoom: state.map.getZoom(), latitude: state.map.getCenter().lat})?.then(result => { if (result?.cached) onMassing(null); }).catch(e => console.warn('Massing', e));
}
/**
 * A massing result is on screen: which listings it answers for. A result cut short — more tiles than one focus holds, a phone's
 * lighter budget, a building tile that failed — answers for the open listing alone, or for none; “no building found” is never
 * said from a reading that was not made.
 */
function onMassing(result) {
  if (result) {
    state.massingWhole = result.tiles > 0 && !result.cm?.failed;
    state.massingCut = Boolean(result.truncated || result.near || result.cm?.truncated);
    $('map-status').dataset.massing = `${result.features || 0}`;
  }
  const open = state.panel.mode === 'listing' && state.massingRows.has(state.panel.id) ? [state.panel.id] : [];
  state.readRows = !state.massingWhole ? new Set() : state.massingCut ? new Set(open) : state.massingRows;
  applyJoin();
  renderLegend();
}

function updateSpatialLayers() {
  if (!state.loaded) return;
  state.lit?.update();
  // Terrain mode reads the land at hilly sites — also round a building or listing being looked at: the building
  // camera and the x-ray stand on the drawn ground (js/shell/camera.js).
  state.terrain?.setEnabled(state.view3d && state.budget.terrain);
  const code = $('province').value, u = unit(), price = u.id === 'price';
  const pm = state.provinceLayers?.update({rows: provinceScopeRows(), selectedCode: code, visible: true, metric: state.metric, cohortProvinces: state.cohortProvinces, priceRamp: state.priceRamp}) || null;
  state.provinceModel = pm;
  const focusIds = mapFocusIds();
  syncMapFocus.key = focusIds.join(',');
  syncFillSwitch();
  state.areaLayers?.update({model: state.areaModel, selectedId: state.selectedArea, focusIds, outlineFocus: true, visible: state.showAreas, provinceCode: code});
  const chips = state.showAreas ? areaLabelItems() : [];
  state.labels?.update(chips, {visible: state.showAreas});
  // Province chips after the district chips: they keep clear of them (installAreaLabels `avoid`), so they lay out second. The
  // selected province is named by its districts (its own figure leads the panel); without a district to name, by its chip.
  state.provinceLabels?.update(pm ? pm.provinces.filter(p => (price ? p.value != null : p.value > 0) && !(p.code === code && chips.length))
    .sort((a, b) => (b.code === code) - (a.code === code) || (price ? b.priceN - a.priceN : 0) || b.value - a.value)
    .map(p => ({id: p.code, name: EN() && p.nameEn ? p.nameEn : p.name, value: price ? shortBaht(p.value) : num(p.value), note: price ? tagNote(p.priceN) : '', state: p.state, quiet: Boolean(code) && p.code !== code, selected: p.code === code, center: p.label, box: provinceRecord(p.code)?.bbox, swatch: p.fill || '',
      title: priceTitle(provinceName(p.code), p, price ? '' : listings(p.value))})) : [], {visible: true});
  renderLegend();
  updateMassing();
  applyJoin();
  state.pins?.layout();
}

/** Below district zoom: the เขต/อำเภอ of the selected จังหวัด under a point ('' outside it or without a filter). */
function provinceViewArea(point) {
  const code = $('province').value;
  if (!code || !state.showAreas) return '';
  const id = state.areaLayers?.hitTest(point) || '';
  return id && areaById(id)?.province === code ? id : '';
}
/** The province frame under a point (its code, or ''). Quiet frames (opacity 0) still answer the query. */
function provinceAt(point) {
  const layers = ['province-fill'].filter(id => state.map.getLayer(id));
  const f = layers.length ? state.map.queryRenderedFeatures(point, {layers})[0] : null;
  return f ? String(f.id ?? f.properties?.id) : '';
}

/**
 * The zoom the choropleth switches off at (js/map-layers.js: a hard switch). On the price measure an open district whose
 * listings have points shows them without a fill under them from MARKS_ZOOM: marks and fill share one ramp, and a mark on
 * its own colour is not seen. A whole number: a paint step that reads both the zoom and a feature's state is evaluated at the
 * zoom of the tile, so a switch at 10.5 would in fact wait for zoom 11.
 */
const MARKS_ZOOM = 10;
function syncFillSwitch() {
  const open = Boolean(state.selectedArea) || ['listing', 'building'].includes(state.panel.mode);
  const marks = state.metric === 'price' && open && shown(detailRows()).some(hasPoint);
  const zoom = Math.min(state.terrainActive ? TERRAIN.minZoom : FILL_MAX_ZOOM, marks ? MARKS_ZOOM : FILL_MAX_ZOOM);
  if (zoom !== fillSwitchZoom()) { setFillSwitchZoom(state.map, zoom); state.labels?.layout(); }
}

/** What a building under the pointer would open (null: nothing → the click falls through): its one listing, else the building. */
function buildingTarget(point) {
  const b = state.massing?.hitTest(point);
  if (!b || !state.join) return null;
  const key = state.join.keyOfPiece.get(b.id);
  if (!key) return null;
  const rows = buildingRows(key);
  if (!rows.length) return null;
  return rows.length === 1 ? {kind: 'listing', id: rows[0].id} : {kind: 'building', key};
}

/**
 * One click handler, in priority order: focus pin → the building being looked at (x-ray: frame it again) → a focus
 * building (its one listing or its list; every way in frames the building) → province (country zoom) → district.
 * A click on another เขต/อำเภอ moves there at any zoom from AREA_MIN_ZOOM; a click inside the selected one changes
 * nothing (pan and tilt freely).
 */
/** The places whose buildings are coloured: those that pass the filters, while none is open. The grey buildings leave them out. */
const litPlaces = v => (focusTarget() ? [] : (state.selectedArea ? state.rows : updatePins.context || []).filter(r => r.longitude >= v.west && r.longitude <= v.east && r.latitude >= v.south && r.latitude <= v.north && hasPoint(r)).map(r => ({id: r.id, lon: r.longitude, lat: r.latitude, province: r.province, points: r.site?.points})));
const litRings = () => state.lit?.rings() || [];
function onMapClick(e) {
  const point = e.point;
  const r = state.pins?.hitTest(point);
  if (r) { selectListing(r.id, {fly: false, showPopup: true, fromPin: true}); return; }
  // The building being looked at is drawn over every other building (x-ray): a tap on it frames it again.
  if (state.xray?.hitTest([point.x, point.y]) && frameFocus()) return;
  if (state.lit?.at(point)) return;                       // a coloured building opens its own place
  const hit = buildingTarget(point);
  if (hit?.kind === 'listing') { selectListing(hit.id, {fly: false, showPopup: true, fromPin: true}); return; }
  if (hit?.kind === 'building') { selectBuilding(hit.key); return; }
  if (belowAreaZoom()) {
    // Province view: a เขต/อำเภอ of the selected จังหวัด; anywhere else a province frame that holds listings.
    const area = provinceViewArea(point);
    if (area) { if (area !== state.selectedArea) selectArea(area, {fromMap: true}); return; }
    const code = provinceAt(point);
    if (code && code !== $('province').value && state.cohortProvinces.has(code)) selectProvince(code);
    return;
  }
  if (!state.showAreas) return;
  const id = state.areaLayers?.hitTest(point) || '';
  if (id && id !== state.selectedArea) selectArea(id, {fromMap: true});
}

/** Pointer feedback (one query per frame): pointer over anything clickable, outline on another district. */
function onMapMove(e) {
  onMapMove.point = e.point;
  if (onMapMove.frame) return;
  onMapMove.frame = requestAnimationFrame(() => {
    onMapMove.frame = 0;
    const map = state.map, p = onMapMove.point;
    if (!map || !state.loaded || !p) return;
    const pinRow = state.pins?.hitTest(p) || null;
    // A listing under a fine pointer opens its card (icon chips); leaving it closes the card.
    state.listingLabels?.hover(pinRow);
    let over = Boolean(pinRow) || Boolean(state.xray?.hitTest([p.x, p.y])) || Boolean(buildingTarget(p));
    let area = '';
    if (!over && belowAreaZoom()) {
      const inProvince = provinceViewArea(p);
      if (inProvince) area = inProvince === state.selectedArea ? '' : inProvince;
      else { const code = provinceAt(p); over = Boolean(code) && code !== $('province').value && state.cohortProvinces.has(code); }
    } else if (!over && state.showAreas && map.getZoom() >= AREA_MIN_ZOOM) {
      area = state.areaLayers?.hitTest(p) || '';
      if (area === state.selectedArea) area = '';
    }
    state.areaLayers?.hover(area);
    over = over || Boolean(area);
    map.getCanvas().style.cursor = over ? 'pointer' : '';
  });
}

function installSpatialLayers() {
  const map = state.map;
  state.loaded = true;
  // MapLibre 5.6.2 throws in its tile cover when the pitched building camera zooms out through 13–14 (js/shell/maplibre-guard.js).
  guardRetainedTiles(map, maplibregl.getVersion?.());
  // After a programmatic ease on terrain MapLibre 5.6.2 stops clamping the centre to the ground (js/shell/maplibre-guard.js).
  guardElevationFreeze(map, maplibregl.getVersion?.());
  const palette = basemapPalette(theme());
  state.provinceLayers = state.provincesGeo?.features?.length ? installProvinceLayers(map, state.provincesGeo) : null;
  state.areaLayers = installAreaLayers(map, {areas: state.frames.areas()});
  // While nothing is open, the places of a close view stand in their buildings (js/shell/lit-places.js); the grey ones leave them out.
  try { state.lit = installLitPlaces(map, {places: litPlaces, fetchJSON, scene: LOOK, beforeId: MASSING_BEFORE, onChange: () => updateSpatialLayers(), onSelect: ({id}) => selectListing(id, {fly: false, showPopup: true, fromPin: true})}); }
  catch (e) { state.lit = null; console.warn('Place buildings unavailable', e); }
  state.massing = installMassing(map, {
    beforeId: MASSING_BEFORE,
    // The open building is drawn in the data colour (LDS map.activeLayer), read from the theme.
    colors: {quiet: palette.massingQuiet, focus: palette.massingFocus, ground: palette.ground, venue: cssVar('--map-active-layer') || undefined},
    tileUrl: t => (state.tileTemplate ? state.tileTemplate.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y) : ''),
    // A phone shapes the focus buildings round the camera only (js/shell/maplibre-guard.js#mapBudget).
    budget: state.budget.level === 'full' ? null : state.budget,
    // CityMETER Building V4 where OpenStreetMap has no building (js/shell/building-units.js); credited in the attribution while drawn.
    cmTileUrl, cmAttribution: CM_ATTRIBUTION,
    onResult: onMassing,             // always the latest request's (stale results are dropped)
  });
  // The building being looked at, drawn over every other building and over road names (below place labels and pins).
  try { state.xray = installVenueXray(map, {beforeId: VENUE_XRAY_BEFORE, colors: xrayColors()}); }
  catch (e) { state.xray = null; console.warn('Building x-ray unavailable', e); }
  state.pins = installBranchPins(map, $('map'), {
    reservedBottom: bottomSpace,
    onSelect: r => selectListing(r.id, {fly: false, showPopup: true, fromPin: true}),
    onHover: (r, el) => state.listingLabels?.hover(r, el),
    // Icon + number (icons instead of long text on the map); the sentence stays in the title.
    onLayout: stats => renderMapStatus(stats), amountText,
  });
  // Terrain mode at hilly sites (js/shell/terrain.js): 3D ground + hillshade; the district fill switches off at site scale.
  try {
    state.terrain = installTerrain(map, {beforeId: 'water', colors: terrainColors(), onChange: active => {
      state.terrainActive = active;
      syncFillSwitch();
      renderLegend();
      state.labels?.layout();
      onGroundChange();
    }, onLoaded: onGroundChange, site: () => (twoPoint() ? focusTarget()?.anchor || null : null), pool: state.budget.terrainPool});
    state.terrain.setEnabled(state.view3d && state.budget.terrain);
  } catch (e) { state.terrain = null; console.warn('Terrain unavailable', e); }
  state.listingLabels = installListingLabels(map, $('map'), {
    onSelect: r => selectListing(r.id, {fly: false, showPopup: true, fromPin: true}),
    bounds: () => { const b = state.pins?.bounds?.() || {left: 0, top: 0, right: map.getContainer().clientWidth, bottom: map.getContainer().clientHeight, exclusions: []}; return {...b, bottom: Math.min(b.bottom, map.getContainer().clientHeight - sheetSpace())}; },
    // In the building view a label never sits on the building being looked at (as the district chips).
    avoid: () => { const b = buildingScreenBox(); return b ? [{left: b.minX - 4, right: b.maxX + 4, top: b.minY - 4, bottom: b.maxY + 4}] : []; },
    radius: (r, zoom) => (zoom >= DETAIL_MIN_ZOOM ? Math.max(4, Math.min(20, pinRadius(r, zoom))) : pinRadius(r, zoom)),
    isPhone: mobilePortrait,
    finePointer: () => matchMedia('(hover: hover) and (pointer: fine)').matches,
    amountText, madeText, fill: r => fillOf(r, look()),
    groupName: r => state.data.groups[r.group]?.short || state.data.groups[r.group]?.label || '',
    noteText: r => (r.link ? `${buildingText(r.link, r)} · ${HOUSE_NOT_CONFIRMED()}` : isApproximate(r) ? APPROXIMATE() : isUnverifiedPoint(r) ? UNVERIFIED() : ''),
  });
  updatePins();
  updateSpatialLayers();
  if (!state.initialCameraDone) {
    state.initialCameraDone = true;
    // A map started again after a lost context returns to where the reader was (a building view is framed anew).
    const resume = state.resumeView; state.resumeView = null;
    const r = state.panel.mode === 'listing' ? rowById(state.panel.id) : null;
    // A deep link to a listing with a point opens on its building (a 90 m box until the tiles arrive).
    if (twoPoint()) frameFocus({instant: true});
    else if (resume) state.map.jumpTo(resume);
    else if (r && !hasPoint(r) && (r.area || r.province)) fitRecord(r.area ? areaById(r.area) : provinceRecord(r.province), {maxZoom: 15, instant: true});
    else fitMap({instant: true});
    state.lastPreset = cameraPreset();
  }
  scheduleLabelView();
}

/**
 * The attribution (OpenStreetMap / OpenMapTiles / CityMETER) must stay readable: its live height — expanded on
 * load, compact after the first drag — becomes --attrib-height, which keeps the phone dock above it while it is open.
 * Folded to its (i) button (`is-attrib-compact`, 0.3.5) the phone dock drops to the tray and leaves the button its corner.
 */
function trackAttribution(map) {
  const panel = map.getContainer().closest('.map-panel');
  const el = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  if (!panel || !el) return null;
  const set = () => {
    panel.style.setProperty('--attrib-height', `${Math.ceil(el.getBoundingClientRect().height) + 10}px`);
    panel.classList.toggle('is-attrib-compact', el.classList.contains('maplibregl-compact') && !el.classList.contains('maplibregl-compact-show'));
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
  observer?.observe(el);
  if (typeof MutationObserver === 'function') new MutationObserver(set).observe(el, {attributes: true, attributeFilter: ['class']});
  set();
  return observer;
}

/**
 * Ramp tick labels on the ramp's actual width (the phone dock narrows it): the lowest and the highest value keep their
 * ticks, then the median of a price ramp; any other label that would touch one of them steps aside (js/scales.js already
 * spaces them for the legend's width; this is the safety net for fonts and widths it cannot know).
 */
function spaceTicks(root) {
  for (const ramp of root?.querySelectorAll('.ramp-ticks') || []) {
    const ticks = [...ramp.querySelectorAll('.ramp-tick')];
    ticks.forEach(t => t.classList.remove('is-crowded'));
    if (ticks.length < 3 || !ramp.offsetWidth) continue;
    const touch = (a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.right + 4 > y.left && y.right + 4 > x.left; };
    // The ends first, then the ticks a legend must keep (the median of a price ramp), then the others where they have room.
    const kept = [];
    for (const t of [ticks[0], ticks.at(-1), ...ticks.slice(1, -1).filter(x => x.classList.contains('is-key')), ...ticks.slice(1, -1).filter(x => !x.classList.contains('is-key'))]) {
      if (kept.some(k => touch(k, t))) t.classList.add('is-crowded'); else kept.push(t);
    }
  }
}

/** The legend's height changes with the measure switch and the ramp (--legend-height); its ticks are spaced again on resize. */
function trackLegend() {
  const panel = document.querySelector('.map-panel'), el = $('map-legend');
  if (!panel || !el) return null;
  const set = () => { panel.style.setProperty('--legend-height', `${Math.ceil(el.offsetParent ? el.getBoundingClientRect().height : 0)}px`); spaceTicks(el); };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
  observer?.observe(el);
  set();
  return observer;
}

/**
 * The parts that bound the free box of the building view (js/app.js#visibleBox) can change size after a frame — the
 * legend re-rendered for the new zoom, the trays, the phone sheet: once the camera is still, frame the building again
 * in the box it now has (refitOnNewBox; never re-entered from a fit's own jumps, never after a user camera move).
 */
function watchFreeBox() {
  if (typeof ResizeObserver !== 'function') return null;
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!state.loaded || !state.map) return;
      if (state.map.isMoving()) { state.map.once('moveend', later); return; }
      refitOnNewBox();
    }, 150);
  };
  const observer = new ResizeObserver(later);
  for (const el of [$('map'), $('map-legend'), $('insights'), $('results'), $('map-aha'), $('panel')]) if (el) observer.observe(el);
  return observer;
}

/** Labels for the map's own controls, in the page's language. */
const MAP_LOCALE = {
  'Map.Title': T('แผนที่ประกาศ', 'Map of listings'), 'NavigationControl.ZoomIn': T('ซูมเข้า', 'Zoom in'), 'NavigationControl.ZoomOut': T('ซูมออก', 'Zoom out'),
  'NavigationControl.ResetBearing': T('หมุนกลับทิศเหนือ (ลากเพื่อหมุนหรือเอียง)', 'Reset bearing to north (drag to rotate or tilt)'), 'Popup.Close': T('ปิด', 'Close'),
  'AttributionControl.ToggleAttribution': T('แสดงหรือซ่อนที่มาของแผนที่', 'Show or hide the map’s sources'),
};

function initMap() {
  if (!window.maplibregl) throw new Error('Map library is unavailable');
  try {
    state.mapTheme = theme();
    // What this device's map may hold (a phone: a lighter canvas, fewer cached tiles, focus buildings round the camera).
    state.budget = mapBudget();
    state.map = new maplibregl.Map({container: 'map', pixelRatio: budgetPixelRatio(state.budget), maxTileCacheZoomLevels: state.budget.cacheZoomLevels, center: BANGKOK.center, zoom: BANGKOK.zoom, pitch: 0, maxPitch: 85, attributionControl: {compact: true}, locale: MAP_LOCALE, style: buildMapStyle(state.mapTheme)});
    state.map.addControl(new maplibregl.NavigationControl({showCompass: true, visualizePitch: true}), 'top-right');
    state.attribObserver = trackAttribution(state.map);
    state.legendObserver ||= trackLegend();
    document.fonts?.ready?.then(() => spaceTicks($('map-legend')));
    state.freeBoxObserver ||= watchFreeBox();
    state.labels = installAreaLabels(state.map, $('map'), {className: 'neighborhood-label', hostId: 'area-labels', hostLabel: T('เขต/อำเภอบนแผนที่', 'Districts on the map'), minZoom: PROVINCE_VIEW_MIN_ZOOM, verb: T('กดเพื่อสำรวจพื้นที่', 'press to explore the area'), onSelect: id => selectArea(id, {fromMap: true}), reservedBottom: labelBottomSpace, maxLabels: 40,
      reach: () => (state.selectedArea || state.focusIds.length || ['building', 'listing'].includes(state.panel.mode) ? 54 : mobilePortrait() ? 92 : 114), marks: markBoxes});
    state.provinceLabels = installAreaLabels(state.map, $('map'), {className: 'province-label', hostId: 'province-labels', hostLabel: T('จังหวัดบนแผนที่', 'Provinces on the map'), minZoom: 0, maxZoom: PROVINCE_LABEL_MAX_ZOOM, verb: T('กดเพื่อดูจังหวัด', 'press to open the province'), detailZoomClass: false, onSelect: code => { if (state.cohortProvinces.has(code)) selectProvince(code); }, reservedBottom: labelBottomSpace, maxLabels: 77, avoid: '.neighborhood-label:not([hidden])', reach: () => (mobilePortrait() ? 92 : 114)});
    state.map.on('zoomend', () => { if (state.loaded) renderLegend(); });
    // Coalesced: a camera fit jumps the map many times in one task; labels and frame loading follow the last position.
    state.map.on('moveend', scheduleLabelView);
    state.map.on('mouseout', () => { state.areaLayers?.hover(''); });
    state.map.on('style.load', installSpatialLayers);
    state.map.on('click', onMapClick);
    state.map.on('mousemove', onMapMove);
    // A camera move started by the user (drag, pinch, wheel, keys): a building found later never moves the camera again.
    state.map.on('movestart', e => { if (e.originalEvent) state.userCamera = true; });
    // tiltWhenNear: any new move calls the pending tilt off; a pitch gesture makes the pitch the reader's.
    state.map.on('movestart', () => clearTimeout(state.tiltTimer));
    state.map.on('pitchstart', e => { if (e.originalEvent) state.readerPitch = true; });
    state.map.on('moveend', tiltWhenNear);
    for (const type of ['wheel', 'touchend', 'pointerup', 'dblclick']) state.map.getCanvasContainer().addEventListener(type, () => { state.readerMovedAt = Date.now(); }, {passive: true});
    state.map.on('error', e => { watchBasemap.error(e); console.warn('Map resource', e.error?.message || e); });
    state.map.on('sourcedata', watchBasemap.data);
    // A lost WebGL context leaves an empty map: start a new one in the same place (js/shell/maplibre-guard.js#watchContext).
    state.contextWatch = watchContext(state.map, () => restartMap('context-lost'));
    $('map').dataset.budget = state.budget.level;
    fetch(TILEJSON_URL).then(r => r.json()).then(j => { state.tileTemplate = j.tiles?.[0] || ''; if (state.loaded) updateSpatialLayers(); }).catch(e => { partial('basemap'); console.warn('TileJSON', e); });
  } catch (e) {
    dropMap();
    throw e;
  }
}

/** Take the map down (a failed start, a lost context): observers, labels, layers, then the map itself. */
function dropMap() {
  state.loaded = false; state.initialCameraDone = false;
  for (const cleanup of [() => state.contextWatch?.(), () => state.attribObserver?.disconnect(), () => state.labels?.dispose(), () => state.provinceLabels?.dispose(), disposeSpatial, () => state.map?.remove()]) { try { cleanup(); } catch (err) { console.warn('Map cleanup', err); } }
  state.map = null; state.labels = null; state.provinceLabels = null; state.provinceModel = null; state.contextWatch = null; state.attribObserver = null;
  watchBasemap.reset();
}

/**
 * The basemap's own tiles (roads, water, the buildings of both tiers): when they fail and none has arrived, the page
 * says so (`basemap` in PARTIAL) instead of showing pins on an empty ground; the first tile that arrives takes it back.
 */
const watchBasemap = {
  errors: 0, loaded: false, told: false,
  reset() { this.errors = 0; this.loaded = false; },
  error: e => {
    const w = watchBasemap;
    if (w.loaded || e?.sourceId !== 'openmaptiles') return;
    if (++w.errors >= 3 && !w.told) { w.told = true; partial('basemap'); trouble('basemap-tiles'); }
  },
  data: e => {
    const w = watchBasemap;
    if (w.loaded || e?.sourceId !== 'openmaptiles' || !e.tile || e.tile.state !== 'loaded') return;
    w.loaded = true;
    if (w.told) { w.told = false; window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: 'basemap', resolved: true}})); }
  },
};
/** Tell the launch script the map was in trouble (it keeps the last few for a report and turns the tab lean). */
function trouble(kind, note = '') { window.dispatchEvent(new CustomEvent('citymeter:map-trouble', {detail: {kind, note}})); }

/**
 * A new map in place of one that lost its context (a phone under memory pressure): the launch script marks the tab
 * lean first, so the new map starts with the lighter budget; the camera returns to where it was. Twice at most — a
 * third loss shows the map's own failure card with its button.
 */
function restartMap(reason) {
  if (!state.map) return;
  const view = {center: state.map.getCenter(), zoom: state.map.getZoom(), pitch: state.map.getPitch(), bearing: state.map.getBearing()};
  state.mapRestarts = (state.mapRestarts || 0) + 1;
  trouble(reason, `restart ${state.mapRestarts}`);
  dropMap();
  if (state.mapRestarts > 2) {
    const el = $('map-failure');
    el.hidden = false;
    el.innerHTML = `<p>${esc(T('แผนที่หยุดแสดงผล ข้อมูล ตาราง และกราฟยังใช้งานได้', 'The map stopped drawing. The data, the table and the chart still work.'))}</p><button type="button" class="btn">${esc(T('เปิดแผนที่อีกครั้ง', 'Start the map again'))}</button>`;
    el.querySelector('button').onclick = event => { event.target.disabled = true; state.mapRestarts = 0; startMap(); };
    return;
  }
  state.resumeView = view;
  startMap();
}

async function startMap() {
  const el = $('map-failure');
  try { await loadMapLibrary(); el.hidden = true; initMap(); }
  catch (e) {
    el.hidden = false;
    el.innerHTML = `<p>${esc(T('โหลดแผนที่ไม่สำเร็จ ข้อมูล ตาราง และกราฟยังใช้งานได้', 'The map did not load. The data, the table and the chart still work.'))}</p><p class="hint">${esc(mapTrouble(e))}</p><button type="button" class="btn">${esc(T('ลองโหลดแผนที่ใหม่', 'Load the map again'))}</button>`;
    el.querySelector('button').onclick = event => { event.target.disabled = true; startMap(); };
    console.warn(e);
  }
}

/**
 * The building view is 3D (the family's rule: a record with a point always opens the two-point view of a 3D building
 * mass): a listing or a building chosen on the flat map turns the map 3D, as the 3D button does (the caller updates
 * the layers and frames the building). Returns true when it switched.
 */
function ensure3d() {
  if (state.view3d) return false;
  state.view3d = true;
  $('toggle-3d').setAttribute('aria-pressed', 'true');
  renderLegend();
  return true;
}

/**
 * A phone's plan view turns 3D where the buildings are (a report from a phone: no 3D buildings showed after panning).
 * Under the open sheet an area is framed flat; the reader who then zoomed to building level saw the buildings from
 * straight above with the 3D button on. Once the map has rested 220 ms after the reader's own move (a move of the
 * page's own that follows a newly opened subject does not count), at the zoom where the focus buildings are drawn (the
 * map budget's, 14 without one), a flat camera takes the 3D preset, as the 3D button does; a tilt the reader's next
 * gesture leaves nearly flat is finished after that gesture. Never against the reader: a pitch set by hand
 * (readerPitch) stands until another subject is opened or the 3D button is pressed.
 */
const TILT_ZOOM = 14, FLAT_PITCH = 20;
function tiltWhenNear(e) {
  clearTimeout(state.tiltTimer);
  if (e?.originalEvent) state.readerMovedAt = Date.now();
  // A wheel zoom and a fling end on a move of the map's own, after the reader's hand has left: the reader's last touch
  // of the map (readerMoved) counts for 2.5 s.
  if (state.readerPitch || Date.now() - (state.readerMovedAt || 0) > 2500) return;
  state.tiltTimer = setTimeout(() => {
    const map = state.map;
    if (!map || state.readerPitch || !state.view3d || !mobilePortrait() || twoPoint() || map.isMoving()) return;
    if (map.getZoom() < (state.budget?.focusZoom || TILT_ZOOM)) return;
    // flat, or left nearly flat by a gesture that cut a camera move short; a building's own frame (twoPoint) is not touched
    if (map.getPitch() >= FLAT_PITCH) return;
    applyPreset(map, cameraPreset(), {animate: animate(), duration: 600});
    state.lastPreset = cameraPreset();
  }, 220);
}

function toggle3d() {
  state.view3d = !state.view3d;
  state.readerPitch = false;
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  renderLegend();
  updateSpatialLayers();
  if (state.map) {
    // A building being looked at is framed again (two-point in 3D, the same box flat in 2D).
    if (!frameFocus()) applyPreset(state.map, cameraPreset(), {animate: animate()});
    state.lastPreset = cameraPreset();
  }
  saveURL();
}

/* ---------- mobile sheet ---------- */
/**
 * How tall the phone sheet stands (a report from a phone: the sheet left too little of the map): 'peek' for a listing,
 * a building or an area — the card's head alone, so the map keeps most of the screen — 'half' for the overview (56 %)
 * and 'full' when the reader opens it. styles.css reads #panel[data-sheet]; the building camera frames again in the
 * strip the sheet leaves (watchFreeBox).
 */
const restSheet = () => (state.panel.mode === 'overview' ? 'half' : 'peek');
function setSheet(next) {
  const panel = $('panel'), grip = $('sheet-grip');
  if (!grip || panel.dataset.sheet === next) return;
  const full = next === 'full', label = full ? T('ย่อแผ่นข้อมูล', 'Shrink the data sheet') : T('ขยายแผ่นข้อมูล', 'Expand the data sheet');
  panel.dataset.sheet = next;
  grip.setAttribute('aria-expanded', String(full));
  grip.title = label;
  const sr = grip.querySelector('.sr-only');
  if (sr) sr.textContent = label;
  if (!full) panel.scrollTop = 0;
}
const toggleSheet = () => setSheet($('panel').dataset.sheet === 'full' ? restSheet() : 'full');
/** A swipe on the sheet's bar: up opens the sheet whole, down brings it back to its resting height, down again closes it. */
function installSheetSwipe() {
  const bar = $('sheet-bar'), grip = $('sheet-grip');
  if (!bar || !grip) return;
  let startY = null, pointer = null, swipedAt = 0;
  bar.addEventListener('pointerdown', e => { if (!e.target.closest('#sheet-back, #close-mobile-panel')) { startY = e.clientY; pointer = e.pointerId; } });
  const end = e => {
    if (startY === null || e.pointerId !== pointer) return;
    const dy = e.clientY - startY;
    startY = null;
    if (Math.abs(dy) < 28) return; // a tap: the grip's own click
    swipedAt = Date.now();
    if (dy < 0) setSheet('full');
    else if ($('panel').dataset.sheet === 'full') setSheet(restSheet());
    else closeMobilePanel();
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', () => { startY = null; });
  // The click a browser sends after a swipe that ended on the grip is not a second command.
  grip.addEventListener('click', () => { if (Date.now() - swipedAt > 350) toggleSheet(); });
}
/**
 * Open the phone sheet. A building being looked at is framed again in the strip above it (`frame: false` when the
 * caller frames right after, so the camera moves once).
 */
function openMobilePanel({frame = true} = {}) {
  if (!mobilePortrait()) return;
  const wasOpen = $('panel').classList.contains('is-open');
  $('panel').classList.add('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'true');
  $('map-aha').hidden = true;
  if (frame && !wasOpen && state.loaded && twoPoint()) frameFocus();
  if (!wasOpen) setTimeout(layoutLabels, 240);      // once the sheet stands (styles.css: .2 s)
}
function closeMobilePanel() {
  const wasOpen = $('panel').classList.contains('is-open');
  $('panel').classList.remove('is-open');
  $('mobile-panel').setAttribute('aria-expanded', 'false');
  if (mobilePortrait()) {
    $('mobile-panel').focus({preventScroll: true});
    if (state.panel.mode === 'overview') renderPanel();
    else if (wasOpen && state.loaded && state.panel.mode === 'area') { const a = areaById(state.panel.id); if (a && !fitListings(shown(state.baseRows))) fitRecord(a); }
    // The building fills the larger map again.
    else if (wasOpen && state.loaded && twoPoint()) frameFocus();
    updateSpatialLayers();
    setTimeout(layoutLabels, 240);
  }
}

/* ---------- data loading ---------- */
function validFeatureCollection(value) {
  if (value?.type !== 'FeatureCollection' || !Array.isArray(value.features)) return false;
  const position = p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const ring = r => Array.isArray(r) && r.length >= 4 && r.every(position);
  const polygon = p => Array.isArray(p) && p.length > 0 && p.every(ring);
  return value.features.every(f => {
    const g = f?.geometry, id = f?.id ?? f?.properties?.id;
    return f?.type === 'Feature' && (typeof id === 'string' || typeof id === 'number') && (g?.type === 'Polygon' ? polygon(g.coordinates) : g?.type === 'MultiPolygon' && g.coordinates.every(polygon));
  });
}

async function fetchJSON(resource, {timeout = 20000} = {}) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeout);
  try {
    const r = await fetch(resource, {signal: controller.signal, cache: 'no-cache'});
    if (!r.ok) { const e = new Error(T('โหลดข้อมูลไม่สำเร็จ', 'The data did not load')); e.status = r.status; throw e; }
    return await r.json();
  } catch (e) { e.resource = resource; e.phase = 'data'; throw e; }
  finally { clearTimeout(timer); }
}

/** Replace a select's options after its first (empty) one. */
function setOptions(id, items) {
  const s = $(id), keep = s.value;
  while (s.options.length > 1) s.remove(1);
  for (const [value, label] of items) { const o = document.createElement('option'); o.value = value; o.textContent = label; s.append(o); }
  s.value = [...s.options].some(o => o.value === keep) ? keep : '';
}

/** The words of the status filter: the sheet's own status (passes its count rule · waits) and each reason. */
function cohortLabels() {
  const out = {listed: T('ตรวจแล้ว', 'Checked'), review: T('รอตรวจ ทั้งหมด', 'Waiting for a check, all')};
  for (const x of state.data.reviewReasons) out[`review:${x.id}`] = x.label;
  return out;
}

/** Option labels carry their row counts: the status, floors and province options count the cohort on view. */
function refreshOptionCounts() {
  const all = state.data.rows, rows = state.cohortRows;
  const groups = new Map(), provinces = new Map(), sizes = new Map(), reasons = new Map(), held = new Set();
  let every = 0, listed = 0, review = 0;
  for (const r of all) {
    if (r.province) held.add(r.province);
    // A duplicate is counted under its own reason only: it is in no other total.
    if (r.dupOf) { reasons.set('duplicate', (reasons.get('duplicate') || 0) + 1); continue; }
    every++;
    if (r.cohort === 'listed') listed++; else { review++; reasons.set(r.review, (reasons.get(r.review) || 0) + 1); }
  }
  for (const r of rows) {
    groups.set(r.groupId, (groups.get(r.groupId) || 0) + 1);
    if (r.province) provinces.set(r.province, (provinces.get(r.province) || 0) + 1);
    if (r.size) sizes.set(r.size, (sizes.get(r.size) || 0) + 1);
  }
  const labels = cohortLabels();
  $('cohort').options[0].textContent = T(`ทุกประกาศ (${num(every)})`, `Every listing (${num(every)})`);
  setOptions('cohort', COHORTS.filter(v => v === 'listed' || v === 'review' || reasons.get(v.slice(7)))
    .map(v => [v, `${labels[v]} (${num(v === 'listed' ? listed : v === 'review' ? review : reasons.get(v.slice(7)))})`]));
  setOptions('group', state.data.groups.map(g => [g.id, `${g.label} (${num(groups.get(g.id) || 0)})`]));
  setOptions('size', SIZE_BANDS.map(b => [b.id, `${T(b.th, b.en)} (${num(sizes.get(b.id) || 0)})`]));
  // The floors filter shows only when the data carries floors that may be published.
  $('size-field').hidden = !state.data.hasFloors;
  // Every province that holds a row of the dataset, with the rows of the cohort on view.
  setOptions('province', [...provinceList()].filter(p => held.has(p.code)).sort((a, b) => COLLATOR.compare(a.th, b.th)).map(p => [p.code, `${provinceName(p.code)} (${num(provinces.get(p.code) || 0)})`]));
  renderShapeKey();
}

/**
 * The key of the marks' shapes: a shape is the date of the evidence. On the price measure a mark's colour is its price per
 * unit, so the key shows the shapes in one neutral fill; on the count measure each has the colour of its status.
 */
function renderShapeKey() {
  const price = state.metric === 'price', cue = g => cueMarkup(g.series, price ? {fill: 'var(--text-muted)'} : {});
  $('category-items').innerHTML = state.data.groups.map(g => `<span>${cue(g)}${esc(g.label)}</span>`).join('') + (price ? `<span>${cueMarkup(state.data.groups[0].series, {fill: 'var(--data-no-data)'})}${esc(noUnitPrice())}</span>` : '');
  // The closed key shows the shapes themselves (symbols before words).
  $('category-cues').innerHTML = state.data.groups.map(cue).join('');
}

function restoreFromURL() {
  const p = nav.read();
  // The cohort first: the options of the other filters count the cohort on view.
  if (p.has('cohort') && [...$('cohort').options].some(o => o.value === p.get('cohort'))) $('cohort').value = p.get('cohort');
  syncCohort($('cohort').value);
  for (const f of FIELDS) if (f !== 'cohort' && p.has(f)) { const v = f === 'province' ? provinceCodeFrom(p.get(f)) : p.get(f); if (f === 'search' || [...($(f).options || [])].some(o => o.value === v)) $(f).value = v; }
  if (['areas', 'mix', 'sources'].includes(p.get('view'))) state.view = p.get('view');
  // `m=price` of an older link is the default today; `m=count` is written for the other measure.
  state.metric = p.get('metric') === 'count' || !state.data.hasPrices ? 'count' : 'price';
  if (p.get('area') && areaById(p.get('area'))) state.selectedArea = p.get('area');
  const areas = p.get('areas') || '';
  // `focus=all` of an older link is the default view today.
  if (areas === 'all' || areas === 'top') { state.autoFocus = areas === 'top'; state.focusAreaIds = []; }
  else state.focusAreaIds = [...new Set(areas.split(','))].filter(id => areaById(id)).slice(0, 3);
  state.view3d = p.get('view3d') !== '0';
  if (state.selectedArea) state.panel = {mode: 'area', id: state.selectedArea};
  const listing = p.get('listing') && rowById(p.get('listing'));
  if (listing) {
    // A link to a listing the address's status filter leaves out opens the default view, which shows every listing.
    if ($('cohort').value && !filterRows([listing.dupOf ? rowById(listing.dupOf) || listing : listing], {cohort: $('cohort').value}).length) { $('cohort').value = ''; syncCohort(''); }
    state.panel = {mode: 'listing', id: listing.id};
  }
}

/** Browser back / forward (citymeter-shell): show the level the restored address names. */
function restoreFromHistory() {
  for (const f of FIELDS) $(f).value = '';
  Object.assign(state, {view: 'areas', metric: DEFAULT_METRIC, selectedArea: '', focusAreaIds: [], autoFocus: false, panel: overviewPanel(), history: [], buildingSel: null});
  restoreFromURL();
  $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
  update({fit: true});
}

function wireEvents() {
  let timer;
  for (const f of FIELDS) $(f).addEventListener(f === 'search' ? 'input' : 'change', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.focusAreaIds = [];
      state.history = [];
      if (f === 'province') state.selectedArea = '';
      state.panel = state.selectedArea ? {mode: 'area', id: state.selectedArea} : overviewPanel();
      update({fit: true});
    }, f === 'search' ? 450 : 0);
  });
  $('filters').addEventListener('reset', () => setTimeout(resetToOverview, 0));
  // Measure switch (radio group): click, or arrow keys between the two options.
  const metrics = [...document.querySelectorAll('[data-metric]')];
  metrics.forEach((b, i) => {
    b.onclick = () => setMetric(b.dataset.metric);
    b.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const next = metrics[(i + 1) % metrics.length];
      next.focus(); setMetric(next.dataset.metric);
    });
  });
  $('panel-view').addEventListener('click', onPanelAction);
  // The range chips of the area's context (js/shell/trend.js): a press redraws the panel with that window.
  $('panel-view').addEventListener('click', event => {
    const chip = event.target.closest('.trend-section [data-trend-chip]');
    if (!chip) return;
    state.trend.chip = chip.dataset.trendChip;
    renderPanel();
    document.querySelector(`.trend-section [data-trend-chip="${CSS.escape(state.trend.chip)}"]`)?.focus({preventScroll: true});
  });
  $('filter-chips').addEventListener('click', onPanelAction);
  $('map-aha').addEventListener('click', onPanelAction);
  $('crumbs').addEventListener('click', onPanelAction);

  const tabs = [...document.querySelectorAll('[data-view]')];
  tabs.forEach((b, i) => {
    b.onclick = () => { state.view = b.dataset.view; drawChart(); saveURL(); };
    b.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus(); tabs[j].click();
    });
  });

  $('fit-map').onclick = () => { if (state.map) fitMap(); };
  // ทั้งประเทศ = the first view: the provinces that hold listings, no province filter, no focus.
  $('country-map').onclick = () => {
    $('province').value = '';
    state.autoFocus = false; state.focusAreaIds = []; state.selectedArea = '';
    state.panel = overviewPanel(); state.history = [];
    update({fit: true});
    announce(T('ทั้งประเทศ · ทุกพื้นที่', 'Whole country · every area'));
  };
  $('toggle-3d').onclick = toggle3d;
  $('toggle-neighborhoods').onclick = () => { state.showAreas = !state.showAreas; $('toggle-neighborhoods').setAttribute('aria-pressed', String(state.showAreas)); updateSpatialLayers(); };
  $('mobile-panel').onclick = () => { $('panel').classList.contains('is-open') ? closeMobilePanel() : openMobilePanel(); };
  $('close-mobile-panel').onclick = closeMobilePanel;
  $('sheet-back').onclick = goBack;
  installSheetSwipe();
  document.querySelector('.skip').onclick = () => { openMobilePanel(); $('dataset-title').focus(); };
  $('toggle-insights').onclick = () => openInsights($('insight-content').hidden);
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncBottomPanel).observe($('insights')); else window.addEventListener('resize', syncBottomPanel);
  $('open-table').onclick = () => { $('results').hidden = false; if (renderTable.stale) renderTable(); closeMobilePanel(); $('toggle-table').focus(); };
  $('toggle-table').onclick = () => { $('results').hidden = true; $('open-table').focus(); };
  $('prev-page').onclick = () => { state.page--; renderTable(); };
  $('next-page').onclick = () => { state.page++; renderTable(); };
  $('theme').onchange = applyTheme;
  const colorMedia = matchMedia('(prefers-color-scheme: dark)');
  const onColorChange = () => { if ($('theme').value === 'auto') applyTheme(); };
  if (colorMedia.addEventListener) colorMedia.addEventListener('change', onColorChange); else colorMedia.addListener(onColorChange);
  matchMedia('(max-width: 760px) and (orientation: portrait)').addEventListener?.('change', () => { if (!mobilePortrait()) $('panel').classList.remove('is-open'); renderPanel(); });
}

/**
 * A part of the data that did not load is said on the page (citymeter-shell, js/shell/launch.js
 * `citymeter:partial`): what is missing and what that does to the result on screen, with a reload that keeps the
 * address. The words live here, by file: [Thai name, Thai effect, English name, English effect].
 */
const PARTIAL = {
  'data/provinces.geojson': ['กรอบจังหวัด', 'แผนที่ไม่แสดงขอบจังหวัด', 'Province outlines', 'The map shows no province outlines'],
  'frames': ['เส้นขอบเขต/อำเภอ', 'บางจังหวัดไม่แสดงเส้นขอบเขต/อำเภอบนแผนที่', 'District outlines', 'Some provinces show no district outlines on the map'],
  'trend': ['กราฟบริบทของพื้นที่', 'ไม่แสดงกราฟบริบทของพื้นที่ ตัวเลขประกาศและแผนที่ยังใช้ได้', 'Area context chart', 'The area context chart is not shown; the listing figures and the map still work'],
  'units': ['ข้อมูลอาคาร CityMETER', 'บางพื้นที่แสดงเฉพาะอาคารจาก OpenStreetMap บางประกาศจึงอาจยังไม่ผูกกับอาคาร', 'CityMETER building data', 'Some areas show OpenStreetMap buildings only, so some listings may not be tied to a building'],
  'basemap': ['แผนที่ฐาน', 'ถนน แหล่งน้ำ และอาคารพื้นหลังอาจไม่แสดง ข้อมูลในแผงและตารางยังใช้ได้', 'Basemap', 'Roads, water and background buildings may be missing; the panel and the table still work'],
};
function partial(key) {
  const words = PARTIAL[key];
  if (!words || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('citymeter:partial', {detail: {id: key, label: words[0], effect: words[1], labelEn: words[2], effectEn: words[3]}}));
}

async function init() {
  try {
    const [rowsJSON, indexJSON, provincesJSON] = await Promise.all([
      fetchJSON('data/listings.json', {timeout: 30000}),
      fetchJSON('data/area-index.json', {timeout: 30000}),
      fetchJSON('data/provinces.geojson', {timeout: 30000}).catch(e => { partial('data/provinces.geojson'); console.warn('Province frames unavailable', e); return null; }),
    ]);
    if (!Array.isArray(indexJSON?.provinces) || !indexJSON.provinces.length || !Array.isArray(indexJSON?.areas?.id)) {
      const e = new Error('Invalid area index'); e.resource = 'data/area-index.json'; e.phase = 'data-schema'; throw e;
    }
    setProvinces(indexJSON.provinces);
    state.index = buildAreaIndex(indexJSON);
    state.provincesGeo = validFeatureCollection(provincesJSON) ? provincesJSON : {type: 'FeatureCollection', features: []};
    try { state.data = decodeDataset(rowsJSON, state.index); }
    catch (e) { e.resource = 'data/listings.json'; e.phase = 'data-schema'; throw e; }
    registerDataNames({index: state.index, raw: rowsJSON});
    if (state.data.dropped) console.warn('Rows outside the area index', state.data.dropped);
    state.rowById = new Map(state.data.rows.map(r => [r.id, r]));
    // One price ramp for every view, from every listing the page counts, whatever is filtered later.
    state.priceRamp = buildFixedRamp(state.data.rows.filter(r => !r.dupOf).map(unitPriceOf), {unit: unitWords('price').one, format: v => num(Math.round(v)), short: shortBaht});
    fillHelpRights();
    // Outlines exist for the provinces that hold a row of the dataset (data/listings.json meta.frames).
    state.frames = createFrameStore({index: state.index, fetchJSON, version: RELEASE, onLoad: onFramesLoaded, available: Array.isArray(state.data.meta.frames) ? state.data.meta.frames : null,
      onError: (code, e) => { partial('frames'); console.warn('Province outlines unavailable', code, e); $('map-status').dataset.framesError = code; }});

    state.buildingUnits = createBuildingUnitStore({base: UNITS_FROM, fetchJSON, onLoad: () => { if (state.loaded) updateMassing(); },
      onError: (code, e) => { if (e?.status !== 404) partial('units'); console.warn('Building units unavailable', code, e); if (state.loaded) updateMassing(); }});

    syncCohort('');
    restoreFromURL();
    $('toggle-3d').setAttribute('aria-pressed', String(state.view3d));
    try { $('theme').value = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    applyTheme();
    wireEvents();
    // A name typed opens what it names (js/shell/finder.js; the names of this page: js/find.js).
    state.finder = installFinder({register: FIND, context: () => ({data: state.data, index: state.index}), rows: text => filterRows(state.data.rows, {...values(), search: text}).length, unit: 'ประกาศ'});
    update();
    if (state.panel.mode !== 'overview') openMobilePanel();
    window.dispatchEvent(new CustomEvent('citymeter:ready'));
    startMap();
  } catch (e) {
    window.dispatchEvent(new CustomEvent('citymeter:load-error', {detail: {message: T('โหลดข้อมูลประกาศไม่สำเร็จ กรุณาลองอีกครั้ง', 'The listing data did not load. Please try again.'), resource: e.resource, status: e.status, phase: e.phase || 'startup', diagnostic: e.message}}));
    console.error(e);
  }
}

// Developer hook for live tuning in a browser console (not an API; may change without notice).
window.__citymeter = {state, get map() { return state.map; }, update, fitMap, updateSpatialLayers, applyPreset: (name, opts) => state.map && applyPreset(state.map, name, opts), fitPitched: (b, opts) => state.map && fitPitched(state.map, b, opts), cameraPadding, visibleBox, focusTarget: () => focusTarget(), focusShape: () => focusShape(), frameFocus, selectListing, selectArea, selectBuilding, buildingRows, setMetric, buildMapStyle};

init();
