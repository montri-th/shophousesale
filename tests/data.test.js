/**
 * The data contract of data/listings.json (scripts/build-data.py), read as the file is — before any decoding.
 *   counts    the register's rows, the rows not shown, the duplicates and the two numbers of the headline add up
 *   show-all  every row of the file has a province and is in the default view; a duplicate is shown, never counted
 *   rights    what a tier carries; the owner's override is recorded and said plainly; no withheld row is in the tree
 *   privacy   a row holds only the keys the method allows, and nothing in it reads as a contact, a person or an address
 *   points    every point lies in its row's province; a point that is not the listing's pin says so
 *   prices    a price per unit is the amount ÷ the units, never with one unit assumed; an amount without units stays whole
 *   dates     every row says when it was seen and what that date is; the status group follows from it
 *   cameras   where a street camera stood and its heading, and nothing else of the image
 *   areas     province and district are codes of the area index; the outlines of every province with a row are here
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, readJSON, frameFiles} from './helpers.js';

const data = readJSON('data/listings.json');
const {meta, rows} = data;
const k = meta.counts;
const index = readJSON('data/area-index.json');
const report = readJSON('data/build-report.json');
const config = readJSON('scripts/dataset.json');
const byId = new Map(rows.map(r => [r.id, r]));
const provinceCodes = new Set(index.provinces.map(p => p.id));
const districtProvince = new Map(index.areas.id.map((id, i) => [id, index.areas.province[i]]));
const counted = rows.filter(r => !r.dupOf);

test('the file names its master without a link, and the read date', () => {
  assert.equal(meta.master.url, undefined);
  for (const key of ['title', 'tab', 'sourcesTab', 'exportSha256', 'exportedOn', 'rows', 'exportBytes']) assert.ok(meta.master[key], key);
  assert.match(meta.master.exportSha256, /^[0-9a-f]{64}$/);
  assert.match(meta.master.exportedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(meta.registryId, config.registryId);
  assert.equal(meta.group, 'Land');
  assert.deepEqual(report.master, meta.master);
  assert.deepEqual(report.counts, k, 'the build report and the data state the same counts');
});

test('the list of sources names the last day a listing page was read and the day the sheet was', () => {
  const own = readJSON('data/freshness.json').sources.find(s => s.id === 'listings');
  assert.deepEqual([own.newest, own.readOn], [meta.checkedRange[1], meta.asOf]);
});

test('the counts add up: the register, what is not shown, the duplicates and the two numbers of the headline', () => {
  assert.equal(k.masterRows, meta.master.rows);
  assert.equal(k.masterRows, k.rows + k.withheld + k.removed + (meta.interim?.rowsWithoutRecordedRight || 0), 'rows of the register = rows in the file + rows of sources that allow no outside use + rows whose page is gone (+ in a test build, rows whose right is not recorded)');
  assert.ok(Number.isInteger(k.removed) && k.removedPassing <= k.removed);
  assert.ok(rows.every(r => r.status !== 'removed'), 'a listing whose page is gone is not in the file: only their number is');
  assert.equal(k.rows, rows.length);
  assert.equal(k.rows, k.listings + k.duplicates, 'rows in the file = listings counted + duplicates shown under them');
  assert.equal(k.listings, counted.length);
  assert.equal(k.listings, k.listed + k.review, 'N = those that pass the sheet’s count rule + those that wait');
  assert.equal(k.listed, counted.filter(r => r.cohort === 'listed').length);
  assert.equal(Object.values(k.reviewBy).reduce((a, b) => a + b, 0), k.review);
  for (const [reason, n] of Object.entries(k.reviewBy)) assert.equal(counted.filter(r => r.review === reason).length, n, reason);
  assert.ok(k.masterPassing >= k.listed + k.withheldPassing, 'the register’s passing rows are at least those shown and those not shown');
  assert.ok(k.withheldPassing <= k.withheld);
  assert.equal(k.provinces, new Set(counted.map(r => r.province)).size);
  assert.equal(k.districts, new Set(counted.filter(r => r.district).map(r => r.district)).size);
  assert.equal(k.points.pin + k.points.unverified + k.noPoint, k.rows);
  assert.equal(k.links, rows.filter(r => r.url).length);
  assert.equal(Object.values(k.status).reduce((a, b) => a + b, 0), k.listings);
});

test('show-all: every row of the file has a province, a status the sheet states, and a place in the default view', () => {
  assert.equal(meta.show.rule, 'every_listing');
  assert.match(meta.show.th, /ทุกประกาศที่เก็บได้จากเว็บที่ไม่พบข้อห้าม/);
  assert.match(meta.show.en, /every listing collected from sites whose terms hold no ban/);
  const reasons = new Set(config.reviewReasons);
  for (const r of rows) {
    assert.ok(r.id.startsWith(config.idPrefix), r.id);
    assert.ok(provinceCodes.has(r.province), `${r.id}: province ${r.province}`);
    assert.ok(['listed', 'review'].includes(r.cohort), r.id);
    if (r.cohort === 'listed') assert.equal(r.review, undefined, `${r.id}: a row that passes carries no reason`);
    else assert.ok(reasons.has(r.review), `${r.id}: a row that waits carries its reason`);
    assert.ok(config.listingStatus.includes(r.status), r.id);
    assert.ok(config.foundVia.includes(r.via), r.id);
    assert.ok(r.checked === '' || /^\d{4}-\d{2}-\d{2}$/.test(r.checked), r.id);
  }
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length, 'ids are unique');
  // the status words every reason needs, in Thai and English
  for (const id of config.reviewReasons) for (const key of ['th', 'en', 'short', 'shortEn']) assert.ok(data.reviewReasons[id]?.[key], `${id}.${key}`);
});

test('a duplicate is shown under the row it repeats and is in no total', () => {
  const dups = rows.filter(r => r.dupOf);
  assert.equal(dups.length, k.duplicates);
  for (const r of dups) {
    const parent = byId.get(r.dupOf);
    assert.ok(parent, `${r.id}: the row it repeats is in the file`);
    assert.ok(!parent.dupOf, `${r.id}: the row it repeats is not itself a duplicate`);
    assert.equal(r.cohort, 'review');
    assert.equal(r.review, 'duplicate');
    assert.equal(r.province, parent.province, `${r.id}: the same building is in the same province`);
  }
  for (const r of rows) if (r.review === 'duplicate') assert.ok(r.dupOf, `${r.id}: a duplicate names the row it repeats`);
  // the sources of the page count listings, never duplicates
  assert.equal(data.sources.reduce((n, s) => n + s.listed + s.review, 0), k.listings);
});

const FACT_KEYS = ['kind', 'floors', 'units', 'frontage', 'depth', 'ground', 'space', 'land', 'road', 'corner', 'onRoad', 'rent', 'price', 'priceUnits', 'unitsBasis', 'unitAsk', 'listed', 'updated', 'lat', 'lon', 'pointKind', 'pointFrom', 'cam', 'hd', 'signNotFound'];
const POINTER_KEYS = ['id', 'cohort', 'review', 'dupOf', 'dup', 'tier', 'right', 'province', 'district', 'admin', 'status', 'group', 'via', 'checked', 'date', 'dateBasis', 'offer', 'siteKind', 'site', 'url', 'sv'];

test('rights: a row carries what its tier allows; the override is recorded and said plainly; no withheld row is in the tree', () => {
  const rights = meta.rights;
  assert.deepEqual(rights.gate, {facts: ['yes'], pointer: ['unclear'], withheld: ['no']}, 'the gate of the research sheet as it stands');
  assert.deepEqual(rights.withheld, ['no'], 'a source that allows no outside use stays withheld whatever the build was asked');
  assert.equal(rights.override, JSON.stringify(rights.facts) !== JSON.stringify(rights.gate.facts));
  if (rights.override) {
    assert.match(rights.th, /เปิดอ่านเงื่อนไขแล้วไม่พบข้อห้าม/, 'why a site is used');
    assert.match(rights.th, /ทุกประกาศบอกชื่อเว็บ/);
    assert.match(rights.th, /ขออนุญาตก่อนหรือห้ามรวบรวมข้อมูล หน้านี้ไม่ใช้ประกาศของเขาเลย/);
    assert.match(rights.en, /hold no ban on using listing data/);
    assert.match(rights.readOn, /^\d{4}-\d{2}-\d{2}$/, 'the day the terms were read');
  }
  // the words follow what the sheet records today for the sources of the rows shown
  const granted = rows.filter(r => rights.gate.facts.includes(r.right)).length;
  assert.equal(rights.wording, !rights.override ? 'gate' : granted ? 'overrideSome' : 'override');
  if (rights.wording === 'override') {
    assert.match(rights.th, /ยังไม่มีเว็บใดให้อนุญาตเป็นลายลักษณ์อักษร/, 'reading the terms is never said as a permission');
    assert.match(rights.en, /no site has given written permission/);
  } else {
    assert.doesNotMatch(rights.th, /ยังไม่มีเว็บใดให้อนุญาต/, 'never say “no site has given permission” when one has, or when the gate stands');
  }
  assert.deepEqual(k.byRight, Object.fromEntries([...new Set(rows.map(r => r.right))].sort().map(s => [s, rows.filter(r => r.right === s).length])));
  for (const x of [rights.th, rights.en, ...meta.limits]) { assert.equal(typeof x, 'string'); assert.doesNotMatch(x, /[{}]/, 'no unfilled placeholder'); }
  assert.equal(meta.asOf, meta.master.exportedOn, 'the data is dated by the day the master was read, never by the clock of the build');
  assert.equal(report.asOf, meta.asOf);
  for (const r of rows) {
    assert.ok(['facts', 'pointer'].includes(r.tier), `${r.id}: tier ${r.tier}`);
    assert.ok([...rights.gate.facts, ...rights.gate.pointer].includes(r.right), `${r.id}: right ${r.right} is what the sheet records for a source that may be shown`);
    assert.equal(r.tier, rights.facts.includes(r.right) ? 'facts' : 'pointer', `${r.id}: the tier follows the source’s right and the build’s decision`);
    const allowed = new Set(r.tier === 'facts' ? [...POINTER_KEYS, ...FACT_KEYS] : POINTER_KEYS);
    for (const key of Object.keys(r)) assert.ok(allowed.has(key), `${r.id}: key ${key} is not one a ${r.tier} row may carry`);
  }
  assert.equal(rows.filter(r => r.tier === 'facts').length, k.tiers.facts);
  assert.equal(rows.filter(r => r.tier === 'pointer').length, k.tiers.pointer);
  // nothing of a withheld row: not a row, not a tier, not a source line, not an id in the report
  assert.ok(!JSON.stringify(rows).includes('withheld'));
  assert.ok(data.sources.every(s => s.kind !== 'withheld'));
  const reported = Object.values(report.checks).flat(2);
  for (const id of reported) assert.ok(byId.has(id), `build-report names ${id}, which is not a row of the file`);
});

const PHONE = /(?<!\d)(?:\+?66[\s\-.]?|0)[689]\d[\s\-.]?\d{3}[\s\-.]?\d{4}(?!\d)|(?<!\d)0[2-7]\d?[\s\-.]\d{3}[\s\-.]?\d{3,4}(?!\d)/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/;
const SOCIAL = /facebook|fb\.com|fb\.me|instagram|tiktok|line\.me|lin\.ee|wa\.me|messenger|t\.me\/|(?:^|[\s:])@[a-z0-9._]{3,}/i;
const PERSON = /(?:คุณ|นางสาว|น\.ส\.)\s?[ก-๙]{2,}|\b(?:Khun|Mr|Mrs|Ms|Miss)\.?\s+[A-Z][a-z]+/;
const HOUSE = /(?<!\d)\d{1,4}\/\d{1,4}(?!\d)|เลขที่/;

test('privacy: nothing in a row reads as a telephone number, an e-mail, a social account, a person or a house number', () => {
  const excluded = ['title', 'title_th', 'address', 'address_text', 'notes', 'note', 'status_reason', 'rent_note', 'deposit_advance', 'lease_term', 'parking', 'condition',
    'advertiser_type', 'has_contact', 'phone', 'tel', 'line', 'email', 'contact', 'name', 'photo', 'photo_url', 'source_id', 'round_ref', 'town_key', 'dup_group'];
  for (const r of rows) {
    for (const key of excluded) assert.equal(r[key], undefined, `${r.id}: ${key} is never published`);
    for (const [key, value] of Object.entries(r)) {
      if (typeof value !== 'string' || key === 'id') continue;
      const s = key === 'url' ? decodeURIComponent(value.replace(/^https:\/\//, '')) : value;
      assert.ok(!PHONE.test(s), `${r.id}.${key}: reads as a telephone number`);
      assert.ok(!EMAIL.test(s), `${r.id}.${key}: reads as an e-mail address`);
      assert.ok(!SOCIAL.test(s), `${r.id}.${key}: reads as a social account`);
      assert.ok(!PERSON.test(s), `${r.id}.${key}: reads as a person`);
    }
    if (r.road !== undefined) {
      assert.ok(r.road.length <= 48 && !/\d{4,}/.test(r.road) && !HOUSE.test(r.road), `${r.id}: a road is a road's name, never an address`);
    }
  }
  // the patterns catch what they look for (built from pieces so this file holds no number that reads as real)
  assert.ok(PHONE.test(['08', '1-234', '-5678'].join('')) && EMAIL.test(['a', 'b.co'].join('@')) && SOCIAL.test('line.me/x') && PERSON.test('คุณ' + 'กขค') && HOUSE.test('12/34'));
});

test('credit: every listing seen on a site names it and leads back to it; a site that asks for permission first gave nothing but its address', () => {
  const site = new Map(config.sites.map(s => [s.name, s])), portals = data.sources.filter(s => s.kind === 'portal');
  for (const s of portals) {
    assert.equal(s.url, site.get(s.name)?.url, `${s.name}: the front page the config gives`);
    assert.match(s.read, /^\d{4}-\d{2}-\d{2}$/, `${s.name}: the day its terms were read`);
  }
  for (const r of rows) assert.ok(r.siteKind === 'street' ? r.via === 'street_view_sign' : portals[r.site] && (r.url || portals[r.site].url), `${r.id}: no listing stands without its source`);
  // the sites the page only sends its readers to: none of their listings, by name or by address
  const host = u => new URL(u).hostname.replace(/^www\./, ''), refer = meta.refer.map(x => host(x.url));
  for (const x of meta.refer) { assert.ok(!site.has(x.name), x.name); assert.ok(config.refer.some(c => c.url === x.url)); assert.equal(new URL(x.url).pathname, '/', `${x.name}: its front page`); }
  for (const r of rows) if (r.url) assert.ok(!refer.some(h => host(r.url) === h || host(r.url).endsWith(`.${h}`)), `${r.id}: a listing of ${host(r.url)}`);
  assert.ok(!JSON.stringify(rows).match(new RegExp(refer.map(h => h.replaceAll('.', '\\.')).join('|') || '(?!)')), 'no address of theirs in a row');
});

test('links: only https pages of the listing sites the config names; never street imagery or a workspace file', () => {
  const portals = new Set(config.sites.map(s => s.name));
  const names = data.sources.filter(s => s.kind === 'portal').map(s => s.name);
  for (const name of names) assert.ok(portals.has(name), `${name} is a site of the config`);
  for (const r of rows) {
    assert.ok(['portal', 'street'].includes(r.siteKind), r.id);
    if (r.siteKind === 'portal') assert.ok(Number.isInteger(r.site) && names[r.site], `${r.id}: a portal row names its portal`);
    else assert.equal(r.site, undefined, `${r.id}: only a listing portal is named`);
    if (r.url === undefined) continue;
    assert.equal(r.siteKind, 'portal', `${r.id}: only a portal page is linked`);
    const u = new URL(r.url);
    assert.equal(u.protocol, 'https:');
    assert.equal(u.search + u.hash, '', `${r.id}: no query and no fragment`);
    assert.ok(!/(^|\.)google\.[a-z.]+$|googleusercontent/.test(u.hostname), `${r.id}: never a Google page`);
    assert.ok(/^[\x21-\x7e]+$/.test(r.url), `${r.id}: the link is ASCII (other characters percent-encoded)`);
    for (const part of u.pathname.split('/')) {
      const words = decodeURIComponent(part);
      assert.ok(!HOUSE.test(words), `${r.id}: a house number in the address of the page`);
      // a listing's own words are never published: not even inside the address of its page
      if (!meta.rights.slugLinks) {
        assert.ok(!/[\u0E01-\u0E3A\u0E40-\u0E4E]/.test(words), `${r.id}: Thai words of the listing in the address of the page`);
        assert.ok(words.split(/[^A-Za-z]+/).filter(w => w.length >= 3).length < 4, `${r.id}: a run of words of the listing in the address of the page`);
      }
    }
  }
  assert.equal(meta.rights.streetViewLinks, false, 'a link into street imagery is not published: the image shows the sign');
  for (const r of rows.filter(x => x.via === 'street_view_sign')) assert.equal(r.url, undefined, r.id);
});

/* ---- geometry helpers (plain lon/lat; a tolerance in degrees) ---- */
const inRing = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const polygonsOf = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const inside = (p, g) => polygonsOf(g).some(poly => inRing(p, poly[0]) && !poly.slice(1).some(h => inRing(p, h)));
const segmentDistance = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};
const distanceTo = (p, g) => {
  if (inside(p, g)) return 0;
  let best = Infinity;
  for (const poly of polygonsOf(g)) for (const ring of poly) for (let i = 1; i < ring.length; i++) best = Math.min(best, segmentDistance(p, ring[i - 1], ring[i]));
  return best;
};

