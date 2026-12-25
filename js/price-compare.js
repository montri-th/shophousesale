/**
 * A price against its surroundings: the same three figures — the median, the lowest and highest, how many listings — for the
 * place on view, its province and the whole country, and one reading of what the difference means for a budget.
 *
 * The rows are the listings under the filters on view without the province filter (never a duplicate), so every level counts
 * the same kind of listing. A listing is set against its district, its province and the country in the same way.
 *
 * The reading is an inference and the page labels it so. It compares the first level with the nearest wider level that holds
 * more prices than it: how far apart the two medians are (`diff`), and how many listings here a budget at the wider median
 * reaches (`within` of `of`) — for one listing, how many listings of the wider level ask as much or more (or as little or less).
 * Within NEAR_SHARE of each other the two count as about the same. It is silent when either side holds fewer than SAY_MIN_N
 * prices, or when no wider level holds another price: one listing says nothing about a place.
 *
 * Pure: no DOM, no words (js/panel.js writes them), every figure computed from the rows.
 */
import {priceStats, unitPriceOf} from './model.js';

/** Medians closer than this share of the wider one read as about the same. */
export const NEAR_SHARE = 0.1;
/** The fewest prices each side of the reading must hold. */
export const SAY_MIN_N = 2;

const pricesOf = rows => rows.map(unitPriceOf).filter(v => v != null);

/** What the difference between `here` and the wider level means: {base, ref, diff, ratio, side, within, of, n} | null. */
function readingOf(base, wider) {
  const own = base.id === 'listing';
  if (!base.stats.n || (!own && base.stats.n < SAY_MIN_N)) return null;
  const ref = wider.find(l => l.stats.n >= SAY_MIN_N && (own || l.stats.n > base.stats.n));
  if (!ref) return null;
  const ratio = base.stats.median / ref.stats.median, diff = ratio - 1;
  const side = Math.abs(diff) < NEAR_SHARE ? 'near' : diff > 0 ? 'higher' : 'lower';
  const within = own ? ref.prices.filter(v => (side === 'higher' ? v >= base.stats.median : v <= base.stats.median)).length
    : base.prices.filter(v => v <= ref.stats.median).length;
  return {base: base.id, ref: ref.id, diff, ratio, side, within, of: own ? ref.stats.n : base.stats.n, n: base.stats.n};
}

/**
 * The levels of one view, the narrowest first. place: {row?, area?, province?} (codes) — a listing, a district or a province.
 * → {levels: [{id: 'listing' | 'area' | 'province' | 'country', stats, same}], reading, alone, min, max} | null when no listing of
 * the country has a price. `same`: the level holds the same prices as the one before it (its place is the only one priced). A
 * listing is never set against itself: a district or province where nothing else has a price is left out, and `alone` names the
 * widest such level.
 */
export function comparePrices(rows, {row = null, area = '', province = ''} = {}) {
  const list = Array.isArray(rows) ? rows : [], country = priceStats(list);
  if (!country.n) return null;
  const level = (id, members) => ({id, stats: priceStats(members), prices: pricesOf(members)});
  const levels = [];
  if (row) levels.push(level('listing', [row]));
  let alone = '';
  const add = (id, members) => { const l = level(id, members); if (row && !members.some(r => r !== row && unitPriceOf(r) != null)) alone = id; else levels.push(l); };
  if (area) add('area', list.filter(r => r.area === area));
  if (province) add('province', list.filter(r => r.province === province));
  levels.push(level('country', list));
  levels.forEach((l, i) => { const before = levels[i - 1]; l.same = Boolean(before) && before.id !== 'listing' && before.stats.n > 0 && before.stats.n === l.stats.n; });
  const reading = readingOf(levels[0], levels.slice(1));
  return {levels: levels.map(({id, stats, same}) => ({id, stats, same})), reading, alone, min: country.min, max: country.max};
}
