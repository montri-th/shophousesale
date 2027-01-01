/**
 * Release consistency: one cache tag on every entry file AND every ES module (import map), one product version and
 * one identity across package.json, design-intent.json and the handoff brief. A browser must never pair an entry from
 * this release with a module cached from the previous one; the province frame files take the same tag from
 * import.meta.url (js/app.js#RELEASE).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {ROOT, readJSON, sha256, readBytes} from './helpers.js';

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const modules = () => [
  ...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js') && f !== 'launch.js').map(f => `js/${f}`),
  ...readdirSync(join(ROOT, 'js/vendor')).filter(f => f.endsWith('.js')).map(f => `js/vendor/${f}`),
  ...readdirSync(join(ROOT, 'js/shell')).filter(f => f.endsWith('.js') && f !== 'launch.js').map(f => `js/shell/${f}`),
];

test('one cache tag on every entry file and every module in the import map', () => {
  const tags = [...html.matchAll(/\?v=([0-9A-Za-z-]+)/g)].map(m => m[1]);
  assert.ok(tags.length >= 6 + modules().length, `${tags.length} tags`);
  const tag = tags[0];
  assert.match(tag, /^\d{8}-r\d{1,2}$/);
  assert.deepEqual([...new Set(tags)], [tag], 'a single cache tag across index.html');

  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const expected = Object.fromEntries(modules().sort().map(m => [`./${m}`, `./${m}?v=${tag}`]));
  assert.deepEqual(map, expected, 'every ES module (except the classic launch.js) is mapped to its tagged URL');
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('type="module"'), 'the import map precedes every module script');

  // Every static relative import in js/ resolves to a mapped module.
  for (const m of modules()) {
    const src = readFileSync(join(ROOT, m), 'utf8');
    for (const [, spec] of src.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const resolved = new URL(spec, `https://x.test/${m}`).pathname.slice(1);
      assert.ok(map[`./${resolved}`], `${m} imports ${spec} → ${resolved} is not in the import map`);
    }
  }
  // The frame files are versioned with the same tag, read from the module URL (not a second constant).
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), /new URL\(import\.meta\.url\)\.searchParams\.get\('v'\)/);
  const brief = readJSON('handoff/product-brief.json');
  assert.equal(brief.delivery.cacheTag, `?v=${tag}`, 'the brief names the shipped tag');
  assert.equal(brief.releaseTag, tag);
  assert.equal(brief.updatedOn.replaceAll('-', ''), tag.slice(0, 8), 'the tag is the release date');
});

test('one product version and one identity across package.json, design intent, the brief, the page and the scripts', () => {
  const pkg = readJSON('package.json'), brief = readJSON('handoff/product-brief.json'), intent = readJSON('design-intent.json');
  assert.equal(pkg.version, '0.3.5');
  for (const doc of [brief, intent]) assert.equal(doc.productVersion, pkg.version);
  assert.equal(brief.productId, pkg.name);
  assert.match(pkg.name, /^citymeter-shophouse-(rent|sale)$/);
  const slug = brief.repository.match(/^https:\/\/github\.com\/montri-th\/([a-z0-9-]+)$/)[1];
  assert.equal(brief.liveUrl, `https://montri-th.github.io/${slug}/`);
  assert.match(html, new RegExp(`data-public="https://montri-th\\.github\\.io/${slug}/"`));
  const theme = html.match(/data-theme-key="([^"]+)"/)[1];
  assert.equal(theme, `citymeter-${slug}-theme`);
  assert.match(readFileSync(join(ROOT, 'js/app.js'), 'utf8'), new RegExp(`THEME_KEY = '${theme}'`));
  const handoff = readFileSync(join(ROOT, 'scripts/build-handoff.mjs'), 'utf8');
  assert.match(handoff, new RegExp(`productId: '${pkg.name}'`));
  assert.match(handoff, new RegExp(`liveUrl: 'https://montri-th\\.github\\.io/${slug}/'`));
  assert.match(readFileSync(join(ROOT, 'scripts/verify-live.mjs'), 'utf8'), new RegExp(`opt\\('--base', 'https://montri-th\\.github\\.io/${slug}/'\\)`));
  const name = html.match(/data-name="([^"]+)"/)[1];
  assert.match(html, new RegExp(`<title>${name} · CityMETER</title>`));
  assert.deepEqual([readJSON('site.webmanifest').name, readJSON('site.webmanifest').short_name], [`${name} · CityMETER`, name]);
  // nothing of the sibling's identity is left in a machine spot
  for (const f of ['index.html', 'package.json', 'site.webmanifest', 'scripts/build-handoff.mjs', 'scripts/verify-live.mjs', 'js/dataset.js']) {
    assert.doesNotMatch(readFileSync(join(ROOT, f), 'utf8'), /citymeter-office|montri-th\.github\.io\/office|data\/offices\.json/, f);
  }
});

test('the brief states the data it was written from: the file hashes and the counts of the build', () => {
  const brief = readJSON('handoff/product-brief.json'), data = readJSON('data/listings.json');
  for (const [file, hash] of Object.entries(brief.data.files)) assert.equal(sha256(readBytes(file)), hash, file);
  assert.deepEqual(brief.data.counts, data.meta.counts);
  assert.deepEqual(brief.data.master, data.meta.master);
  assert.equal(brief.data.rights.override, data.meta.rights.override);
  assert.equal(brief.firstScreen.fixtures.listings, data.meta.counts.listings);
  assert.equal(brief.firstScreen.fixtures.passing, data.meta.counts.listed);
  assert.equal(brief.firstScreen.fixtures.pricesPerUnit, data.meta.counts.unitPriced);
  assert.equal(brief.shell.version, readJSON('js/shell/manifest.json').version);
});

test('the documents carry the figures of the data: scripts/build-docs.mjs finds nothing to change', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/build-docs.mjs'), '--check'], {encoding: 'utf8'});
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
});

test('the first screen never reads as a market price or a number of shophouses on the market', () => {
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.match(description, /บนเว็บประกาศ/, 'where the listings are from');
  assert.match(description, /มีทางกลับไปเว็บต้นทาง/, 'and that each leads back there');
  assert.match(description, /ต่อคูหา/, 'the price per unit leads');
  assert.match(description, /ไม่ใช่ราคาตลาด และไม่ใช่จำนวนอาคารพาณิชย์ในตลาด/);
  assert.doesNotMatch(description, /ทั่วประเทศ|ทั้งประเทศ|ทั้งหมดในประเทศ/);
  assert.equal(html.match(/<meta property="og:description" content="([^"]*)"/)[1], description);
  assert.doesNotMatch(readJSON('site.webmanifest').description, /ทั่วประเทศ|ทั้งตลาด/);
  const english = readFileSync(join(ROOT, 'js/lang-en.js'), 'utf8');
  assert.match(english, /Not a market price, and not the number of shophouses on the market/);
});

test('every GeoJSON source the page adds sets GEOJSON_MAXZOOM, two levels above the building camera (MapLibre 5.6.2 throws below it under a pitched camera)', async () => {
  const {GEOJSON_MAXZOOM} = await import('../js/map-layers.js');
  const {BUILDING_MAX_ZOOM} = await import('../js/shell/camera.js');
  assert.ok(GEOJSON_MAXZOOM <= 24, 'geojson-vt allows at most 24');
  assert.ok(GEOJSON_MAXZOOM - BUILDING_MAX_ZOOM >= 2, `${GEOJSON_MAXZOOM} vs building camera ${BUILDING_MAX_ZOOM}`);
  let n = 0;
  for (const m of modules()) {
    const src = readFileSync(join(ROOT, m), 'utf8');
    for (const [call] of src.matchAll(/addSource\([^;]*?type: 'geojson'[^;]*?\);/g)) { n++; assert.match(call, /maxzoom: GEOJSON_MAXZOOM/, `${m}: ${call.slice(0, 90)}`); }
  }
  assert.ok(n >= 5, `found ${n} GeoJSON sources`);
});