test('points: every point lies in its row’s province (2 km at a border); a point that is not the listing’s pin says so', () => {
  const provinces = new Map(readJSON('data/provinces.geojson').features.map(f => [String(f.id), f.geometry]));
  const pinWords = new Set(Object.values(meta.point.pin)), unverifiedWords = new Set(meta.point.unverified);
  assert.deepEqual([...unverifiedWords].sort(), ['camera', 'coarse', 'landmark', 'named_road', 'road']);
  assert.deepEqual(meta.point.noBuilding, ['road', 'named_road', 'landmark', 'coarse'], 'an approximate position is tied to no building');
  assert.equal(meta.point.coarseDecimals, 3);
  assert.match(meta.point.th, /ตำแหน่งโดยประมาณ/); assert.match(meta.point.en, /approximate position/);
  let pins = 0, unverified = 0;
  for (const r of rows) {
    const has = r.lat !== undefined || r.lon !== undefined;
    if (!has) { assert.equal(r.pointKind, undefined, r.id); assert.equal(r.pointFrom, undefined, r.id); continue; }
    assert.ok(Number.isFinite(r.lat) && Number.isFinite(r.lon), r.id);
    assert.equal(r.tier, 'facts', `${r.id}: a point is a fact of the listing`);
    assert.ok(['pin', 'unverified'].includes(r.pointKind), `${r.id}: pointKind ${r.pointKind}`);
    if (r.pointKind === 'pin') { pins++; assert.ok(pinWords.has(r.pointFrom), `${r.id}: a pin comes from the listing’s map or the team’s check`); }
    else { unverified++; assert.ok(unverifiedWords.has(r.pointFrom), `${r.id}: an unverified point says what it is`); }
    assert.ok(distanceTo([r.lon, r.lat], provinces.get(r.province)) <= 0.02, `${r.id}: the point is outside ${r.province}`);
    // a sign seen in street imagery is never the listing's pin: its point is the camera's position on the road
    if (r.via === 'street_view_sign') assert.equal(r.pointKind, 'unverified', `${r.id}: the point of a sign is not a pin`);
  }
  assert.deepEqual({pin: pins, unverified}, k.points);
  assert.deepEqual(meta.point.reference, ['approx_area'], 'a point at area level is the reference of an area, never drawn');
  assert.equal(meta.point.toleranceKm, 2);
  assert.match(meta.point.th, /ตำแหน่งยังไม่ยืนยัน/);
  assert.match(meta.point.en, /position not verified/);
});

