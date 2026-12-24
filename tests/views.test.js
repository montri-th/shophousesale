/**
 * The views under the show-all rule (at the owner's request the page shows every listing of the research register).
 *   scope     the default view is every listing; the status filter narrows it; a duplicate is in no scope and stands
 *             under the row it repeats in every list
 *   totals    an area total never adds a duplicate; the areas and the province-only rows add up to the headline
 *   headline  both numbers side by side — listings in the research register · those that pass the sheet's count rule —
 *             in Thai and English, never a number of shophouses on the market
 *   status    every listing carries its status as the sheet states it, in lists and in its own panel
 *   position  a point that is not the listing's pin is drawn hollow and labelled “position not verified”
 *   rights    the page says the sheet has not checked the sources and that the facts show at the owner's request
 *   language  an English view carries no Thai outside a name marked as Thai
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {load, loadIn, text, ROOT} from './helpers.js';
import {filterRows, summarize, unitWords, withDuplicates, checkStatus, inCohort, hasPoint, hasPin, isUnverifiedPoint, COHORTS, PRICE_MIN_N, rowName} from '../js/model.js';
import {summarizeAreas} from '../js/areas.js';
import {summarizeAreaInsight} from '../js/area-insight.js';
import {buildOverview, buildAreaProfile, buildListingDetail, checkMixOf, listOrder} from '../js/profile-model.js';
import {renderOverview, renderArea, renderListing, renderFilterChips, listingList, cohortNoun, REGISTER_NOUN, UNVERIFIED, pointText} from '../js/panel.js';
import {pointCollection} from '../js/pins.js';
import {buildAreaModel} from '../js/map-layers.js';
import {buildProvinceModel} from '../js/provinces.js';
import {buildChartModel, areaMatrix, sourceRanking} from '../js/chart-model.js';
import {contextActions} from '../js/ask.js';
import {setLanguage} from '../js/words.js';
import {DATASET} from '../js/dataset.js';

const {data, index, provincesGeo} = load();
const english = loadIn('en');   // the same rows with the words an English page gives them
const k = data.meta.counts;
const scope = (f = {}) => filterRows(data.rows, f);
const ctxOf = (cohort = '', metric = 'count') => {
  const rows = scope({cohort}), every = scope({});
  return {meta: data.meta, unit: unitWords(metric), index, cohort, hasPrices: data.hasPrices, hasPoints: data.hasPoints, hasFloors: data.hasFloors,
    countRule: data.meta.countRule.th, countNote: cohort ? '' : data.meta.show.th, reasons: data.reviewReasons,
    passing: rows.filter(r => r.cohort === 'listed').length,
    checkMix: checkMixOf(every, data.reviewReasons, data.rows.filter(r => r.dupOf).length),
    reasonLabel: id => data.reviewReasons.find(x => x.id === id)?.label || id};
};
const overviewOf = (cohort = '', metric = 'count', focusMode = 'auto') => {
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

test('headline: both numbers side by side — the register’s listings and those that pass the sheet’s count rule — never the market', () => {
  const th = text(overviewOf());
  assert.match(th, new RegExp(`^ทะเบียนวิจัย ${k.listings} รายการในทะเบียนวิจัย · ${k.listed} ผ่านเกณฑ์นับของชีต · ${k.review} รอตรวจ`), th.slice(0, 120));
  assert.equal(REGISTER_NOUN(), 'รายการในทะเบียนวิจัย');
  const en = inEnglish(() => text(overviewOf()));
  assert.match(en, new RegExp(`^Research register ${k.listings} listings in the research register · ${k.listed} pass(es)? the sheet’s count rule · ${k.review} waits? for a check`), en.slice(0, 140));
  // the first finding is a count of the same total, with its denominator
  const insight = summarizeAreaInsight(scope({}), index, {});
  if (insight.areas.length) assert.match(th, new RegExp(`${insight.value} จาก ${k.listings} อยู่ใน`));
  assert.equal(insight.total, k.listings);
  // no headline of any status view reads as the market
  for (const cohort of ['', 'listed', 'review']) {
    const head = text(overviewOf(cohort).split('<section class="metrics"')[0]);
    assert.doesNotMatch(head, /ทั้งตลาด|ทั่วประเทศ|ในประเทศไทยมี|อาคารพาณิชย์ทั้งหมด/, cohort);
    assert.doesNotMatch(head, /undefined|NaN|null/, cohort);
  }
  assert.match(text(overviewOf('listed')), new RegExp(`จาก ${k.listed} รายการที่ผ่านเกณฑ์นับของชีต|${k.listed} รายการที่ผ่านเกณฑ์นับของชีต`));
  assert.equal(cohortNoun('review'), 'รายการที่รอตรวจ');
});

test('status: the section names every status with its filter, the duplicates and what is not shown', () => {
  const html = overviewOf();
  const section = html.slice(html.indexOf('data-section="status"'), html.indexOf('</section>', html.indexOf('data-section="status"')));
  assert.match(section, /data-action="filter-cohort" data-value="listed"/);
  for (const [reason, n] of Object.entries(k.reviewBy)) if (n) assert.match(section, new RegExp(`data-action="filter-cohort" data-value="review:${reason}"`), reason);
  assert.match(text(section), new RegExp(`${k.listed} จาก ${k.listings} ประกาศผ่านเกณฑ์นับ`));
  if (k.duplicates) assert.match(text(section), new RegExp(`ประกาศซ้ำของอาคารเดียวกัน ${k.duplicates} ประกาศ แสดงใต้รายการหลัก ไม่นับซ้ำ`));
  const mix = checkMixOf(scope({}), data.reviewReasons, k.duplicates);
  assert.deepEqual([mix.total, mix.listed, mix.waiting, mix.duplicates], [k.listings, k.listed, k.review, k.duplicates]);
  assert.deepEqual(Object.fromEntries(mix.waits.map(w => [w.id, w.count])), {older: k.reviewBy.older, street_sign: k.reviewBy.street_sign, needs_check: k.reviewBy.needs_check});
});

test('status: every listing carries its status as the sheet states it — in a list and in its own panel, Thai and English', () => {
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
  assert.ok(words.has('ผ่านเกณฑ์นับของชีต'));
  assert.ok([...words].every(w => w === 'ผ่านเกณฑ์นับของชีต' || /^รอตรวจ: |^ประกาศซ้ำ/.test(w)), [...words].join(' | '));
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
    assert.match(text(en), r.cohort === 'listed' ? /Passes the sheet’s count rule/ : r.dupOf ? /Second listing of the same building/ : /Waiting for a check: /);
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
  assert.match(readFileSync(join(ROOT, 'js/pins.js'), 'utf8'), /\['>', \['get', 'r'\], 0\], \['concat', 'listing-cue-'[^\n]*'-hollow'\]/, 'r = 0 takes the hollow icon of the same cue');
  assert.match(readFileSync(join(ROOT, 'js/pins.js'), 'utf8'), /classList\.toggle\('is-hollow', hollow\)/);
  assert.match(readFileSync(join(ROOT, 'styles.css'), 'utf8'), /\.store-pin\.is-hollow \.cue-shape \{ fill: none;/, 'an outline, never another colour or an opacity');
  assert.match(readFileSync(join(ROOT, 'index.html'), 'utf8'), /id="legend-unverified"/);
  assert.equal(UNVERIFIED(), 'ตำแหน่งยังไม่ยืนยัน');
  assert.equal(inEnglish(() => UNVERIFIED()), 'position not verified');
  for (const from of ['listing_map', 'team_check', 'road', 'camera']) assert.ok(pointText(from), from);
  const detailOf = r => buildListingDetail(r, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null});
  for (const r of withPoints) {
    const html = renderListing(detailOf(r), ctxOf());
    if (hasPin(r)) { assert.doesNotMatch(html, /data-point="unverified"/, r.id); assert.doesNotMatch(text(html), /ตำแหน่งยังไม่ยืนยัน/, r.id); }
    else { assert.match(html, /data-point="unverified"/, r.id); assert.match(text(html), /ตำแหน่งยังไม่ยืนยัน · (จุดกล้องของภาพถนน|จุดระดับถนน)/, r.id); }
  }
  // a listing without a point says so, and is never given one
  const none = data.rows.find(r => !hasPoint(r));
  if (none) { assert.equal(none.latitude, null); assert.match(text(renderListing(detailOf(none), ctxOf())), /ไม่มีจุดบนแผนที่/); }
  // only a pin is ever joined to a building
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /state\.scopeRows\.filter\(r => hasPin\(r\) && within\(r\)\)/);
});

test('rights: the page says the sheet has not checked the sources, that the facts show at the owner’s request, and what is not shown', () => {
  const html = overviewOf();
  const section = text(html.slice(html.indexOf('data-section="rights"'), html.indexOf('</section>', html.indexOf('data-section="rights"'))));
  if (data.meta.rights.override) {
    assert.match(section, /ตามที่เจ้าของขอ/);
    assert.match(section, /ยังไม่ได้ตรวจ/);
    assert.match(section, /ไม่ใช่เพราะแหล่งอนุญาตแล้ว/);
  }
  if (k.withheld) assert.match(section, new RegExp(`ทะเบียนวิจัยมี ${k.masterRows} ประกาศ · ไม่แสดง ${k.withheld} ประกาศจากแหล่งที่ไม่ให้ใช้ภายนอก`));
  const en = inEnglish(() => { const h = overviewOf(); return text(h.slice(h.indexOf('data-section="rights"'), h.indexOf('</section>', h.indexOf('data-section="rights"')))); });
  if (data.meta.rights.override) assert.match(en, /at the owner’s request, not because a source has given permission/);
  // nothing of a source that allows no outside use: no name, no row, no bar
  assert.doesNotMatch(JSON.stringify(data.sources), /withheld/);
  // each listing says what the sheet records for its own source, and on whose decision its facts show
  const detailOf = r => buildListingDetail(r, {scopeRows: scope({}), index, groups: data.groups, dups: data.dups, parent: r.dupOf ? data.rows.find(x => x.id === r.dupOf) : null});
  for (const r of data.rows.slice(0, 12)) {
    const detail = text(renderListing(detailOf(r), ctxOf()));
    if (data.meta.rights.gate.facts.includes(r.right)) assert.match(detail, /ชีตวิจัยบันทึกว่าแหล่งนี้เผยแพร่ได้/, r.id);
    else {
      assert.match(detail, /ชีตวิจัยยังไม่ได้ตรวจสิทธิ์เผยแพร่ของแหล่งนี้/, r.id);
      if (data.meta.rights.override) assert.match(detail, /แสดงตามที่เจ้าของขอ/, r.id);
    }
  }
});

test('every view ends with one provenance line — dataset · source · date · boundary, then the method', () => {
  const every = scope({}), areaId = every.find(r => r.area).area, row = every.find(r => hasPoint(r)) || every[0];
  const views = {
    overview: overviewOf(),
    listed: overviewOf('listed'),
    price: data.hasPrices ? overviewOf('', 'price') : overviewOf(),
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

test('measures and missing values: a median only from enough asking amounts; a missing amount, floor or point is said, never 0', () => {
  const every = scope({});
  const s = summarize(every);
  assert.equal(s.count, k.listings);
  assert.equal(s.listed, k.listed);
  assert.equal(s.priceN, k.priced);
  assert.equal(s.points, every.filter(hasPoint).length);
  const model = buildAreaModel(every, index, {metric: 'price', cohortAreas: new Set(every.map(r => r.area).filter(Boolean))});
  for (const a of model.areas) {
    if (a.priceN >= PRICE_MIN_N) assert.ok(a.value > 0, `${a.name}: a median from ${a.priceN} amounts`);
    else if (a.count) assert.equal(a.state, 'no_data', `${a.name}: fewer than ${PRICE_MIN_N} amounts is no data, never a median`);
  }
  for (const r of data.rows) {
    if (r.ask === null) assert.ok(!/฿/.test(text(listingList([r], {reasons: data.reviewReasons}))), `${r.id}: no amount is shown where the sheet records none`);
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
    const insight = summarizeAreaInsight(every, eindex, {});
    const out = [
      renderOverview({insight, summary: summarize(every), overview: buildOverview(every, eindex, {groups: e.groups, reasons: e.reviewReasons}), focusMode: 'none', ctx}),
      renderOverview({insight: summarizeAreaInsight(every, eindex, {metric: 'price'}), summary: summarize(every), overview: buildOverview(every, eindex, {groups: e.groups, metric: 'price', reasons: e.reviewReasons}), focusMode: 'none', ctx: {...ctx, unit: unitWords('price')}}),
      renderArea(buildAreaProfile(every, areaId, eindex, e.groups, {reasons: e.reviewReasons, dups: e.dups}), () => '#213E70', ctx),
      ...withDuplicates(every, e.dups).map(r => renderListing(buildListingDetail(r, {scopeRows: every, index: eindex, groups: e.groups, dups: e.dups, parent: r.dupOf ? e.rows.find(x => x.id === r.dupOf) : null}), ctx)),
      listingList(withDuplicates(every, e.dups), {reasons: e.reviewReasons}),
      renderFilterChips({cohort: 'listed', group: e.groups[0].id}, {cohort: {listed: 'Pass the sheet’s count rule'}, group: {[e.groups[0].id]: e.groups[0].label}, size: {}, province: {}}),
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
  const html = renderFilterChips({search: '<b>x</b>', cohort: 'listed', group: '', size: '', province: ''}, {cohort: {listed: 'ผ่านเกณฑ์นับของชีต'}, group: {}, size: {}, province: {}});
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(text(html), /ผ่านเกณฑ์นับของชีต/);
  assert.equal((html.match(/data-id="all"/g) || []).length, 1);
  assert.equal(renderFilterChips({search: '', cohort: '', group: '', size: '', province: ''}, {cohort: {}, group: {}, size: {}, province: {}}), '');
});
