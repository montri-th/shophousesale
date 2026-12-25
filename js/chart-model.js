/**
 * Chart models — every chart describes scopeRows (filters before any area selection) over the same membership as
 * the map (the row's own matched district). Ranking and top-N trimming happen only after every area has been
 * summarised. The first chart reads the map's measure: on the price measure a strip plot — one row per province (or per
 * district inside one province), one dot per listing at its price per unit, a tick at the median, so a reader sees every
 * listing behind a median and how far apart they are; on the count measure bars of listings per district. The matrix and
 * the source bars count listings.
 */
import {rankAreas, sourcesOf} from './profile-model.js';
import {groupBy} from './areas.js';
import {priceStats, provinceByCode, unitPriceOf} from './model.js';

export function buildChartModel(rows, index, groups, {limit = 20, metric = 'count'} = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const measured = a => (metric === 'price' ? a.value != null : a.value > 0);
  const all = rankAreas(list, index, {metric});
  const ranking = all.filter(measured);
  const unplaced = list.filter(r => !r.area);
  return {metric, areas: ranking.slice(0, limit), totalAreas: ranking.length, values: ranking.map(a => a.value), groups, totalRows: list.length,
    placedRows: list.length - unplaced.length, unplacedCount: unplaced.length};
}

const LADDERS = [[1, 2, 5], [1, 1.5, 2, 3, 5, 7], [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8]];
/**
 * A price axis where equal steps are equal ratios (5,000 → 10,000 is as far as 10,000 → 20,000), so a town of small rents and
 * one dear listing are both legible and nothing is cut off. → {from, to, ticks: [baht…], at(v) → 0–100 %}.
 */
export function priceAxis(min, max) {
  if (!(min > 0) || !(max >= min)) return null;
  const wide = max / min < 1.3 ? 1.6 : 1.12, from = min / wide, to = max * wide, a = Math.log(from), span = Math.log(to) - a;
  let ticks = [];
  for (const steps of LADDERS) {
    ticks = [];
    for (let e = Math.floor(Math.log10(from)); e <= Math.ceil(Math.log10(to)); e++) for (const s of steps) { const v = Math.round(s * 10 ** e); if (v >= from && v <= to) ticks.push(v); }
    if (ticks.length >= 3) break;
  }
  while (ticks.length > 6) ticks = ticks.filter((_, i) => i % 2 === 0);
  return {from, to, ticks, at: v => ((Math.log(v) - a) / span) * 100};
}

/** How close two dots of a row may stand (% of the axis) before the second is lifted off the first. */
export const DOT_GAP = 2.4;
/**
 * The strip plot of a selection: {level: 'province' | 'district', axis, rows: [{id, level, name, nameEn, province, stats, count,
 * dots: [{row, value, x, lift}], median}], unpriced: [{id, …, count}], priced, areas}. Rows by median, the highest first; `lift` =
 * how many steps a dot stands off the line because others share its place (0, 1, −1, 2 …); areas without a price per unit
 * are listed apart, never drawn at zero.
 */
export function stripModel(rows, index) {
  const list = Array.isArray(rows) ? rows : [], provinces = new Set(list.map(r => r.province).filter(Boolean));
  const level = provinces.size > 1 ? 'province' : 'district';
  const groups = [...groupBy(list.filter(r => (level === 'province' ? r.province : r.area)), r => (level === 'province' ? r.province : r.area))].map(([id, members]) => {
    const record = level === 'province' ? provinceByCode(id) : index.byId.get(id);
    return {id, level, province: level === 'province' ? id : record?.province || '', name: level === 'province' ? record?.th || id : record?.name || id, nameEn: (level === 'province' ? record?.en : record?.nameEn) || '',
      count: members.length, stats: priceStats(members), members};
  });
  const all = priceStats(list), axis = priceAxis(all.min, all.max);
  const shown = groups.filter(g => g.stats.n).sort((a, b) => b.stats.median - a.stats.median || b.stats.n - a.stats.n || (a.name < b.name ? -1 : 1)).map(g => {
    const line = [];      // the last dot at each lift: a dot goes to the first lift where it has room
    const dots = g.members.filter(r => unitPriceOf(r) != null).sort((a, b) => a.unitAsk - b.unitAsk || (a.id < b.id ? -1 : 1)).map(row => {
      const x = axis.at(row.unitAsk);
      let slot = 0;
      while (line[slot] != null && x - line[slot] < DOT_GAP) slot++;
      line[slot] = x;
      return {row, value: row.unitAsk, x, lift: slot ? (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) : 0};
    });
    return {...g, dots, median: axis.at(g.stats.median), lifts: Math.max(0, ...dots.map(d => Math.abs(d.lift)))};
  });
  return {level, axis, rows: shown, unpriced: groups.filter(g => !g.stats.n).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)), priced: all.n, amountOnly: all.amountOnly, areas: groups.length};
}

/** District × listing status matrix of listing counts (equal cells; zero is a measured 0 in this selection). */
export function areaMatrix(rows, index, groups, {areaLimit = 12} = {}) {
  const areas = rankAreas(Array.isArray(rows) ? rows : [], index, {metric: 'count'}).filter(a => a.value > 0).slice(0, areaLimit);
  const cells = areas.flatMap(a => {
    const counts = new Array(groups.length).fill(0);
    for (const r of a.rows) counts[r.group]++;
    return groups.map(g => ({areaId: a.id, areaName: a.name, groupId: g.id, group: g.index, groupName: g.label, value: counts[g.index], count: counts[g.index], total: a.value}));
  });
  return {areas, groups, cells, max: Math.max(0, ...cells.map(c => c.value))};
}

/**
 * Where the listings of the selection were seen, most rows first: listing sites by name, then the groups that carry no
 * name (`kind`: advertiser · street · withheld). Every row is in exactly one entry.
 */
export function sourceRanking(rows) {
  const s = sourcesOf(Array.isArray(rows) ? rows : []);
  const list = [...s.portals.map(p => ({kind: 'portal', name: p.name, value: p.count})),
    {kind: 'advertiser', name: '', value: s.advertiser}, {kind: 'street', name: '', value: s.street}, {kind: 'withheld', name: '', value: s.withheld}]
    .filter(x => x.value > 0).sort((a, b) => b.value - a.value || (a.kind === 'portal' ? -1 : 1) - (b.kind === 'portal' ? -1 : 1) || (a.name < b.name ? -1 : 1));
  return {sources: list, total: list.reduce((n, x) => n + x.value, 0)};
}
