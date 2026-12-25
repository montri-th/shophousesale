/**
 * Reading-panel view models. Pure: no DOM, no map.
 *
 * Every profile reads `scopeRows` (filters before any area selection, the cohort among them) so ranks and comparisons
 * keep the whole selection as reference. A row is one listing of the research master (01_LISTINGS); the default measure
 * is the median asking price per unit (from one listing up, n and range stated), the other listings (“ประกาศ”). District
 * membership is the production code the build matched from the sheet's own district name;
 * nothing is joined by a name or a distance here, and a row is never moved by its point. `scopeRows` never holds a
 * duplicate (js/model.js inCohort): a list adds the duplicates under the rows they repeat (`dups`), a total never does.
 */
import {mixOf, sizeMixOf, tierMixOf, hasPoint, hasPin, valueOf, priceStats, unitPriceOf, isAmountOnly, withDuplicates, DEFAULT_METRIC} from './model.js';
import {summarizeAreas, byMetric, levelWords} from './areas.js';

/**
 * Lists and the table: by price per unit, the highest first; then the listings whose amount is for unknown units, by amount;
 * then those that state no amount. Equal ones: the newest evidence first, then the id.
 */
const priceRank = r => (unitPriceOf(r) != null ? 0 : isAmountOnly(r) ? 1 : 2);
export const listOrder = (a, b) => priceRank(a) - priceRank(b) || (unitPriceOf(b) ?? b.ask ?? 0) - (unitPriceOf(a) ?? a.ask ?? 0) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Districts of a selection ranked by the measure (ties: the other figures, then name). */
export function rankAreas(rows, index, {province = '', metric = DEFAULT_METRIC} = {}) {
  return summarizeAreas(rows, index, {province}).map(a => ({...a, value: valueOf(a, metric)})).sort(byMetric(metric));
}

/** Rows of the selection that no district holds (the sheet names their province only). */
export function unplacedOf(rows) {
  let noArea = 0, noProvince = 0;
  for (const r of rows) {
    if (r.area) continue;
    if (r.province) noArea++; else noProvince++;
  }
  return {noArea, noProvince, total: noArea + noProvince};
}

/**
 * Where the rows of a selection were seen: listing portals by name (most rows first), then the groups that carry no
 * name — the advertiser's own site, a sign in street imagery, and the rows whose details are not published.
 */
export function sourcesOf(rows) {
  const portals = new Map();
  const groups = {advertiser: 0, street: 0, withheld: 0};
  for (const r of rows) {
    if (r.tier === 'withheld') groups.withheld++;
    else if (r.siteKind === 'portal' && r.site) portals.set(r.site, (portals.get(r.site) || 0) + 1);
    else if (r.siteKind === 'street') groups.street++;
    else groups.advertiser++;
  }
  return {portals: [...portals].map(([name, count]) => ({name, count})).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)), ...groups};
}

/** Rows per review reason (every reason listed). */
export function reviewMixOf(rows, reasons = []) {
  const list = reasons.map(x => ({id: x.id, label: x.label, count: 0}));
  for (const r of rows) { const e = list.find(x => x.id === r.review); if (e) e.count++; }
  return list;
}

/**
 * The status of the rows as the sheet states it: how many pass its count rule, then how many wait for each reason
 * (`value` is the status filter that shows them). `rows` holds no duplicate; `duplicates` are counted apart.
 */
export function checkMixOf(rows, reasons = [], duplicates = 0) {
  const waits = reasons.filter(x => x.id !== 'duplicate').map(x => ({id: x.id, value: `review:${x.id}`, label: x.label, short: x.short, count: 0}));
  let listed = 0;
  for (const r of rows) {
    if (r.cohort === 'listed') { listed++; continue; }
    const e = waits.find(x => x.id === r.review); if (e) e.count++;
  }
  return {total: rows.length, listed, waiting: rows.length - listed, waits, duplicates};
}

export function buildOverview(scopeRows, index, {province = '', groups = [], metric = DEFAULT_METRIC, reasons = []} = {}) {
  return {ranking: rankAreas(scopeRows, index, {province, metric}), unplaced: unplacedOf(scopeRows),
    mix: mixOf(scopeRows, groups), sizes: sizeMixOf(scopeRows), tiers: tierMixOf(scopeRows), sources: sourcesOf(scopeRows),
    review: reviewMixOf(scopeRows, reasons), count: scopeRows.length, price: priceStats(scopeRows)};
}

