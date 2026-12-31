/**
 * CityMETER · Shophouse for Sale — the names a reader of this page may type (js/shell/finder.js lists them and opens what they name).
 * A listing by its road, its project or its number of floors; a road finds every listing on it.
 */
import {provinces, setProvinces, decodeDataset} from './model.js';
import {areaWord, buildAreaIndex} from './areas.js';

export const SEARCH_KINDS = Object.freeze([{id: 'road', auto: true}, {id: 'listing'}]);
/** Words a name may begin with, or carry, that people add or leave out; an array is one word written several ways. */
export const SEARCH_HEADS = Object.freeze([['อาคารพาณิชย์', 'ตึกแถว', 'ห้องแถว', 'shophouse', 'commercial building'], ['ถนน', 'ถ.'], ['ซอย', 'ซ.']]);
export const SEARCH_HINT = 'ลองชื่อถนน เขต/อำเภอ หรือจังหวัด';

/** Every entry, the few groups first, then the places. */
export function* searchEntries({data, index}) {
  const byCode = new Map(provinces().map(p => [p.code, p])), places = new Map();
  const within = r => {
    const key = r.area || r.province || '';
    if (!places.has(key)) { const a = r.area ? index.byId.get(r.area) : null, p = byCode.get(r.province); places.set(key, [a?.name, a?.nameEn, p?.th, p?.en]); }
    return places.get(key);
  };
  const roads = new Map();
  for (const r of data.rows) if (r.road && !r.dup) { const key = r.road.trim(); if (!roads.has(key)) roads.set(key, {n: 0, provinces: new Set()}); const x = roads.get(key); x.n++; if (r.province) x.provinces.add(r.province); }
  for (const [name, x] of roads) if (x.n > 1) yield {id: name, kind: 'road', name, n: x.n, provinces: x.provinces, weight: x.n};
  for (const r of data.rows) yield {id: r.id, kind: 'listing', name: r.name, nameEn: r.nameEn || undefined, within: within(r), province: r.province || '', area: r.area || '', weight: r.importance || 0, row: r, aka: r.road ? [r.road] : undefined};
}

/** The line under a name: what it is and where. Thai; an English page translates it part by part. */
export function searchNote(entry, {data, index}) {
  if (entry.kind === 'road') return ['ถนน', `${entry.n} ประกาศ`].join(' · ');
  const r = entry.row, a = r.area ? index.byId.get(r.area) : null, p = provinces().find(x => x.code === r.province);
  return ['ประกาศขาย', a?.name, p?.th].filter(Boolean).join(' · ');
}

/** The address a name opens, in the shared grammar (js/shell/url.js). */
export function searchAddress(entry) {
  const id = encodeURIComponent(entry.id);
  if (entry.kind === 'road') return `f.search=${id}`;
  return `e=${entry.kind}:${id}`;
}

/** The files the names come from, and how they are read, for the pictures and titles of shared links. */
export const SEARCH_FILES = Object.freeze({rows: 'data/listings.json', index: 'data/area-index.json'});
export function searchContext({rows, index: raw}) { setProvinces(raw.provinces); const index = buildAreaIndex(raw); return {data: decodeDataset(rows, index), index}; }
