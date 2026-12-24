/**
 * Dataset vocabulary, decoding, shared filter and summary helpers.
 *
 * Rows are the listings of “CityMETER Shophouse for Sale Thailand — Research Master 2026-12-19” (data/listings.json, built by scripts/build-data.py). One row = one
 * listing of the sheet's 01_LISTINGS: an advertisement seen on a listing site, or a sign seen on a building in street
 * imagery, on the day the research team checked it. A count of rows is a count of listings (“ประกาศ”), never of
 * buildings, units, vacancies or transactions. Nothing here merges, moves or mutates a row.
 *
 * What a view shows (DATA_METHOD.md §2, at the owner's request): EVERY listing of the file — the default of every view.
 * Each row carries its status as the sheet states it: `listed` — it passes the sheet's count rule (the sheet marks it
 * verified) — or `review` — it waits for a check, with the reason the build read from the sheet's own columns
 * (older · street_sign · needs_check). The reader filters by that status; the two are never mixed up in a label.
 * A `duplicate` (row.dupOf) is a second listing of a building another row of the file already stands for: it is shown
 * under that row in every list and on the map, and it is in no total (a building would be counted twice).
 *
 * Publication tiers (the master's rights gate, DATA_METHOD.md §3): a row carries what its tier allows and nothing else —
 * `facts` (type, floors, sizes, road, asking amount, dates, recorded point, link) or `pointer` (where it is counted, its
 * status, the day it was checked, the site and the link). A row of a source that does not allow outside use is not in
 * the file at all (meta.counts.withheld says how many). The code reads what a row carries; it never fills a gap.
 *
 * Two measures (a contract, DATA_METHOD.md §4):
 *   count (default) — listings (“ประกาศ”, LDS `count`).
 *   price           — the median of the asking amounts the rows carry (the rent a rental listing asks per month, or the
 *                     price a sale listing asks; LDS `price`). An area needs at least PRICE_MIN_N such amounts to carry
 *                     a median; with fewer it reads how many it has (EVID-05 no_data) and each listing keeps its own.
 *                     An asking amount is what the listing asked on the day it was checked: never a contract, a
 *                     transaction or a valuation.
 *
 * Area = the อำเภอ/เขต (DISTRICT) of CityMETER production the build matched from the sheet's own district name
 * (row.admin: name · province). A point is what the sheet records for the listing (row.pointKind): `pin` — the
 * listing's own pin, from the listing's map or the research team's check — or `unverified` — a point at road level or
 * the camera position of the street image that shows a sign, drawn hollow and labelled “position not verified”. Only a
 * pin is ever joined to a building; a point at area level is never in the file.
 */
import {seriesOf} from './cues.js';
import {DATASET} from './dataset.js';
import {T, num, dec, EN, plural} from './words.js';

/** Measures: `count` (default) and `price`. Thai and English of every word a view needs. */
export const METRICS = Object.freeze({
  count: Object.freeze({id: 'count', one: 'ประกาศ', oneEn: 'listings', label: DATASET.nounTh, labelEn: DATASET.nounEnPlural, subject: DATASET.nounTh, subjectEn: DATASET.nounEnPlural}),
  price: Object.freeze({id: 'price', one: DATASET.priceUnitTh, oneEn: DATASET.priceUnitEn, label: DATASET.priceTh, labelEn: DATASET.priceEn, subject: DATASET.priceTh, subjectEn: DATASET.priceEn, median: true}),
});
export const metricOf = id => METRICS[id] || METRICS.count;
/** Unit words for a measure in the page's language ('' = listings). */
export function unitWords(metric = '') {
  const m = metricOf(metric);
  return {id: m.id, mode: m.id, one: T(m.one, m.oneEn), label: T(m.label, m.labelEn), subject: T(m.subject, m.subjectEn), median: Boolean(m.median)};
}
/** An area carries a median asking amount only with at least this many (scripts/dataset.json priceMinN). */
export const PRICE_MIN_N = 5;

