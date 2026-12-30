/**
 * A price against its surroundings (js/price-compare.js and the block of js/panel.js): the same three figures for the place, its
 * province and the country, one labelled inference, and silence where there are too few prices. The figures of every district,
 * province and listing of the shipped file are recomputed here from the rows, in plain steps, and set against the module's.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {load, text} from './helpers.js';
import {comparePrices, NEAR_SHARE, SAY_MIN_N} from '../js/price-compare.js';
import {compareBlock, readingText, renderArea, renderListing} from '../js/panel.js';
import {buildAreaProfile, buildListingDetail} from '../js/profile-model.js';
import {filterRows, provinceName, unitPriceOf, unitWords, DEFAULT_METRIC} from '../js/model.js';
import {setLanguage} from '../js/words.js';
import {DATASET} from '../js/dataset.js';

const {data, index} = load(), all = filterRows(data.rows, {}), priced = all.filter(r => unitPriceOf(r) != null);
const inEnglish = fn => { setLanguage('en'); try { return fn(); } finally { setLanguage('th'); } };
const ctxOf = () => ({meta: data.meta, unit: unitWords(DEFAULT_METRIC), index, cohort: '', hasPrices: data.hasPrices, hasPoints: data.hasPoints, hasFloors: data.hasFloors, reasons: data.reviewReasons});
const middle = list => { const v = [...list].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const row = (id, unitAsk, area = 'A1', province = 'AAA') => ({id, unitAsk, area, province, date: '2026-12-01', ask: unitAsk});
const n = v => new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0}).format(Math.round(v));

test('three levels, the same figures: the place on view, its province, the country', () => {
  const rows = [row('a', 5000), row('b', 9000), row('c', 7000, 'A2'), row('d', 20000, 'B1', 'BBB'), {...row('e', null), ask: 12000}];
  const c = comparePrices(rows, {area: 'A1', province: 'AAA'});
  assert.deepEqual(c.levels.map(l => [l.id, l.stats.n, l.stats.median, l.stats.min, l.stats.max]), [['area', 2, 7000, 5000, 9000], ['province', 3, 7000, 5000, 9000], ['country', 4, 8000, 5000, 20000]]);
  assert.deepEqual([c.min, c.max], [5000, 20000]);
  assert.deepEqual(comparePrices(rows, {province: 'BBB'}).levels.map(l => l.id), ['province', 'country']);
  assert.equal(comparePrices([{...row('x', null)}], {province: 'AAA'}), null, 'no price anywhere: nothing to set side by side');
  assert.deepEqual(comparePrices([row('a', 5000), row('b', 9000, 'B1', 'BBB')], {area: 'A1', province: 'AAA'}).levels.map(l => l.same), [false, true, false], 'the only priced district of a province: the same listings, said so');
});

test('the reading: against the nearest wider level that holds more prices, and what a budget at its median reaches here', () => {
  const rows = [row('a', 10000), row('b', 12000), row('c', 20000), row('d', 6000, 'A2'), row('e', 7000, 'A2'), row('f', 30000, 'B1', 'BBB'), row('g', 32000, 'B1', 'BBB')];
  const up = comparePrices(rows, {area: 'A1', province: 'AAA'}).reading;
  assert.deepEqual([up.base, up.ref, up.side, up.within, up.of], ['area', 'province', 'higher', 1, 3]);
  assert.ok(Math.abs(up.diff - (12000 / 10000 - 1)) < 1e-9);
  const down = comparePrices(rows, {area: 'A2', province: 'AAA'}).reading;
  assert.deepEqual([down.side, down.within, down.of], ['lower', 2, 2]);
  const only = comparePrices(rows, {area: 'B1', province: 'BBB'}).reading;
  assert.equal(only.ref, 'country', 'a province whose prices are all of this district is no reference');
  const near = comparePrices([row('a', 10000), row('b', 10000), row('c', 10500, 'A2'), row('d', 10900, 'A2')], {area: 'A1', province: 'AAA'}).reading;
  assert.equal(near.side, 'near'); assert.ok(Math.abs(near.diff) < NEAR_SHARE);
});

test('silent with fewer than two prices on either side', () => {
  assert.equal(SAY_MIN_N, 2);
  const rows = [row('a', 10000), row('b', 12000, 'A2'), row('c', 9000, 'A2')];
  assert.equal(comparePrices(rows, {area: 'A1', province: 'AAA'}).reading, null, 'one price says nothing about a place');
  assert.equal(comparePrices([row('a', 10000), row('b', 12000)], {area: 'A1', province: 'AAA'}).reading, null, 'no wider level holds another price');
  assert.equal(comparePrices(rows, {area: 'A3', province: 'AAA'}).reading, null);
  const html = compareBlock(comparePrices(rows, {area: 'A1', province: 'AAA'}), {area: {id: 'A1', name: 'ก', nameEn: 'A', province: 'AAA'}, province: 'AAA'});
  assert.match(html, /class="price-compare"/); assert.doesNotMatch(html, /cmp-reading|ข้ออนุมาน/, 'the figures stay, the sentence does not');
});

test('a listing is set against others, never against itself', () => {
  const rows = [row('a', 10000), row('b', 20000, 'A2'), row('c', 5000, 'B1', 'BBB'), row('d', 40000, 'B1', 'BBB')];
  const lone = comparePrices(rows, {row: rows[0], area: 'A1', province: 'AAA'});
  assert.deepEqual([lone.levels.map(l => l.id), lone.alone, lone.reading.ref, lone.reading.within, lone.reading.of], [['listing', 'province', 'country'], 'area', 'province', 1, 2]);
  const top = comparePrices(rows, {row: rows[3], area: 'B1', province: 'BBB'});
  assert.deepEqual([top.alone, top.reading.ref, top.reading.side, top.reading.within, top.reading.of], ['', 'area', 'higher', 1, 2]);
  assert.equal(comparePrices(rows.slice(0, 1), {row: rows[0], area: 'A1', province: 'AAA'}).reading, null);
});

test('shipped: every district, province and listing reads the figures of its own rows, in both languages', () => {
  const ctx = ctxOf(), areaIds = [...new Set(all.map(r => r.area).filter(Boolean))], codes = [...new Set(all.map(r => r.province))];
  let said = 0;
  const check = (c, members, own = null) => {
    const by = Object.fromEntries(c.levels.map(l => [l.id, l]));
    for (const [id, list] of Object.entries(members)) {
      if (!by[id]) continue;
      const v = list.map(unitPriceOf).filter(x => x != null);
      assert.equal(by[id].stats.n, v.length);
      if (v.length) assert.deepEqual([by[id].stats.median, by[id].stats.min, by[id].stats.max], [middle(v), Math.min(...v), Math.max(...v)]);
    }
    const x = c.reading;
    if (!x) return;
    said++;
    const mine = own ? [unitPriceOf(own)] : members[x.base].map(unitPriceOf).filter(v => v != null), ref = members[x.ref].map(unitPriceOf).filter(v => v != null), m = middle(ref);
    assert.ok(mine.length >= (own ? 1 : 2) && ref.length >= 2);
    assert.ok(Math.abs(x.diff - (middle(mine) / m - 1)) < 1e-9);
    assert.equal(x.within, own ? ref.filter(v => (x.side === 'higher' ? v >= mine[0] : v <= mine[0])).length : mine.filter(v => v <= m).length);
    assert.equal(x.of, own ? ref.length : mine.length);
    for (const say of [readingText(x, 'ที่หนึ่ง'), inEnglish(() => readingText(x, 'Somewhere'))]) {
      assert.doesNotMatch(say, /NaN|undefined|null|Infinity/, say);
      assert.ok(say.includes(x.of.toLocaleString('en-US')), say);
    }
    assert.doesNotMatch(inEnglish(() => readingText(x, 'Somewhere')), /[\u0E01-\u0E4E]/);
    assert.equal(/ข้อมูลยังน้อย/.test(readingText(x, '')), x.of < 5, 'few listings are said to be few');
  };
  for (const id of areaIds) {
    const province = index.byId.get(id).province, members = {area: all.filter(r => r.area === id), province: all.filter(r => r.province === province), country: all};
    const compare = comparePrices(all, {area: id, province});
    check(compare, members);
    const html = renderArea(buildAreaProfile(all, id, index, data.groups, {}), () => '', {...ctx, compare});
    for (const l of compare.levels) if (l.stats.n) assert.ok(text(html).includes(n(l.stats.median)), `${id}: ${l.id}`);
    assert.equal(/ข้ออนุมาน/.test(text(html)), Boolean(compare.reading), id);
  }
  for (const code of codes) check(comparePrices(all, {province: code}), {province: all.filter(r => r.province === code), country: all});
  for (const r of priced) {
    const members = {area: all.filter(x => x.area === r.area), province: all.filter(x => x.province === r.province), country: all}, compare = comparePrices(all, {row: r, area: r.area, province: r.province});
    check(compare, members, r);
    const html = renderListing(buildListingDetail(r, {scopeRows: all, index, groups: data.groups, dups: data.dups}), {...ctx, compare});
    assert.match(html, /data-level="listing"/); assert.match(html, /data-level="country"/);
    if (compare.alone) assert.match(text(html), /ยังไม่มีราคาอื่นให้เทียบ/, r.id);
  }
  assert.ok(said > 0, 'the file holds prices enough to say something');
});

test('the block: a labelled inference, no colour without the price measure, a range named by its ends, nothing for the country alone', () => {
  const code = [...new Set(priced.map(r => r.province))].map(p => [p, priced.filter(r => r.province === p).length]).sort((a, b) => b[1] - a[1])[0][0];
  const c = comparePrices(all, {province: code}), html = compareBlock(c, {province: code, fillOf: () => '#123456'}), said = text(html);
  assert.match(html, /<table[^>]*>[\s\S]*<th scope="row">/);
  assert.ok(said.includes(provinceName(code)) && said.includes('ทั้งประเทศ') && said.includes(DATASET.perUnitTh));
  assert.match(html, /<span class="evidence-tag">ข้ออนุมาน<\/span>/);
  assert.match(html, /cmp-mid" style="left:[\d.]+%;background:#123456"/);
  assert.doesNotMatch(compareBlock(c, {province: code}), /background:/);
  for (const m of html.matchAll(/left:([\d.]+)%(?:;width:([\d.]+)%)?/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) + Number(m[2] || 0) <= 100.01, m[0]);
  assert.match(inEnglish(() => compareBlock(comparePrices(all, {province: code}), {province: code})), /<span class="evidence-tag">Inference<\/span>/);
  assert.equal(compareBlock(comparePrices(all, {})), '', 'the country has nothing wider to stand against');
  assert.equal(compareBlock(null), '');
});
