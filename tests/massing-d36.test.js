/**
 * D36 venue host exception (2026-12-13, at the owner's request, for the tall offices whose points fell in no building,
 * under D35): the CityMETER Building V4 building that holds an
 * office's point is drawn even when a smaller OSM building stands within CM_GAP_M — unless an OSM building holds the
 * point itself (then OSM is the office's building, as before).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {tileToLonLat, parseVectorTile} from '../js/shell/mvt.js';
import {shapeCmTile, roundingRadiusM, encloseOffsetM, indexOsmBuildings} from '../js/massing.js';
import {encodeTile, square} from './mvt-encode.js';

const T = {z: 14, x: 12767, y: 7560};
const ll = ring => ring.map(([px, py]) => tileToLonLat(px, py, T));
const pt = (x, y) => tileToLonLat(x, y, T);
const bboxOf = ring => [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))];
const zoneRing = ll([[0, 0], [4096, 0], [4096, 4096], [0, 4096], [0, 0]]);
const ZONE = Object.freeze({id: 'unit-a', code: '10010101', name: 'แขวงทดสอบ', province: 'BKK', bbox: bboxOf(zoneRing), polygons: [[zoneRing]], tileType: 'SUBDISTRICT', tileUnits: [{id: 'unit-a', bbox: bboxOf(zoneRing)}]});
const focus = ll([[0, 0], [4096, 0], [4096, 4096], [0, 4096], [0, 0]]);
const r = roundingRadiusM(16), d = encloseOffsetM(r);

// A low OSM building (6 m) 20 units (≈ 12 m) from a CityMETER tower (97 m) that OSM has not mapped.
const osmLow = parseVectorTile(encodeTile([{name: 'building', features: [
  {id: 401, properties: {render_height: 6, render_min_height: 0}, rings: [square(500, 500, 100)]},
]}])).layers.building;
// The same, plus an OSM building that holds the office's point inside the tower's outline.
const osmWithHost = parseVectorTile(encodeTile([{name: 'building', features: [
  {id: 401, properties: {render_height: 6, render_min_height: 0}, rings: [square(500, 500, 100)]},
  {id: 402, properties: {render_height: 30, render_min_height: 0}, rings: [square(650, 520, 60)]},
]}])).layers.building;
const cmTower = parseVectorTile(encodeTile([{name: 'building-detail', features: [
  {properties: {height_m: '97.00'}, rings: [square(620, 500, 100)]},
]}])).layers['building-detail'];
const inTower = pt(670, 550), inLow = pt(550, 550);

const shape = (osmLayer, venues) => shapeCmTile(T, cmTower, {regions: [focus], radiusM: r, offsetM: d,
  osm: indexOsmBuildings([{tile: T, layer: osmLayer, zones: [ZONE]}]), venues});

test('D35 alone: a CityMETER tower within CM_GAP_M of an OSM building is left out', () => {
  const out = shape(osmLow, []);
  assert.equal(out.kept, 0); assert.equal(out.osmFirst, 1); assert.equal(out.venueHosts, 0);
});

test('D36: the tower that holds an office point no OSM building holds is drawn (V4 stands in for the missing OSM building)', () => {
  const out = shape(osmLow, [inTower]);
  assert.equal(out.kept, 1); assert.equal(out.venueHosts, 1); assert.equal(out.osmFirst, 0);
  assert.equal(out.footprints[0].source, 'cm');
  assert.equal(out.footprints[0].height, 97);
});

test('D36 does not apply when the point is in an OSM building, or in no CityMETER building', () => {
  assert.equal(shape(osmWithHost, [inTower]).kept, 0, 'OSM holds the point: OSM is the office’s building');
  assert.equal(shape(osmLow, [inLow]).kept, 0, 'the point is in the OSM building beside the tower');
  assert.equal(shape(osmLow, [pt(3000, 3000)]).kept, 0, 'a point elsewhere changes nothing');
});