/** Floor bands of a shophouse (the listing's own floors; 3.5 = three floors and a mezzanine); unknown floors are in none. */
export const SIZE_BANDS = Object.freeze([
  Object.freeze({id: 'f1', th: '1 ชั้น', en: '1 floor', short: '1', min: 0.5, max: 1.4}),
  Object.freeze({id: 'f2', th: '2–2.5 ชั้น', en: '2–2.5 floors', short: '2', min: 1.5, max: 2.9}),
  Object.freeze({id: 'f3', th: '3–3.5 ชั้น', en: '3–3.5 floors', short: '3', min: 3, max: 3.9}),
  Object.freeze({id: 'f4', th: '4 ชั้นขึ้นไป', en: '4 floors or more', short: '4+', min: 4, max: Infinity}),
]);
export const sizeOf = floors => (Number.isFinite(floors) && floors > 0 ? SIZE_BANDS.find(b => floors >= b.min && floors <= b.max)?.id || '' : '');

/** Why a row waits for a check, in the order the build tests them (`duplicate` first: such a row is in no total). */
export const REVIEW_REASONS = Object.freeze(['duplicate', 'older', 'street_sign', 'needs_check']);
/** The values of the status filter: '' = every listing (the default), then the sheet's own status and each reason. */
export const COHORTS = Object.freeze(['listed', 'review', 'review:needs_check', 'review:street_sign', 'review:older', 'review:duplicate']);

/**
 * Symbol size on the map: one size for every listing (a listing can be one unit or a row of them, so none is drawn
 * larger than another); radius = k(zoom), never below PIN_MIN_RADIUS. PIN_SCALE gives k by zoom; the legend and the
 * HTML pins use the same numbers.
 */
export const PIN_SCALE = Object.freeze([[6, 0.9], [8, 1.3], [10, 2.0], [12, 3.2], [14, 4.8], [16, 5.8], [18, 6.4]]);
export const PIN_MIN_RADIUS = 1.6;
export function pinK(zoom) {
  const s = PIN_SCALE;
  if (!(zoom > s[0][0])) return s[0][1];
  for (let i = 1; i < s.length; i++) if (zoom <= s[i][0]) return s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (zoom - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
  return s.at(-1)[1];
}
/** Symbol radius in px at a zoom (the same for every listing). */
export const pinRadius = (_row, zoom) => Math.max(PIN_MIN_RADIUS, pinK(zoom) * 1.4);
/** The same size as a MapLibre expression: min(cap, `factor` × radius) + `add` px (zoom stays the top-level input). */
export function pinSizeExpression(factor = 1, add = 0, cap = 1e6) {
  const at = k => ['+', add, ['min', cap, ['*', factor, ['max', PIN_MIN_RADIUS, k * 1.4]]]];
  return ['interpolate', ['linear'], ['zoom'], ...PIN_SCALE.flatMap(([z, k]) => [z, at(k)])];
}
/** Size class kept for HTML pins and lists (one class: listings are drawn alike). */
export const pinSizeOf = () => 1;

/** Median of finite numbers (null for none). */
export function median(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
/** The amount a row adds to the price measure: the asking amount it carries, with the day it was checked; else null. */
export const measuredPrice = r => (Number.isFinite(r?.ask) && r.ask > 0 && r.checked ? r.ask : null);
/** Asking amounts of rows: n, median, range (the price measure of a selection). */
export function priceStats(rows) {
  const values = [];
  for (const r of rows || []) { const v = measuredPrice(r); if (v != null) values.push(v); }
  return {n: values.length, median: median(values), min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null};
}

/**
 * Importance of a row for labels: the mean of its percentile among all rows by floors and by asking amount. A row
 * without one uses the other; with neither, 0. Ranking only — never shown as a figure.
 */
export function importanceScores(rows) {
  const pct = values => {
    const sorted = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
    const n = sorted.length;
    return v => {
      if (!Number.isFinite(v) || !n) return null;
      let lo = 0, hi = n;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] <= v) lo = mid + 1; else hi = mid; }
      return lo / n;  // share of rows at or below v
    };
  };
  const floorsPct = pct(rows.map(r => r.floors)), pricePct = pct(rows.map(r => r.ask));
  return rows.map(r => {
    const parts = [floorsPct(r.floors), pricePct(r.ask)].filter(v => v !== null);
    return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
  });
}