test('areas: codes of the area index; a district belongs to its row’s province; the outlines of every province with a row are in the tree', () => {
  for (const r of rows) {
    if (r.district) { assert.equal(districtProvince.get(r.district), r.province, `${r.id}: district ${r.district}`); assert.equal(r.admin, 'name'); }
    else assert.equal(r.admin, 'province', `${r.id}: a row without a district is counted at its province`);
  }
  const wanted = [...new Set(rows.map(r => r.province))].sort();
  assert.deepEqual(meta.frames, wanted);
  assert.deepEqual(frameFiles().map(f => f.replace('.json', '')), wanted, 'one outline file per province that holds a row, and no other');
  for (const code of wanted) {
    const frame = readJSON(`data/frames/${code}.json`);
    const ids = new Set(frame.areas.features.map(f => String(f.id)));
    for (const r of rows.filter(x => x.province === code && x.district)) assert.ok(ids.has(r.district), `${r.id}: outline of ${r.district}`);
    assert.ok(!JSON.stringify(frame.metadata).includes('http'), 'a frame carries no service address');
  }
  assert.ok(!existsSync(join(ROOT, 'data/trend')), 'the listings have no series of their own: no file is invented');
});

const measure = meta.measure;
const halfUp = x => Math.floor(x + 0.5);

