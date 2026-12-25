/**
 * Listing × building (js/listing-building.js) on made-up streets: a camera's ray, a point in or beside a footprint, and what
 * is never tied to a building. Metres are laid out round one point so each expectation can be read from the drawing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {castRay, footprintAt, nearestFootprint, linkListing, linkListings, canLink, hasCamera, isApproximate, APPROXIMATE_POINTS, searchPoints, RAY_MAX_M, RAY_SPREAD_DEG, PIN_REACH_M, MIN_AREA_M2} from '../js/listing-building.js';
import {pointInRing} from '../js/shell/geometry.js';
import {load} from './helpers.js';

const O = [104.86, 15.23], KX = 111320 * Math.cos((O[1] * Math.PI) / 180), KY = 110574;
/** [metres east, metres north] of the origin as lon/lat. */
const at = (x, y) => [O[0] + x / KX, O[1] + y / KY];
const metres = ([lon, lat]) => [(lon - O[0]) * KX, (lat - O[1]) * KY];
/** A rectangle footprint from (x0, y0) to (x1, y1) metres. */
const block = (id, x0, y0, x1, y1, holes = []) => ({id, outer: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1), at(x0, y0)], holes});
const near = (a, b, tol = 0.15) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test('a camera’s ray meets the first footprint it enters; the marker stands where it meets it', () => {
  const street = [block('north', -20, 10, 20, 22), block('behind', -20, 30, 20, 45), block('south', -20, -25, 20, -10)];
  const hit = castRay(O, 0, street);
  assert.equal(hit.id, 'north', 'the building the camera faces, not the one behind it nor the one at its back');
  near(hit.distanceM, 10);
  near(metres(hit.at)[0], 0); near(metres(hit.at)[1], 10);
  assert.equal(hit.turned, 0);
  assert.equal(castRay(O, 180, street).id, 'south');
  // headings are compass degrees, clockwise from north
  const east = castRay(O, 90, [block('e', 12, -4, 25, 4), block('w', -25, -4, -12, 4)]);
  assert.equal(east.id, 'e'); near(metres(east.at)[0], 12);
  const slanted = castRay(O, 45, [block('ne', 10, 10, 20, 20)]);
  assert.equal(slanted.id, 'ne'); near(slanted.distanceM, Math.hypot(10, 10));
});

test('the ray reaches 60 m and no farther; when it meets nothing, the same ray 6° to either side is tried, the nearer hit wins', () => {
  assert.deepEqual([RAY_MAX_M, RAY_SPREAD_DEG], [60, 6]);
  assert.equal(castRay(O, 0, [block('far', -10, 59, 10, 70)]).id, 'far');
  assert.equal(castRay(O, 0, [block('too far', -10, 61, 10, 70)]), null);
  // a gap between two buildings: straight ahead nothing, 6° to the right a wall at 30 m, to the left one at 20 m
  const gap = [block('right', 2, 30, 12, 40), block('left', -12, 20, -1.5, 30)], hit = castRay(O, 0, gap);
  assert.equal(hit.id, 'left');
  assert.equal(hit.turned, -6);
  assert.equal(castRay(O, 0, gap, {spreadDeg: 0}), null);
  assert.equal(castRay(O, 0, [block('wide of it', 20, 30, 30, 40)]), null, 'a building beside the view is not the one the camera faces');
  assert.equal(castRay(null, 0, gap), null);
  assert.equal(castRay(O, NaN, gap), null);
});

test('a camera that stands inside a loose outline faces it only when its body lies ahead; slips of the building data are not buildings', () => {
  const loose = block('loose', -15, -2, 15, 12), across = block('across', -15, -30, 15, -14);
  const ahead = castRay(O, 0, [loose, across]);
  assert.equal(ahead.id, 'loose'); assert.equal(ahead.distanceM, 0);
  assert.equal(castRay(O, 180, [loose, across]).id, 'across', 'turned away from it, the camera faces the other side of the street');
  assert.ok(MIN_AREA_M2 > 0);
  assert.equal(castRay(O, 0, [block('kiosk', -1, 5, 1, 8), block('shophouse', -10, 12, 10, 24)]).id, 'shophouse');
});

test('a point takes the footprint it stands in — the smallest that holds it, never through a hole', () => {
  const yard = [at(-5, -5), at(5, -5), at(5, 5), at(-5, 5), at(-5, -5)];
  assert.equal(footprintAt(O, [block('big', -30, -30, 30, 30), block('own', -8, -8, 8, 8)]).id, 'own');
  assert.equal(footprintAt(O, [block('court', -30, -30, 30, 30, [yard])]), null, 'a courtyard is not the building');
  assert.equal(footprintAt(at(50, 0), [block('big', -30, -30, 30, 30)]), null);
});

