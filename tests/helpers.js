/** Shared loaders for the node tests (data files are read once per process). */
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {decodeDataset, setProvinces} from '../js/model.js';
import {buildAreaIndex, attachFrames} from '../js/areas.js';
import {setLanguage} from '../js/words.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = new Map();
export const readJSON = path => { if (!cache.has(path)) cache.set(path, JSON.parse(readFileSync(join(ROOT, path), 'utf8'))); return cache.get(path); };
export const readBytes = path => readFileSync(join(ROOT, path));
export const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');
export const frameFiles = () => readdirSync(join(ROOT, 'data/frames')).filter(f => f.endsWith('.json')).sort();
/** The visible text of a piece of HTML. */
export const text = html => String(html).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

let loaded = null;
/** The shipped data set, decoded exactly as the browser does (outlines attached only when asked). */
export function load({frames = []} = {}) {
  if (!loaded) {
    const indexJSON = readJSON('data/area-index.json'), provincesGeo = readJSON('data/provinces.geojson');
    setProvinces(indexJSON.provinces);
    const index = buildAreaIndex(indexJSON);
    const raw = readJSON('data/listings.json');
    const data = decodeDataset(raw, index);
    loaded = {raw, data, index, indexJSON, provincesGeo};
  }
  for (const code of frames) attachFrames(loaded.index, readJSON(`data/frames/${code}.json`));
  return loaded;
}

/**
 * The same data decoded on a page of another language: the words a row and a status carry are written when the data is
 * decoded, as in the browser, where the page's language is known before anything is read.
 */
export function loadIn(lang) {
  setLanguage(lang);
  try {
    const index = buildAreaIndex(readJSON('data/area-index.json'));
    return {data: decodeDataset(readJSON('data/listings.json'), index), index};
  } finally { setLanguage('th'); }
}
