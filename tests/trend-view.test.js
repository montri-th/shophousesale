/**
 * The area's context over time (the demo hub's recipe, §7): people in the civil register, the pack CityMETER ·
 * Administrative Area publishes, read by relative URL with the shared trend module.
 *   file     the address of the page's selection (country, province or district) and the URL of its pack · a file
 *            that is not the contract or names another measure is refused
 *   view     the block with the module's pieces · no block for a place the file does not hold · the source for the one
 *            foot line, in Thai and in English
 *   page     the overview and a district carry the section under a heading that calls it the area's context, with
 *            one provenance line; the listings have no series of their own
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONTEXT_BASE, MEASURE, contextDoc, contextFile, provinceOf, trendAt, trendBlocks, trendLabel, trendSource, validTrend} from '../js/trend-view.js';
import {CONTEXT} from '../js/dataset.js';
import {load, text} from './helpers.js';
import {renderOverview, renderArea, trendSection} from '../js/panel.js';
import {buildOverview, buildAreaProfile, checkMixOf} from '../js/profile-model.js';
import {summarizeAreaInsight} from '../js/area-insight.js';
import {filterRows, summarize, unitWords} from '../js/model.js';
import {setLanguage} from '../js/words.js';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
// A cut of the published pack: the country, one province and one of its districts (tests/fixtures/context-sample.json).
const sample = JSON.parse(read('tests/fixtures/context-sample.json'));
const doc = contextDoc(sample.json);
const PLACE = sample.province, DISTRICT = `${sample.province}/D/${sample.district}`;
const nameOf = at => ({TH: 'ประเทศไทย', [PLACE]: sample.provinceTh, [DISTRICT]: sample.districtTh}[at] || at);

test('the address of a selection and the URL of its pack', () => {
  assert.equal(trendAt({}), 'TH');
  assert.equal(trendAt({province: PLACE}), PLACE);
  assert.equal(trendAt({area: {id: sample.district, province: PLACE}}), DISTRICT);
  assert.equal(CONTEXT_BASE, '../administrativearea/data/trend/population-pack/');
  assert.equal(contextFile('TH'), '../administrativearea/data/trend/population-pack/TH.json');
  assert.equal(contextFile(PLACE), `../administrativearea/data/trend/population-pack/${PLACE}.json`);
  assert.equal(contextFile(DISTRICT), contextFile(PLACE), 'a district reads its province’s pack');
  assert.equal(provinceOf(DISTRICT), PLACE);
  assert.equal(CONTEXT.kind, 'pack');
  assert.equal(MEASURE.id, CONTEXT.measure);
  assert.equal(CONTEXT.measure, 'population');
  assert.ok(validTrend(doc), 'the sample is the contract and names the measure');
  assert.equal(validTrend({...doc, measure: {...doc.measure, id: 'another-measure'}}), false, 'another measure is refused');
  assert.equal(validTrend({...doc, schema: 'something-else/1'}), false, 'another schema is refused');
  assert.equal(contextDoc({schema: 'citymeter-trend-pack/1', docs: {}}), null, 'a pack without the measure gives no document');
});

test('the block: the module’s pieces for a place the file holds, nothing for one it does not', () => {
  for (const at of ['TH', PLACE, DISTRICT]) {
    const html = trendBlocks(doc, at, {nameOf});
    assert.match(html, /class="trend"/, at);
    assert.match(html, /data-trend-chip=/, 'the range chips');
    assert.doesNotMatch(text(html), /undefined|NaN|null/, at);
  }
  assert.match(text(trendBlocks(doc, PLACE, {nameOf})), new RegExp(sample.provinceTh));
  assert.match(trendBlocks(doc, PLACE, {nameOf, lang: 'en'}), /Show as a table/);
  assert.equal(trendBlocks(doc, '', {nameOf}), '', 'no address, no section');
  assert.equal(trendBlocks(doc, 'ZZZ', {nameOf}), '', 'a place the file does not hold');
  assert.doesNotMatch(trendBlocks(doc, PLACE, {nameOf}), /forecast|ประมาณการ|คาดการณ์/, 'no projected line');
});

test('the source of the file for the one foot line, in both languages', () => {
  assert.ok(trendSource(doc).startsWith(`${CONTEXT.th}: ${CONTEXT.sourceTh} ผ่าน CityMETER Administrative Area อ่าน `));
  assert.ok(trendSource(doc, 'en').startsWith(`${CONTEXT.en}: ${CONTEXT.sourceEn} via CityMETER Administrative Area, read `));
  assert.equal(trendLabel('th'), CONTEXT.th);
  assert.equal(trendLabel('en'), CONTEXT.en);
});

test('the overview and a district carry the section as the area’s context, with one provenance line that names its source', () => {
  const {data, index} = load();
  const rows = filterRows(data.rows, {});
  const trend = {html: trendBlocks(doc, 'TH', {nameOf}), source: trendSource(doc), label: trendLabel('th')};
  const ctx = {meta: data.meta, unit: unitWords('count'), index, cohort: '', hasPrices: data.hasPrices, hasPoints: data.hasPoints, reasons: data.reviewReasons,
    passing: rows.filter(r => r.cohort === 'listed').length, checkMix: checkMixOf(rows, data.reviewReasons, data.dups.size), trend};
  const insight = summarizeAreaInsight(rows, index, {});
  const overview = renderOverview({insight, summary: summarize(rows), overview: buildOverview(rows, index, {groups: data.groups, reasons: data.reviewReasons}), focusMode: 'none', ctx});
  assert.match(overview, /class="panel-section trend-section"/);
  assert.match(text(overview), /บริบทของพื้นที่/);
  assert.equal((overview.match(/class="hint panel-foot provenance"/g) || []).length, 1, 'one foot line in the overview');
  assert.ok(text(overview).includes(trendSource(doc)), 'the foot line names the source of the context file');
  const areaId = rows.find(r => r.area).area;
  const area = renderArea(buildAreaProfile(rows, areaId, index, data.groups, {reasons: data.reviewReasons, dups: data.dups}), () => '#000000', ctx);
  assert.match(area, /class="panel-section trend-section"/);
  assert.equal((area.match(/class="hint panel-foot provenance"/g) || []).length, 1);
  assert.equal(trendSection({}), '', 'no file, no section (never drawn empty)');
  // English: the heading says it is the area's context
  setLanguage('en');
  try { assert.match(text(trendSection({trend: {html: '<div></div>', label: trendLabel('en')}})), /The area’s context/); } finally { setLanguage('th'); }
});

test('the page wires the section: a missing context file is said on the page, a site without the shared files stays quiet', () => {
  const app = read('js/app.js');
  assert.match(app, /trendCtx\(mode === 'area' \? areaById\(id\) : null\)/);
  assert.match(app, /'trend': \['กราฟบริบทของพื้นที่'/, 'a missing context file is said on the page');
  assert.match(app, /error\?\.status !== 404/, 'a 404 (a site that publishes only some demos) is not an error');
  assert.match(read('index.html'), /trend\.css\?v=/);
  const view = read('js/trend-view.js');
  assert.match(view, /from '\.\/shell\/trend\.js'/);
  assert.doesNotMatch(view, /https?:\/\//, 'the context is read by relative URL, never from production');
});