test('else the nearest footprint within 25 m of the listing’s own pin; a point that is not its pin lights no building', () => {
  assert.equal(PIN_REACH_M, 25);
  const list = [block('a', 20, -5, 32, 5), block('b', -40, -5, -28, 5)];
  const hit = nearestFootprint(O, list, 25);
  assert.equal(hit.id, 'a'); near(hit.distanceM, 20);
  near(metres(hit.edge)[0], 20); near(metres(hit.edge)[1], 0);      // where the line from the mark ends: the nearest point of the outline
  assert.equal(nearestFootprint(O, list, 15), null);
  const point = {longitude: O[0], latitude: O[1]};
  assert.equal(linkListing({...point, pointKind: 'pin'}, list).id, 'a');
  assert.equal(linkListing({...point, pointKind: 'pin'}, list).rule, 'near');
  assert.equal(linkListing({...point, pointKind: 'unverified', pointFrom: 'road'}, list), null);
  assert.equal(linkListing({...point, pointKind: 'pin'}, [block('far', 26, -5, 40, 5)]), null, 'never widened to some building nearby');
});

test('a point estimated from a listing’s words — the road it names, a place nearby — is tied to no building; a camera still is', () => {
  assert.deepEqual([...APPROXIMATE_POINTS], ['road', 'named_road', 'landmark', 'coarse']);
  const list = [block('near', 3, -5, 15, 5), block('under', -4, -4, 2, 4)], point = {longitude: O[0], latitude: O[1], pointKind: 'unverified'};
  assert.equal(linkListing({...point, pointFrom: 'camera'}, list), null, 'a camera’s place without its heading is a place on the road, even inside an outline');
  assert.equal(linkListing({...point, pointKind: 'pin', pointFrom: 'listing_map'}, list).id, 'under');
  for (const pointFrom of APPROXIMATE_POINTS) {
    assert.deepEqual([canLink({...point, pointFrom}), linkListing({...point, pointFrom}, list), searchPoints([{...point, pointFrom}])], [false, null, []], pointFrom);
    assert.equal(linkListing({...point, pointFrom, cam: at(0, -20), hd: 0}, list).rule, 'camera');
  }
});

test('the best evidence speaks first: the camera, then the point; the marker moves only for a camera', () => {
  const list = [block('faced', -10, 10, 10, 22), block('under the pin', 25, -8, 45, 8)], pin = at(35, 0);
  const row = {id: 'r', cam: O, hd: 0, longitude: pin[0], latitude: pin[1], pointKind: 'pin'};
  const seen = linkListing(row, list);
  assert.deepEqual([seen.rule, seen.id], ['camera', 'faced']); near(metres(seen.at)[1], 10);
  const missed = linkListing({...row, hd: 180}, list);
  assert.deepEqual([missed.rule, missed.id, missed.at], ['inside', 'under the pin', pin], 'the camera faces nothing: the listing’s own pin may still speak');
  assert.equal(linkListing({...row, hd: 180, longitude: O[0], latitude: O[1], pointKind: 'unverified', pointFrom: 'camera'}, list), null,
    'a camera’s own place is on the road: the building nearest to it could be across the street');
  assert.equal(linkListing({...row, signNotFound: true}, list), null, 'a sign the team looked for again and did not find is tied to nothing');
  assert.equal(linkListing({id: 'x', longitude: null, latitude: null}, list), null);
  assert.deepEqual([canLink(row), canLink({...row, signNotFound: true}), canLink({id: 'x'}), hasCamera({cam: O}), hasCamera(row)], [true, false, false, false, true]);
  const many = linkListings([row, {id: 'none', longitude: at(200, 0)[0], latitude: O[1], pointKind: 'pin'}], list);
  assert.deepEqual([...many.keys()], ['r'], 'a listing without a building is not in the map');
  assert.equal(linkListings([row], []).size, 0);
});

test('the places searched cover the ray and the reach, so the building tier can keep what stands there', () => {
  const camera = searchPoints([{cam: O, hd: 0, longitude: O[0], latitude: O[1], pointKind: 'unverified'}]).map(metres);
  assert.ok(camera.every(([x, y]) => Math.hypot(x, y) <= RAY_MAX_M + 0.5));
  for (const [x0, y0, x1, y1] of [[-6, 20, 6, 32], [-5, 48, 5, 60]]) assert.ok(camera.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), 'a building on the ray holds one of the points');
  const pin = searchPoints([{longitude: O[0], latitude: O[1], pointKind: 'pin'}]);
  const ring = block('beside', 14, -6, 24, 6).outer;
  assert.ok(pin.some(p => pointInRing(p, ring)));
  assert.deepEqual(searchPoints([{id: 'x'}, {cam: O, hd: 0, signNotFound: true}]), []);
});

test('the shipped listings: which can be looked up, and with what', () => {
  const {data} = load(), k = data.meta.counts;
  assert.equal(data.rows.filter(hasCamera).length, k.cameras);
  assert.deepEqual(data.meta.point.noBuilding, [...APPROXIMATE_POINTS], 'the build and the page name the same kinds of point');
  for (const r of data.rows) {
    if (r.signNotFound) assert.equal(canLink(r), false, r.id);
    else assert.equal(canLink(r), hasCamera(r) || r.pointKind === 'pin', r.id);
    if (isApproximate(r)) assert.equal(r.pointKind, 'unverified', `${r.id}: an approximate position is never a pin`);
    assert.deepEqual([r.link, r.at], [null, null], `${r.id}: a building is a reading of the map on screen, never in the data`);
  }
});
