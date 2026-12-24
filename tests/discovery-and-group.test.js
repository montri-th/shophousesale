// The family's rule: a demo stays out of search engines, and its group label follows the dataset registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the page asks search engines not to index it, with no signal that contradicts it', () => {
  assert.equal((html.match(/<meta name="robots" content="noindex, nofollow">/g) || []).length, 1);
  assert.doesNotMatch(html, /<link rel="canonical"[^>]*landometer\.com/);
  assert.ok(!existsSync(new URL('../sitemap.xml', import.meta.url)), 'a noindex demo has no sitemap');
  assert.ok(!existsSync(new URL('../robots.txt', import.meta.url)), 'no robots.txt block either: the meta tag is the signal');
});

test('the group label follows the dataset registry: LAND', () => {
  assert.deepEqual(html.match(/CITYMETER · (LAND|LOCATION|LIVING)</g), ['CITYMETER · LAND<']);
});

test('the page declares Thai and English', () => {
  assert.match(html, /<meta name="citymeter:languages" content="th en">/);
});
