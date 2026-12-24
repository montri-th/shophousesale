/**
 * Shophouse for Sale · the area's context over time: people in the civil register, the series CityMETER · Administrative
 * Area publishes on the same Pages site, read with the shared trend module (citymeter-shell, js/shell/trend.js) the
 * way every demo reads a series. Context for the area — never a number of tenants, buyers or customers, never a figure
 * about a building or a listing. No file is read from production.
 *
 * One pack per province (`population-pack/<CODE>.json`, citymeter-trend-pack/1) holds the country, the province and
 * its districts for the measures of people in the register; `TH.json` holds the country alone. This view takes one
 * measure out of the pack (js/dataset.js CONTEXT) and shows it for the country, the province of the filter or the open
 * district, each against the area above it, under a heading that names it the area's context. The panel's foot line
 * names the file's source (`trendSource`). The listings carry no history of their own: a listing is what was seen on
 * one day, so nothing here draws a series of listings or of asking amounts.
 */
import {summaryText, chartHtml, badgeHtml, tableHtml, chipsHtml, chipsOf, direction, dateLabel, isMeasured, trendFromPack, TREND_SCHEMA} from './shell/trend.js';
import {CONTEXT} from './dataset.js';

/**
 * Where Administrative Area publishes its trend files, relative to this page as every data fetch is: the demos stand
 * side by side on the CityMETER Pages site and on GitHub Pages.
 */
export const CONTEXT_BASE = '../administrativearea/data/trend/population-pack/';
/** The series this view reads. */
export const MEASURE = Object.freeze({id: CONTEXT.measure});

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The trend address of a place: TH for the country, the province code, or a district `UBN/D/3401`. */
export function trendAt({province = '', area = null} = {}) {
  if (area?.id && area.province) return `${area.province}/D/${area.id}`;
  return province || 'TH';
}
/** The province file a place reads from (the country reads TH). */
export const provinceOf = at => (!at || at === 'TH' ? 'TH' : String(at).split('/')[0]);
/** The URL of the pack of a place. */
export const contextFile = at => `${CONTEXT_BASE}${provinceOf(at)}.json`;
/** The trend document of a fetched pack: its one measure (null when the pack lacks it). */
export const contextDoc = (pack, context = CONTEXT) => trendFromPack(pack, context.measure);

/** A file is usable when it is the contract and names the measure this view expects. */
export const validTrend = (doc, id = MEASURE.id) => doc?.schema === TREND_SCHEMA && doc.measure?.id === id && Boolean(doc.areas) && typeof doc.areas === 'object';

/** Ten years where the area's latest definition holds ten, else every period. */
export function defaultChip(doc, at) {
  return chipsOf(doc, at).includes('10y') ? '10y' : 'all';
}
const chipFor = (doc, at, chip) => (chip && chipsOf(doc, at).includes(chip) ? chip : defaultChip(doc, at));

/**
 * The reading of one place with the module's pieces. Empty when the file holds no measured period for the place (the
 * section is then left out, never drawn empty).
 */
export function trendBlocks(doc, at, {chip = '', t = '', nameOf = a => a, lang = 'th', id = MEASURE.id} = {}) {
  if (!at || !validTrend(doc, id) || !(doc.areas[at] || []).some(p => isMeasured(p[2]))) return '';
  const e = lang === 'en';
  const c = chipFor(doc, at, chip);
  const question = e ? doc.display?.questionEn : doc.display?.question;
  return `<div class="trend" data-schema="${TREND_SCHEMA}" data-measure="${esc(doc.measure.id)}" data-scale="${esc(doc.display?.scale || 'landometer-series-10-v8')}">`
    + (question ? `<p class="trend-question">${esc(question)}</p>` : '')
    + `<p class="trend-summary">${esc(summaryText(doc, at, {chip: c, lang, nameOf}))}</p>`
    + chartHtml(doc, at, {chip: c, lang, nameOf, t})
    + badgeHtml(direction(doc, at, {chip: c}), {lang})
    + `<details class="trend-table-fold"><summary>${e ? 'Show as a table' : 'ดูเป็นตาราง'}</summary>${tableHtml(doc, at, {chip: c, lang, nameOf})}</details>`
    + chipsHtml(doc, at, {chip: c, lang})
    + '</div>';
}

/** The words the section's heading carries beside “บริบทของพื้นที่”: what the series counts. */
export const trendLabel = (lang = 'th', context = CONTEXT) => (lang === 'en' ? context.en : context.th);

/** The file's source as one part of the panel's foot line, in the page's language (with the date it was read). */
export function trendSource(doc, lang = 'th', context = CONTEXT) {
  const read = dateLabel(doc.source.retrievedAt, lang);
  return lang === 'en'
    ? `${context.en}: ${context.sourceEn} via CityMETER Administrative Area, read ${read}`
    : `${context.th}: ${context.sourceTh} ผ่าน CityMETER Administrative Area อ่าน ${read}`;
}
