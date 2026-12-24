/**
 * First Aha: where the listings of the selection are — the leading อำเภอ/เขต of the leading province — as a share of
 * the WHOLE selection, numerator and denominator stated; on the price measure, where the asking amounts are highest.
 *
 * The register is small and was collected town by town, so the finding is written to read true with few rows:
 *
 * count (default): listings per district (LDS `count`). The leading province is the one province that holds the most
 * listings placed at district level. One 3D frame shows up to three of its districts with the most of them (a province
 * with N ≤ 3 such districts shows its top N − 1, one district when it has one), and the Aha gives their share of every
 * listing of the selection (`value` of `total`), never of the province alone — nine of nine in one district would read
 * as a finding it is not. `rest` says where the other listings are (how many, in how many districts and provinces).
 * When no single province leads (two or more hold the same, highest number) there is no focus: the Aha says how the
 * listings are spread (`provinceSpread`) and the map shows the country.
 *
 * price: the median of the asking amounts (LDS `price`) per district with at least PRICE_MIN_N of them. The leading
 * province is the one that holds the most asking amounts; the Aha shows up to three of its districts with the highest
 * median, each with its n, beside the province's own median and the selection's (each only from PRICE_MIN_N amounts).
 *
 * Ties: the focus never cuts through a tie. When the district after the last one shown has the same value, the tied
 * districts join the focus while it stays within limit + 1 districts and leaves at least one district of the province
 * out; otherwise only the districts strictly above that value are shown (possibly one, possibly none). With none —
 * every district of the province holds the same value — the Aha says the listings are spread (`spread`).
 *
 * Snapshot values in the handoff JSON are regression fixtures, never UI constants.
 */
import {summarizeAreas, byMetric} from './areas.js';
import {valueOf, priceStats, measuredPrice, PRICE_MIN_N} from './model.js';

/** Top districts of the leading province without cutting through a tie (see the header). */
function focusOf(homeRanked, limit) {
  if (!homeRanked.length) return [];
  const cap = Math.min(limit, Math.max(1, homeRanked.length - 1));
  let areas = homeRanked.slice(0, cap);
  const cut = homeRanked[cap];
  if (cut && areas.at(-1).value === cut.value) {
    const extended = homeRanked.filter(a => a.value >= cut.value);
    areas = extended.length <= limit + 1 && extended.length < homeRanked.length ? extended : areas.filter(a => a.value > cut.value);
  }
  return areas;
}

/** The one key that holds the highest number, or '' when two or more share it (a tie is never cut). */
function leaderOf(counts) {
  const list = [...counts].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (!list.length) return {home: '', tied: []};
  const tied = list.filter(([, v]) => v === list[0][1]).map(([k]) => k);
  return {home: tied.length === 1 ? tied[0] : '', tied, top: list[0][1], holders: list.length};
}

function outsideOf(ranked, home) {
  const outsideRanked = ranked.filter(a => a.province !== home);
  const outsideTop = outsideRanked.filter(a => a.value === outsideRanked[0]?.value);
  return outsideTop.length ? {id: outsideTop[0].id, name: outsideTop[0].name, province: outsideTop[0].province, value: outsideTop[0].value,
    count: outsideTop[0].count, priceN: outsideTop[0].priceN, tied: outsideTop.map(a => ({id: a.id, name: a.name, nameEn: a.nameEn, province: a.province}))} : null;
}

/** Where the listings outside the focus are: how many, in how many districts and provinces (rows without a district apart). */
function restOf(selected, ids) {
  const rows = selected.filter(r => !ids.has(r.area));
  return {rows: rows.length, areas: new Set(rows.filter(r => r.area).map(r => r.area)).size,
    provinces: new Set(rows.map(r => r.province).filter(Boolean)).size, unplaced: rows.filter(r => !r.area).length};
}

