/**
 * The first finding (js/area-insight.js) and the map models, on the shipped data and on small made-up selections.
 * The register is small and was collected town by town, so the finding must read true with few rows: a count of the
 * whole selection with its denominator, a focus that never cuts through a tie, and no focus at all when no province
 * leads. Areas where the dataset holds no listing are out of scope — never a zero.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './helpers.js';
import {summarizeAreaInsight, filterAreaRows} from '../js/area-insight.js';
import {levelWords, areaLabel} from '../js/areas.js';
import {filterRows, PRICE_FEW_N, COMPARE_MIN_N, unitPriceOf, priceStats} from '../js/model.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildProvinceModel} from '../js/provinces.js';
import {PRICE_SCALE, COUNT_SCALE, buildFixedRamp} from '../js/scales.js';

const {data, index, provincesGeo} = load();
const every = filterRows(data.rows, {});
const priceRamp = buildFixedRamp(every.map(unitPriceOf));

test('first finding (count): the district with the most listings in the one province that leads, as a count of the whole selection', () => {
  const a = summarizeAreaInsight(every, index, {metric: 'count'});
  assert.equal(a.metric, 'count');
  assert.equal(a.total, every.length, 'the denominator is every listing of the selection, never the province alone');
  if (a.home) {
    const perProvince = new Map();
    for (const r of every) if (r.area) perProvince.set(r.province, (perProvince.get(r.province) || 0) + 1);
    const top = Math.max(...perProvince.values());
    assert.equal(perProvince.get(a.home), top, 'the leading province holds the most listings placed at district level');
    assert.equal([...perProvince.values()].filter(v => v === top).length, 1, 'and it leads alone');
    assert.ok(a.areas.length >= 1 && a.areas.length <= 4);
    assert.ok(a.areas.every(x => x.province === a.home));
    assert.equal(a.value, a.areas.reduce((n, x) => n + x.value, 0));
    assert.equal(filterAreaRows(every, new Set(a.areaIds)).length, a.count);
    assert.equal(a.rest.rows, every.length - a.count, 'the rest says where the other listings are');
  } else {
    assert.ok(a.provinceSpread, 'no province leads: the finding says how the listings are spread');
    assert.deepEqual(a.areas, []);
  }
});

test('first finding (price, the default): the median of the whole selection, the middle half, how many listings and provinces', () => {
  const p = summarizeAreaInsight(every, index);
  assert.equal(p.metric, 'price', 'the price per unit leads');
  assert.deepEqual(p.stats, priceStats(every));
  assert.equal(p.stats.n, every.filter(r => unitPriceOf(r) != null).length);
  assert.equal(p.stats.amountOnly, data.meta.counts.amountOnly, 'what the median leaves out is said beside it');
  assert.equal(p.total, every.length);
  assert.equal(p.pricedProvinces, data.meta.counts.pricedProvinces);
  assert.equal(p.pricedDistricts, data.meta.counts.pricedDistricts);
  assert.deepEqual([p.areas, p.areaIds], [[], []], 'no focus on this measure: every area stays comparable');
  if (p.stats.n) {
    const values = every.map(unitPriceOf).filter(v => v != null).sort((a, b) => a - b), mid = values.length >> 1;
    assert.equal(p.stats.median, values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2, 'the plain median: nothing trimmed');
    assert.deepEqual([p.stats.min, p.stats.max], [values[0], values.at(-1)], 'the dearest and the cheapest listing stay in');
    assert.ok(values.filter(v => v >= p.stats.q1 && v <= p.stats.q3).length * 2 >= values.length, 'at least half of the prices lie from q1 to q3');
  }

});

test('the lowest and the highest area are named only when two or more hold three prices each', () => {
  const [a, b, c] = index.areas.filter(x => x.province === 'UBN').slice(0, 3).map(x => x.id);
  const priced = (area, i, unitAsk) => ({id: `p${area}-${i}`, area, province: 'UBN', unitAsk, ask: unitAsk, date: '2026-12-01', cohort: 'review', latitude: null, longitude: null});
  const three = [...[4000, 5000, 6000].map((v, i) => priced(a, i, v)), ...[9000, 9500, 40000].map((v, i) => priced(b, i, v)), priced(c, 0, 99000)];
  const p = summarizeAreaInsight(three, index);
  assert.equal(COMPARE_MIN_N, 3);
  assert.deepEqual([p.level, p.extremes.low.id, p.extremes.high.id, p.extremes.of], ['district', a, b, 2], 'one dear listing alone never makes an area the dearest');
  assert.deepEqual([p.extremes.low.priceMedian, p.extremes.high.priceMedian], [5000, 9500]);
  assert.equal(summarizeAreaInsight(three.slice(0, 5), index).extremes, null);
  // provinces are compared when the selection covers several
  const other = index.areas.find(x => x.province === 'RET').id;
  assert.equal(summarizeAreaInsight([...three, {...priced(other, 0, 5000), province: 'RET'}], index).level, 'province');
});

test('the focus never cuts through a tie; a province where every district holds the same value is “spread”; no single province → no focus', () => {
  const ubon = index.areas.filter(a => a.province === 'UBN').slice(0, 6).map(a => a.id), other = index.areas.find(a => a.province === 'RET').id;
  const row = (area, i) => ({id: `t${area}-${i}`, area, province: index.byId.get(area).province, ask: null, latitude: null, longitude: null, cohort: 'review'});
  const many = (area, n) => Array.from({length: n}, (_, i) => row(area, i));
  // 4, then two tied at 2, above 1: the cut after three is above the tie.
  const tie = [...many(ubon[0], 4), ...many(ubon[1], 2), ...many(ubon[2], 2), ...many(ubon[3], 1)];
  assert.deepEqual(summarizeAreaInsight(tie, index, {metric: 'count'}).areas.map(a => a.id).sort(), [ubon[0], ubon[1], ubon[2]].sort(), 'the two tied at 2 both join (ties are ordered by name)');
  assert.equal(summarizeAreaInsight(tie, index, {metric: 'count'}).areas[0].id, ubon[0]);
  // a fourth joins the tie at 2 (four districts, one left out): the tie joins.
  const tie4 = [...tie, row(ubon[3], 9), ...many(ubon[4], 1)];
  assert.deepEqual(summarizeAreaInsight(tie4, index, {metric: 'count'}).areas.map(a => a.id).sort(), [ubon[0], ubon[1], ubon[2], ubon[3]].sort());
  // five tied at 2 under the first: the extended focus would be five, so only the first (above them) is the focus.
  const tie5 = [...tie4, ...many(ubon[5], 2), row(ubon[4], 9)];
  assert.deepEqual(summarizeAreaInsight(tie5, index, {metric: 'count'}).areas.map(a => a.id), [ubon[0]]);
  const spread = ubon.slice(0, 4).flatMap(id => many(id, 2));
  const s = summarizeAreaInsight(spread, index, {metric: 'count'});
  assert.deepEqual(s.areas, []);
  assert.deepEqual(s.spread, {areas: 4, value: 2});
  // two provinces with the same, highest number: no focus, the finding says how the listings are spread
  const split = [...many(ubon[0], 2), ...many(other, 2)];
  const t = summarizeAreaInsight(split, index, {metric: 'count'});
  assert.equal(t.home, '');
  assert.deepEqual(t.areas, []);
  assert.deepEqual([t.provinceSpread.provinces, t.provinceSpread.value, t.provinceSpread.tied.length], [2, 2, 2]);
  // one listing in one district: one district, numerator and denominator both 1 — never a share of a market
  const one = summarizeAreaInsight(many(ubon[0], 1), index, {metric: 'count'});
  assert.deepEqual([one.areas.length, one.value, one.total], [1, 1, 1]);
  assert.deepEqual(summarizeAreaInsight([], index, {metric: 'count'}).areas, []);
});

test('the finding follows the filters: a province, a status, nothing', () => {
  const listed = filterRows(data.rows, {cohort: 'listed'});
  assert.equal(summarizeAreaInsight(listed, index, {metric: 'count'}).total, listed.length);
  const province = every[0].province;
  const inProvince = filterRows(data.rows, {province});
  assert.ok(summarizeAreaInsight(inProvince, index, {metric: 'count'}).areas.every(a => a.province === province));
  assert.equal(summarizeAreaInsight(filterRows(data.rows, {search: 'ไม่มีคำนี้ในข้อมูล zzz'}), index, {metric: 'count'}).total, 0);
});

test('district model (EVID-05): where the dataset holds no listing is out of scope, never a zero; price: measured from one listing up', () => {
  const cohortAreas = new Set(every.map(r => r.area).filter(Boolean));
  const count = buildAreaModel(every, index, {metric: 'count', cohortAreas});
  const held = count.areas.filter(a => a.count > 0);
  assert.equal(held.length, cohortAreas.size);
  for (const a of count.areas) {
    if (a.count) assert.equal(a.state, 'measured', a.name);
    else assert.equal(a.state, 'out_of_scope', `${a.name}: the register was collected town by town`);
  }
  assert.ok(held.every(a => COUNT_SCALE.lut.includes(a.fill)), 'fills are samples of the LDS count LUT');
  // a filter that leaves a held district empty: a measured zero of that selection
  const listed = filterRows(data.rows, {cohort: 'listed'});
  const narrowed = buildAreaModel(listed, index, {metric: 'count', cohortAreas});
  const emptied = narrowed.areas.filter(a => !a.count && cohortAreas.has(a.id));
  for (const a of emptied) assert.equal(a.state, 'measured_zero', a.name);
  const price = buildAreaModel(every, index, {metric: 'price', cohortAreas, priceRamp});
  for (const a of price.areas) {
    if (!a.count) assert.equal(a.state, 'out_of_scope', a.name);
    else if (!a.priceN) { assert.equal(a.state, 'no_data', a.name); assert.equal(a.fill, null, `${a.name}: a hatch, never a colour of the scale`); }
    else { assert.equal(a.state, 'measured', `${a.name}: one price is enough`); assert.ok(PRICE_SCALE.lut.includes(a.fill)); assert.equal(a.few, a.priceN < PRICE_FEW_N, `${a.name}: dashed below ${PRICE_FEW_N}`); }
  }
});

test('province frames total listings per province (count) and carry a median from one listing up (price)', () => {
  const cohortProvinces = new Set(every.map(r => r.province));
  const count = buildProvinceModel(every, provincesGeo, {metric: 'count', cohortProvinces});
  assert.equal(count.provinces.length, 77);
  assert.equal(count.provinces.reduce((n, p) => n + p.count, 0), every.length);
  for (const p of count.provinces) assert.equal(p.state, p.count ? 'measured' : 'out_of_scope', p.name);
  const price = buildProvinceModel(every, provincesGeo, {metric: 'price', cohortProvinces, priceRamp});
  for (const p of price.provinces) if (p.count) { assert.equal(p.state, p.priceN ? 'measured' : 'no_data', p.name); assert.equal(p.few, p.priceN > 0 && p.priceN < PRICE_FEW_N, p.name); }
});

test('level words follow the province: เขต in Bangkok, อำเภอ elsewhere', () => {
  assert.deepEqual(levelWords('BKK'), {area: 'เขต'});
  assert.deepEqual(levelWords('UBN'), {area: 'อำเภอ'});
  assert.equal(areaLabel(index.byId.get('3401')), 'อำเภอเมืองอุบลราชธานี');
});