/** The value a row adds to the count measure (1 listing); for price, its asking amount or null. */
export const rowValue = (r, metric = 'count') => (metric === 'price' ? measuredPrice(r) : 1);
/** The value of an aggregate ({count, priceN, priceMedian}) under a measure: listings, or the median (null below PRICE_MIN_N). */
export const valueOf = (a, metric = 'count') => (metric === 'price' ? (a?.priceN >= PRICE_MIN_N ? a.priceMedian : null) : a?.count || 0);

/** Every province of the area index, keyed by the production route code (/v3/citymeter/{code}). */
let PROVINCE_LIST = [];
export function setProvinces(list) { PROVINCE_LIST = Object.freeze((list || []).map(p => Object.freeze({code: p.id, dopa: p.code, th: p.name, en: p.nameEn}))); }
export const provinces = () => PROVINCE_LIST;
export const provinceByCode = code => PROVINCE_LIST.find(p => p.code === String(code || '').toUpperCase()) || null;
/** Accept a production code (BKK), a DOPA code (10) or an English/Thai name; returns the production code or ''. */
export const provinceCodeFrom = value => {
  const v = String(value || '').trim();
  const p = PROVINCE_LIST.find(x => x.code === v.toUpperCase() || x.dopa === v || x.en.toLowerCase() === v.toLowerCase() || x.th === v);
  return p ? p.code : '';
};
/** A province's name in the page's language (the data's own English; Thai when it has none). */
export const provinceName = code => { const p = provinceByCode(code); return p ? T(p.th, p.en || p.th) : code || ''; };

/** A usable coordinate inside Thailand's bounding box (never invented): any point the file carries for the row. */
export const hasPoint = r => Number.isFinite(r?.latitude) && Number.isFinite(r?.longitude) &&
  r.latitude >= 5 && r.latitude <= 21 && r.longitude >= 97 && r.longitude <= 106;
/** The listing's own pin: the only point a building is ever looked up for. */
export const hasPin = r => hasPoint(r) && r.pointKind === 'pin';
/** A recorded point that is not the listing's pin (road level, or the camera position of a street image). */
export const isUnverifiedPoint = r => hasPoint(r) && r.pointKind !== 'pin';
/** A second listing of a building another row stands for: visible under that row, in no total. */
export const isDuplicate = r => Boolean(r?.dupOf);
/** A row that carries the facts of its listing. */
export const hasFacts = r => r?.tier === 'facts';

const lower = v => String(v || '').toLocaleLowerCase('th-TH');
const pos = v => (Number.isFinite(v) && v > 0 ? v : null);

/** A road as the page writes it: "ถ.สรรพสิทธิ์", a highway by its number ("ทล.215"). The name stays as the sheet writes it. */
export const roadLabel = road => (!road ? '' : /^\d+$/.test(road) ? `ทล.${road}` : /^ทล\./.test(road) ? road : `ถ.${road}`);
/** Floors as text: "3 ชั้น", "3.5 ชั้น" / "3 floors". */
export const floorsText = floors => (floors ? T(`${dec(floors)} ชั้น`, `${dec(floors)} ${plural(floors, 'floor', 'floors')}`) : '');
export const unitsText = units => (units ? T(`${num(units)} คูหา`, `${num(units)} ${plural(units, 'unit', 'units')}`) : '');

