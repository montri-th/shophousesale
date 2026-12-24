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
import {filterRows, PRICE_MIN_N, measuredPrice} from '../js/model.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildProvinceModel} from '../js/provinces.js';
import {PRICE_SCALE, COUNT_SCALE} from '../js/scales.js';

const {data, index, provincesGeo} = load();
const every = filterRows(data.rows, {});

test('first finding (count): the district with the most listings in the one province that leads, as a count of the whole selection', () => {
  const a = summarizeAreaInsight(every, index);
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

test('first finding (price): districts with a median only from enough asking amounts; never a median of a few', () => {
  const p = summarizeAreaInsight(every, index, {metric: 'price'});
  assert.equal(p.metric, 'price');
  assert.equal(p.minN, PRICE_MIN_N);
  for (const a of p.areas) assert.ok(a.priceN >= PRICE_MIN_N && a.value > 0, `${a.name}: n = ${a.priceN}`);
  assert.equal(p.national.n, every.filter(r => measuredPrice(r) != null).length);
});

test('the focus never cuts through a tie; a province where every district holds the same value is “spread”; no single province → no focus', () => {
  const ubon = index.areas.filter(a => a.province === 'UBN').slice(0, 6).map(a => a.id), other = index.areas.find(a => a.province === 'RET').id;
  const row = (area, i) => ({id: `t${area}-${i}`, area, province: index.byId.get(area).province, ask: null, latitude: null, longitude: null, cohort: 'review'});
  const many = (area, n) => Array.from({length: n}, (_, i) => row(area, i));
  // 4, then two tied at 2, above 1: the cut after three is above the tie.
  const tie = [...many(ubon[0], 4), ...many(ubon[1], 2), ...many(ubon[2], 2), ...many(ubon[3], 1)];
  assert.deepEqual(summarizeAreaInsight(tie, index).areas.map(a => a.id).sort(), [ubon[0], ubon[1], ubon[2]].sort(), 'the two tied at 2 both join (ties are ordered by name)');
  assert.equal(summarizeAreaInsight(tie, index).areas[0].id, ubon[0]);
  // a fourth joins the tie at 2 (four districts, one left out): the tie joins.
  const tie4 = [...tie, row(ubon[3], 9), ...many(ubon[4], 1)];
  assert.deepEqual(summarizeAreaInsight(tie4, index).areas.map(a => a.id).sort(), [ubon[0], ubon[1], ubon[2], ubon[3]].sort());
  // five tied at 2 under the first: the extended focus would be five, so only the first (above them) is the focus.
  const tie5 = [...tie4, ...many(ubon[5], 2), row(ubon[4], 9)];
  assert.deepEqual(summarizeAreaInsight(tie5, index).areas.map(a => a.id), [ubon[0]]);
  const spread = ubon.slice(0, 4).flatMap(id => many(id, 2));
  const s = summarizeAreaInsight(spread, index);
  assert.deepEqual(s.areas, []);
  assert.deepEqual(s.spread, {areas: 4, value: 2});
  // two provinces with the same, highest number: no focus, the finding says how the listings are spread
  const split = [...many(ubon[0], 2), ...many(other, 2)];
  const t = summarizeAreaInsight(split, index);
  assert.equal(t.home, '');
  assert.deepEqual(t.areas, []);
  assert.deepEqual([t.provinceSpread.provinces, t.provinceSpread.value, t.provinceSpread.tied.length], [2, 2, 2]);
  // one listing in one district: one district, numerator and denominator both 1 — never a share of a market
  const one = summarizeAreaInsight(many(ubon[0], 1), index);
  assert.deepEqual([one.areas.length, one.value, one.total], [1, 1, 1]);
  assert.deepEqual(summarizeAreaInsight([], index).areas, []);
});

test('the finding follows the filters: a province, a status, nothing', () => {
  const listed = filterRows(data.rows, {cohort: 'listed'});
  assert.equal(summarizeAreaInsight(listed, index).total, listed.length);
  const province = every[0].province;
  const inProvince = filterRows(data.rows, {province});
  assert.ok(summarizeAreaInsight(inProvince, index).areas.every(a => a.province === province));
  assert.equal(summarizeAreaInsight(filterRows(data.rows, {search: 'ไม่มีคำนี้ในข้อมูล zzz'}), index).total, 0);
});

test('district model (EVID-05): where the dataset holds no listing is out of scope, never a zero; price: fewer amounts than the minimum is no data', () => {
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
  const price = buildAreaModel(every, index, {metric: 'price', cohortAreas});
  for (const a of price.areas) {
    if (!a.count) assert.equal(a.state, 'out_of_scope', a.name);
    else if (a.priceN < PRICE_MIN_N) assert.equal(a.state, 'no_data', a.name);
    else { assert.equal(a.state, 'measured', a.name); assert.ok(PRICE_SCALE.lut.includes(a.fill)); }
  }
});

test('province frames total listings per province (count) and carry a median only from enough amounts (price)', () => {
  const cohortProvinces = new Set(every.map(r => r.province));
  const count = buildProvinceModel(every, provincesGeo, {metric: 'count', cohortProvinces});
  assert.equal(count.provinces.length, 77);
  assert.equal(count.provinces.reduce((n, p) => n + p.count, 0), every.length);
  for (const p of count.provinces) assert.equal(p.state, p.count ? 'measured' : 'out_of_scope', p.name);
  const price = buildProvinceModel(every, provincesGeo, {metric: 'price', cohortProvinces});
  for (const p of price.provinces) if (p.count) assert.equal(p.state, p.priceN >= PRICE_MIN_N ? 'measured' : 'no_data', p.name);
});

test('level words follow the province: เขต in Bangkok, อำเภอ elsewhere', () => {
  assert.deepEqual(levelWords('BKK'), {area: 'เขต'});
  assert.deepEqual(levelWords('UBN'), {area: 'อำเภอ'});
  assert.equal(areaLabel(index.byId.get('3401')), 'อำเภอเมืองอุบลราชธานี');
});
