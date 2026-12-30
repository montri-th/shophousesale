import test from 'node:test';
import assert from 'node:assert/strict';
import {readJSON} from './helpers.js';
import {createFrameStore} from '../js/frames.js';
import {buildAreaIndex, areaLocator, recordBounds} from '../js/areas.js';

const fresh = () => buildAreaIndex(readJSON('data/area-index.json'));
const offered = readJSON('data/listings.json').meta.frames;
// อุบลราชธานี (อำเภอเมืองอุบลราชธานี 3401) and ร้อยเอ็ด hold rows in both demos of the kind.
const [A, B, DISTRICT] = ['UBN', 'RET', '3401'];

test('frames load on demand per province: idempotent, merged, outlines attached to the index records', async () => {
  const index = fresh(), calls = [], loads = [];
  const store = createFrameStore({index, version: '20261225-r1', available: offered, fetchJSON: async url => { calls.push(url); return readJSON(`data/frames/${url.match(/frames\/(\w+)\.json/)[1]}.json`); }, onLoad: code => loads.push(code)});
  assert.ok(offered.includes(A) && offered.includes(B));
  assert.equal(index.byId.get(DISTRICT).feature, null, 'the index works without geometry');
  assert.ok(recordBounds(index.byId.get(DISTRICT)), 'bbox fallback before the outline arrives');
  await Promise.all([store.ensure(A), store.ensure(A)]);
  assert.deepEqual(calls, [`data/frames/${A}.json?v=20261225-r1`], 'one request per province, versioned by the release');
  assert.deepEqual(loads, [A]);
  assert.ok(index.byId.get(DISTRICT).feature, 'outline attached');
  assert.equal(store.areas().features.length, index.provinceById.get(A).areaTotal, 'every district of the province');
  const before = store.areas();
  await store.ensureMany([B, A, '', 'XXX']);
  assert.notEqual(store.areas(), before, 'a new FeatureCollection after each load (setData sees a new object)');
  assert.deepEqual(store.loadedCodes().sort(), [B, A].sort());
  const locate = areaLocator(index);
  assert.equal(locate(index.byId.get(DISTRICT).label), DISTRICT, 'display locator over the loaded outlines (labels only, never membership)');
});

test('a province without a row of the dataset has no outline file and is never requested', async () => {
  const index = fresh(), calls = [];
  // the listings may cover every province: then one that is not under test is left out of what the store offers
  const missing = index.provinces.map(p => p.id).find(code => !offered.includes(code)) || offered.find(code => ![A, B].includes(code));
  const store = createFrameStore({index, available: offered.filter(code => code !== missing), fetchJSON: async url => { calls.push(url); return readJSON('data/frames/UBN.json'); }});
  assert.equal(store.isOffered(missing), false);
  assert.equal(await store.ensure(missing), null);
  assert.deepEqual(calls, [], 'nothing is fetched for a province outside the dataset’s coverage');
  assert.equal(store.isOffered(A), true);
});

test('a failed province load is reported, never cached, and retried on the next request', async () => {
  const index = fresh();
  let fail = true;
  const errors = [];
  const store = createFrameStore({index, available: offered, fetchJSON: async () => { if (fail) throw new Error('offline'); return readJSON(`data/frames/${B}.json`); }, onError: (code, e) => errors.push([code, e.message])});
  await assert.rejects(store.ensure(B), /offline/);
  assert.deepEqual(errors, [[B, 'offline']]);
  assert.equal(store.isLoaded(B), false);
  fail = false;
  await store.ensure(B);
  assert.equal(store.isLoaded(B), true);
  const bad = createFrameStore({index, fetchJSON: async () => ({areas: {}})});
  await assert.rejects(bad.ensure(B), /Invalid frame file/);
});