test('measures: an asking amount is a positive number of baht on a facts row; the unit and the rule are stated', () => {
  assert.equal(measure, config.offer === 'rent' ? 'rent' : 'price');
  for (const r of rows) for (const key of ['rent', 'price']) if (r[key] !== undefined) assert.ok(Number.isInteger(r[key]) && r[key] > 0 && r.tier === 'facts', `${r.id}.${key}`);
  assert.equal(k.priced, counted.filter(r => r[measure] !== undefined).length);
  assert.equal(meta.priceMinN, undefined, 'no minimum number of prices hides an area');
  assert.equal(meta.priceFewN, 5, 'below this many an area shows its median with a dashed outline');
  assert.match(meta.unit.row, /never a building, a unit, a vacancy or a transaction/);
  assert.match(meta.unit.price, /not a (contract rent|sale price)/);
  assert.match(meta.countRule.th, /^“ตรวจแล้ว” = .*ไม่ได้แปลว่าคุยกับเจ้าของแล้ว/);
  assert.match(meta.countRule.en, /^“Checked” = .*does not mean the owner was asked/);
});

test('price per unit: the amount ÷ the units it is asked for, with how the units are known; one unit is never assumed', () => {
  const bases = Object.keys(k.unitsBasis);
  assert.deepEqual(bases, ['stated', 'photo_count', 'frontage_4m']);
  for (const r of rows) {
    const has = r.unitAsk !== undefined;
    assert.equal(r.priceUnits !== undefined, has, `${r.id}: units of the price and price per unit come together`);
    assert.equal(r.unitsBasis !== undefined, has, `${r.id}: a price per unit says how its units are known`);
    if (!has) continue;
    assert.ok(Number.isInteger(r[measure]) && r.priceUnits > 0 && Math.abs(r.priceUnits * 100 - Math.round(r.priceUnits * 100)) < 1e-9, `${r.id}: units as stated, a fraction kept to two decimals`);
    assert.equal(r.unitAsk, halfUp(r[measure] / r.priceUnits), `${r.id}: ${r[measure]} ÷ ${r.priceUnits}`);
    assert.ok(bases.includes(r.unitsBasis), r.id);
    if (r.unitsBasis === 'frontage_4m') {
      assert.ok(r.frontage > 0, `${r.id}: units from a frontage need the frontage`);
      assert.equal(r.priceUnits, Math.max(1, halfUp(r.frontage / meta.unitPrice.frontageM)), `${r.id}: ${r.frontage} m ÷ ${meta.unitPrice.frontageM} m`);
    }
  }
  // an amount for unknown units stays whole and is counted apart
  const perUnit = counted.filter(r => r.unitAsk !== undefined), whole = counted.filter(r => r[measure] !== undefined && r.unitAsk === undefined);
  assert.equal(k.unitPriced, perUnit.length);
  assert.equal(k.amountOnly, whole.length);
  assert.equal(k.unitPriced + k.amountOnly, k.priced);
  for (const b of bases) assert.equal(k.unitsBasis[b], perUnit.filter(r => r.unitsBasis === b).length, b);
  assert.deepEqual([...report.checks.amountWithoutUnits].filter(id => !byId.get(id).dupOf).sort(), whole.map(r => r.id).sort(), 'the build report names them');
  assert.equal(k.pricedProvinces, new Set(perUnit.map(r => r.province)).size);
  assert.equal(k.pricedDistricts, new Set(perUnit.filter(r => r.district).map(r => r.district)).size);
  assert.match(meta.unitPrice.th, /÷ จำนวนคูหา/);
  assert.match(meta.unitPrice.en, /÷ the number of units/);
  // the sheet's own columns were read where the export has them
  for (const c of meta.unitPrice.fromSheet) assert.ok(config.optionalColumns.includes(c), c);
});

