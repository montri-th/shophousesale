import test from 'node:test';
import assert from 'node:assert/strict';
import {rankLabelCandidates, shortName, labelParts, centreCandidates, placeLabels, LABEL_MIN_ZOOM, LABEL_MAX} from '../js/labels.js';
import {load, loadIn} from './helpers.js';

// Labels near the middle of the view, most important first (floors + asking amount), short (icons before words),
// never covering the chrome or each other — the contract the sibling carries.
test('labels: importance first, then nearness to the centre; stable', () => {
  const c = [{row: {id: 'b', importance: 0.5}, d: 0.1}, {row: {id: 'a', importance: 0.9}, d: 0.9}, {row: {id: 'c', importance: 0.5}, d: 0.05}];
  assert.deepEqual(rankLabelCandidates(c).map(x => x.row.id), ['a', 'c', 'b']);
  assert.ok(LABEL_MIN_ZOOM >= 12 && LABEL_MAX.phone < LABEL_MAX.desktop);
});

test('short words drop what the dataset already says: a leading type word; never shorter than 3 characters', () => {
  const P = ['อุบลราชธานี', 'Ubon Ratchathani'];
  assert.equal(shortName({name: 'อาคารพาณิชย์ 3 ชั้น 2 คูหา · ถ.สรรพสิทธิ์'}, {places: P}), '3 ชั้น 2 คูหา · ถ.สรรพสิทธิ์');
  assert.equal(shortName({name: 'ตึกแถว 2 ชั้น'}, {places: P}), '2 ชั้น');
  assert.equal(shortName({name: 'Shophouse, 3 floors, 2 units'}, {places: P}), '3 floors, 2 units');
  assert.equal(shortName({name: 'อาคารพาณิชย์'}, {places: P}), 'อาคารพาณิชย์', 'never shorter than 3 characters: the full words stay');
});

test('candidates come from the central ellipse only; placement avoids blockers and other labels and respects the cap', () => {
  const rows = Array.from({length: 30}, (_, i) => ({id: `h${i}`, longitude: i, latitude: 0, importance: 1 - i / 30}));
  const box = {left: 0, right: 1000, top: 0, bottom: 600};
  const project = ([x]) => ({x: 100 + x * 30, y: 300});
  const cands = centreCandidates(rows, project, box, {skip: 'h3'});
  assert.ok(cands.every(c => Math.abs(c.x - 500) <= 360) && !cands.some(c => c.row.id === 'h3'));
  const blockers = [{left: 380, right: 520, top: 0, bottom: 600}];
  const placed = placeLabels(rankLabelCandidates(cands), () => ({w: 80, h: 20}), () => 5, box, {max: 4, blockers});
  assert.ok(placed.length <= 4);
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  for (const p of placed) assert.ok(!blockers.some(b => overlaps(p.box, b)), 'never on the chrome');
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) assert.ok(!overlaps(placed[i].box, placed[j].box), 'never on another label');
});

test('label text: the short words and the asking amount (left out when there is none — never 0)', () => {
  assert.deepEqual(labelParts({name: 'อาคารพาณิชย์ 3 ชั้น · ถ.ชยางกูร', ask: 15000}), {name: '3 ชั้น · ถ.ชยางกูร', price: 15000});
  assert.deepEqual(labelParts({name: 'ป้ายให้เช่าหน้าอาคาร', ask: null}), {name: 'ป้ายให้เช่าหน้าอาคาร', price: null});
  assert.deepEqual(labelParts({name: 'ตึกแถว 2 ชั้น', ask: 0}).price, null, 'a zero is not an asking amount');
});

test('every listing of the data set gets short words of 3 characters or more, in Thai and in English', () => {
  for (const {data} of [load(), loadIn('en')]) for (const r of data.rows) assert.ok(labelParts(r).name.length >= 3, r.id);
});
