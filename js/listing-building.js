/**
 * Listing × building: which building of the map a listing stands at — a display-time reading, never stored.
 *
 * The buildings are the ones the map draws: the original footprints of the focus tier (js/massing.js#buildings) —
 * OpenStreetMap first, CityMETER Building V4 where OpenStreetMap has none. A row is tied to ONE footprint by the best
 * evidence it carries, in this order:
 *
 *   camera  the row was seen in street imagery and the research sheet records where the camera stood and which way it
 *           was turned to the sign or the building (row.cam, row.hd): a ray from the camera along that heading; the first
 *           footprint it enters within RAY_MAX_M is the building the camera faces. When the ray meets nothing, the
 *           same ray RAY_SPREAD_DEG to either side (the nearer hit wins). The marker moves to the point where the ray
 *           meets the footprint: the front of the building, no longer the middle of the road.
 *   inside  the listing's own pin stands in a footprint (the smallest that holds it). The marker stays on the pin.
 *   near    the footprint nearest the listing's own pin, within PIN_REACH_M. The marker stays on the pin, a thin line joins it
 *           to the building (`edge`: the nearest point of its outline) and the page says how far that is.
 *
 * Only a camera with its heading and the listing's own pin speak for a building. An approximate position (APPROXIMATE_POINTS: a
 * point at road level, one estimated from the road or a nearby place the listing names, a coordinate recorded to about 100 m)
 * says where to look, not where the building is: the nearest footprint would be a guess, so such a row is tied to none.
 *
 * No footprint within reach: no building (null). It is never widened to “some building nearby”: a camera that faces a gap
 * in the building data is not given the building behind it (only a listing's own pin may still speak for the row), and a
 * row whose sign the research team looked for again and did not find (row.signNotFound) is tied to nothing.
 *
 * What it is not: an address, a floor or a unit. A row of shophouses is one footprint for many units, so the page calls
 * what it finds a building row (แนวอาคาร) and says the house number is not confirmed. An area count never depends on it.
 *
 * Pure functions on plain records, in local metres round the point (a few hundred metres: the error is below 1 cm).
 */
import {pointInRing} from './shell/geometry.js';

/** How far a street camera's ray looks for the building it faces (m). */
export const RAY_MAX_M = 60;
/** The two side rays tried when the ray itself meets nothing (degrees). */
export const RAY_SPREAD_DEG = 6;
/** Reach of the nearest-building rule round a listing's own pin (m). */
export const PIN_REACH_M = 25;
/** Footprints under this many m² are kiosks, poles and slips of the building data, never a shophouse (js/massing.js CHOICE_MIN_AREA_M2). */
export const MIN_AREA_M2 = 12;

const KY = 110574;
const kxAt = lat => 111320 * Math.cos((lat * Math.PI) / 180);
const finitePoint = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const boxOf = ring => {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
};
/** Rings of a footprint in metres round `at` (x east, y north). */
const localRing = (ring, at, kx) => ring.map(([lon, lat]) => [(lon - at[0]) * kx, (lat - at[1]) * KY]);
const ringArea = ring => {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(a / 2);
};
const holds = (rings, p) => pointInRing(p, rings[0]) && !rings.slice(1).some(h => pointInRing(p, h));

/** A row with the street camera that saw it: where it stood and which way it was turned. */
export const hasCamera = row => finitePoint(row?.cam) && Number.isFinite(row?.hd);
/** Approximate positions (row.pointFrom; scripts/dataset.json point: `building: false` and `coarse`): the page says “ตำแหน่งโดยประมาณ”. */
export const APPROXIMATE_POINTS = Object.freeze(['road', 'named_road', 'landmark', 'coarse']);
export const isApproximate = row => APPROXIMATE_POINTS.includes(row?.pointFrom);
/** Whether a row carries anything to look a building up with — a camera and its heading, or the listing's own pin — and its sign was not lost. */
export const canLink = row => Boolean(row) && !row.signNotFound && (hasCamera(row) || (row.pointKind === 'pin' && Number.isFinite(row.longitude) && Number.isFinite(row.latitude)));

