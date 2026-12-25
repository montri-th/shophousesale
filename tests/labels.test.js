/**
 * Names and prices on the map: the price tag of a listing (js/labels.js) and the chip of a district or a province
 * (js/map-layers.js). None covers another one, the map's controls or — while there is room beside it — the coloured area
 * it names; one that has to step aside keeps a line to its place.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {tagCandidates, rankTags, tagOffsets, placeTags, TAG_MIN_ZOOM, TAG_MAX} from '../js/labels.js';
import {placeLabels, chipPlaces, leaderStart, LABEL_GAPS} from '../js/map-layers.js';
import {load} from './helpers.js';
import {hasPoint, unitPriceOf, filterRows} from '../js/model.js';

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const box = {left: 0, right: 1000, top: 0, bottom: 600};
const listing = (id, x, unitAsk = 9000, y = 13.7) => ({id, longitude: 100 + x / 1000, latitude: y, pointKind: 'pin', unitAsk, ask: 9000, date: '2026-12-01', importance: 0.5});
const project = ([lon, lat]) => ({x: Math.round((lon - 100) * 1000), y: Math.round((13.7 - lat) * 1000) + 300});

test('tags: only a listing with a price per unit in view carries one; nearest the middle of the view first', () => {
  const rows = [listing('far', 100), listing('mid', 520), listing('whole', 500, null), listing('out', 1400), {...listing('nopoint', 480), longitude: null}];
  const cands = rankTags(tagCandidates(rows, project, box));
  assert.deepEqual(cands.map(c => c.row.id), ['mid', 'far'], 'an amount for unknown units, or a listing without a point, has no tag: a figure on the map is always per unit');
  assert.deepEqual(tagCandidates(rows, project, box, {skip: 'mid'}).map(c => c.row.id), ['far']);
  // the front of the building its camera faces is where its tag stands
  assert.equal(tagCandidates([{...listing('cam', 100), at: [100.7, 13.7]}], project, box)[0].x, 700);
  assert.ok(TAG_MIN_ZOOM >= 9 && TAG_MIN_ZOOM <= 12, 'from the zoom a district is read at');
  assert.ok(TAG_MAX.phone < TAG_MAX.desktop);
});

test('tags never cover each other, a control or another priced mark; one without room steps aside, its mark stays', () => {
  const crowd = Array.from({length: 60}, (_, i) => listing(`c${String(i).padStart(2, '0')}`, 430 + (i % 12) * 12, 5000 + i, 13.7 + Math.floor(i / 12) * 0.012));
  const cands = rankTags(tagCandidates(crowd, project, box)), blockers = [{left: 0, right: 420, top: 380, bottom: 600}];
  const placed = placeTags(cands, () => ({w: 64, h: 22}), () => 5, box, {blockers});
  assert.ok(placed.length > 10 && placed.length < crowd.length, `${placed.length} of ${crowd.length}`);
  for (const [i, p] of placed.entries()) {
    assert.ok(p.box.left >= box.left && p.box.right <= box.right && p.box.top >= box.top && p.box.bottom <= box.bottom, 'inside the free map');
    assert.ok(!blockers.some(b => overlaps(p.box, b)), 'never on a control');
    for (const q of placed.slice(i + 1)) assert.ok(!overlaps(p.box, q.box), `${p.row.id} × ${q.row.id}`);
    for (const c of cands) if (c.row.id !== p.row.id) assert.ok(!overlaps(p.box, {left: c.x - 5, right: c.x + 5, top: c.y - 5, bottom: c.y + 5}), 'never on another price');
  }
  assert.equal(placeTags(cands, () => ({w: 64, h: 22}), () => 5, box, {max: 4}).length, 4);
  // nearest places first: straight above, then below
  assert.deepEqual(tagOffsets(60, 20, 10).slice(0, 2), [[0, -20], [0, 20]]);
});

test('tags keep off the building being looked at; only the open listing’s own tag may stand on it at last', () => {
  const rows = [listing('own', 500), listing('other', 500, 7000, 13.68)], soft = [{left: 100, right: 900, top: 20, bottom: 590}];
  const cands = tagCandidates(rows, project, {left: 300, right: 700, top: 100, bottom: 500});
  const place = own => placeTags(cands, () => ({w: 64, h: 22}), () => 5, {left: 300, right: 700, top: 100, bottom: 500}, {soft, own}).map(p => p.row.id);
  assert.deepEqual(place(''), []);
  assert.deepEqual(place('own'), ['own']);
});

const frame = {left: 0, right: 800, top: 48, bottom: 600}, size = {w: 150, h: 24}, small = {w: 44, h: 20};
const square = (x, y, half) => ({left: x - half, right: x + half, top: y - half, bottom: y + half});
/** An area of `half` px round its anchor, with the middle of it as its core. */
const area = (x, y, half, more = {}) => ({anchor: {x, y}, size, small, box: square(x, y, half), core: square(x, y, half * 0.72), ...more});