/**
 * EVID-05 state of a district in a selection: `measured` with rows; `measured_zero` when the cohort has rows there that
 * the other filters leave out; `out_of_scope` when the cohort has no row there — the register was collected town by
 * town, so a district without a listing was not found to be empty.
 */
const selectionState = (count, inCohort) => (count ? 'measured' : inCohort ? 'measured_zero' : 'out_of_scope');

export function buildAreaProfile(scopeRows, areaId, index, groups, {metric = DEFAULT_METRIC, cohortAreas = null, reasons = [], dups = null} = {}) {
  const area = index.byId.get(areaId);
  if (!area) return null;
  const ranking = rankAreas(scopeRows, index, {metric});
  const measured = a => (metric === 'price' ? a.value != null : a.value > 0);
  const inProvince = ranking.filter(a => a.province === area.province);
  const mine = scopeRows.filter(r => r.area === areaId);
  // Share of the province's listings in the scope (rows with a district and rows the sheet places at province level only).
  const provinceRows = scopeRows.filter(r => r.province === area.province);
  const me = ranking.find(a => a.id === areaId);
  // Competition ranks: districts with the same value share a rank (“อันดับ 3 (ร่วม)”), never split by a tiebreak.
  const rankIn = list => {
    const m = list.filter(measured);
    if (!me || !measured(me)) return {rank: null, of: m.length, tied: false};
    return {rank: 1 + m.filter(a => a.value > me.value).length, of: m.length, tied: m.filter(a => a.value === me.value).length > 1};
  };
  const nat = rankIn(ranking), prv = rankIn(inProvince);
  return {
    area, words: levelWords(area.province), metric, value: me ? me.value : valueOf({count: 0, priceN: 0}, metric), count: mine.length,
    coverageState: selectionState(mine.length, cohortAreas ? cohortAreas.has(areaId) : false), scopeCount: scopeRows.length,
    rank: nat.rank, rankOf: nat.of, rankTied: nat.tied,
    rankProvince: prv.rank, rankProvinceOf: prv.of, rankProvinceTied: prv.tied,
    provinceCount: provinceRows.length, share: provinceRows.length ? (mine.length / provinceRows.length) * 100 : null,
    price: priceStats(mine), provincePrice: priceStats(provinceRows),
    points: mine.filter(hasPoint).length, pins: mine.filter(hasPin).length, ...mixOf(mine, groups), sizes: sizeMixOf(mine), tiers: tierMixOf(mine), sources: sourcesOf(mine),
    review: reviewMixOf(mine, reasons), check: checkMixOf(mine, reasons),
    // The list: the district's rows, each followed by the duplicates the sheet groups under it (never in `count`).
    rows: withDuplicates([...mine].sort(listOrder), dups),
  };
}

/**
 * A building the map draws, with the rows tied to it (js/listing-building.js: the building a street camera faces, or the
 * one at a listing's point): sel = {key, kind: 'osm' | 'cm', rows, height}. Not a venue: no name, no house number.
 */
export function buildBuildingProfile(sel, index, groups, {dups = null} = {}) {
  if (!sel?.rows?.length) return null;
  const rows = [...sel.rows].sort(listOrder);
  const area = index.byId.get(rows[0].area) || null;
  const areaIds = [...new Set(rows.map(r => r.area))];
  return {key: sel.key, kind: sel.kind || 'osm', heightFrom: sel.heightFrom || '', rows: withDuplicates(rows, dups), count: rows.length, price: priceStats(rows),
    area, areaCount: areaIds.length, words: levelWords(rows[0].province), height: Number.isFinite(sel.height) ? sel.height : null,
    ...mixOf(rows, groups)};
}

/** Listing detail: its district, its group, the building it is tied to, and the other rows of the scope in its district. */
export function buildListingDetail(row, {scopeRows, index, groups, building = null, dups = null, parent = null}) {
  if (!row) return null;
  const area = row.area ? index.byId.get(row.area) || null : null;
  const sameArea = row.area ? scopeRows.filter(r => r.area === row.area && r.id !== row.id) : [];
  // `parent`: the row this one repeats (a duplicate) · `duplicates`: the rows the sheet groups under this one.
  return {row, area, words: levelWords(row.province), group: groups[row.group], building, parent, duplicates: dups?.get(row.id) || [],
    sameArea: {count: sameArea.length, price: priceStats(sameArea)}};
}
