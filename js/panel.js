/**
 * Reading panel views as HTML strings. Pure: no DOM access, no map.
 *
 * Every actionable element carries data-action (+ data-id / data-value); the app binds one delegated handler.
 * Actions: select-area · select-listing · select-building · select-province · filter-group · filter-cohort ·
 * set-metric · back · explore-top · clear-focus · open-charts · open-table · clear-filter · leave-area.
 *
 * Honest first screen (at the owner's request the page shows every listing of the register): the overview's headline
 * gives both numbers — the listings in the research register and how many of them pass the sheet's count rule — and
 * every listing carries its status as the sheet states it. No headline reads as a number of shophouses on the market:
 * the unit is “รายการในทะเบียนวิจัย” (a listing in the research register).
 *
 * Copy (the family's rule, carried from the sibling): short text in the words of people looking for a building, with
 * pictograms and small bar charts where a sentence would stand, and no caveat on screen. Exactness comes from the names
 * themselves — “ประกาศ” (a listing, never a building), “ค่าเช่าที่ขอ” / “ราคาที่ขอ” (what a listing asks, with the day it
 * was checked), a rank “จาก N”, the n of every median, the numerator and denominator of every share — and from one
 * provenance line per view: dataset · source · date · boundary, then “วิธีนับ” (DATA_METHOD.md, where the method and
 * its limits live). A row shows what its publication tier allows (js/model.js): the facts of its listing, or only where
 * it is counted, the day it was checked and its link, or that it is counted. Nothing of a listing page's own prose,
 * no photograph and no contact of any kind is ever on the page.
 *
 * The text is written in the page's language here (js/words.js `T`); place names come from the data's own English.
 */
import {DATASET} from './dataset.js';
import {productionLink, provinceName, hasPoint, isUnverifiedPoint, checkStatus, SIZE_BANDS, PRICE_MIN_N, measuredPrice, roadLabel, floorsText, unitsText} from './model.js';
import {areaLabel, areaLabelTh, districtWord} from './areas.js';
import {cueMarkup} from './cues.js';
import {actionBar} from './ask.js';
import {T, EN, num, dec, plural, dateText, dateRangeText} from './words.js';

