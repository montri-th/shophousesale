/**
 * The views under the show-all rule (at the owner's request the page shows every listing of the research register).
 *   scope     the default view is every listing; the status filter narrows it; a duplicate is in no scope and stands
 *             under the row it repeats in every list
 *   totals    an area total never adds a duplicate; the areas and the province-only rows add up to the headline
 *   finding   the first view leads with the price per unit (median, middle half, listings, provinces), then both numbers of
 *             the register; the count measure leads with those two; never a market price or a number on the market
 *   status    every listing carries its status as the sheet states it, in lists and in its own panel
 *   position  a point that is not the listing's pin is drawn hollow and labelled “position not verified” until the map ties
 *             the listing to a building; the record says how the building was found, or that none was
 *   rights    the page says the sheet has not checked the sources and that the facts show at the owner's request
 *   language  an English view carries no Thai outside a name marked as Thai
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, loadIn, text, ROOT} from './helpers.js';
import {filterRows, summarize, unitWords, withDuplicates, checkStatus, inCohort, hasPoint, hasPin, isUnverifiedPoint, COHORTS, rowName, unitPriceOf, isAmountOnly, evidenceText, DEFAULT_METRIC} from '../js/model.js';
import {summarizeAreas} from '../js/areas.js';
import {summarizeAreaInsight} from '../js/area-insight.js';
import {buildOverview, buildAreaProfile, buildListingDetail, buildBuildingProfile, checkMixOf, listOrder} from '../js/profile-model.js';
import {renderOverview, renderArea, renderListing, renderBuilding, renderFilterChips, listingList, cohortNoun, REGISTER_NOUN, UNVERIFIED, APPROXIMATE, pointText, unitPriceText} from '../js/panel.js';
import {pointCollection, iconOf, fillOf, tieCollection, TIE_MIN_M} from '../js/pins.js';
import {isApproximate} from '../js/listing-building.js';
import {buildFixedRamp} from '../js/scales.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildProvinceModel} from '../js/provinces.js';
import {buildChartModel, areaMatrix, sourceRanking} from '../js/chart-model.js';
import {contextActions} from '../js/ask.js';
import {setLanguage} from '../js/words.js';
import {DATASET} from '../js/dataset.js';

const {data, index, provincesGeo} = load();
const english = loadIn('en');   // the same rows with the words an English page gives them
const k = data.meta.counts;
const look = {metric: 'price', ramp: buildFixedRamp(filterRows(data.rows, {}).map(unitPriceOf))};
const scope = (f = {}) => filterRows(data.rows, f);
/** A number as the page writes it, thousands separated. */
const n = v => Math.round(v).toLocaleString('en-US');
const ctxOf = (cohort = '', metric = DEFAULT_METRIC) => {
  const rows = scope({cohort}), every = scope({});
  return {meta: data.meta, unit: unitWords(metric), index, cohort, hasPrices: data.hasPrices, hasPoints: data.hasPoints, hasFloors: data.hasFloors, fill: r => fillOf(r, look),
    countRule: data.meta.countRule.th, countNote: cohort ? '' : data.meta.show.th, reasons: data.reviewReasons,
    passing: rows.filter(r => r.cohort === 'listed').length,
    checkMix: checkMixOf(every, data.reviewReasons, data.rows.filter(r => r.dupOf).length),
    reasonLabel: id => data.reviewReasons.find(x => x.id === id)?.label || id};
};
const overviewOf = (cohort = '', metric = DEFAULT_METRIC, focusMode = 'auto') => {
  const rows = scope({cohort});
  const insight = summarizeAreaInsight(rows, index, {metric});
  const focus = focusMode === 'auto' && insight.areaIds.length ? rows.filter(r => insight.areaIds.includes(r.area)) : rows;
  return renderOverview({insight, summary: summarize(focus), overview: buildOverview(rows, index, {groups: data.groups, metric, reasons: data.reviewReasons}),
    focusMode: focusMode === 'auto' && !insight.areaIds.length ? 'none' : focusMode, ctx: ctxOf(cohort, metric)});
};
const inEnglish = fn => { setLanguage('en'); try { return fn(); } finally { setLanguage('th'); } };
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E4E]/;
/** The Thai left in an English view once the names marked as Thai are taken out. */
const thaiLeft = html => text(String(html).replace(/<span lang="th" translate="no">[^<]*<\/span>/g, ' ').replace(/<p class="subtle" lang="th" translate="no">[^<]*<\/p>/g, ' ')
  .replace(/\s(?:title|aria-label)="[^"]*"/g, m => (THAI.test(m) ? ` data-thai-attr="${m.replace(/"/g, '')}"` : ' '))).split(' ').filter(w => THAI.test(w));

test('scope: the default view is every listing of the file; the status filter narrows it; a duplicate is in no scope', () => {
  const every = scope({});
  assert.equal(every.length, k.listings, 'the default view = every listing the page counts');
  assert.ok(every.every(r => r.province), 'every one names a province');
  assert.equal(every.filter(r => r.dupOf).length, 0, 'a duplicate is never in a scope');
  assert.equal(withDuplicates(every, data.dups).length, data.rows.length, 'with the duplicates under their rows, every row of the file is on the page');
  assert.equal(scope({cohort: 'listed'}).length, k.listed);
  assert.equal(scope({cohort: 'review'}).length, k.review);
  assert.equal(scope({cohort: 'listed'}).length + scope({cohort: 'review'}).length, every.length, 'pass + wait = every listing');
  for (const [reason, n] of Object.entries(k.reviewBy)) assert.equal(scope({cohort: `review:${reason}`}).length, n, reason);
  assert.equal(scope({cohort: 'review:duplicate'}).length, k.duplicates, 'the duplicates have a view of their own');
  assert.deepEqual([...COHORTS], ['listed', 'review', 'review:needs_check', 'review:street_sign', 'review:older', 'review:duplicate']);
  // a duplicate stands right after the row it repeats
  const shown = withDuplicates([...every].sort(listOrder), data.dups);
  for (const [i, r] of shown.entries()) if (r.dupOf) { let j = i - 1; while (shown[j].dupOf) j--; assert.equal(shown[j].id, r.dupOf, `${r.id} stands under ${r.dupOf}`); }
  assert.equal(inCohort({cohort: 'review', review: 'duplicate', dupOf: 'x'}, ''), false);
  assert.equal(inCohort({cohort: 'review', review: 'duplicate', dupOf: 'x'}, 'review'), false, 'a duplicate does not wait for a check: it is the same building');
});

test('totals: districts, provinces, charts and the map model never add a duplicate; they add up to the headline', () => {
  const every = scope({});
  const areas = summarizeAreas(every, index);
  const placed = areas.reduce((n, a) => n + a.count, 0), provinceOnly = every.filter(r => !r.area).length;
  assert.equal(placed + provinceOnly, k.listings);
  assert.equal(provinceOnly, k.provinceOnly);
  const provinces = buildProvinceModel(every, provincesGeo, {metric: 'count'}).provinces;
  assert.equal(provinces.reduce((n, p) => n + p.count, 0), k.listings);
  assert.equal(provinces.filter(p => p.count > 0).length, k.provinces);
  const model = buildAreaModel(every, index, {metric: 'count', cohortAreas: new Set(every.map(r => r.area).filter(Boolean))});
  assert.equal(model.areas.reduce((n, a) => n + a.count, 0), placed);
  assert.equal(buildChartModel(every, index, data.groups).totalRows, k.listings);
  assert.equal(sourceRanking(every).total, k.listings);
  assert.equal(areaMatrix(every, index, data.groups).cells.reduce((n, c) => n + c.value, 0) <= placed, true);
  // the district of a duplicate counts its building once, and lists both rows
  for (const [parentId, dups] of data.dups) {
    const parent = data.rows.find(r => r.id === parentId);
    if (!parent.area) continue;
    const profile = buildAreaProfile(every, parent.area, index, data.groups, {reasons: data.reviewReasons, dups: data.dups});
    assert.equal(profile.count, every.filter(r => r.area === parent.area).length);
    assert.equal(profile.rows.length, profile.count + [...data.dups].filter(([id]) => every.find(r => r.id === id)?.area === parent.area).reduce((n, [, d]) => n + d.length, 0));
    assert.ok(dups.every(d => profile.rows.some(r => r.id === d.id)), 'the duplicate is in the district’s list');
  }
});

const aha = html => html.split('<section class="metrics"')[0];
test('first view: the median price per unit leads, with the middle half, the listings and the provinces behind it, then both numbers of the register', () => {
  assert.equal(DEFAULT_METRIC, 'price');
  const p = summarizeAreaInsight(scope({}), index), n = v => Math.round(v).toLocaleString('en-US'), html = overviewOf(), th = text(aha(html));
  if (p.stats.n) {
    assert.match(th, new RegExp(`^ข้อค้นพบ · ${DATASET.priceTh} ${n(p.stats.median)} ${DATASET.perUnitTh} · ค่ากลาง`), th.slice(0, 120));
    if (p.stats.n >= 4) assert.ok(th.includes(`ครึ่งหนึ่งอยู่ระหว่าง ${n(p.stats.q1)}–${n(p.stats.q3)}`), th);
    assert.ok(th.includes(`จาก ${n(p.stats.n)} ประกาศใน ${p.pricedProvinces} จังหวัด`), th);
  }
  if (p.stats.amountOnly) assert.ok(th.includes(`${n(p.stats.amountOnly)} ประกาศบอกราคาทั้งประกาศแต่ไม่ทราบจำนวนคูหา`), 'what the median leaves out is said');
  if (p.extremes) {
    for (const a of [p.extremes.low, p.extremes.high]) assert.ok(th.includes(`${n(a.priceMedian)} จาก ${n(a.priceN)} ประกาศ`), a.name);
    // the lowest and the highest are of the provinces with three prices or more, and the sentence says so: a province with one may be lower
    assert.ok(th.includes(`เทียบ ${p.extremes.of} จังหวัดที่มีราคา 3 ประกาศขึ้นไป · ค่ากลางต่ำสุด`), th);
  }
  // both numbers of the register stand in the same finding
  assert.ok(th.includes(`${n(k.listings)} ประกาศที่เก็บได้ · ตรวจแล้ว ${n(k.listed)} · รอตรวจ ${n(k.review)}`), th);
  assert.doesNotMatch(th, /ราคาตลาด|ค่าเช่าตลาด|ราคาเฉลี่ย|ราคาประเมิน|ยังไม่มีพื้นที่|ครบ 5/, 'an asking price, never a market price; no area waits for a fifth price');
  const en = inEnglish(() => text(aha(overviewOf())));
  if (p.stats.n) assert.ok(en.includes(`from ${n(p.stats.n)} listing`) && en.includes(DATASET.perUnitEn) && /median/.test(en), en);
  assert.match(en, new RegExp(`${n(k.listings)} listings collected · ${n(k.listed)} checked · ${n(k.review)} waits? for a check`));
  assert.doesNotMatch(en, /market/i);
  // every province with a price is in the list with its n, those without one are said as such
  const areas = buildProvinceModel(scope({}), provincesGeo, {metric: 'price', priceRamp: look.ramp}).provinces.filter(x => x.count);
  const listed = text(renderOverview({insight: p, summary: summarize(scope({})), overview: buildOverview(scope({}), index, {groups: data.groups, reasons: data.reviewReasons}), focusMode: 'none', provinces: areas, ctx: ctxOf()}));
  for (const a of areas) assert.ok(a.priceN ? listed.includes(`จาก ${n(a.priceN)} ประกาศ`) : listed.includes('ยังไม่มีราคาต่อคูหา'), a.name);
});

test('count measure: both numbers side by side — the listings collected and those checked — never the market', () => {
  const th = text(overviewOf('', 'count'));
  assert.match(th, new RegExp(`^ภาพรวม ${n(k.listings)} ประกาศที่เก็บได้ · ตรวจแล้ว ${n(k.listed)} · รอตรวจ ${n(k.review)}`), th.slice(0, 120));
  assert.equal(REGISTER_NOUN(), 'ประกาศที่เก็บได้');
  const en = inEnglish(() => text(overviewOf('', 'count')));
  assert.match(en, new RegExp(`^Overview ${n(k.listings)} listings collected · ${n(k.listed)} checked · ${n(k.review)} waits? for a check`), en.slice(0, 140));
  // the first finding is a count of the same total, with its denominator
  const insight = summarizeAreaInsight(scope({}), index, {metric: 'count'});
  if (insight.areas.length) assert.match(th, new RegExp(`${n(insight.value)} จาก ${n(k.listings)} อยู่ใน`));
  assert.equal(insight.total, k.listings);
  // no headline of any status view reads as the market
  for (const cohort of ['', 'listed', 'review']) for (const metric of ['price', 'count']) {
    const head = text(aha(overviewOf(cohort, metric)));
    assert.doesNotMatch(head, /ทั้งตลาด|ทั่วประเทศ|ในประเทศไทยมี|อาคารพาณิชย์ทั้งหมด/, `${cohort} ${metric}`);
    assert.doesNotMatch(head, /undefined|NaN|null/, `${cohort} ${metric}`);
  }
  assert.match(text(overviewOf('listed', 'count')), new RegExp(`จาก ${n(k.listed)} ประกาศที่ตรวจแล้ว|${n(k.listed)} ประกาศที่ตรวจแล้ว|ของ ประกาศที่ตรวจแล้ว|ของประกาศที่ตรวจแล้ว`));
  assert.equal(cohortNoun('review'), 'ประกาศที่รอตรวจ');
});

test('status: the section names every status with its filter, the duplicates and what is not shown', () => {
  const html = overviewOf();
  const section = html.slice(html.indexOf('data-section="status"'), html.indexOf('</section>', html.indexOf('data-section="status"')));
  assert.match(section, /data-action="filter-cohort" data-value="listed"/);
  for (const [reason, n] of Object.entries(k.reviewBy)) if (n) assert.match(section, new RegExp(`data-action="filter-cohort" data-value="review:${reason}"`), reason);
  assert.match(text(section), new RegExp(`ตรวจแล้ว ${n(k.listed)} จาก ${n(k.listings)} ประกาศ`));
  if (k.duplicates) assert.match(text(section), new RegExp(`ประกาศซ้ำของอาคารเดียวกัน ${k.duplicates} ประกาศ แสดงใต้ประกาศหลัก ไม่นับซ้ำ`));
  const mix = checkMixOf(scope({}), data.reviewReasons, k.duplicates);
  assert.deepEqual([mix.total, mix.listed, mix.waiting, mix.duplicates], [k.listings, k.listed, k.review, k.duplicates]);
  assert.deepEqual(Object.fromEntries(mix.waits.map(w => [w.id, w.count])), {older: k.reviewBy.older, street_sign: k.reviewBy.street_sign, needs_check: k.reviewBy.needs_check});
});

test('status: every listing says how far it was checked — in a list and in its own panel, Thai and English', () => {
  const every = withDuplicates(scope({}), data.dups);
  const list = listingList(every, {reasons: data.reviewReasons});
  for (const r of every) {
    const s = checkStatus(r, data.reviewReasons);
    assert.ok(s.label && s.short, r.id);
    assert.equal(s.passes, r.cohort === 'listed');
    const item = list.slice(list.indexOf(`data-id="${r.id}"`), list.indexOf('</li>', list.indexOf(`data-id="${r.id}"`)));
    assert.ok(text(item).includes(s.short), `${r.id}: the list says “${s.short}”`);
    if (r.dupOf) assert.match(item, /↳ ซ้ำ ·/, `${r.id}: marked as a duplicate`);
  }
  const words = new Set(every.map(r => checkStatus(r, data.reviewReasons).label));
  assert.ok(words.has('ตรวจแล้ว'));
  assert.ok([...words].every(w => w === 'ตรวจแล้ว' || /^รอตรวจ: |^ประกาศซ้ำ/.test(w)), [...words].join(' | '));
  // no status word claims more than the sheet states
  for (const w of words) assert.doesNotMatch(w, /ยืนยันแล้ว|เปิดอยู่|ทางการ|ว่างอยู่/);
  for (const r of [every.find(x => x.cohort === 'listed'), every.find(x => x.cohort === 'review' && !x.dupOf), every.find(x => x.dupOf)].filter(Boolean)) {
    const detail = buildListingDetail(r, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null});
    const th = renderListing(detail, ctxOf());
    assert.ok(text(th).includes(checkStatus(r, data.reviewReasons).label), r.id);
    assert.match(th, new RegExp(`data-status="${checkStatus(r, data.reviewReasons).id}"`));
    if (r.dupOf) { assert.match(th, /data-duplicate="of"/); assert.match(th, new RegExp(`data-action="select-listing" data-id="${r.dupOf}"`), 'a duplicate links to the row it repeats'); }
    const e = english.data, er = e.rows.find(x => x.id === r.id);
    const en = inEnglish(() => renderListing(buildListingDetail(er, {scopeRows: filterRows(e.rows, {}), index: english.index, groups: e.groups, dups: e.dups, parent: er.dupOf ? e.rows.find(x => x.id === er.dupOf) : null}),
      {...ctxOf(), reasons: e.reviewReasons, countRule: data.meta.countRule.en}));
    assert.match(text(en), r.cohort === 'listed' ? /Checked/ : r.dupOf ? /Second listing of the same building/ : /Waiting for a check: /);
  }
  // a row that has duplicates lists them
  for (const [parentId] of data.dups) {
    const parent = data.rows.find(r => r.id === parentId);
    assert.match(renderListing(buildListingDetail(parent, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups}), ctxOf()), /data-duplicate="list"/);
  }
});

test('position: a point that is not the listing’s pin is drawn hollow and labelled “position not verified”', () => {
  const withPoints = data.rows.filter(hasPoint);
  assert.equal(withPoints.filter(hasPin).length, k.points.pin);
  assert.equal(withPoints.filter(isUnverifiedPoint).length, k.points.unverified);
  const fc = pointCollection(withPoints);
  assert.equal(fc.features.length, withPoints.length, 'every recorded point is drawn');
  for (const [i, f] of fc.features.entries()) assert.equal(f.properties.r, hasPin(withPoints[i]) ? 1 : 0, `${withPoints[i].id}: filled only for the listing’s pin`);
  for (const [i, f] of fc.features.entries()) assert.equal(f.properties.i, iconOf(withPoints[i]) , withPoints[i].id);
  for (const r of withPoints) assert.equal(/-hollow$/.test(iconOf(r)), !hasPin(r), `${r.id}: hollow is the open outline of the same cue`);
  assert.match(readFileSync(join(ROOT, 'js/pins.js'), 'utf8'), /classList\.toggle\('is-hollow', hollow\)/);
  assert.match(readFileSync(join(ROOT, 'styles.css'), 'utf8'), /\.store-pin\.is-hollow \.cue-shape \{ fill: none;/, 'an outline, never another colour or an opacity');
  assert.match(readFileSync(join(ROOT, 'index.html'), 'utf8'), /id="legend-unverified"/);
  assert.equal(UNVERIFIED(), 'ตำแหน่งยังไม่ยืนยัน');
  assert.equal(inEnglish(() => UNVERIFIED()), 'position not verified');
  for (const from of ['listing_map', 'team_check', 'road', 'camera', 'named_road', 'landmark', 'coarse']) { assert.ok(pointText(from), from); assert.doesNotMatch(inEnglish(() => pointText(from)), /[\u0E01-\u0E4E]/); }
  assert.equal(pointText('landmark'), 'จุดประมาณจากสถานที่ใกล้เคียงที่ประกาศระบุ');
  const detailOf = r => buildListingDetail(r, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null});
  for (const r of withPoints) {
    const html = renderListing(detailOf(r), ctxOf());
    if (hasPin(r)) { assert.doesNotMatch(html, /data-point="unverified"/, r.id); assert.doesNotMatch(text(html), /ตำแหน่งยังไม่ยืนยัน/, r.id); }
    else { assert.match(html, isApproximate(r) ? /data-point="approximate"/ : /data-point="unverified"/, r.id); assert.match(text(html), isApproximate(r) ? /ตำแหน่งโดยประมาณ · จุด/ : /ตำแหน่งยังไม่ยืนยัน · จุดกล้องของภาพถนน/, r.id); if (isApproximate(r)) assert.doesNotMatch(text(html), /ตำแหน่งยังไม่ยืนยัน/, r.id); }
  }
  // a point estimated from the listing's words says what it is and why no building stands for it
  const base = data.rows.find(r => hasPoint(r) && !r.cam && !r.signNotFound);
  assert.deepEqual([APPROXIMATE(), inEnglish(() => APPROXIMATE())], ['ตำแหน่งโดยประมาณ', 'approximate position']);
  for (const pointFrom of ['road', 'named_road', 'landmark', 'coarse']) {
    const row = {...base, pointKind: 'unverified', pointFrom, link: null, at: null}, html = renderListing(buildListingDetail(row, {scopeRows: scope({}), index, groups: data.groups}), ctxOf());
    assert.match(html, /data-point="approximate"/); assert.ok(text(html).includes(pointText(pointFrom))); assert.match(html, /data-building="approximate"/); assert.match(text(html), /จึงยังไม่ผูกกับอาคาร/); assert.match(text(html), /ตำแหน่งโดยประมาณ/); assert.doesNotMatch(text(html), /ตำแหน่งยังไม่ยืนยัน/);
    assert.equal(/-hollow$/.test(iconOf(row)), true);
  }
  // a listing without a point says so, and is never given one
  const none = data.rows.find(r => !hasPoint(r));
  if (none) { assert.equal(none.latitude, null); assert.match(text(renderListing(detailOf(none), ctxOf())), /ไม่มีจุดบนแผนที่/); }
  // a mark beside its building is joined to it by a line that ends on the building's outline; no other mark has one
  const beside = {...base, link: {rule: 'near', id: 'x', key: 'osm:x', distanceM: 9, edge: [100.5, 13.75]}};
  assert.deepEqual(tieCollection([beside]).features.map(f => f.geometry.coordinates), [[[base.longitude, base.latitude], [100.5, 13.75]]]);
  for (const link of [null, {...beside.link, distanceM: TIE_MIN_M / 2}, {...beside.link, rule: 'camera'}, {...beside.link, rule: 'inside', edge: undefined}]) assert.equal(tieCollection([{...base, link}]).features.length, 0);
  // the page never widens what may be tied to a building: one module decides, and the panel says by which rule
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /import \{linkListings, canLink, isApproximate, searchPoints\} from '\.\/listing-building\.js'/);
  // an opened building never fills the map: the camera stops where the row beside it and the street are still in view
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /const FOCUS_MAX_ZOOM = 17\.6, FOCUS_FILL = 0\.32;[\s\S]*fill: FOCUS_FILL, maxZoom: FOCUS_MAX_ZOOM/);
});

test('buildings: the record says how the building was found and that its number is not confirmed, or that none was found; never “this unit”', () => {
  const every = scope({}), of = (r, building) => renderListing(buildListingDetail(r, {scopeRows: every, index, groups: data.groups, dups: data.dups, building, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null}), ctxOf());
  const camera = data.rows.find(r => r.cam && !r.signNotFound), pin = data.rows.find(hasPin);
  const said = (r, link, others = 0) => { const html = of(r, {key: 'cm:1', link, others}); return {html, text: text(html)}; };
  if (camera) {
    const {html, text: t} = said(camera, {rule: 'camera', distanceM: 11.2});
    assert.match(html, /data-building="camera"/);
    assert.match(t, /แนวอาคาร : อาคารที่กล้องถนนหันหา · ห่างกล้อง 11 ม\. · ยังไม่ยืนยันเลขที่อาคาร/);
    assert.doesNotMatch(html, /data-point="unverified"/, 'a listing tied to a building is not labelled “position not verified” any more');
  }
  if (pin) {
    assert.match(said(pin, {rule: 'inside', distanceM: 0}).text, /แนวอาคาร : อาคารที่หมุดตกอยู่ · ยังไม่ยืนยันเลขที่อาคาร/);
    assert.match(said(pin, {rule: 'near', distanceM: 10.9}, 2).text, /อีก 2 ประกาศในแนวอาคารนี้/);
    const none = of(pin, {link: null, none: true, others: 0, key: ''});
    assert.match(none, /data-building="none"/);
    assert.match(text(none), /ยังไม่พบอาคารในแผนที่ตรงจุดนี้/);
    assert.doesNotMatch(text(of(pin, null)), /ยังไม่พบอาคาร/, 'nothing is said while the buildings are still being read');
  }
  const lost = data.rows.find(r => r.signNotFound);
  if (lost) assert.match(text(of(lost, null)), /หาป้ายนี้ในภาพถนนซ้ำแล้วไม่พบ จึงไม่ผูกกับอาคารใด/);
  for (const r of data.rows.slice(0, 20)) assert.doesNotMatch(text(of(r, {key: 'k', link: {rule: 'near', distanceM: 3}, others: 1})), /คูหานี้|this unit/, r.id);
  const b = buildBuildingProfile({key: 'cm:1', kind: 'cm', heightFrom: 'cm', height: 11, rows: every.slice(0, 2)}, index, data.groups, {dups: data.dups});
  const html = renderBuilding(b, ctxOf());
  assert.match(text(html), /ประกาศที่ผูกกับแนวอาคารนี้/);
  assert.match(text(html), /หนึ่งแนวอาคารมีได้หลายคูหา · ยังไม่ยืนยันเลขที่อาคาร/);
  assert.match(text(html), /ขอบอาคารจาก CityMETER Building V4/);
});

test('record and list: what a listing asks comes first, with how it was made and its date', () => {
  const every = scope({}), of = r => renderListing(buildListingDetail(r, {scopeRows: every, index, groups: data.groups, dups: data.dups}), ctxOf());
  for (const r of every) {
    const html = of(r), t = text(html), block = text(html.slice(html.indexOf('class="listing-price"'), html.indexOf('class="fact-chips"'))), item = text(listingList([r], {reasons: data.reviewReasons, fill: ctxOf().fill}));
    const when = evidenceText(r);
    assert.ok(block.includes(when.charAt(0).toUpperCase() + when.slice(1)), `${r.id}: the date stands beside the price`);
    assert.ok(item.includes(when), `${r.id}: and in the list`);
    if (unitPriceOf(r) != null) {
      assert.ok(block.includes(`${r.unitAsk.toLocaleString('en-US')} ${DATASET.perUnitTh}`), r.id);
      assert.ok(item.startsWith(unitPriceText(r.unitAsk)) || item.includes(unitPriceText(r.unitAsk)), r.id);
      if (r.priceUnits !== 1) assert.ok(block.includes(`ทั้งประกาศ ${r.ask.toLocaleString('en-US')} ${DATASET.priceUnitTh} ÷ ${r.priceUnits} คูหา`), r.id);
    } else if (isAmountOnly(r)) {
      assert.ok(block.includes(`ทั้งประกาศ ${r.ask.toLocaleString('en-US')} ${DATASET.priceUnitTh}`) && block.includes('ไม่ทราบจำนวนคูหา'), r.id);
      assert.ok(!block.includes(DATASET.perUnitTh), `${r.id}: a whole amount is never written as a price per unit`);
    } else assert.ok(block.includes('ไม่ระบุราคา'), r.id);
    assert.doesNotMatch(t, /ไม่ระบุวันที่/, r.id);
  }
});

test('rights: the page says which sites it uses and why, that none has given written permission, and what is not shown', () => {
  const html = overviewOf();
  const section = text(html.slice(html.indexOf('data-section="rights"'), html.indexOf('</section>', html.indexOf('data-section="rights"'))));
  if (data.meta.rights.override) {
    assert.match(section, /อ่านเงื่อนไข \d/, 'the day the terms were read');
    assert.match(section, /ไม่พบข้อห้ามใช้ข้อมูลประกาศ/);
    if (data.meta.rights.wording === 'override') assert.match(section, /ยังไม่มีเว็บใดให้อนุญาตเป็นลายลักษณ์อักษร/);
  }
  if (k.withheld) assert.match(section, new RegExp(`ทีมวิจัยพบ ${n(k.masterRows)} ประกาศ · ไม่แสดง ${n(k.withheld)} ประกาศจาก ${n(k.withheldSites)} เว็บที่ต้องขออนุญาตก่อนหรือยังอ่านเงื่อนไขไม่ได้`));
  assert.equal(new RegExp(`ตัดออก ${k.removed} ประกาศที่หน้าต้นทางถูกลบแล้ว`).test(section), k.removed > 0, 'listings whose page is gone: their number is said when there are any');
  const gone = (setting => renderOverview({...setting, ctx: {...ctxOf(), meta: {...data.meta, counts: {...k, removed: 4}}}}))({insight: summarizeAreaInsight(scope({}), index), summary: summarize(scope({})), overview: buildOverview(scope({}), index, {groups: data.groups, reasons: data.reviewReasons}), focusMode: 'none'});
  assert.match(text(gone), /ตัดออก 4 ประกาศที่หน้าต้นทางถูกลบแล้ว/);
  const en = inEnglish(() => { const h = overviewOf(); return text(h.slice(h.indexOf('data-section="rights"'), h.indexOf('</section>', h.indexOf('data-section="rights"')))); });
  if (data.meta.rights.wording === 'override') assert.match(en, /no site has given written permission/);
  // nothing of a source that allows no outside use: no name, no row, no bar
  assert.doesNotMatch(JSON.stringify(data.sources), /withheld/);
  // each listing names its site right under its price with a way back to it, and says what is known about using it
  const detailOf = r => buildListingDetail(r, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null});
  for (const r of [...data.rows.slice(0, 12), ...data.rows.filter(x => x.siteKind === 'street').slice(0, 2)]) {
    const html_ = renderListing(detailOf(r), {...ctxOf(), sources: data.sources}), detail = text(html_);
    if (r.siteKind === 'portal') {
      const credit = html_.slice(html_.indexOf('class="listing-credit"'), html_.indexOf('class="fact-chips"'));
      assert.ok(html_.indexOf('class="listing-price"') < html_.indexOf('class="listing-credit"'), `${r.id}: the source follows the price`);
      assert.ok(text(credit).includes(`ประกาศจาก ${r.site}`) && text(credit).includes(`ดูประกาศที่ ${r.site}`), `${r.id}: ${text(credit).slice(0, 120)}`);
      assert.match(credit, /<a class="btn primary source-go" href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer">/, `${r.id}: the way back leads the actions`);
    }
    if (data.meta.rights.gate.facts.includes(r.right)) assert.match(detail, /เว็บนี้ให้อนุญาตแล้ว/, r.id);
    else assert.match(detail, r.siteKind === 'street' ? /ไม่แสดงภาพและไม่มีลิงก์ภาพ/ : /อ่านเงื่อนไขของเว็บเมื่อ .* ไม่พบข้อห้ามใช้ข้อมูลประกาศ/, r.id);
  }
});

test('every view ends with one provenance line — dataset · source · date · boundary, then the method', () => {
  const every = scope({}), areaId = every.find(r => r.area).area, row = every.find(r => hasPoint(r)) || every[0];
  const views = {
    overview: overviewOf(),
    listed: overviewOf('listed'),
    count: overviewOf('', 'count'),
    building: renderBuilding(buildBuildingProfile({key: 'osm:1', kind: 'osm', rows: [row]}, index, data.groups), ctxOf()),
    area: renderArea(buildAreaProfile(every, areaId, index, data.groups, {reasons: data.reviewReasons, dups: data.dups}), () => '#213E70', ctxOf()),
    listing: renderListing(buildListingDetail(row, {scopeRows: every, index, groups: data.groups, dups: data.dups}), ctxOf()),
  };
  for (const [name, html] of Object.entries(views)) {
    assert.equal((html.match(/class="hint panel-foot provenance"/g) || []).length, 1, `${name}: one provenance line`);
    for (const part of ['dataset', 'source', 'date', 'boundary']) assert.equal((html.match(new RegExp(`data-prov="${part}"`, 'g')) || []).length, 1, `${name}: ${part}`);
    assert.match(html, /href="DATA_METHOD\.md"/, name);
    assert.doesNotMatch(text(html), /undefined|NaN|\bnull\b/, name);
    assert.match(text(html), new RegExp(`CityMETER ${DATASET.nameEn}`), name);
  }
});

test('measures and missing values: a median from one price up with its n; a missing price, floor or point is said, never 0', () => {
  const every = scope({});
  const s = summarize(every);
  assert.equal(s.count, k.listings);
  assert.equal(s.listed, k.listed);
  assert.equal(s.priceN, k.unitPriced);
  assert.equal(s.price.amountOnly, k.amountOnly);
  assert.equal(s.points, every.filter(hasPoint).length);
  const model = buildAreaModel(every, index, {metric: 'price', cohortAreas: new Set(every.map(r => r.area).filter(Boolean)), priceRamp: look.ramp});
  for (const a of model.areas) {
    if (a.priceN) assert.ok(a.value > 0, `${a.name}: a median from ${a.priceN}`);
    else if (a.count) assert.equal(a.state, 'no_data', `${a.name}: listings without a price per unit are no data, never a median`);
  }
  for (const r of data.rows) {
    if (r.ask === null) { const t = text(listingList([r], {reasons: data.reviewReasons})); assert.match(t, /^ไม่ระบุราคา /, r.id); assert.doesNotMatch(t, /บาท|฿/, `${r.id}: no amount is shown where the sheet records none`); }
    assert.ok(r.name && !/undefined/.test(r.name), r.id);
    assert.equal(rowName(r, data.kinds), r.name);
  }
});

test('language: an English view carries no Thai outside a name marked as Thai', () => {
  const e = english.data, eindex = english.index;
  const left = inEnglish(() => {
    const every = filterRows(e.rows, {});
    const areaId = every.find(r => r.area).area;
    const ctx = {...ctxOf(), index: eindex, reasons: e.reviewReasons, countRule: data.meta.countRule.en, countNote: data.meta.show.en, checkMix: checkMixOf(every, e.reviewReasons, k.duplicates)};
    const insight = summarizeAreaInsight(every, eindex, {metric: 'count'});
    const provinces = buildProvinceModel(every, provincesGeo, {metric: 'price', priceRamp: look.ramp}).provinces.filter(p => p.count);
    const out = [
      renderOverview({insight, summary: summarize(every), overview: buildOverview(every, eindex, {groups: e.groups, metric: 'count', reasons: e.reviewReasons}), focusMode: 'none', ctx: {...ctx, unit: unitWords('count')}}),
      renderOverview({insight: summarizeAreaInsight(every, eindex), summary: summarize(every), overview: buildOverview(every, eindex, {groups: e.groups, reasons: e.reviewReasons}), focusMode: 'none', provinces, ctx: {...ctx, unit: unitWords('price')}}),
      renderBuilding(buildBuildingProfile({key: 'cm:1', kind: 'cm', height: 12, heightFrom: 'cm', rows: every.slice(0, 2)}, eindex, e.groups, {dups: e.dups}), ctx),
      ...['camera', 'inside', 'near', 'same'].map(rule => renderListing(buildListingDetail(every[0], {scopeRows: every, index: eindex, groups: e.groups, dups: e.dups, building: {key: 'k', others: 2, link: {rule, distanceM: 7}}}), ctx)),
      renderListing(buildListingDetail(every[0], {scopeRows: every, index: eindex, groups: e.groups, dups: e.dups, building: {key: '', others: 0, link: null, none: true}}), ctx),
      renderArea(buildAreaProfile(every, areaId, eindex, e.groups, {reasons: e.reviewReasons, dups: e.dups}), () => '#213E70', ctx),
      ...withDuplicates(every, e.dups).map(r => renderListing(buildListingDetail(r, {scopeRows: every, index: eindex, groups: e.groups, dups: e.dups, parent: r.dupOf ? e.rows.find(x => x.id === r.dupOf) : null}), ctx)),
      listingList(withDuplicates(every, e.dups), {reasons: e.reviewReasons}),
      renderFilterChips({cohort: 'listed', group: e.groups[0].id}, {cohort: {listed: 'Checked'}, group: {[e.groups[0].id]: e.groups[0].label}, size: {}, province: {}}),
    ];
    return out.flatMap(thaiLeft);
  });
  assert.deepEqual([...new Set(left)], []);
});

test('Google actions: public place names only, https, the question of the view; a listing has none', () => {
  const a = contextActions({kind: 'area', area: {place: 'อำเภอเมืองอุบลราชธานี', province: 'อุบลราชธานี'}});
  assert.deepEqual(a.map(x => x.id), ['ai', 'maps']);
  for (const x of a) { assert.match(x.href, /^https:\/\/www\.google\.com\//); assert.doesNotMatch(decodeURIComponent(x.href), /SF[RS]-TH|\d{9,}/, 'no id and no number in a query'); }
  assert.deepEqual(contextActions({kind: 'overview'}).map(x => x.id), ['ai']);
  assert.deepEqual(contextActions({kind: 'listing'}), [], 'the page never builds a search or a street view from a listing');
});

test('filter chips name the filters, escape user text and offer one clear-all', () => {
  const html = renderFilterChips({search: '<b>x</b>', cohort: 'listed', group: '', size: '', province: ''}, {cohort: {listed: 'ตรวจแล้ว'}, group: {}, size: {}, province: {}});
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(text(html), /ตรวจแล้ว/);
  assert.equal((html.match(/data-id="all"/g) || []).length, 1);
  assert.equal(renderFilterChips({search: '', cohort: '', group: '', size: '', province: ''}, {cohort: {}, group: {}, size: {}, province: {}}), '');
});