/** Footprints whose box comes within `reachM` of a point, as local rings with their area: [{f, rings, area}]. */
function around(at, footprints, reachM) {
  const kx = kxAt(at[1]), dx = reachM / kx, dy = reachM / KY, out = [];
  for (const f of footprints || []) {
    if (!Array.isArray(f?.outer) || f.outer.length < 4) continue;
    const [w, s, e, n] = f.bbox || boxOf(f.outer);
    if (at[0] < w - dx || at[0] > e + dx || at[1] < s - dy || at[1] > n + dy) continue;
    const rings = [f.outer, ...(f.holes || [])].map(r => localRing(r, at, kx)), area = ringArea(rings[0]);
    if (area >= MIN_AREA_M2) out.push({f, rings, area});
  }
  return out;
}

/** Distances (m, ascending) at which a ray from the origin in direction [ux, uy] crosses the edges of a ring. */
function crossings(ring, [ux, uy]) {
  const out = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [ax, ay] = ring[i], ex = ring[i + 1][0] - ax, ey = ring[i + 1][1] - ay;
    const det = ex * uy - ey * ux;
    if (Math.abs(det) < 1e-12) continue;              // the edge runs along the ray
    const t = (ex * ay - ey * ax) / det, k = (ux * ay - uy * ax) / det;
    if (t >= 0 && k >= 0 && k <= 1) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

/** The first footprint one ray enters: {item, t} (t = metres from the camera), or null. */
function firstEntered(items, heading, maxM) {
  const rad = (heading * Math.PI) / 180, dir = [Math.sin(rad), Math.cos(rad)];
  let best = null;
  for (const it of items) {
    const hits = crossings(it.rings[0], dir);
    if (!hits.length) continue;
    // A camera standing inside an outline (a loose footprint that reaches over the road) faces that building only when
    // its body lies ahead of the camera; when the ray leaves it at once, the camera looks away from it.
    const inside = holds(it.rings, [0, 0]);
    const t = inside ? (hits[0] >= INSIDE_AHEAD_M ? 0 : null) : hits[0];
    if (t === null || t > maxM) continue;
    if (!best || t < best.t || (t === best.t && it.area < best.item.area)) best = {item: it, t, dir};
  }
  return best;
}
/** A camera inside an outline faces that building when at least this much of it lies ahead (m). */
export const INSIDE_AHEAD_M = 4;

/**
 * The building a street camera faces. cam = [lon, lat] of the camera, heading = degrees clockwise from north.
 * → {id, at: [lon, lat] where the ray meets the outline, distanceM, turned: degrees off the recorded heading} | null.
 */
export function castRay(cam, heading, footprints, {maxM = RAY_MAX_M, spreadDeg = RAY_SPREAD_DEG} = {}) {
  if (!finitePoint(cam) || !Number.isFinite(heading)) return null;
  const items = around(cam, footprints, maxM), kx = kxAt(cam[1]);
  const read = (hit, turned) => ({id: hit.item.f.id, at: [cam[0] + (hit.dir[0] * hit.t) / kx, cam[1] + (hit.dir[1] * hit.t) / KY], distanceM: Math.round(hit.t * 10) / 10, turned});
  const straight = firstEntered(items, heading, maxM);
  if (straight) return read(straight, 0);
  const sides = spreadDeg > 0 ? [-spreadDeg, spreadDeg].map(d => ({d, hit: firstEntered(items, heading + d, maxM)})).filter(x => x.hit) : [];
  sides.sort((a, b) => a.hit.t - b.hit.t || a.d - b.d);
  return sides.length ? read(sides[0].hit, sides[0].d) : null;
}

/** The smallest footprint that holds a point: {id} | null. */
export function footprintAt(point, footprints) {
  if (!finitePoint(point)) return null;
  let best = null;
  for (const it of around(point, footprints, 0)) if (holds(it.rings, [0, 0]) && (!best || it.area < best.area)) best = it;
  return best ? {id: best.f.id} : null;
}

/** The footprint nearest a point, measured to its outline, within `maxM`: {id, distanceM, edge: [lon, lat] nearest on it} | null. */
export function nearestFootprint(point, footprints, maxM) {
  if (!finitePoint(point) || !(maxM > 0)) return null;
  const toEdge = ([ax, ay], [bx, by]) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    return [ax + t * dx, ay + t * dy];
  };
  let best = null;
  for (const it of around(point, footprints, maxM)) {
    let d = Infinity, at = [0, 0];
    if (holds(it.rings, [0, 0])) d = 0;
    else for (const ring of it.rings) for (let i = 0; i < ring.length - 1; i++) { const q = toEdge(ring[i], ring[i + 1]), m = Math.hypot(...q); if (m < d) { d = m; at = q; } }
    if (d <= maxM && (!best || d < best.d || (d === best.d && it.area < best.area))) best = {id: it.f.id, d, at, area: it.area};
  }
  return best ? {id: best.id, distanceM: Math.round(best.d * 10) / 10, edge: [point[0] + best.at[0] / kxAt(point[1]), point[1] + best.at[1] / KY]} : null;
}