/**
 * The words a row is listed under. A facts row is described by what the sheet records (type, floors, units, road); a
 * pointer row by where the listing was seen; a withheld row says only that. Never a title or a line of a listing page.
 */
export function rowName(r, kinds = {}) {
  if (r.tier === 'withheld') return T(`${DATASET.nounTh} · ไม่เผยแพร่รายละเอียด`, `${cap(DATASET.nounEn)} · details not published`);
  if (r.tier === 'facts') {
    const kind = kinds[r.kind] ? T(kinds[r.kind].th, kinds[r.kind].en) : T('อาคารพาณิชย์', 'Shophouse');
    const size = EN() ? [floorsText(r.floors), unitsText(r.units)].filter(Boolean).join(', ') : [floorsText(r.floors), unitsText(r.units)].filter(Boolean).join(' ');
    const head = size ? (EN() ? `${kind}, ${size}` : `${kind} ${size}`) : kind;
    return r.road ? `${head} · ${roadLabel(r.road)}` : head;
  }
  if (r.siteKind === 'street') return T(`${DATASET.signTh}หน้าอาคาร`, `${cap(DATASET.signEn)} on a building`);
  if (r.siteKind === 'portal' && r.site) return T(`${DATASET.nounTh}บน ${r.site}`, `${cap(DATASET.nounEn)} on ${r.site}`);
  return T(`${DATASET.nounTh}บนเว็บของผู้ประกาศ`, `${cap(DATASET.nounEn)} on the advertiser’s own site`);
}
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const capital = cap;

/**
 * Decode data/listings.json into row objects plus dictionaries.
 * `index` is the area index (js/areas.js#buildAreaIndex): every district code must exist there.
 */
