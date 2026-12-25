/**
 * The price per unit through the page: what a row adds to a median, how its amount and its date are said, one colour per
 * price everywhere, and the strip plot that shows every listing behind a median.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './helpers.js';
import {filterRows, unitPriceOf, isAmountOnly, priceStats, evidenceText, fromListings, noUnitPrice, valueOf, DEFAULT_METRIC, DATE_BASES, UNITS_BASES} from '../js/model.js';
import {listOrder} from '../js/profile-model.js';
import {amountText, madeText, rangeText, listingList, unitPriceText, buildingText, HOUSE_NOT_CONFIRMED, NO_BUILDING} from '../js/panel.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildProvinceModel} from '../js/provinces.js';
import {buildFixedRamp, classify} from '../js/scales.js';
import {fillOf} from '../js/pins.js';
import {stripModel, priceAxis, DOT_GAP} from '../js/chart-model.js';
import {setLanguage, shortBaht} from '../js/words.js';
import {DATASET} from '../js/dataset.js';

const {data, index, provincesGeo} = load(), k = data.meta.counts, every = filterRows(data.rows, {});
const ramp = buildFixedRamp(every.map(unitPriceOf)), look = {metric: 'price', ramp};
const inEnglish = fn => { setLanguage('en'); try { return fn(); } finally { setLanguage('th'); } };
const row = (o = {}) => ({id: 'x', ask: 16000, unitAsk: 8000, priceUnits: 2, unitsBasis: 'stated', frontage: null, date: '2026-09-23', dateBasis: 'listed', siteKind: 'portal', ...o});

test('one listing is enough for a median; n is never hidden; an amount for unknown units is in none', () => {
  assert.equal(DEFAULT_METRIC, 'price');
  assert.deepEqual(priceStats([row()]), {n: 1, median: 8000, min: 8000, max: 8000, q1: 8000, q3: 8000, amountOnly: 0});
  assert.equal(valueOf({count: 3, priceN: 1, priceMedian: 8000}), 8000);
  assert.equal(valueOf({count: 3, priceN: 0, priceMedian: null}), null);
  const whole = row({unitAsk: null, priceUnits: null, unitsBasis: ''});
  assert.equal(unitPriceOf(whole), null);
  assert.ok(isAmountOnly(whole));
  assert.deepEqual([priceStats([row(), whole]).n, priceStats([row(), whole]).amountOnly], [1, 1]);
  assert.equal(unitPriceOf(row({date: ''})), null, 'a price without any date is not compared');
  assert.equal(fromListings(1), 'จาก 1 ประกาศ');
  assert.deepEqual(inEnglish(() => [fromListings(1), fromListings(3)]), ['from 1 listing', 'from 3 listings']);
  assert.equal(noUnitPrice(), 'ยังไม่มีราคาต่อคูหา');
  assert.equal(priceStats(every).n, k.unitPriced);
});

test('the words of an amount: per unit with how the units are known, or the whole listing said as such', () => {
  const unit = DATASET.perUnitTh, whole = DATASET.priceUnitTh;
  assert.equal(amountText(row()), `8,000 ${unit}`);
  assert.equal(madeText(row()), `ทั้งประกาศ 16,000 ${whole} ÷ 2 คูหา (ตามที่ประกาศระบุ)`);
  assert.equal(madeText(row({ask: 8000, priceUnits: 1, unitsBasis: 'frontage_4m', frontage: 4.4})), '1 คูหา (คิดจากหน้ากว้าง 4.4 ม. ÷ 4 ม.)');
  assert.equal(madeText(row({unitsBasis: 'photo_count'})), `ทั้งประกาศ 16,000 ${whole} ÷ 2 คูหา (ทีมวิจัยนับจากภาพอาคาร)`);
  const only = row({ask: 15000, unitAsk: null, priceUnits: null, unitsBasis: ''});
  assert.equal(amountText(only), `ทั้งประกาศ 15,000 ${whole} · ไม่ทราบจำนวนคูหา`);
  assert.equal(madeText(only), '');
  assert.equal(amountText(row({ask: null, unitAsk: null})), '');
  assert.match(inEnglish(() => amountText(only)), /^whole listing 15,000 .* number of units not known$/);
  assert.equal(rangeText({n: 3, min: 5000, max: 9000}), '5,000–9,000');
  assert.equal(rangeText({n: 1, min: 5000, max: 5000}), '5,000');
  assert.deepEqual(UNITS_BASES, ['stated', 'photo_count', 'frontage_4m']);
  assert.deepEqual([shortBaht(5500), shortBaht(3600000), shortBaht(12000000)], ['5,500', '3.6 ล.', '12 ล.']);
  assert.equal(inEnglish(() => shortBaht(3600000)), '3.6M');
  for (const r of data.rows) if (r.unitsBasis) assert.ok(madeText(r), `${r.id}: a price per unit says how it was made`);
});

test('the words of a date say what it is; no listing with a dated or live page reads as undated', () => {
  assert.equal(evidenceText(row()), 'ลงประกาศ 23 ก.ย. 2569');
  assert.equal(evidenceText(row({dateBasis: 'updated'})), 'แก้ประกาศ 23 ก.ย. 2569');
  assert.equal(evidenceText(row({dateBasis: 'sv_image', date: '2026-07', siteKind: 'street'})), 'ป้ายในภาพถนน ก.ค. 2569');
  assert.equal(evidenceText(row({dateBasis: 'page_live', date: '2026-12-18'})), 'หน้าประกาศยังเปิดเมื่อ 18 ธ.ค. 2569');
  assert.deepEqual(inEnglish(() => [evidenceText(row()), evidenceText(row({dateBasis: 'sv_image', date: '2026-07', siteKind: 'street'}))]), ['listed 23 Sep 2026', 'sign in a street image of Jul 2026']);
  assert.deepEqual([...DATE_BASES], ['listed', 'updated', 'sv_image', 'page_live', 'checked']);
  const starts = {listed: 'ลงประกาศ ', updated: 'แก้ประกาศ ', sv_image: 'ป้ายในภาพถนน ', page_live: 'หน้าประกาศยังเปิดเมื่อ '};
  for (const r of data.rows) {
    const said = evidenceText(r), list = listingList([r], {reasons: data.reviewReasons});
    assert.ok(said, `${r.id}: a date`);
    if (starts[r.dateBasis]) assert.ok(said.startsWith(starts[r.dateBasis]), `${r.id}: ${said}`);
    assert.doesNotMatch(said, /ไม่ระบุ/);
    assert.ok(list.includes(said), `${r.id}: the date stands in its list line`);
  }
});

test('lists: the highest price per unit first, then whole amounts, then listings without an amount', () => {
  const sorted = [...every].sort(listOrder), rank = r => (unitPriceOf(r) != null ? 0 : isAmountOnly(r) ? 1 : 2);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(rank(sorted[i]) >= rank(sorted[i - 1]), sorted[i].id);
    if (rank(sorted[i]) === 0 && rank(sorted[i - 1]) === 0) assert.ok(sorted[i].unitAsk <= sorted[i - 1].unitAsk);
  }
});

test('one price, one colour: the area of a single listing, its province, its mark and the ramp agree', () => {
  const cohortAreas = new Set(every.map(r => r.area).filter(Boolean)), cohortProvinces = new Set(every.map(r => r.province));
  const areas = buildAreaModel(every, index, {metric: 'price', cohortAreas, priceRamp: ramp}), provinces = buildProvinceModel(every, provincesGeo, {metric: 'price', cohortProvinces, priceRamp: ramp});
  let seen = 0;
  for (const r of every.filter(x => unitPriceOf(x) != null)) {
    assert.equal(fillOf(r, look), classify(r.unitAsk, ramp).fill, r.id);
    const a = areas.byId.get(r.area), p = provinces.provinces.find(x => x.code === r.province);
    if (a?.priceN === 1) { assert.equal(a.fill, fillOf(r, look), `${r.id}: the district has the colour of its one listing`); seen++; }
    if (p.priceN === 1) assert.equal(p.fill, fillOf(r, look), `${r.id}: and so has the province`);
  }
  assert.ok(seen > 0 || k.unitPriced === 0);
  // filtering the map to one province does not repaint it
  const code = every.find(r => unitPriceOf(r) != null)?.province;
  if (code) {
    const part = buildAreaModel(filterRows(data.rows, {province: code}), index, {metric: 'price', province: code, cohortAreas, priceRamp: ramp});
    for (const a of part.areas) if (a.value != null) assert.equal(a.fill, areas.byId.get(a.id).fill, a.name);
  }
});

test('strip plot: one dot per listing with a price per unit, on an axis where equal ratios are equal steps; areas without one are said apart', () => {
  const m = stripModel(every, index), dots = m.rows.flatMap(g => g.dots);
  assert.equal(dots.length, k.unitPriced);
  assert.equal(new Set(dots.map(d => d.row.id)).size, dots.length);
  assert.equal(m.level, new Set(every.map(r => r.province)).size > 1 ? 'province' : 'district');
  assert.deepEqual(m.rows.map(g => g.stats.median), m.rows.map(g => g.stats.median).sort((a, b) => b - a), 'the highest median first');
  assert.equal(m.rows.length + m.unpriced.length, m.areas);
  assert.ok(m.unpriced.every(g => g.count > 0 && !g.stats.n));
  for (const g of m.rows) {
    for (const d of g.dots) assert.ok(d.x > 0 && d.x < 100, `${d.row.id}: inside the axis (the dearest listing is not cut off)`);
    for (const lift of new Set(g.dots.map(d => d.lift))) { const xs = g.dots.filter(d => d.lift === lift).map(d => d.x); for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= DOT_GAP, `${g.name}: two dots never share a place`); }
  }
  const axis = priceAxis(5000, 42500);
  assert.ok(Math.abs((axis.at(10000) - axis.at(5000)) - (axis.at(20000) - axis.at(10000))) < 1e-9, 'a doubling takes the same distance');
  assert.ok(axis.ticks.length >= 3 && axis.ticks.length <= 6);
  assert.equal(priceAxis(0, 5), null);
  assert.ok(priceAxis(8000, 8000).ticks.length >= 1, 'a single price has an axis too');
});

test('a building says how it was found, that its house number is not confirmed, and that one row holds many units', () => {
  const pin = {pointKind: 'pin'}, road = {pointKind: 'unverified', pointFrom: 'road'};
  assert.equal(buildingText({rule: 'camera', distanceM: 11}, road), 'อาคารที่กล้องถนนหันหา');
  assert.equal(buildingText({rule: 'inside', distanceM: 0}, pin), 'อาคารที่หมุดตกอยู่');
  assert.equal(buildingText({rule: 'near', distanceM: 10.9}, pin), 'อาคารที่ใกล้หมุดที่สุด 11 ม.');
  assert.match(buildingText({rule: 'same'}, road), /อาคารเดียวกับรายการหลัก/);
  assert.equal(HOUSE_NOT_CONFIRMED(), 'ยังไม่ยืนยันเลขที่อาคาร');
  assert.equal(NO_BUILDING(), 'ยังไม่พบอาคารในแผนที่ตรงจุดนี้');
  for (const rule of ['camera', 'inside', 'near', 'same']) assert.doesNotMatch(inEnglish(() => buildingText({rule, distanceM: 5}, pin)), /[\u0E01-\u0E3A\u0E40-\u0E4E]/);
  assert.equal(unitPriceText(0), '', 'never a price of zero');
});
