/**
 * First Aha: on the price measure (the default), what the listings of the selection ask per unit — the median, the values
 * the middle half lies between, from how many listings in how many provinces; on the count measure, where the listings are.
 *
 * The register is small and was collected town by town, so the finding is written to read true with few rows:
 *
 * price (default): the asking price per unit (LDS `price`). The finding is of the WHOLE selection (`stats`), never of one
 * leading place: median · from q1 to q3 (each a price of the selection; at least half of them lie there) · n · provinces.
 * Rows that ask an amount for unknown units are said beside it (`stats.amountOnly`) and are in no median. When at least two
 * areas hold COMPARE_MIN_N prices each — provinces when the selection covers several, else districts — the finding names the
 * lowest and the highest median of them (`extremes`), each with its n and range. The map keeps the frame it has: there is no
 * focus on this measure, so every area stays comparable.
 *
 * count: listings per district (LDS `count`). The leading province is the one province that holds the most
 * listings placed at district level. One 3D frame shows up to three of its districts with the most of them (a province
 * with N ≤ 3 such districts shows its top N − 1, one district when it has one), and the Aha gives their share of every
 * listing of the selection (`value` of `total`), never of the province alone — nine of nine in one district would read
 * as a finding it is not. `rest` says where the other listings are (how many, in how many districts and provinces).
 * When no single province leads (two or more hold the same, highest number) there is no focus: the Aha says how the
 * listings are spread (`provinceSpread`) and the map shows the country.
 *
 * Ties (count): the focus never cuts through a tie. When the district after the last one shown has the same value, the tied
 * districts join the focus while it stays within limit + 1 districts and leaves at least one district of the province
 * out; otherwise only the districts strictly above that value are shown (possibly one, possibly none). With none —
 * every district of the province holds the same value — the Aha says the listings are spread (`spread`).
 *
 * Snapshot values in the handoff JSON are regression fixtures, never UI constants.
 */
import {summarizeAreas, byMetric, groupBy} from './areas.js';
import {valueOf, priceStats, unitPriceOf, provinceByCode, COMPARE_MIN_N, DEFAULT_METRIC} from './model.js';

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

/** The lowest and the highest median among areas with COMPARE_MIN_N prices each, or null (fewer than two, or all equal). */
function extremesOf(areas) {
  const able = areas.filter(a => a.priceN >= COMPARE_MIN_N).sort((a, b) => a.priceMedian - b.priceMedian || (a.id < b.id ? -1 : 1));
  if (able.length < 2 || able[0].priceMedian === able.at(-1).priceMedian) return null;
  const tied = a => able.filter(x => x.priceMedian === a.priceMedian).length > 1;
  return {low: able[0], high: able.at(-1), lowTied: tied(able[0]), highTied: tied(able.at(-1)), of: able.length, minN: COMPARE_MIN_N};
}

function priceInsight(selected, index) {
  const priced = selected.filter(r => unitPriceOf(r) != null);
  const provinces = [...groupBy(selected.filter(r => r.province), r => r.province)].map(([code, rows]) => {
    const p = priceStats(rows), meta = provinceByCode(code);
    return {id: code, province: code, name: meta?.th || code, nameEn: meta?.en || '', count: rows.length, priceN: p.n, priceMedian: p.median, priceMin: p.min, priceMax: p.max};
  });
  const districts = summarizeAreas(selected, index);
  const level = provinces.length > 1 ? 'province' : 'district', compared = level === 'province' ? provinces : districts;
  return {
    mode: 'price', metric: 'price', level, stats: priceStats(selected), extremes: extremesOf(compared),
    pricedProvinces: new Set(priced.map(r => r.province).filter(Boolean)).size, pricedDistricts: new Set(priced.map(r => r.area).filter(Boolean)).size,
    unpriced: compared.filter(a => a.count && !a.priceN).length,
    total: selected.length, totalRows: selected.length, placedRows: selected.filter(r => r.area).length,
    // No focus on this measure: the shape the count finding has, empty (js/app.js reads areaIds for the map's focus).
    areas: [], areaIds: [], home: '', homeAreaIds: [], spread: null, provinceSpread: null, outside: null, value: null, count: selected.length,
  };
}

export function summarizeAreaInsight(rows = [], index, {limit = 3, metric = DEFAULT_METRIC} = {}) {
  const selected = Array.isArray(rows) ? rows : [];
  if (metric === 'price') return priceInsight(selected, index);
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