export function decodeDataset(json, index) {
  if (!Array.isArray(json?.rows) || !json.meta) throw new Error('Invalid listing dataset');
  const groups = (json.groups || []).map((g, i) => ({...g, index: i, series: seriesOf(g.id), label: T(g.th, g.en), short: T(g.short || g.th, g.shortEn || g.en)}));
  const groupById = new Map(groups.map(g => [g.id, g]));
  const kinds = json.kinds || {}, sources = json.sources || [], portals = sources.filter(s => s.kind === 'portal');
  const measure = json.meta.measure === 'price' ? 'price' : 'rent';
  const rows = [];
  let dropped = 0;
  json.rows.forEach((x, i) => {
    const area = x.district || '', province = x.province || '';
    if (area && !index?.byId.has(area)) { dropped++; return; }
    const group = groupById.get(x.status) || groups.at(-1);
    const facts = x.tier === 'facts';
    const floors = facts ? pos(x.floors) : null;
    const row = {
      id: x.id, index: i, cohort: x.cohort === 'listed' ? 'listed' : 'review', review: x.review || '', tier: x.tier, right: x.right || '',
      group: group.index, groupId: group.id, series: group.series,
      status: x.status, via: x.via || '', offer: x.offer || '', checked: x.checked || '',
      siteKind: x.siteKind || '', site: Number.isInteger(x.site) ? portals[x.site]?.name || '' : '', url: safeURL(x.url || ''),
      sv: x.sv || '', dup: Boolean(x.dup), dupOf: x.dupOf || '',
      kind: facts ? x.kind || '' : '', floors, size: sizeOf(floors), units: facts ? pos(x.units) : null,
      frontage: facts ? pos(x.frontage) : null, depth: facts ? pos(x.depth) : null, ground: facts ? pos(x.ground) : null,
      space: facts ? pos(x.space) : null, land: facts ? pos(x.land) : null,
      road: facts ? x.road || '' : '', corner: facts ? x.corner || '' : '', onRoad: facts ? x.onRoad || '' : '',
      ask: facts ? pos(measure === 'rent' ? x.rent : x.price) : null, askOther: facts ? pos(measure === 'rent' ? x.price : x.rent) : null,
      listed: facts ? x.listed || '' : '', updated: facts ? x.updated || '' : '',
      area, province, admin: x.admin || 'province',
      longitude: facts && Number.isFinite(x.lon) ? x.lon : null, latitude: facts && Number.isFinite(x.lat) ? x.lat : null,
      pointKind: facts && Number.isFinite(x.lon) ? (x.pointKind === 'pin' ? 'pin' : 'unverified') : '', pointFrom: facts ? x.pointFrom || '' : '',
    };
    row.name = rowName(row, kinds);
    row.alt = row.id;
    const a = area ? index.byId.get(area) : null;
    const p = province ? PROVINCE_LIST.find(q => q.code === province) : null;
    row.haystack = lower([row.id, row.name, row.site, row.road, a?.name, a?.nameEn, p?.th, p?.en, group.th, group.en].filter(Boolean).join(' '));
    rows.push(row);
  });
  const scores = importanceScores(rows);
  rows.forEach((r, i) => { r.importance = scores[i]; });
  const word = (id, key) => json.reviewReasons?.[id]?.[key] || '';
  const reviewReasons = REVIEW_REASONS.map((id, i) => ({id, index: i, th: word(id, 'th') || id, en: word(id, 'en') || id,
    label: T(word(id, 'th') || id, word(id, 'en') || id), short: T(word(id, 'short') || word(id, 'th') || id, word(id, 'shortEn') || word(id, 'en') || id)}));
  // The duplicates of a row, by the id of the row that stands for them (a duplicate whose row is not in the file stands alone).
  const byId = new Map(rows.map(r => [r.id, r])), dups = new Map();
  for (const r of rows) {
    if (!r.dupOf) continue;
    if (!byId.has(r.dupOf)) { r.dupOf = ''; continue; }
    if (!dups.has(r.dupOf)) dups.set(r.dupOf, []);
    dups.get(r.dupOf).push(r);
  }
  return {meta: json.meta, rows, groups, kinds, sources, reviewReasons, measure, dropped, dups,
    hasPrices: rows.some(r => measuredPrice(r) != null), hasFloors: rows.some(r => r.floors), hasPoints: rows.some(hasPoint),
    hasUnverified: rows.some(isUnverifiedPoint)};
}

/**
 * Whether a row is in the rows a status filter names: '' = every listing (the default) · 'listed' = it passes the
 * sheet's count rule · 'review' = it waits for a check · 'review:<reason>' = one reason. A duplicate is in none of them
 * — it is shown under the row it repeats (withDuplicates) and never counted — except in its own 'review:duplicate'.
 */
export function inCohort(r, cohort = '') {
  if (cohort === 'review:duplicate') return isDuplicate(r);
  if (isDuplicate(r)) return false;
  if (!cohort) return true;
  if (cohort === 'listed') return r.cohort === 'listed';
  if (cohort === 'review') return r.cohort === 'review';
  return r.cohort === 'review' && `review:${r.review}` === cohort;
}

/**
 * `rows`, each followed by the duplicates the sheet groups under it (`dups`: decodeDataset): what a list, the table
 * and the map show. Totals are always taken from `rows` themselves.
 */
export function withDuplicates(rows, dups) {
  if (!dups?.size) return rows;
  const out = [];
  for (const r of rows) { out.push(r); const d = dups.get(r.id); if (d) out.push(...d); }
  return out;
}

/** The status of a row as the sheet states it: {id, passes, label, short} in the page's language. */
export function checkStatus(r, reasons = []) {
  if (r.cohort === 'listed') return {id: 'listed', passes: true, label: T('ผ่านเกณฑ์นับของชีต', 'Passes the sheet’s count rule'), short: T('ผ่านเกณฑ์นับ', 'Passes the count rule')};
  const x = reasons.find(q => q.id === r.review);
  return {id: `review:${r.review}`, passes: false, label: x?.label || T('รอตรวจ', 'Waiting for a check'),
    short: r.review === 'duplicate' ? (x?.short || T('ประกาศซ้ำ', 'Duplicate')) : T(`รอตรวจ · ${x?.short || ''}`, `Waiting · ${x?.short || ''}`)};
}

