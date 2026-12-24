/**
 * Chart models — every chart describes scopeRows (filters before any area selection) over the same membership as
 * the map (the row's own matched district). Ranking and top-N trimming happen only after every district has been
 * summarised. The district bars read the map's measure (listings, or the median asking amount of the districts that
 * carry one); the matrix and the source bars count listings.
 */
import {rankAreas, sourcesOf} from './profile-model.js';

export function buildChartModel(rows, index, groups, {limit = 20, metric = 'count'} = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const measured = a => (metric === 'price' ? a.value != null : a.value > 0);
  const all = rankAreas(list, index, {metric});
  const ranking = all.filter(measured);
  const unplaced = list.filter(r => !r.area);
  return {metric, areas: ranking.slice(0, limit), totalAreas: ranking.length, values: ranking.map(a => a.value), groups, totalRows: list.length,
    placedRows: list.length - unplaced.length, unplacedCount: unplaced.length,
    quotedAreas: metric === 'price' ? all.filter(a => a.priceN > 0).length : 0};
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