test('dates: every row says when it was seen and what that date is; the status group follows from the date and the sheet', () => {
  const since = meta.evidence.since;
  assert.match(since, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(Number(meta.asOf.slice(0, 4)) - Number(since.slice(0, 4)), meta.evidence.months / 12, 'twelve months before the day the sheet was read');
  assert.equal(since.slice(5), meta.asOf.slice(5));
  for (const r of rows) {
    assert.ok(config.dateBases.includes(r.dateBasis), `${r.id}: basis ${r.dateBasis}`);
    assert.match(r.date, r.dateBasis === 'sv_image' ? /^\d{4}-\d{2}(-\d{2})?$/ : /^\d{4}-\d{2}-\d{2}$/, r.id);
    assert.ok(r.date <= meta.asOf, `${r.id}: no evidence is dated after the sheet was read`);
    if (r.dateBasis === 'sv_image') assert.equal(r.via, 'street_view_sign', `${r.id}: only a sign in street imagery takes the month of its image`);
    if (r.dateBasis === 'page_live') assert.notEqual(r.via, 'street_view_sign', `${r.id}: only a page can still be open`);
    const dated = ['listed', 'updated', 'sv_image'].includes(r.dateBasis);
    const old = r.status === 'older' || (dated && r.date < since.slice(0, r.date.length));
    assert.equal(r.group, old ? 'older' : dated ? 'fresh' : 'live', `${r.id}: ${r.dateBasis} ${r.date}, sheet: ${r.status}`);
  }
  for (const [id, n] of Object.entries(k.groups)) assert.equal(n, counted.filter(r => r.group === id).length, id);
  for (const [id, n] of Object.entries(k.dateBasis)) assert.equal(n, counted.filter(r => r.dateBasis === id).length, id);
  assert.deepEqual(data.groups.map(g => g.id), ['fresh', 'live', 'older']);
});

test('cameras: where a street camera stood and the way it was turned, in the row’s province, and nothing else of the image', () => {
  const provinces = new Map(readJSON('data/provinces.geojson').features.map(f => [String(f.id), f.geometry]));
  const withCamera = rows.filter(r => r.cam !== undefined);
  assert.equal(k.cameras, withCamera.length);
  for (const r of rows) {
    assert.equal(r.cam !== undefined, r.hd !== undefined, `${r.id}: a camera and its heading come together`);
    if (r.signNotFound !== undefined) assert.equal(r.signNotFound, true, r.id);
    for (const key of ['pano', 'pano_id', 'pitch', 'fov', 'sv_url']) assert.equal(r[key], undefined, `${r.id}: ${key}`);
  }
  for (const r of withCamera) {
    assert.equal(r.tier, 'facts', r.id);
    assert.ok(r.cam.length === 2 && r.cam.every(Number.isFinite), r.id);
    assert.ok(r.hd >= 0 && r.hd < 360, `${r.id}: heading ${r.hd}`);
    assert.ok(distanceTo(r.cam, provinces.get(r.province)) <= 0.02, `${r.id}: the camera stands outside ${r.province}`);
  }
  assert.equal(report.views.camerasUsed, k.cameras);
});

test('a test build of an unfinished sheet says what it left out; a price without an amount is never shown', () => {
  const held = report.checks.unitPriceWithoutAmount || [];
  if (!meta.interim) { assert.deepEqual(held, [], 'outside a test build the sheet has an amount for every price per unit'); return; }
  assert.equal(meta.interim.unitPricesWithoutAmount, held.length);
  for (const id of held) { assert.equal(byId.get(id)[measure], undefined, id); assert.equal(byId.get(id).unitAsk, undefined, id); }

});