export {num};
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
/** Whole-number share; a non-zero part never prints as 0% ("<1%"). */
export const pct = (part, whole) => (!whole ? '—' : part && Math.round((part / whole) * 100) === 0 ? '<1%' : `${num(Math.round((part / whole) * 100))}%`);
/** A number and its unit never split across lines in running text. */
const nw = html => `<span class="nowrap">${html}</span>`;
const safeURL = value => { try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const baht = v => `฿${num(v)}`;
/** A decorative pictogram of the approved subset (js/navigation.js PICTOGRAM_CONTRACT); the text carries the meaning. */
const pic = (kind, cls = '') => `<i class="${cls ? `${cls} ` : ''}pictogram pic-${esc(kind)}" aria-hidden="true"></i>`;
/** A name that has no English in the data stays Thai on an English page, marked so (never sent to the dictionary). */
const thai = text => (EN() && /[\u0E01-\u0E3A\u0E40-\u0E4E]/.test(String(text)) ? `<span lang="th" translate="no">${esc(text)}</span>` : esc(text));
/** The method and its limits (one link at the end of every provenance line). */
export const METHOD_URL = 'DATA_METHOD.md';
/** A share is printed as a percentage only from this many rows; with fewer the finding reads in counts. */
export const SHARE_MIN_N = 30;

export function link(url, label, cls = 'source-link') {
  const u = safeURL(url);
  return u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';
}

/* ---------- words of the dataset ---------- */

const NOUN = () => T(DATASET.nounTh, DATASET.nounEnPlural);
/** "13 ประกาศ" / "13 listings". */
export const listings = n => T(`${num(n)} ประกาศ`, `${num(n)} ${plural(n, 'listing', 'listings')}`);
const amounts = n => T(`${num(n)} ราคา`, `${num(n)} ${plural(n, 'asking amount', 'asking amounts')}`);
const districts = (n, word = '') => T(`${num(n)} ${word || 'เขต/อำเภอ'}`, `${num(n)} ${plural(n, 'district', 'districts')}`);
const provincesText = n => T(`${num(n)} จังหวัด`, `${num(n)} ${plural(n, 'province', 'provinces')}`);
/** The unit of every count: a listing in the research register (never a building, never the market). */
export const REGISTER_NOUN = () => T('รายการในทะเบียนวิจัย', 'listings in the research register');
/** The rows a view counts, named by the status filter: the default is every listing in the research register. */
export const cohortNoun = (cohort = '') => (!cohort ? REGISTER_NOUN()
  : cohort === 'listed' ? T('รายการที่ผ่านเกณฑ์นับของชีต', 'listings that pass the sheet’s count rule')
    : cohort === 'review:duplicate' ? T('ประกาศซ้ำของอาคารเดียวกัน', 'second listings of a building')
      : T('รายการที่รอตรวจ', 'listings waiting for a check'));
const PER = () => T(DATASET.pricePerTh, DATASET.pricePerEn);
/** An asking amount as text: "฿15,000/เดือน" (rent) or "฿3,900,000" (sale). */
export const priceText = v => (Number.isFinite(v) && v > 0 ? `${baht(Math.round(v))}${PER()}` : '');
const medianText = s => (s?.median != null ? baht(Math.round(s.median)) : '');
/** "เขต" / "อำเภอ" / "เขต/อำเภอ" for a list of districts (Thai); the English word is “district”. */
export const words = areas => {
  const p = new Set(areas.map(a => a.province));
  return p.size === 1 ? (p.has('BKK') ? 'เขต' : 'อำเภอ') : 'เขต/อำเภอ';
};
const placeName = a => areaLabel(a);
const placeHTML = a => (a ? (EN() && !a.nameEn ? thai(areaLabelTh(a)) : esc(areaLabel(a))) : '');

/** Metric tile with a decorative pictogram; value may be a preformatted string. `detail` (numerator and denominator)
 *  is the tile's title and part of its accessible text. */
export function metricTile(value, label, kind = '', detail = '', sub = '') {
  const shown = typeof value === 'string' ? value : num(value);
  return `<div class="metric${kind ? ` metric-${kind}` : ''}"${detail ? ` title="${esc(detail)}"` : ''}>${pic(kind || 'plain', 'metric-symbol')}<strong class="data-number">${esc(shown)}</strong><span>${esc(label)}</span>${sub ? `<span class="metric-sub" aria-hidden="true">${esc(sub)}</span>` : ''}${detail ? `<span class="sr-only">${esc(detail)}</span>` : ''}</div>`;
}
export const heading = (kind, text, id = '') => `<h3${id ? ` id="${esc(id)}"` : ''}>${pic(kind)}${esc(text)}</h3>`;

/** The price tile of a selection: its median from PRICE_MIN_N asking amounts, else the amounts it has; '' when the data publishes none. */
function priceTile(s, ctx, place = '') {
  if (!ctx?.hasPrices) return '';
  if (s?.n >= PRICE_MIN_N) {
    return metricTile(medianText(s), T(`${DATASET.medianTh}${DATASET.pricePerTh}`, `${DATASET.medianEn}${DATASET.pricePerEn}`), 'price',
      T(`ค่ากลางของ${DATASET.priceTh} ${num(s.n)} ราคา${place ? ` ใน${place}` : ''} · ${DATASET.priceUnitTh} · ราคาที่ประกาศขอในวันที่ตรวจ`,
        `Median of ${num(s.n)} ${plural(s.n, 'asking amount', 'asking amounts')}${place ? ` in ${place}` : ''} · ${DATASET.priceUnitEn} · what the listings asked on the day they were checked`), amounts(s.n));
  }
  return metricTile(s?.n || 0, T('ราคาในประกาศ', plural(s?.n || 0, 'asking amount', 'asking amounts')), 'price',
    s?.n ? T(`${DATASET.priceTh} ${num(s.n)} ราคา · ค่ากลางใช้ ${num(PRICE_MIN_N)} ราคาขึ้นไป`, `${amounts(s.n)} · a median needs at least ${num(PRICE_MIN_N)}`)
      : T(`ไม่มี${DATASET.priceTh}ที่เผยแพร่ได้ในตัวกรองนี้`, `No publishable ${DATASET.priceEn} in this selection`));
}

/* ---------- vocabularies (source details only) ---------- */

/** How the row's district was matched at build time (row.admin). */
export const adminText = admin => ({
  name: T('จากชื่อเขต/อำเภอในชีตวิจัย', 'from the district the research register names'),
  province: T('ชีตวิจัยระบุแค่จังหวัด', 'the research register names the province only'),
}[admin] || '');
/** What a drawn point is (row.pointFrom, from the sheet's coord_basis and coord_source). */
export const pointText = from => ({
  listing_map: T('หมุดจากแผนที่ของประกาศ', 'pin from the listing’s own map'),
  team_check: T('หมุดจากการตรวจของทีมวิจัย', 'pin from the research team’s check'),
  road: T('จุดระดับถนนที่ชีตวิจัยบันทึก ไม่ใช่ตัวอาคาร', 'a point at road level the register records, not the building'),
  camera: T('จุดกล้องของภาพถนนที่เห็นป้าย อยู่บนถนน ไม่ใช่ตัวอาคาร', 'the camera position of the street image that shows the sign: on the road, not the building'),
}[from] || '');
/** The label of a point the sheet has not verified. */
export const UNVERIFIED = () => T('ตำแหน่งยังไม่ยืนยัน', 'position not verified');
/** What a publication tier means, in a reader's words (a row of a source that allows no outside use is not in the file). */
export const tierText = tier => ({
  facts: T('แสดงข้อเท็จจริงจากประกาศ', 'facts from the listing shown'),
  pointer: T('แสดงที่นับ วันที่ตรวจ และลิงก์ต้นทาง', 'place in the count, check date and source link shown'),
}[tier] || '');
/**
 * The right of a row's source as the research sheet records it today (row.right), and why the row shows what it shows:
 * a source the sheet has not checked shows its facts only on the owner's decision (meta.rights.override) — said so.
 */
export const rightText = (r, rights = {}) => {
  const granted = (rights?.gate?.facts || ['yes']).includes(r.right);
  if (granted) return T('ชีตวิจัยบันทึกว่าแหล่งนี้เผยแพร่ได้', 'the research sheet records this source as publishable');
  if (r.tier === 'facts' && rights?.override) return T('ชีตวิจัยยังไม่ได้ตรวจสิทธิ์เผยแพร่ของแหล่งนี้ · แสดงตามที่เจ้าของขอ', 'not checked yet in the research sheet · shown at the owner’s request');
  return T(`ชีตวิจัยยังไม่ได้ตรวจสิทธิ์เผยแพร่ของแหล่งนี้ · ${tierText(r.tier)}`, `not checked yet in the research sheet · ${tierText(r.tier)}`);
};
/** Where a row was seen, without naming an advertiser. */
export const siteText = r => (r.siteKind === 'portal' && r.site ? T(`เว็บประกาศ ${r.site}`, `listing site ${r.site}`)
  : r.siteKind === 'street' ? T(`ป้ายหน้าอาคารในภาพถนน${r.sv ? ` (ภาพ ${dateText(r.sv)})` : ''}`, `a sign on the building in street imagery${r.sv ? ` (image of ${dateText(r.sv)})` : ''}`)
    : T('เว็บของผู้ประกาศเอง (ไม่ระบุชื่อ)', 'the advertiser’s own site (not named)'));
export const siteShort = r => (r.siteKind === 'portal' && r.site ? r.site
  : r.siteKind === 'street' ? T('ป้ายในภาพถนน', 'Street sign') : T('เว็บผู้ประกาศ', 'Advertiser’s site'));

/* ---------- provenance ---------- */

/**
 * The area's context (js/trend-view.js): the readings composed for this place under one heading that names them the
 * area's context. Nothing when the context file has nothing for the place.
 */
export const trendSection = ctx => (ctx?.trend?.html
  ? `<section class="panel-section trend-section"><div class="section-heading">${heading('area', T('บริบทของพื้นที่', 'The area’s context'))}<span class="hint">${esc(ctx.trend.label || '')}</span></div>${ctx.trend.html}</section>`
  : '');
const trendOf = ctx => (ctx?.trend?.html ? ctx.trend.source : '');

/**
 * The provenance line every view that shows numbers ends with: dataset · source · date · boundary (each part in
 * `data-prov`, its word for screen readers), then the method link. The source of the area's context joins the source
 * part when the view shows it.
 */
export function provenance(ctx = {}, boundary = '', {trend = ''} = {}) {
  const meta = ctx.meta || {};
  const [from, to] = meta.checkedRange || [meta.checkedOn || '', meta.checkedOn || ''];
  const read = meta.master?.exportedOn || '';      // the counts are those of the sheet on the day it was read
  const sources = [T('ชีตวิจัย CityMETER', 'the CityMETER research register'), T('ประกาศบนเว็บประกาศและป้ายในภาพถนน', 'listings on listing sites and signs in street imagery'), trend].filter(Boolean);
  const name = `CityMETER ${DATASET.nameEn}`;
  return `<p class="hint panel-foot provenance"><span class="prov-part" data-prov="dataset">${pic('dataset')}<span class="sr-only">${esc(T('ชุดข้อมูล ', 'Dataset '))}</span>${esc(name)}</span> <span class="prov-part" data-prov="source"><span class="sr-only">${esc(T('แหล่ง', 'Source: '))}</span>${esc(T('จาก ', 'from '))}${esc(sources.join(' · '))}</span><span class="prov-part" data-prov="date">${pic('date')}<span class="sr-only">${esc(T('วันที่ ', 'Date: '))}</span>${esc(T('ตรวจ ', 'checked '))}${esc(dateRangeText(from, to))}${read ? esc(T(` · อ่านชีต ${dateText(read)}`, ` · sheet read ${dateText(read)}`)) : ''}</span><span class="prov-part" data-prov="boundary">${pic('area')}<span class="sr-only">${esc(T('ขอบเขต ', 'Boundary '))}</span>${boundary}</span><span class="prov-part prov-method"><a href="${METHOD_URL}" target="_blank" rel="noopener">${esc(T('วิธีนับ', 'How it is counted'))}</a></span></p>`;
}

/* ---------- shared fragments ---------- */

const bar = (n, max) => Math.max(3, Math.round((n / max) * 100));
/** Bars per listing status in the status's series colour + shape cue; value = listings. Each is a filter. */
function groupBars(byGroup) {
  const list = byGroup.filter(g => g.count > 0).sort((a, b) => b.count - a.count || a.index - b.index);
  if (!list.length) return `<p class="hint">${esc(T('ไม่มีประกาศ', 'No listings'))}</p>`;
  const max = Math.max(1, ...list.map(g => g.count));
  return `<ul class="mix-list" aria-label="${esc(T('สถานะประกาศ (ประกาศ)', 'Listing status (listings)'))}">${list.map(g => `
    <li><button type="button" class="mix-row" data-action="filter-group" data-value="${esc(g.id)}" title="${esc(T(`ดูเฉพาะ${g.label}`, `Show only: ${g.label}`))}"><span class="mix-label">${cueMarkup(g.series)}${esc(g.label)}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill category-${g.series}" style="width:${bar(g.count, max)}%"></span></span>
      <span class="mix-value data-number">${num(g.count)}</span></button></li>`).join('')}</ul>`;
}

/** Listings per floor band; unknown floors are their own hatched bar (never a band). '' when no row carries floors. */
function sizeBars(sizes) {
  if (!sizes.bands.some(b => b.count)) return '';
  const max = Math.max(1, sizes.unknown || 0, ...sizes.bands.map(b => b.count));
  const width = n => (n ? bar(n, max) : 0);
  return `<ul class="mix-list size-list" aria-label="${esc(T('จำนวนชั้น (ประกาศ)', 'Floors (listings)'))}">${sizes.bands.map(b => `
    <li><span class="mix-label">${esc(b.label)}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill size-fill" style="width:${width(b.count)}%"></span></span>
      <span class="mix-value data-number">${num(b.count)}</span></li>`).join('')}${sizes.unknown ? `
    <li title="${esc(T('ประกาศไม่บอกจำนวนชั้น หรือยังไม่เผยแพร่', 'Floors not stated by the listing, or not published'))}"><span class="mix-label">${esc(T('ไม่ทราบ', 'Unknown'))}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill legend-nodata" style="width:${width(sizes.unknown)}%"></span></span>
      <span class="mix-value data-number">${num(sizes.unknown)}</span></li>` : ''}</ul>`;
}

/** Plain bars (label · track · number) for sources, publication tiers and review reasons. */
function plainBars(items, label) {
  const shown = items.filter(x => x.count > 0);
  if (!shown.length) return '';
  const max = Math.max(1, ...shown.map(x => x.count));
  return `<ul class="mix-list" aria-label="${esc(label)}">${shown.map(x => {
    const inner = `<span class="mix-label">${x.keep ? thai(x.label) : esc(x.label)}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill size-fill" style="width:${bar(x.count, max)}%"></span></span>
      <span class="mix-value data-number">${num(x.count)}</span>`;
    return x.action ? `<li><button type="button" class="mix-row" data-action="${esc(x.action)}" data-value="${esc(x.value)}" title="${esc(x.title || '')}">${inner}</button></li>` : `<li${x.title ? ` title="${esc(x.title)}"` : ''}>${inner}</li>`;
  }).join('')}</ul>`;
}

/** Where the listings were seen: portals by name, then the groups that carry no name. */
function sourcesSection(s) {
  const items = [...s.portals.map(p => ({label: p.name, count: p.count})),
    {label: T('เว็บของผู้ประกาศเอง (ไม่ระบุชื่อ)', 'Advertisers’ own sites (not named)'), count: s.advertiser},
    {label: T('ป้ายหน้าอาคารในภาพถนน', 'Signs on buildings in street imagery'), count: s.street}];
  const bars = plainBars(items, T('แหล่งที่พบประกาศ (ประกาศ)', 'Where the listings were seen (listings)'));
  return bars ? `<section class="panel-section"><div class="section-heading">${heading('dataset', T('แหล่งที่พบประกาศ', 'Where the listings were seen'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${bars}</section>` : '';
}

/**
 * The status of the listings as the research sheet states it: how many pass its count rule and how many wait, by
 * reason — each bar is the status filter that shows those rows. Below: the duplicates (shown under the listing they
 * repeat, never counted) and the listings of the register that are not shown at all, with the reason.
 */
function statusSection(mix, ctx = {}) {
  if (!mix?.total && !mix?.duplicates) return '';
  const items = [{label: T('ผ่านเกณฑ์นับของชีต', 'Pass the sheet’s count rule'), count: mix.listed, action: 'filter-cohort', value: 'listed', title: ctx.countRule || ''},
    ...mix.waits.map(x => ({label: x.label, count: x.count, action: 'filter-cohort', value: x.value, title: T(`ดู ${listings(x.count)}นี้`, `Show these ${num(x.count)}`)}))];
  const dup = mix.duplicates ? `<p class="fact-line">${pic('building', 'fact-icon')}<button type="button" class="link-button" data-action="filter-cohort" data-value="review:duplicate">${esc(T(`ประกาศซ้ำของอาคารเดียวกัน ${listings(mix.duplicates)}`, `${num(mix.duplicates)} second ${plural(mix.duplicates, 'listing', 'listings')} of a building`))}</button> ${esc(T('แสดงใต้รายการหลัก ไม่นับซ้ำ', 'shown under the listing repeated, never counted twice'))}</p>` : '';
  return `<section class="panel-section" data-section="status"><div class="section-heading">${heading('date', T('สถานะตามชีตวิจัย', 'Status in the research register'))}<span class="hint">${esc(T(`${num(mix.listed)} จาก ${listings(mix.total)}ผ่านเกณฑ์นับ`, `${num(mix.listed)} of ${listings(mix.total)} ${plural(mix.listed, 'passes', 'pass')} the count rule`))}</span></div>${plainBars(items, T('สถานะตามชีตวิจัย (ประกาศ)', 'Status in the research register (listings)'))}${dup}</section>`;
}

/**
 * The source's right, said plainly: what the research sheet records and on whose decision the facts are shown; then
 * the listings of the register that are not on the page because their source does not allow outside use.
 */
function rightsSection(ctx = {}) {
  const meta = ctx.meta || {}, c = meta.counts || {};
  const text = T(meta.rights?.th || '', meta.rights?.en || '');
  if (!text && !c.withheld) return '';
  const held = c.withheld ? `<p class="fact-line">${pic('dataset', 'fact-icon')}${esc(T(
    `ทะเบียนวิจัยมี ${listings(c.masterRows)} · ไม่แสดง ${listings(c.withheld)}จากแหล่งที่ไม่ให้ใช้ภายนอก${c.withheldPassing ? ` (ในนั้น ${num(c.withheldPassing)} ผ่านเกณฑ์นับของชีต)` : ''}`,
    `The research register holds ${listings(c.masterRows)} · ${listings(c.withheld)} from sources that do not allow outside use ${plural(c.withheld, 'is', 'are')} not shown${c.withheldPassing ? ` (${num(c.withheldPassing)} of them ${plural(c.withheldPassing, 'passes', 'pass')} the sheet’s count rule)` : ''}`))}</p>` : '';
  return `<section class="panel-section" data-section="rights"><div class="section-heading">${heading('dataset', T('สิทธิ์ของแหล่ง', 'The sources’ rights'))}<span class="hint">${esc(meta.rights?.override ? T('ตามที่เจ้าของขอ', 'at the owner’s request') : T('ตามชีตวิจัย', 'as the register records'))}</span></div>${text ? `<p class="hint">${esc(text)}</p>` : ''}${held}</section>`;
}

/** The line under a row's words: its status in the sheet · asking amount · site · where · day checked. */
function rowMeta(r, {showArea = false, index = null, reasons = []} = {}) {
  const area = showArea && index && r.area ? index.byId.get(r.area) : null;
  return [checkStatus(r, reasons).short, priceText(r.ask), siteShort(r),
    area ? placeName(area) : showArea && !r.area ? (r.province ? provinceName(r.province) : T('ไม่ระบุจังหวัด', 'province not stated')) : '',
    r.checked ? T(`ตรวจ ${dateText(r.checked)}`, `checked ${dateText(r.checked)}`) : T('ไม่ระบุวันที่ตรวจ', 'check date not recorded')].filter(Boolean).join(' · ');
}
/** A row's words as HTML: the road of a facts row stays Thai. */
export const nameHTML = r => {
  const [head, road] = r.tier === 'facts' && r.road ? [r.name.slice(0, r.name.lastIndexOf(' · ')), roadLabel(r.road)] : [r.name, ''];
  return road ? `${esc(head)} · ${thai(road)}` : esc(head);
};

/** Listings: cue (status) + words, then the meta line. A duplicate stands under the row it repeats, marked so. */
export function listingList(rows, opts = {}) {
  return `<ul class="outlet-list">${rows.map(r => `<li${r.dupOf ? ' class="is-duplicate"' : ''}><button type="button" class="brand-row" data-action="select-listing" data-id="${esc(r.id)}">${cueMarkup(r.series, {className: 'row-cue'})}<span class="row-text"><strong>${r.dupOf ? `${esc(T('↳ ซ้ำ · ', '↳ Duplicate · '))}` : ''}${nameHTML(r)}</strong><span class="row-meta">${esc(rowMeta(r, opts))}</span></span></button></li>`).join('')}</ul>`;
}
const moreButton = count => `<p class="list-more"><button type="button" class="link-button" data-action="open-table">${esc(T(`ดูทั้งหมด ${listings(count)}`, `See all ${listings(count)}`))}</button></p>`;

/** Districts ranked by the measure, bars in the map's 41-sample ramp colour (classOf). */
function areaRanking(list, classOf, unit, {title, note = '', limit = 10, showProvince = false, id = 'rank-title'} = {}) {
  const price = unit.id === 'price';
  const top = list.filter(a => (price ? a.value != null : a.value > 0)).slice(0, limit);
  if (!top.length) return '';
  const max = Math.max(1, ...top.map(a => a.value));
  const shown = a => (price ? baht(Math.round(a.value)) : num(a.value));
  return `<section class="panel-section" aria-labelledby="${esc(id)}">
    <div class="section-heading">${heading(price ? 'price' : 'area', title, id)}<span class="hint">${esc(note)}</span></div>
    <ol class="rank-list">${top.map((a, i) => {
      const other = price ? `${amounts(a.priceN)} · ${listings(a.count)}` : a.priceN >= PRICE_MIN_N ? `${T(DATASET.medianTh, DATASET.medianEn)} ${baht(Math.round(a.priceMedian))} (${amounts(a.priceN)})` : '';
      const where = [showProvince ? provinceName(a.province) : '', price ? '' : listings(a.value), other].filter(Boolean).join(' · ');
      return `<li><button type="button" class="rank-row" data-action="select-area" data-id="${esc(a.id)}" aria-label="${esc(T(`อันดับ ${i + 1}`, `Rank ${i + 1}`))} · ${esc(placeName(a))} · ${esc(where)}">
        <span class="rank-index data-number" aria-hidden="true">${i + 1}</span>
        <span class="rank-name">${placeHTML(a)}<small>${esc(where)}</small></span>
        <span class="rank-track" aria-hidden="true"><span class="rank-fill" style="width:${bar(a.value, max)}%;background:${esc(classOf(a))}"></span></span>
        <span class="rank-value data-number" aria-hidden="true">${esc(shown(a))}</span></button></li>`;
    }).join('')}</ol>
  </section>`;
}

/* ---------- Overview ---------- */

const areaButton = a => `<button type="button" class="link-button" data-action="select-area" data-id="${esc(a.id)}">${placeHTML(a)}</button>`;

/** Where the rows outside the focus are: “อีก 4 ประกาศอยู่ใน 4 อำเภอ ของ 4 จังหวัด”. */
function restLine(rest) {
  if (!rest?.rows) return '';
  const placed = rest.rows - rest.unplaced;
  const parts = [];
  if (placed) parts.push(T(`อีก ${listings(placed)}อยู่ใน ${districts(rest.areas)} ของ ${provincesText(rest.provinces)}`, `The other ${listings(placed)} ${plural(placed, 'is', 'are')} in ${districts(rest.areas)} of ${provincesText(rest.provinces)}`));
  if (rest.unplaced) parts.push(T(`${listings(rest.unplaced)}ระบุแค่จังหวัด`, `${listings(rest.unplaced)} ${plural(rest.unplaced, 'names', 'name')} a province only`));
  return `<p class="aha-secondary">${pic('area')}${esc(parts.join(' · '))}</p>`;
}

/** The district(s) with the most of the measure outside the leading province — every district tied at that value. */
function outsideLine(insight, unit, province) {
  const o = insight.outside, price = insight.mode === 'price';
  if (!o || province || (!price && o.value < 2)) return '';
  const tied = (o.tied || [o]).map(t => ({...t, id: t.id}));
  const home = provinceName(insight.home);
  const lead = `${pic('rank')}${esc(price ? T(`${DATASET.priceShortTh}สูงสุดนอก${home}`, `Highest outside ${home}`) : T(`มากที่สุดนอก${home}`, `Most outside ${home}`))}`;
  const figure = price ? nw(`<strong class="data-number">${baht(Math.round(o.value))}</strong> · ${esc(amounts(o.priceN))}`) : nw(`<strong class="data-number">${num(o.value)}</strong> ${esc(unit.one)}`);
  const shown = tied.slice(0, 3), rest = tied.length - shown.length;
  const linkTo = a => `${areaButton(a)} ${esc(provinceName(a.province))}`;
  return `<p class="aha-secondary">${lead}: ${shown.map(linkTo).join(' · ')}${rest ? ` +${num(rest)}` : ''} · ${figure}</p>`;
}

const ahaOpen = (cls, eyebrow) => `<section class="aha${cls}" aria-label="${esc(T('ข้อค้นพบ', 'Finding'))}"><p class="eyebrow">${esc(eyebrow)}</p>`;
const chartsButton = () => `<button type="button" data-action="open-charts" class="btn quiet">${esc(T('เปรียบเทียบพื้นที่', 'Compare areas'))}</button>`;
const tableButton = (cls = 'btn') => `<button type="button" data-action="open-table" class="${cls}">${esc(T('ดูรายชื่อ', 'See the list'))}</button>`;
function focusToggle(focusMode, count, areas) {
  return focusMode === 'auto'
    ? `<button type="button" data-action="clear-focus" class="btn">${esc(T('ดูทุกพื้นที่', 'All areas'))}</button>`
    : `<button type="button" data-action="explore-top" class="btn primary">${esc(T(`โฟกัส ${num(count)} ${words(areas)}นี้`, `Focus on ${plural(count, 'this district', `these ${num(count)} districts`)}`))}</button>`;
}

/**
 * The headline of the default view: both numbers side by side — the listings in the research register (the rows of
 * the view) and how many of them pass the sheet's count rule — then how many wait. Never a number of buildings.
 */
function bothNumbers(total, ctx) {
  const passing = ctx.passing || 0, waiting = Math.max(0, total - passing);
  return `<span class="aha-number data-number">${num(total)}</span><span class="aha-headline">${esc(REGISTER_NOUN())} · ${nw(`<strong class="data-number">${num(passing)}</strong> ${esc(T('ผ่านเกณฑ์นับของชีต', `${plural(passing, 'passes', 'pass')} the sheet’s count rule`))}`)} · ${nw(`<strong class="data-number">${num(waiting)}</strong> ${esc(T('รอตรวจ', `${plural(waiting, 'waits', 'wait')} for a check`))}`)}</span>`;
}

/** The price Aha: the districts of the leading province with the highest median asking amount, beside its own median. */
function priceAha(insight, focusMode, province, ctx) {
  const home = provinceName(insight.home), count = insight.areas.length;
  const label = T(`${DATASET.priceTh} ${DATASET.priceUnitTh}`, `${DATASET.priceEn}, ${DATASET.priceUnitEn}`);
  if (!count) {
    const n = insight.national;
    return `${ahaOpen('', T('ข้อค้นพบ', 'Finding'))}<h2><span class="aha-headline">${esc(T(`ยังไม่มีเขต/อำเภอที่มี${DATASET.priceTh}ครบ ${num(PRICE_MIN_N)} ราคาในตัวกรองนี้`, `No district has ${num(PRICE_MIN_N)} ${DATASET.priceEn}s in this selection yet`))}</span></h2>
      <p class="aha-copy">${nw(esc(T(`${DATASET.priceTh} ${amounts(n.n)}`, amounts(n.n))))}${n.n >= PRICE_MIN_N ? ` · ${nw(`${esc(T('ค่ากลาง', 'median'))} <strong class="data-number">${baht(Math.round(n.median))}</strong>`)}` : ''}</p>
      <div class="aha-actions"><button type="button" data-action="set-metric" data-value="count" class="btn">${esc(T('ดูจำนวนประกาศ', 'Show the number of listings'))}</button></div></section>`;
  }
  const list = `<ol class="aha-rent">${insight.areas.map(a => `<li>${areaButton(a)} ${nw(`<strong class="data-number">${baht(Math.round(a.value))}</strong>`)} <small>${nw(esc(amounts(a.priceN)))}</small></li>`).join('')}</ol>`;
  const hs = insight.homeStats;
  const homeLine = hs.n >= PRICE_MIN_N ? `<p class="aha-copy" title="${esc(T(`ค่ากลางของ${DATASET.priceTh}ทุกราคาใน${home}`, `Median of every ${DATASET.priceEn} in ${home}`))}">${nw(`${esc(T(`ทั้ง${home}`, `All of ${home}`))} <strong class="data-number">${baht(Math.round(hs.median))}</strong>`)} · ${nw(esc(amounts(hs.n)))}</p>` : '';
  return `${ahaOpen(focusMode === 'auto' ? ' is-auto' : '', `${T('ข้อค้นพบ', 'Finding')} · ${label}`)}
      <h2><span class="aha-headline">${esc(T(`${words(insight.areas)}ที่${DATASET.medianTh}สูงสุดใน${home}`, `Highest ${DATASET.medianEn} in ${home}, by district`))}</span></h2>
      ${list}${homeLine}${outsideLine(insight, null, province)}
      <div class="aha-actions">${focusToggle(focusMode, count, insight.areas)}${chartsButton()}</div></section>`;
}

/**
 * focusMode: 'auto' (default top districts) · 'explicit' (user-chosen) · 'none' (every district).
 * The count finding always states its numerator and denominator; it reads as a percentage only from SHARE_MIN_N rows.
 */
export function renderOverview({insight, summary, overview, focusMode = 'auto', classOf = () => 'var(--scale-count-3)', provinces = [], unknownProvince = 0,
  province = '', ctx = {}}) {
  const unit = ctx.unit, price = unit.id === 'price';
  const count = insight.areas.length, w = words(insight.areas);
  const names = insight.areas.map(areaButton).join(' · ');
  const home = provinceName(insight.home);
  const noun = cohortNoun(ctx.cohort);
  const finding = T('ข้อค้นพบ', 'Finding');
  const register = T('ทะเบียนวิจัย', 'Research register');
  let aha;
  if (!summary.count && focusMode !== 'explicit') {
    aha = `${ahaOpen('', finding)}<h2>${esc(T('ไม่พบประกาศตามตัวกรองนี้', 'No listing matches these filters'))}</h2>
      <div class="aha-actions"><button type="button" data-action="clear-filter" data-id="all" class="btn">${esc(T('ล้างตัวกรอง', 'Clear filters'))}</button></div></section>`;
  } else if (focusMode === 'explicit') {
    const figure = price && summary.priceN >= PRICE_MIN_N ? `${nw(`${esc(T(DATASET.medianTh, DATASET.medianEn))} <strong class="data-number">${baht(Math.round(summary.priceMedian))}</strong>`)} · ${nw(esc(amounts(summary.priceN)))} · ` : '';
    aha = `${ahaOpen(' is-focused', T(`โฟกัส ${num(count)} ${w}`, `Focus: ${districts(count)}`))}
      <h2>${insight.areas.map(placeHTML).join(' · ')}</h2>
      <p class="aha-copy">${figure}${nw(`<strong class="data-number">${num(insight.count)}</strong> ${esc(T('ประกาศ', plural(insight.count, 'listing', 'listings')))}`)}</p>
      <div class="aha-actions"><button type="button" data-action="clear-focus" class="btn">${esc(T('ดูทุกพื้นที่', 'All areas'))}</button>${chartsButton()}</div></section>`;
  } else if (price) {
    aha = priceAha(insight, focusMode, province, ctx);
  } else if (!count && insight.provinceSpread) {
    // No single province leads: say how the rows are spread, numerator and denominator in words.
    const sp = insight.provinceSpread;
    aha = `${ahaOpen('', ctx.cohort ? finding : register)}
      <h2>${ctx.cohort ? `<span class="aha-number data-number">${num(insight.total)}</span><span class="aha-headline">${esc(T(`${noun} อยู่ใน ${provincesText(sp.provinces)}`, `${noun} in ${provincesText(sp.provinces)}`))}</span>` : bothNumbers(insight.total, ctx)}</h2>
      <p class="aha-copy">${ctx.cohort ? '' : esc(T(`อยู่ใน ${provincesText(sp.provinces)} · `, `In ${provincesText(sp.provinces)} · `))}${esc(T(`ไม่มีจังหวัดใดนำ: มากที่สุดจังหวัดละ ${listings(sp.value)} (${provincesText(sp.tied.length)}เท่ากัน)`, `No province leads: at most ${listings(sp.value)} each (${provincesText(sp.tied.length)} tied)`))}</p>
      <div class="aha-actions">${tableButton()}${chartsButton()}</div></section>`;
  } else if (!count && insight.spread) {
    const sp = insight.spread;
    aha = `${ahaOpen('', finding)}
      <h2><span class="aha-number data-number">${num(sp.areas)}</span><span class="aha-headline">${esc(T(`${districtWord(insight.home)}ใน${home} มี${noun}เท่ากัน ${districtWord(insight.home)}ละ ${listings(sp.value)}`, `${plural(sp.areas, 'district', 'districts')} in ${home} hold the same number of ${noun}: ${listings(sp.value)} each`))}</span></h2>
      ${restLine(insight.rest)}${outsideLine(insight, unit, province)}
      <div class="aha-actions">${chartsButton()}</div></section>`;
  } else if (!count) {
    aha = `${ahaOpen('', finding)}<h2><span class="aha-number data-number">${num(summary.count)}</span><span class="aha-headline">${esc(T(`${noun} · ชีตวิจัยระบุแค่จังหวัด`, `${noun} · the register names a province only`))}</span></h2>
      <div class="aha-actions">${tableButton()}</div></section>`;
  } else if (!ctx.cohort) {
    // The default view: every listing of the register. The headline gives both numbers; the first finding — where the
    // register's listings are — follows as a count of the same total, never as a share of a market.
    const where = count === 1 ? placeHTML(insight.areas[0]) : nw(esc(T(`${num(count)} ${w}นี้`, `these ${num(count)} districts`)));
    const total = insight.total;
    aha = `${ahaOpen(focusMode === 'auto' ? ' is-auto' : '', register)}
      <h2>${bothNumbers(total, ctx)}</h2>
      <p class="aha-copy">${nw(`<strong class="data-number">${num(insight.value)}</strong> ${esc(T(`จาก ${num(total)}`, `of ${num(total)}`))}`)} ${esc(T('อยู่ใน', `${plural(insight.value, 'is', 'are')} in`))} ${where}${count === 1 ? `${T(' ', ', ')}${esc(home)}` : `<br>${names}`}</p>
      ${restLine(insight.rest)}${outsideLine(insight, unit, province)}
      <div class="aha-actions">${focusToggle(focusMode, count, insight.areas)}${chartsButton()}</div></section>`;
  } else {
    const where = count === 1 ? placeHTML(insight.areas[0]) : nw(esc(T(`${num(count)} ${w}นี้`, `these ${num(count)} districts`)));
    const total = insight.total;
    const fraction = nw(`<strong class="data-number">${num(insight.value)}</strong> ${esc(T(`จาก ${listings(total)}`, `of ${listings(total)}`))}`);
    const big = total >= SHARE_MIN_N;
    const headline = big
      ? `<span class="aha-number data-number">${pct(insight.value, total)}</span><span class="aha-headline">${esc(T(`ของ${noun} อยู่ใน`, `of the ${noun} are in `))}${where}</span>`
      : `<span class="aha-number data-number">${num(insight.value)}</span><span class="aha-headline">${esc(T(`จาก ${num(total)} ${noun} อยู่ใน`, `of ${num(total)} ${noun} ${plural(insight.value, 'is', 'are')} in `))}${where}</span>`;
    aha = `${ahaOpen(focusMode === 'auto' ? ' is-auto' : '', finding)}
      <h2>${headline}</h2>
      <p class="aha-copy">${count > 1 ? `${names}<br>` : ''}${big ? fraction : esc(home)}</p>
      ${restLine(insight.rest)}${outsideLine(insight, unit, province)}
      <div class="aha-actions">${focusToggle(focusMode, count, insight.areas)}${chartsButton()}</div></section>`;
  }
  const narrowed = focusMode !== 'none' && count > 0 && summary.count !== overview.count;
  const metrics = `<section class="metrics" aria-label="${esc(narrowed ? T('ตัวเลขของพื้นที่ที่โฟกัส', 'Figures of the focused area') : T('ตัวเลขรวมของข้อมูลที่เลือก', 'Totals of the selection'))}">
    ${metricTile(summary.count, T(`ประกาศ${narrowed ? ' ในโฟกัส' : ''}`, `${plural(summary.count, 'listing', 'listings')}${narrowed ? ' in focus' : ''}`), 'building', ctx.countNote || '',
      ctx.cohort ? '' : T(`${num(summary.listed)} ผ่านเกณฑ์นับ`, `${num(summary.listed)} ${plural(summary.listed, 'passes', 'pass')} the count rule`))}
    ${priceTile(summary.price, ctx)}
    ${metricTile(summary.areas, T(narrowed ? w : 'เขต/อำเภอ', plural(summary.areas, 'district', 'districts')), 'area')}
    ${metricTile(summary.provinces, T('จังหวัด', plural(summary.provinces, 'province', 'provinces')), 'province')}
  </section>`;
  const scopeText = province ? provinceName(province) : T('ประเทศไทย', 'Thailand');
  const provinceValue = p => (price ? baht(Math.round(p.value)) : num(p.value));
  const provinceRows = p => `<li><button type="button" class="province-row" data-action="select-province" data-id="${esc(p.code)}" aria-label="${esc(provinceName(p.code))} · ${esc(provinceValue(p))} ${esc(unit.one)}${price ? ` · ${esc(amounts(p.priceN))}` : ''}"><i class="province-swatch" style="background:${esc(p.fill)}" aria-hidden="true"></i><span class="province-name">${esc(provinceName(p.code))}</span><span class="province-count data-number">${esc(provinceValue(p))}<small>${esc(price ? amounts(p.priceN) : unit.one)}</small></span></button></li>`;
  const shown = provinces.slice(0, 8), more = provinces.slice(8);
  const unknown = unknownProvince ? `<p class="hint">${esc(T(`ไม่ระบุจังหวัด ${listings(unknownProvince)}`, `Province not stated: ${listings(unknownProvince)}`))}</p>` : '';
  const provinceList = provinces.length > 1 ? `<section class="panel-section" aria-labelledby="province-title">
    <div class="section-heading">${heading('province', price ? T(`จังหวัดที่${DATASET.medianTh}สูงสุด`, `Provinces by ${DATASET.medianEn}`) : T(`จังหวัดที่มี${DATASET.nounTh}`, `Provinces with ${DATASET.nounEnPlural}`), 'province-title')}<span class="hint">${esc(provincesText(provinces.length))}</span></div>
    <ul class="province-list">${shown.map(provinceRows).join('')}</ul>
    ${more.length ? `<details class="more-provinces"><summary>${esc(T(`อีก ${provincesText(more.length)}`, `${provincesText(more.length)} more`))}</summary><ul class="province-list">${more.map(provinceRows).join('')}</ul></details>` : ''}
    ${unknown}</section>` : '';
  const rw = province ? districtWord(province) : T('เขต/อำเภอ', 'district');
  const measuredCount = overview.ranking.filter(a => (price ? a.value != null : a.value > 0)).length;
  const ranking = areaRanking(overview.ranking, classOf, unit, {
    title: price ? T(`${rw}ที่${DATASET.medianTh}สูงสุด`, `Districts by ${DATASET.medianEn}`) : T(`${rw}ที่มี${DATASET.nounTh}`, `Districts with ${DATASET.nounEnPlural}`),
    note: price ? T(`${num(measuredCount)} ${rw} · ≥ ${num(PRICE_MIN_N)} ราคา`, `${districts(measuredCount)} · ≥ ${num(PRICE_MIN_N)} amounts`) : districts(measuredCount, province ? rw : ''), showProvince: !province});
  const mix = overview.count ? `<section class="panel-section"><div class="section-heading">${heading('segment', T('สถานะประกาศ', 'Listing status'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${groupBars(overview.mix.byGroup)}</section>` : '';
  const sb = overview.count ? sizeBars(overview.sizes) : '';
  const sizes = sb ? `<section class="panel-section"><div class="section-heading">${heading('relief', T('จำนวนชั้น', 'Floors'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${sb}</section>` : '';
  const sources = overview.count ? sourcesSection(overview.sources) : '';
  const status = statusSection(ctx.checkMix, ctx);
  return `${aha}${metrics}${status}${provinceList}${ranking}${mix}${sizes}${sources}${rightsSection(ctx)}${trendSection(ctx)}${actionBar({kind: 'overview', province: province ? provinceName(province) : ''})}${provenance(ctx, esc(scopeText), {trend: trendOf(ctx)})}`;
}

/* ---------- Empty selections (EVID-05) ---------- */

/**
 * measured_zero: the cohort has rows in the district and the other filters leave them out — a 0 of this selection,
 * offered with where the same filters match. out_of_scope: the cohort has no row there; the register was collected
 * town by town, so that is not a zero and the page says so.
 */
function selectionNote(p, placeHtml, ctx) {
  if (p.coverageState === 'measured_zero') {
    const elsewhere = p.scopeCount > 0
      ? `<span>${esc(T('พบในพื้นที่อื่น', 'Found in other areas:'))} <strong class="data-number">${num(p.scopeCount)}</strong> ${esc(T('ประกาศ', plural(p.scopeCount, 'listing', 'listings')))}</span><button type="button" class="btn quiet" data-action="leave-area">${esc(T('ดูพื้นที่ที่พบ', 'View the areas found'))}</button>`
      : '';
    return `<div class="empty-note" role="note"><strong>${esc(T('ไม่พบประกาศตามตัวกรองนี้ใน', 'No listing matches these filters in '))}${placeHtml}</strong>${elsewhere}</div>`;
  }
  if (p.coverageState === 'out_of_scope') {
    return `<div class="empty-note" role="note"><strong>${esc(T('ชุดข้อมูลยังไม่มีประกาศใน', 'The dataset holds no listing in '))}${placeHtml}</strong><span>${esc(ctx.cohort
      ? T('ไม่มีรายการของสถานะนี้ในพื้นที่นี้', 'No listing of this status here')
      : T('ทีมวิจัยเก็บประกาศทีละเมือง พื้นที่นี้จึงยังไม่นับเป็นศูนย์', 'Listings are collected town by town, so this is not a zero'))}</span><button type="button" class="btn quiet" data-action="leave-area">${esc(T('ดูพื้นที่ที่มีประกาศ', 'View the areas with listings'))}</button></div>`;
  }
  return '';
}

/** The asking amounts of an area's rows, highest first (the median's own rows; each row's check date beside it). */
function priceList(rows, limit = 8) {
  if (!rows.length) return '';
  const shown = rows.slice(0, limit);
  return `<ul class="outlet-list rent-list">${shown.map(r => `<li><button type="button" class="brand-row" data-action="select-listing" data-id="${esc(r.id)}">${cueMarkup(r.series, {className: 'row-cue'})}<span class="row-text"><strong>${nameHTML(r)}</strong><span class="row-meta">${esc([priceText(r.ask), r.checked ? T(`ตรวจ ${dateText(r.checked)}`, `checked ${dateText(r.checked)}`) : ''].filter(Boolean).join(' · '))}</span></span></button></li>`).join('')}</ul>${rows.length > limit ? `<p class="hint">${esc(T(`อีก ${amounts(rows.length - limit)}ในรายชื่อ`, `${amounts(rows.length - limit)} more in the list`))}</p>` : ''}`;
}

/* ---------- District (เขต/อำเภอ) ---------- */

export function renderArea(p, classOf, ctx = {}) {
  if (!p) return '';
  const unit = ctx.unit, a = p.area, price = unit.id === 'price';
  const place = placeName(a), placeHtml = placeHTML(a), prov = provinceName(a.province);
  const tie = t => (t ? T(' (ร่วม)', ' (tied)') : '');
  const rank = p.rank ? `<p class="rank-line">${pic('rank')}${esc(T(`${price ? `${DATASET.priceShortTh}สูงอันดับ` : 'อันดับ'} ${num(p.rank)}${tie(p.rankTied)} จาก ${num(p.rankOf)} เขต/อำเภอที่มี${price ? 'ค่ากลาง' : 'ประกาศ'}`,
    `${price ? `${DATASET.priceShortEn} rank` : 'Rank'} ${num(p.rank)}${tie(p.rankTied)} of ${districts(p.rankOf)} with ${price ? 'a median' : 'listings'}`))}${p.rankProvince && p.rankProvinceOf > 1 ? esc(T(` · ${num(p.rankProvince)}${tie(p.rankProvinceTied)} จาก ${num(p.rankProvinceOf)} ใน${prov}`, ` · ${num(p.rankProvince)}${tie(p.rankProvinceTied)} of ${num(p.rankProvinceOf)} in ${prov}`)) : ''}</p>` : '';
  const listLimit = 30;
  const share = p.count && p.provinceCount ? `${num(p.count)}/${num(p.provinceCount)}` : '—';
  const shareDetail = p.count && p.provinceCount ? T(`${num(p.count)} จาก ${listings(p.provinceCount)}ของ${prov}`, `${num(p.count)} of ${listings(p.provinceCount)} in ${prov}`) : '';
  const other = EN() ? (a.nameEn ? `<p class="subtle" lang="th" translate="no">${esc(areaLabelTh(a))}</p>` : '') : a.nameEn ? `<p class="subtle">${esc(a.nameEn)}</p>` : '';
  const head = `<section class="detail-head">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <p class="eyebrow">${esc(districtWord(a.province))} · <button type="button" class="link-button" data-action="select-province" data-id="${esc(a.province)}">${esc(prov)}</button></p>
      <h2>${placeHtml}</h2>${other}
      ${rank}
      <div class="metrics compact">${metricTile(p.count, T('ประกาศ', plural(p.count, 'listing', 'listings')), 'building', ctx.countNote || '',
        ctx.cohort ? '' : T(`${num(p.check.listed)} ผ่านเกณฑ์นับ`, `${num(p.check.listed)} ${plural(p.check.listed, 'passes', 'pass')} the count rule`))}${priceTile(p.price, ctx, place)}${metricTile(share, T(`ของ${prov}`, `of ${prov}`), 'province', shareDetail)}${ctx.hasPoints ? metricTile(p.points, T('มีจุด', plural(p.points, 'point', 'points')), 'maps',
        T(`${num(p.points)} จาก ${listings(p.count)}มีจุดบนแผนที่ · หมุดของประกาศ ${num(p.pins)} · ${UNVERIFIED()} ${num(p.points - p.pins)}`, `${num(p.points)} of ${listings(p.count)} ${plural(p.points, 'has', 'have')} a point on the map · ${num(p.pins)} ${plural(p.pins, 'is a', 'are')} listing ${plural(p.pins, 'pin', 'pins')} · ${num(p.points - p.pins)} ${UNVERIFIED()}`),
        p.points - p.pins ? T(`${num(p.points - p.pins)} ยังไม่ยืนยัน`, `${num(p.points - p.pins)} not verified`) : '') : ''}</div>
      ${selectionNote(p, placeHtml, ctx)}
      ${actionBar({kind: 'area', area: {place, province: prov}})}
      <div class="detail-actions">${p.count ? `${tableButton()}${chartsButton()}` : ''}${link(productionLink({province: a.province, area: a.id}), T('ดูใน CityMETER', 'View in CityMETER'), 'btn quiet source-link')}</div>
    </section>
`;
  const boundary = `${placeHtml} ${esc(prov)}`;
  if (!p.count) return `${head}${trendSection(ctx)}${provenance(ctx, boundary, {trend: trendOf(ctx)})}`;
  const prices = p.priceRows.length ? `<section class="panel-section"><div class="section-heading">${heading('price', T(DATASET.priceTh, `${cap(DATASET.priceEn)}s`))}<span class="hint">${esc(T(DATASET.priceUnitTh, DATASET.priceUnitEn))}</span></div>${priceList(p.priceRows)}
    ${p.provincePrice.n >= PRICE_MIN_N ? `<p class="fact-line" title="${esc(T(`ค่ากลางของ${DATASET.priceTh}ทุกราคาใน${prov}`, `Median of every ${DATASET.priceEn} in ${prov}`))}">${pic('price', 'fact-icon')}${esc(T(`ทั้ง${prov}`, `All of ${prov}`))} ${nw(`<strong class="data-number">${baht(Math.round(p.provincePrice.median))}</strong>`)} · ${nw(esc(amounts(p.provincePrice.n)))}</p>` : ''}</section>` : '';
  const sb = sizeBars(p.sizes);
  return `${head}    <section class="panel-section"><div class="section-heading">${heading('segment', T('สถานะประกาศ', 'Listing status'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${groupBars(p.byGroup)}</section>
    ${prices}
    ${sb ? `<section class="panel-section"><div class="section-heading">${heading('relief', T('จำนวนชั้น', 'Floors'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${sb}</section>` : ''}
    ${statusSection(p.check, ctx)}
    ${sourcesSection(p.sources)}
    <section class="panel-section"><div class="section-heading">${heading('building', T('ประกาศ', 'Listings'))}<span class="hint">${esc(T('ยังแสดงก่อน · ตรวจล่าสุดก่อน', 'still showing first · latest check first'))}</span></div>${listingList(p.rows.slice(0, listLimit), {reasons: ctx.reasons})}
      ${p.rows.length > listLimit ? moreButton(p.count) : ''}</section>
    ${trendSection(ctx)}
    ${provenance(ctx, boundary, {trend: trendOf(ctx)})}`;
}

/* ---------- Building (display-time spatial join) ---------- */

export function renderBuilding(b, ctx = {}) {
  if (!b) return '';
  const area = b.area ? placeHTML(b.area) : '';
  // “สูงราว”: an OpenStreetMap height is a tag or the tile schema's default; the source is named in the title.
  const height = b.height != null ? `<span title="${esc(T('ความสูงจาก OpenStreetMap', 'Height from OpenStreetMap'))}">${esc(T(`สูงราว ${num(Math.round(b.height))} ม.`, `about ${num(Math.round(b.height))} m tall`))}</span>` : '';
  return `<section class="detail-head building">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <p class="eyebrow">${pic('building')} ${b.area ? `<button type="button" class="link-button" data-action="select-area" data-id="${esc(b.area.id)}">${area}</button>` : esc(T('อาคาร', 'Building'))}${height ? ` · ${height}` : ''}</p>
      <h2>${esc(T('ประกาศที่หมุดอยู่ในอาคารนี้', 'Listings whose pin falls in this building'))}</h2>
      <div class="metrics compact">${metricTile(b.count, T('ประกาศ', plural(b.count, 'listing', 'listings')), 'building')}${priceTile(b.price, ctx)}</div>
    </section>
    <section class="panel-section"><div class="section-heading">${heading('building', T('ประกาศ', 'Listings'))}<span class="hint">${num(b.count)}</span></div>${listingList(b.rows.slice(0, 40), {showArea: b.areaCount > 1, index: ctx.index, reasons: ctx.reasons})}
      ${b.count > 40 ? moreButton(b.count) : ''}</section>
    ${provenance(ctx, `${esc(T('หมุดในขอบอาคาร OpenStreetMap', 'pins inside an OpenStreetMap building outline'))}${area ? ` · ${area}` : ''}`)}`;
}

/* ---------- Listing ---------- */

const chip = (kind, html, title = '') => `<span class="fact-chip"${title ? ` title="${esc(title)}"` : ''}>${kind ? pic(kind) : ''}${html}</span>`;
const sqm = v => T(`${dec(v)} ตร.ม.`, `${dec(v)} m²`);

export function renderListing(d, ctx = {}) {
  if (!d) return '';
  const r = d.row;
  const prov = provinceName(r.province);
  const facts = r.tier === 'facts';
  const areaChip = d.area
    ? `<button type="button" class="fact-chip" data-action="select-area" data-id="${esc(d.area.id)}">${pic('area')}${placeHTML(d.area)} · ${esc(prov)}</button>`
    : r.province ? `<button type="button" class="fact-chip" data-action="select-province" data-id="${esc(r.province)}">${pic('province')}${esc(prov)}</button>` : `<span class="fact-chip is-quiet">${esc(T('ไม่ระบุจังหวัด', 'Province not stated'))}</span>`;
  const checkedChip = r.checked ? chip('date', esc(T(`ตรวจ ${dateText(r.checked)}`, `checked ${dateText(r.checked)}`)), T('วันที่ทีมวิจัยเห็นประกาศนี้', 'The day the research team saw this listing'))
    : `<span class="fact-chip is-quiet">${esc(T('ไม่ระบุวันที่ตรวจ', 'Check date not recorded'))}</span>`;
  const priceTitle = T(`${DATASET.priceTh}ตามประกาศในวันที่ตรวจ · ไม่ใช่ราคาตามสัญญา ราคาซื้อขายจริง หรือราคาประเมิน`, `The ${DATASET.priceEn} the listing stated on the day it was checked · not a contract, a transaction or a valuation`);
  const priceChip = r.ask ? chip('price', `${esc(T(DATASET.priceTh, cap(DATASET.priceEn)))} ${nw(esc(priceText(r.ask)))}`, priceTitle) : '';
  const otherChip = r.askOther ? chip('price', `${esc(T(DATASET.otherPriceTh, cap(DATASET.otherPriceEn)))} ${nw(`${baht(Math.round(r.askOther))}`)}`, T('ราคาอีกแบบที่ประกาศเดียวกันขอ ในวันที่ตรวจ', 'The other amount the same listing asked, on the day it was checked')) : '';
  const size = SIZE_BANDS.find(b => b.id === r.size);
  const floorsChip = r.floors ? chip('relief', nw(esc(floorsText(r.floors))), size ? T(`ช่วง ${size.th}`, `band: ${size.en}`) : '') : '';
  const unitsChip = r.units ? chip('building', nw(esc(unitsText(r.units)))) : '';
  const frontChip = r.frontage || r.depth ? chip('distance', nw(esc([r.frontage ? T(`หน้ากว้าง ${dec(r.frontage)} ม.`, `frontage ${dec(r.frontage)} m`) : '', r.depth ? T(`ลึก ${dec(r.depth)} ม.`, `depth ${dec(r.depth)} m`) : ''].filter(Boolean).join(' · ')))) : '';
  const spaceChip = r.space ? chip('area', nw(esc(T(`พื้นที่ใช้สอย ${sqm(r.space)}`, `floor space ${sqm(r.space)}`)))) : '';
  const groundChip = r.ground ? chip('area', nw(esc(T(`ชั้นล่าง ${sqm(r.ground)}`, `ground floor ${sqm(r.ground)}`)))) : '';
  const landChip = r.land ? chip('area', nw(esc(T(`ที่ดิน ${dec(r.land)} ตร.ว.`, `land ${dec(r.land)} sq. wa`))), T('1 ตารางวา = 4 ตารางเมตร', '1 square wa = 4 m²')) : '';
  const roadChip = r.road ? chip('', `${esc(T('ติด', 'on '))}${thai(roadLabel(r.road))}${r.corner === 'yes' ? esc(T(' · ห้องมุม', ' · corner unit')) : ''}`) : '';
  const bd = d.building;
  const buildingChip = bd?.others ? `<button type="button" class="fact-chip" data-action="select-building" data-id="${esc(bd.key)}" title="${esc(T(`หมุดของอีก ${listings(bd.others)}อยู่ในอาคารนี้บนแผนที่`, `The pins of ${listings(bd.others)} more fall in this building on the map`))}">${pic('building')}${esc(T(`อีก ${listings(bd.others)}ในอาคารนี้`, `${listings(bd.others)} more in this building`))}</button>` : '';
  const sourceLink = r.url ? link(r.url, T('เปิดประกาศต้นทาง', 'Open the source listing'), 'btn quiet source-link') : '';
  const lead = facts ? '' : `<p class="fact-line">${pic('dataset', 'fact-icon')}${esc(T('ยังไม่ได้ตรวจสิทธิ์เผยแพร่ของแหล่งนี้ จึงแสดงแค่ที่นับ วันที่ตรวจ และลิงก์ต้นทาง', 'The right to publish from this source is not checked yet: only its place in the count, the check date and the source link are shown'))}</p>`;
  // The status as the sheet states it: it passes the count rule, or it waits (with the reason), or it repeats another row.
  const status = checkStatus(r, ctx.reasons || []);
  const statusChip = `<span class="fact-chip${status.passes ? '' : ' is-quiet'}" data-status="${esc(status.id)}" title="${esc(status.passes ? ctx.countRule || '' : T('ชีตวิจัยยังไม่ได้ตรวจรายการนี้ครบตามด่านของชุดข้อมูล', 'The research sheet has not finished checking this listing against the dataset’s gates'))}">${pic('date')}${esc(status.label)}</span>`;
  const unverified = isUnverifiedPoint(r);
  const pointChip = unverified ? `<span class="fact-chip is-quiet" data-point="unverified" title="${esc(pointText(r.pointFrom))}">${pic('maps')}${esc(UNVERIFIED())}</span>` : '';
  const coords = hasPoint(r) ? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}` : '';
  const point = coords ? `<span class="data-number">${esc(coords)}</span><br><span class="hint">${unverified ? `${esc(UNVERIFIED())} · ` : ''}${esc(pointText(r.pointFrom))}</span>`
    : `<span>${esc(T('ไม่มีจุดบนแผนที่', 'No point on the map'))}</span><br><span class="hint">${esc(facts ? T('ชีตวิจัยยังไม่มีพิกัดของประกาศนี้', 'the register holds no coordinate for this listing yet') : T('จุดเป็นข้อมูลจากประกาศ จึงยังไม่เผยแพร่', 'a point is a fact from the listing, not published yet'))}</span>`;
  const same = d.sameArea.count && d.area ? `<p class="fact-line">${pic('area', 'fact-icon')}${esc(T('ในพื้นที่เดียวกัน', 'In the same district:'))} <button type="button" class="link-button" data-action="select-area" data-id="${esc(d.area.id)}">${esc(T(`อีก ${listings(d.sameArea.count)}`, `${num(d.sameArea.count)} more ${plural(d.sameArea.count, 'listing', 'listings')}`))}</button></p>` : '';
  // A duplicate names the row it repeats; a row that has duplicates lists them (visible, never counted twice).
  const repeats = d.parent ? `<p class="fact-line" data-duplicate="of">${pic('building', 'fact-icon')}${esc(T('ชีตวิจัยผูกรายการนี้เป็นประกาศซ้ำของอาคารเดียวกับ', 'The research sheet groups this as a second listing of the same building as'))} <button type="button" class="link-button" data-action="select-listing" data-id="${esc(d.parent.id)}">${nameHTML(d.parent)}</button> · ${esc(T('ไม่นับซ้ำ', 'not counted twice'))}</p>` : '';
  const repeated = d.duplicates?.length ? `<section class="panel-section" data-duplicate="list"><div class="section-heading">${heading('building', T('ประกาศซ้ำของอาคารเดียวกัน', 'Second listings of the same building'))}<span class="hint">${esc(T('ไม่นับซ้ำ', 'not counted twice'))}</span></div>${listingList(d.duplicates, {reasons: ctx.reasons})}</section>`
    : r.dup && !d.parent ? `<p class="fact-line">${pic('building', 'fact-icon')}${esc(T('ชีตวิจัยผูกรายการนี้กับประกาศอื่นของอาคารเดียวกัน นับครั้งเดียว', 'The research sheet groups this listing with another listing of the same building: counted once'))}</p>` : '';
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <div class="identity"><span class="identity-cue">${cueMarkup(r.series)}</span><div>
        <p class="eyebrow eyebrow-cue">${esc(d.group?.label || '')}</p>
        <h2>${nameHTML(r)}</h2></div></div>
      <div class="fact-chips">${statusChip}${priceChip}${otherChip}${floorsChip}${unitsChip}${frontChip}${groundChip}${spaceChip}${landChip}${roadChip}${areaChip}${checkedChip}${pointChip}${buildingChip}</div>
      ${lead}${repeats}${same}
      ${sourceLink ? `<div class="detail-actions">${sourceLink}</div>` : ''}
      <details class="source-details"><summary>${esc(T('ที่มาและพิกัด', 'Source and position'))}</summary>
        <dl class="facts">
          <dt>${esc(T('แหล่ง', 'Source'))}</dt><dd>${esc(siteText(r))}${r.url ? ` · ${link(r.url, T('หน้าประกาศ', 'listing page'))}` : ''}</dd>
          <dt>${esc(T('วันที่ตรวจ', 'Checked'))}</dt><dd>${esc(r.checked ? dateText(r.checked) : T('ไม่ระบุในชีตวิจัย', 'not recorded in the register'))}</dd>
          <dt>${esc(T('สถานะประกาศ', 'Listing status'))}</dt><dd>${esc(d.group?.label || '')}</dd>
          <dt>${esc(T('สถานะตามชีตวิจัย', 'Status in the register'))}</dt><dd>${esc(status.label)}</dd>
          <dt>${esc(T('สิทธิ์ของแหล่ง', 'The source’s right'))}</dt><dd>${esc(rightText(r, ctx.meta?.rights))}</dd>
          ${r.listed ? `<dt>${esc(T('วันลงประกาศ', 'Listed'))}</dt><dd>${esc(dateText(r.listed))}</dd>` : ''}
          ${r.updated ? `<dt>${esc(T('ปรับปรุงล่าสุด', 'Updated'))}</dt><dd>${esc(dateText(r.updated))}</dd>` : ''}
          ${r.ask ? `<dt>${esc(T(DATASET.priceTh, cap(DATASET.priceEn)))}</dt><dd>${esc(priceText(r.ask))} · ${esc(T(DATASET.priceUnitTh, DATASET.priceUnitEn))} · ${esc(T('ตามประกาศในวันที่ตรวจ', 'as the listing stated on the day it was checked'))}</dd>` : ''}
          <dt>${esc(T('พื้นที่ปกครอง', 'District'))}</dt><dd>${esc(adminText(r.admin))}</dd>
          <dt>${esc(T('พิกัด', 'Position'))}</dt><dd>${point}</dd>
          <dt>${esc(T('รหัส', 'Id'))}</dt><dd><span class="hint data-number">${esc(r.id)}</span></dd>
        </dl>
        <p class="links">${d.area ? link(productionLink({province: r.province, area: r.area}), T('ดูพื้นที่นี้ใน CityMETER', 'View this district in CityMETER')) : ''}</p>
      </details>
    </section>
    ${repeated}
    ${provenance(ctx, d.area ? `${placeHTML(d.area)} ${esc(prov)}` : esc(prov || T('ไม่ระบุจังหวัด', 'province not stated')))}`;
}
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/* ---------- Active filter chips ---------- */

export function renderFilterChips(values, labels) {
  const chips = [];
  // A search the reader typed is theirs: on an English page it is never sent to the dictionary.
  const push = (key, text, own = false) => chips.push(`<li${own && EN() ? ' translate="no"' : ''}><button type="button" class="filter-chip" data-action="clear-filter" data-id="${esc(key)}" aria-label="${esc(T('ล้างตัวกรอง', 'Clear the filter'))} · ${esc(text)}"><span>${esc(text)}</span><i aria-hidden="true">×</i></button></li>`);
  if (values.search) push('search', T(`ค้นหา “${values.search}”`, `Search “${values.search}”`), true);
  if (values.cohort) push('cohort', labels.cohort[values.cohort] || values.cohort);
  if (values.group) push('group', labels.group[values.group] || values.group);
  if (values.size) push('size', labels.size[values.size] || values.size);
  if (values.province) push('province', labels.province[values.province] || values.province);
  return chips.length ? `<ul class="filter-chips" aria-label="${esc(T('ตัวกรองที่ใช้อยู่', 'Active filters'))}">${chips.join('')}<li><button type="button" class="filter-chip clear-all" data-action="clear-filter" data-id="all">${esc(T('ล้างทั้งหมด', 'Clear all'))}</button></li></ul>` : '';
}