function priceInsight(selected, index, {limit}) {
  const summaries = summarizeAreas(selected, index).map(a => ({...a, value: valueOf(a, 'price')}));
  const ranked = summaries.filter(a => a.value != null).sort(byMetric('price'));
  const quotesBy = new Map();
  for (const r of selected) if (r.province && measuredPrice(r) != null) quotesBy.set(r.province, (quotesBy.get(r.province) || 0) + 1);
  const {home} = leaderOf(quotesBy);
  const homeRanked = ranked.filter(a => a.province === home);
  const areas = focusOf(homeRanked, limit);
  const spread = !areas.length && homeRanked.length > 1 ? {areas: homeRanked.length, value: homeRanked[0].value} : null;
  const ids = new Set(areas.map(a => a.id));
  const homeRows = home ? selected.filter(r => r.province === home) : [];
  const focusRows = homeRows.filter(r => ids.has(r.area));
  const homeStats = priceStats(homeRows);
  return {
    mode: 'price', metric: 'price', areas, areaIds: areas.map(a => a.id), home, spread, provinceSpread: null, homeAreaIds: homeRanked.map(a => a.id),
    value: areas[0]?.value ?? null, count: focusRows.length, focusPrice: priceStats(focusRows),
    homeRows: homeRows.length, homeStats, homeValue: homeStats.median, national: priceStats(selected), minN: PRICE_MIN_N,
    measuredAreas: ranked.length, quotedAreas: summaries.filter(a => a.priceN > 0).length,
    total: selected.length, totalRows: selected.length, placedRows: selected.filter(r => r.area).length, areaCount: summaries.length,
    outside: outsideOf(ranked, home), rest: restOf(selected, ids),
  };
}

export function summarizeAreaInsight(rows = [], index, {limit = 3, metric = 'count'} = {}) {
  const selected = Array.isArray(rows) ? rows : [];
  if (metric === 'price') return priceInsight(selected, index, {limit});
  const summaries = summarizeAreas(selected, index).map(a => ({...a, value: valueOf(a, 'count')}));
  const ranked = summaries.filter(a => a.value > 0).sort(byMetric('count'));
  const placedBy = new Map(), rowsBy = new Map();
  for (const r of selected) {
    if (r.province) rowsBy.set(r.province, (rowsBy.get(r.province) || 0) + 1);
    if (r.area && r.province) placedBy.set(r.province, (placedBy.get(r.province) || 0) + 1);
  }
  const lead = leaderOf(placedBy);
  const home = lead.home;
  const homeRanked = ranked.filter(a => a.province === home);
  const areas = focusOf(homeRanked, limit);
  const spread = !areas.length && homeRanked.length ? {areas: homeRanked.length, value: homeRanked[0].value} : null;
  // No single province leads: the listings are spread over provinces that hold the same, highest number.
  const provinceSpread = !home && lead.tied.length > 1
    ? {provinces: new Set(selected.map(r => r.province).filter(Boolean)).size, tied: lead.tied, value: lead.top, areas: ranked.length} : null;
  const ids = new Set(areas.map(a => a.id));
  const value = areas.reduce((s, a) => s + a.value, 0);
  const homeRows = home ? selected.filter(r => r.province === home) : [];
  const homePlaced = homeRows.filter(r => r.area);
  const focusRows = homePlaced.filter(r => ids.has(r.area));
  return {
    mode: 'count', metric: 'count', areas, areaIds: areas.map(a => a.id), home, value, count: focusRows.length, spread, provinceSpread,
    homeAreaIds: homeRanked.map(a => a.id), homeRows: homeRows.length, homeValue: homeRows.length, homePlaced: homePlaced.length,
    homeUnplaced: homeRows.length - homePlaced.length,
    total: selected.length, share: selected.length ? (value / selected.length) * 100 : 0,
    totalRows: selected.length, placedRows: selected.filter(r => r.area).length, areaCount: summaries.length,
    outside: outsideOf(ranked, home), rest: restOf(selected, ids),
  };
}

/** Rows inside a set of district ids (membership = the row's own matched district). */
export function filterAreaRows(rows, areaIdsSet) {
  if (!(areaIdsSet instanceof Set) || !areaIdsSet.size) return [];
  return (Array.isArray(rows) ? rows : []).filter(r => areaIdsSet.has(r.area));
}