test('places round an anchor: on it first, then outward to the longest line allowed', () => {
  const list = chipPlaces(size, 40);
  assert.deepEqual(list[0], [0, 0, 0]);
  assert.deepEqual([...new Set(list.map(p => p[2]))], [0, ...LABEL_GAPS.filter(g => g <= 40)]);
  // `gap`: how far the nearest edge of the chip is from its anchor
  for (const [dx, dy, gap] of list.slice(1)) { const off = Math.hypot(Math.max(0, Math.abs(dx) - size.w / 2), Math.max(0, Math.abs(dy) - size.h / 2)); assert.ok(off >= gap * 0.99 && off <= gap * 1.05, `${dx} ${dy}: ${off} for ${gap}`); }
});

test('an area larger than its chip carries it; a small one keeps its colour and its neighbour’s in view', () => {
  const [big] = placeLabels([area(400, 300, 120)], frame);
  assert.deepEqual([big.x, big.y, big.moved, big.small], [400, 300, 0, false]);
  const neighbour = area(470, 300, 34), [chip] = placeLabels([area(400, 300, 34), neighbour], frame, [], {max: 1});
  assert.ok(chip.moved > 0 && !overlaps(chip.box, neighbour.core) && !overlaps(chip.box, area(400, 300, 34).core));
  const [off] = placeLabels([area(400, 300, 120)], frame, [], {soft: [square(400, 300, 30)]});
  assert.ok(off.moved > 0, 'off the marks');
});

test('no label covers another or a control, and no line runs far across the map', () => {
  const items = Array.from({length: 60}, (_, i) => area(80 + (i % 10) * 70, 100 + Math.floor(i / 10) * 80, 30)), taken = [{left: 0, right: 200, top: 420, bottom: 600}];
  const spots = placeLabels(items, frame, taken);
  spots.forEach((s, i) => {
    assert.ok(s.box.left >= 0 && s.box.right <= 800 && s.box.top >= 48 && s.box.bottom <= 600);
    assert.ok(!overlaps(s.box, taken[0]));
    for (const o of spots.slice(i + 1)) assert.ok(!overlaps(s.box, o.box));
    assert.ok(s.moved <= 114, 'the longest line');
  });
  assert.ok(spots.some(s => s.small) && spots.some(s => !s.small));
  assert.ok(placeLabels(items, frame, taken, {max: 5}).length <= 5);
  assert.deepEqual(placeLabels([area(400, 300, 30)], frame, [frame]), [], 'no free place, no label');
});

test('where the map is full, an area carries its bare figure on itself — or nothing, when it is smaller than that', () => {
  const crowd = [[330, 300], [470, 300], [400, 240], [400, 360], [330, 240], [470, 240], [330, 360], [470, 360]].map(([x, y]) => area(x, y, 34));
  const find = half => placeLabels([area(400, 300, half), ...crowd], frame, [], {reach: 40, limit: 40}).find(s => s.i === 0);
  const own = find(30);
  assert.equal(own.small, true); assert.ok(Math.abs(own.x - 400) <= 9 && Math.abs(own.y - 300) <= 17);
  assert.equal(find(9), undefined);
  assert.equal(placeLabels([area(400, 300, 30, {small: null}), ...crowd], frame, [], {reach: 40, limit: 40}).some(s => s.i === 0), false);
});

test('a label keeps its side while that is still a good place', () => {
  const [first] = placeLabels([area(400, 300, 34)], frame), dx = first.x - 400, dy = first.y - 300;
  const [again] = placeLabels([area(402, 301, 34, {last: [dx, dy]})], frame);
  assert.deepEqual([again.x - 402, again.y - 301], [dx, dy]);
});

test('a leader leaves the chip at its edge, on the way to its place', () => {
  assert.deepEqual(leaderStart({x: 100, y: 100}, {w: 60, h: 20}, {x: 100, y: 200}), {x: 100, y: 110});
  assert.deepEqual(leaderStart({x: 100, y: 100}, {w: 60, h: 20}, {x: 300, y: 100}), {x: 130, y: 100});
});

test('every priced listing with a point can carry a tag', () => {
  const rows = filterRows(load().data.rows, {}).filter(hasPoint), priced = rows.filter(r => unitPriceOf(r) != null);
  assert.equal(tagCandidates(rows, () => ({x: 500, y: 300}), box).length, priced.length);
});