/**
 * The building of one listing. row: {cam?, hd?, longitude, latitude, pointKind}.
 * → {rule: 'camera' | 'inside' | 'near', id, at, distanceM, turned?, edge?} | null. `at` is where the marker stands.
 */
export function linkListing(row, footprints) {
  if (!canLink(row)) return null;
  if (hasCamera(row)) {
    const hit = castRay(row.cam, row.hd, footprints);
    if (hit) return {rule: 'camera', ...hit};
  }
  if (row.pointKind !== 'pin') return null;      // any other point is a place on a road or near it
  const point = [row.longitude, row.latitude];
  if (!finitePoint(point)) return null;
  const inside = footprintAt(point, footprints);
  if (inside) return {rule: 'inside', id: inside.id, at: point, distanceM: 0};
  const near = nearestFootprint(point, footprints, PIN_REACH_M);
  return near ? {rule: 'near', id: near.id, at: point, distanceM: near.distanceM, edge: near.edge} : null;
}

/** linkListing for many rows: Map(row id → link). Rows without a building are not in the map. */
export function linkListings(rows, footprints) {
  const out = new Map();
  if (footprints?.length) for (const r of rows || []) { const link = linkListing(r, footprints); if (link) out.set(r.id, link); }
  return out;
}


/**
 * The places a listing's building may stand, as points [lon, lat]: along its rays and round its point, STEP_M apart.
 * The focus tier keeps a CityMETER building that holds one of them when OpenStreetMap has none there (the venue exception
 * of js/massing.js#shapeCmTile) — without it a building standing within 20 m of a mapped one is left out, the ray would
 * pass through the gap, and the listing would be tied to a building farther down the street.
 */
export const STEP_M = 3;
export function searchPoints(rows) {
  const out = [];
  for (const r of rows || []) {
    if (!canLink(r)) continue;
    if (hasCamera(r)) {
      const kx = kxAt(r.cam[1]);
      for (const turned of [0, -RAY_SPREAD_DEG, RAY_SPREAD_DEG]) {
        const rad = ((r.hd + turned) * Math.PI) / 180;
        for (let d = STEP_M; d <= RAY_MAX_M; d += STEP_M) out.push([r.cam[0] + (Math.sin(rad) * d) / kx, r.cam[1] + (Math.cos(rad) * d) / KY]);
      }
    }
    if (r.pointKind !== 'pin' || !Number.isFinite(r.longitude) || !Number.isFinite(r.latitude)) continue;
    const kx = kxAt(r.latitude), reach = PIN_REACH_M;
    out.push([r.longitude, r.latitude]);
    for (let d = STEP_M; d <= reach; d += STEP_M) {
      const n = Math.max(6, Math.round((2 * Math.PI * d) / STEP_M / 2));
      for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; out.push([r.longitude + (Math.sin(a) * d) / kx, r.latitude + (Math.cos(a) * d) / KY]); }
    }
  }
  return out;
}