/**
 * Shared filter used by map, counters, charts, panel and table.
 * f = {search, group, cohort, size, province}; cohort '' is the listed cohort (the default of every view).
 * Area selection and area focus are applied by the caller (row scopes, see app.js).
 */
export function filterRows(rows, f = {}) {
  // Every word of the search, anywhere in the row's id, words, site, road, area or status.
  const terms = lower(f.search).trim().split(/\s+/).filter(Boolean);
  return rows.filter(r => {
    if (!inCohort(r, f.cohort)) return false;
    if (f.group && r.groupId !== f.group) return false;
    if (f.size && r.size !== f.size) return false;
    if (f.province && r.province !== f.province) return false;
    return terms.every(t => r.haystack.includes(t));
  });
}

/** Totals for a selection: listings, how many pass the sheet's count rule, points, placement, tiers and the price measure. */
export function summarize(rows) {
  let points = 0, pins = 0, placed = 0, provinced = 0, floorsKnown = 0, facts = 0, pointer = 0, withheld = 0, links = 0, listed = 0;
  const areas = new Set(), provinces = new Set();
  for (const r of rows) {
    if (hasPoint(r)) points++;
    if (hasPin(r)) pins++;
    if (r.cohort === 'listed') listed++;
    if (r.area) { placed++; areas.add(r.area); }
    if (r.province) { provinced++; provinces.add(r.province); }
    if (r.floors) floorsKnown++;
    if (r.tier === 'facts') facts++; else if (r.tier === 'withheld') withheld++; else pointer++;
    if (r.url) links++;
  }
  const price = priceStats(rows);
  return {count: rows.length, listed, waiting: rows.length - listed, points, pins, unverified: points - pins, placed, provinced, floorsKnown,
    facts, pointer, withheld, links, areas: areas.size, provinces: provinces.size, priceN: price.n, priceMedian: price.median, price};
}

/** Listings and asking amounts per group for a selection (every group listed, zero kept as a measured 0). */
export function mixOf(rows, groups) {
  const byGroup = groups.map(g => ({id: g.id, index: g.index, series: g.series, th: g.th, label: g.label, short: g.short, count: 0, priceN: 0}));
  for (const r of rows) { const g = byGroup[r.group]; g.count++; if (measuredPrice(r) != null) g.priceN++; }
  return {byGroup};
}

/** Listings per floor band (unknown floors apart). */
export function sizeMixOf(rows) {
  const bands = SIZE_BANDS.map(b => ({...b, label: T(b.th, b.en), count: 0}));
  let unknown = 0;
  for (const r of rows) {
    const b = r.size ? bands.find(x => x.id === r.size) : null;
    if (b) b.count++; else unknown++;
  }
  return {bands, unknown};
}

/** Listings per publication tier (the order of the tiers). */
export function tierMixOf(rows) {
  const t = {facts: 0, pointer: 0, withheld: 0};
  for (const r of rows) t[r.tier === 'facts' ? 'facts' : r.tier === 'withheld' ? 'withheld' : 'pointer']++;
  return t;
}

export function safeURL(value) {
  try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; }
  catch { return ''; }
}

/**
 * CityMETER production deep links of a place. Production has no dataset of this kind yet (`d` in the address of this
 * page is this repository's proposal), so the link opens the place alone.
 */
export const PRODUCTION = 'https://landometer.com/v3/citymeter';
export function productionLink({province = '', area = ''} = {}) {
  if (!province) return PRODUCTION;
  if (area) return `${PRODUCTION}/${province}/D/${area}`;
  return `${PRODUCTION}/${province}`;
}
