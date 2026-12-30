/**
 * Reading panel views as HTML strings. Pure: no DOM access, no map.
 *
 * Every actionable element carries data-action (+ data-id / data-value); the app binds one delegated handler.
 * Actions: select-area · select-listing · select-building · select-province · filter-group · filter-cohort ·
 * set-metric · back · explore-top · clear-focus · open-charts · open-table · clear-filter · leave-area.
 *
 * First screen: what the listings ask per unit — the median, the values the middle half lies between, from how many
 * listings in how many provinces — then, always, both numbers: the listings collected and how many of them were checked (at
 * the owner's request the page shows them all). No headline reads as a number of shophouses on the market or as a market
 * price: the unit is “ประกาศที่เก็บได้” (a listing collected) and every price is what a listing asks. A listing names its
 * source right under its price, with a button to the source's own page: the page refers its readers there, it does not
 * stand in for the site.
 *
 * Copy (the family's rule, carried from the sibling): short text in the words of people looking for a building, with
 * pictograms and small bar charts where a sentence would stand, and no caveat on screen. Exactness comes from the names
 * themselves — “ประกาศ” (a listing, never a building), “ค่าเช่าที่ขอ” / “ราคาที่ขอ” (what a listing asks), “ต่อคูหา” with how the
 * units are known, “จาก N ประกาศ” beside every median, a date that says what it is (ลงประกาศ · แก้ประกาศ · ป้ายในภาพถนน ·
 * หน้าประกาศยังเปิดเมื่อ), a building row that says how it was found — and from one provenance line per view: dataset ·
 * source · date · boundary, then “วิธีนับ” (DATA_METHOD.md, where the method and its limits live). A row shows what its
 * publication tier allows (js/model.js): the facts of its listing, or only where it is counted, the day it was checked and
 * its link. Nothing of a listing page's own prose, no photograph and no contact of any kind is ever on the page.
 *
 * The text is written in the page's language here (js/words.js `T`); place names come from the data's own English.
 */
import {DATASET} from './dataset.js';
import {productionLink, provinceName, hasPoint, isUnverifiedPoint, checkStatus, SIZE_BANDS, COMPARE_MIN_N, PRICE_FEW_N, unitPriceOf, isAmountOnly, evidenceText, fromListings, noUnitPrice, roadLabel, floorsText, unitsText} from './model.js';
import {areaLabel, areaLabelTh, districtWord} from './areas.js';
import {cueMarkup} from './cues.js';
import {actionBar} from './ask.js';
import {priceAxis} from './chart-model.js';
import {isApproximate} from './listing-building.js';
import {T, EN, num, dec, plural, dateText, dateRangeText, shortBaht} from './words.js';

export {num};
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
/** Whole-number share; a non-zero part never prints as 0% ("<1%"). */
export const pct = (part, whole) => (!whole ? '—' : part && Math.round((part / whole) * 100) === 0 ? '<1%' : `${num(Math.round((part / whole) * 100))}%`);
/** A number and its unit never split across lines in running text. */
const nw = html => `<span class="nowrap">${html}</span>`;
const safeURL = value => { try { const u = new URL(value); return u.protocol === 'https:' && !/(^|\.)github(usercontent)?\.com$/.test(u.hostname) ? u.href : ''; } catch { return ''; } };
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
const districts = (n, word = '') => T(`${num(n)} ${word || 'เขต/อำเภอ'}`, `${num(n)} ${plural(n, 'district', 'districts')}`);
const provincesText = n => T(`${num(n)} จังหวัด`, `${num(n)} ${plural(n, 'province', 'provinces')}`);
/** The unit of every count: a listing the research team collected (never a building, never the market). */
export const REGISTER_NOUN = () => T('ประกาศที่เก็บได้', 'listings collected');
/** The rows a view counts, named by the status filter: the default is every listing collected. */
export const cohortNoun = (cohort = '') => (!cohort ? REGISTER_NOUN()
  : cohort === 'listed' ? T('ประกาศที่ตรวจแล้ว', 'checked listings')
    : cohort === 'review:duplicate' ? T('ประกาศซ้ำของอาคารเดียวกัน', 'second listings of a building')
      : T('ประกาศที่รอตรวจ', 'listings waiting for a check'));
const PER_UNIT = () => T(DATASET.perUnitTh, DATASET.perUnitEn);
/** A whole asking amount as text: "15,000 บาท/เดือน" (rent) or "3,900,000 บาท" (sale). */
export const priceText = v => (Number.isFinite(v) && v > 0 ? `${num(Math.round(v))} ${T(DATASET.priceUnitTh, DATASET.priceUnitEn)}` : '');
/** A price per unit as text: "5,500 บาท/เดือน/คูหา" or "3,600,000 บาท/คูหา". */
export const unitPriceText = v => (Number.isFinite(v) && v > 0 ? `${num(Math.round(v))} ${PER_UNIT()}` : '');
/** What a listing asks, in one line: its price per unit, else its whole amount said as such; '' when it states none. */
export function amountText(r) {
  if (unitPriceOf(r) != null) return unitPriceText(r.unitAsk);
  return isAmountOnly(r) ? T(`ทั้งประกาศ ${priceText(r.ask)} · ไม่ทราบจำนวนคูหา`, `whole listing ${priceText(r.ask)} · number of units not known`) : '';
}
/** How a price per unit was made: the whole amount ÷ the units, and how the units are known. '' without one. */
export function madeText(r) {
  if (unitPriceOf(r) == null) return '';
  const units = unitsText(r.priceUnits);
  const how = r.unitsBasis === 'photo_count' ? T('ทีมวิจัยนับจากภาพอาคาร', 'counted by the team in a photograph')
    : r.unitsBasis !== 'frontage_4m' ? T('ตามที่ประกาศระบุ', 'as the listing states') : r.frontage ? T(`คิดจากหน้ากว้าง ${dec(r.frontage)} ม. ÷ 4 ม.`, `from its frontage, ${dec(r.frontage)} m ÷ 4 m`) : T('คิดจากหน้ากว้าง ÷ 4 ม.', 'from its frontage ÷ 4 m');
  return r.priceUnits !== 1 ? T(`ทั้งประกาศ ${priceText(r.ask)} ÷ ${units} (${how})`, `whole listing ${priceText(r.ask)} ÷ ${units} (${how})`) : `${units} (${how})`;
}
/** "6,000–42,500": the range of a selection's prices per unit; one value when all are equal. */
export const rangeText = s => (!s?.n ? '' : s.min === s.max ? num(Math.round(s.min)) : `${num(Math.round(s.min))}–${num(Math.round(s.max))}`);
const medianText = s => (s?.median != null ? num(Math.round(s.median)) : '');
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

/** The price tile of a selection: its median from one price per unit up, with how many listings stand behind it; '' when the data publishes none. */
function priceTile(s, ctx, place = '') {
  if (!ctx?.hasPrices) return '';
  if (!s?.n) return metricTile('—', noUnitPrice(), 'price', s?.amountOnly ? wholeOnly(s.amountOnly) : T(`ไม่มี${DATASET.priceTh}ต่อคูหาในตัวกรองนี้`, `No ${DATASET.unitPriceEn} in this selection`));
  return metricTile(medianText(s), PER_UNIT(), 'price',
    T(`ค่ากลางของ${DATASET.unitPriceTh}${place ? ` ใน${place}` : ''} ${fromListings(s.n)} · ต่ำสุด–สูงสุด ${rangeText(s)}`, `Median ${DATASET.unitPriceEn}${place ? ` in ${place}` : ''} ${fromListings(s.n)} · lowest–highest ${rangeText(s)}`), fromListings(s.n));
}
/** The listings a median leaves out, said plainly: they ask an amount for units nobody recorded. */
const wholeOnly = n => T(`${listings(n)}บอกราคาทั้งประกาศแต่ไม่ทราบจำนวนคูหา จึงไม่อยู่ในค่ากลาง`, `${listings(n)} ${plural(n, 'asks', 'ask')} a whole amount for an unknown number of units: in no median`);

/* ---------- a price against its surroundings (js/price-compare.js) ---------- */

/** What the difference between two medians means for a budget, in one plain sentence. An inference: the block labels it so. */
export function readingText(x, ref) {
  const pct_ = num(Math.round(Math.abs(x.diff) * 100)), times = dec(Math.round(x.ratio * 10) / 10), far = x.ratio >= 2, k = num(x.within), n = num(x.of);
  const country = x.ref === 'country', name = country ? T('ทั้งประเทศ', 'Thailand') : ref, word = country ? 'ประเทศ' : x.ref === 'province' ? 'จังหวัด' : 'พื้นที่';
  const few = x.of < PRICE_FEW_N ? T(' · ข้อมูลยังน้อย ใช้เป็นสัญญาณแรก', ' Few listings so far: a first signal only.') : '';
  const above = T(far ? `ขอราว ${times} เท่าของค่ากลางของ${name}` : `ขอสูงกว่าค่ากลางของ${name} ${pct_}%`, far ? `about ${times} times the median of ${name}` : `${pct_}% more than the median of ${name}`);
  const below = T(`ขอต่ำกว่าค่ากลางของ${name} ${pct_}%`, `${pct_}% less than the median of ${name}`);
  const same = pct_ === num(0) ? T(`ขอเท่าค่ากลางของ${name}`, `the same as the median of ${name}`) : T(`ขอใกล้เคียงค่ากลางของ${name} (ต่างกัน ${pct_}%)`, `about the same as the median of ${name} (${pct_}% apart)`);
  if (x.base === 'listing') {
    if (x.side === 'near') return T(`ประกาศนี้${same} จาก ${n} ประกาศ ราคาจึงไม่ใช่ข้อต่างหลัก ให้เทียบทำเลและสภาพอาคารต่อ`, `This listing asks ${same}, from ${n} listings: price is not what sets it apart, so compare the street and the condition.`) + few;
    return (x.side === 'higher'
      ? T(`ประกาศนี้${above} มี ${k} จาก ${n} ประกาศที่ขอเท่านี้หรือสูงกว่า ควรถามว่าได้อะไรเพิ่ม เช่น ทำเล จำนวนชั้น หรือสภาพอาคาร`, `This listing asks ${above}; ${k} of the ${n} listings there ask as much or more. Ask what the difference buys: the street, the floors or the condition.`)
      : T(`ประกาศนี้${below} มี ${k} จาก ${n} ประกาศที่ขอเท่านี้หรือต่ำกว่า ควรดูสภาพอาคารและเงื่อนไขก่อนเทียบราคา`, `This listing asks ${below}; ${k} of the ${n} listings there ask as little or less. Check the condition and the terms before comparing prices.`)) + few;
  }
  const reach = T(`งบเท่าค่ากลาง${word}เลือกได้ ${k} จาก ${n} ประกาศที่นี่`, `A budget at that median reaches ${k} of the ${n} listings here`);
  if (x.side === 'near') return T(`ที่นี่${same} ${reach} ราคาจึงไม่ใช่ข้อต่างหลักของที่นี่`, `Listings here ask ${same}. ${reach}: price is not what sets this place apart.`) + few;
  return (x.side === 'higher' ? T(`ที่นี่${above} ${reach} ถ้าจะเลือกที่นี่ควรเผื่องบเพิ่ม`, `Listings here ask ${above}. ${reach}, so allow for more if you choose this place.`)
    : T(`ที่นี่${below} ${reach} งบเท่ากันจึงเลือกได้กว้างกว่า`, `Listings here ask ${below}. ${reach}: the same money leaves more to choose from.`)) + few;
}

/**
 * The price block: the median, the lowest and highest and the number of listings of the place on view, of its province and of
 * the country, each with its range on one axis (equal steps are equal ratios, the axis of the chart), then what the difference
 * means — an inference, labelled — or nothing when there are too few prices to say it.
 */
export function compareBlock(c, {area = null, province = '', fillOf = null} = {}) {
  if (!c || c.levels.length < 2) return '';
  const base = c.levels[0].id, axis = priceAxis(c.min, c.max), at = v => Math.max(0, Math.min(100, axis.at(v))).toFixed(2);
  const names = {listing: T('ประกาศนี้', 'This listing'), area: base === 'area' ? T(`${districtWord(area?.province)}นี้`, 'This district') : placeName(area), province: provinceName(province), country: T('ทั้งประเทศ', 'Thailand')};
  const short = s => (s.min === s.max ? '' : `${shortBaht(s.min)}–${shortBaht(s.max)}`);
  const track = s => (s.n ? `<tr class="cmp-bar" aria-hidden="true"><td colspan="3"><span class="cmp-track">${s.n > 1 ? `<i class="cmp-range" style="left:${at(s.min)}%;width:${(at(s.max) - at(s.min)).toFixed(2)}%"></i>` : ''}${s.n >= 4 ? `<i class="cmp-half" style="left:${at(s.q1)}%;width:${(at(s.q3) - at(s.q1)).toFixed(2)}%"></i>` : ''}<i class="cmp-mid" style="left:${at(s.median)}%${fillOf ? `;background:${esc(fillOf(s.median))}` : ''}"></i></span></td></tr>` : '');
  const row = ({id, stats: s, same}, i) => `<tr class="cmp-row${i ? '' : ' is-here'}" data-level="${id}"><th scope="row">${id === 'area' && base !== 'area' ? placeHTML(area) : esc(names[id])}${id === 'listing' ? '' : ` <small>${esc(s.n ? T(`จาก ${num(s.n)}`, `from ${num(s.n)}`) : noUnitPrice())}</small>`}</th><td class="data-number">${s.n ? num(Math.round(s.median)) : '—'}</td><td class="data-number">${same ? `<small>${esc(T('ประกาศชุดเดียวกัน', 'the same listings'))}</small>` : id === 'listing' || !s.n ? '' : short(s) ? `<span title="${esc(rangeText(s))}">${esc(short(s))}</span>` : `<small>${esc(s.n > 1 ? T('เท่ากันทุกประกาศ', 'all equal') : T('ประกาศเดียว', 'one listing'))}</small>`}</td></tr>${same ? '' : track(s)}`;
  const reading = c.reading ? `<p class="cmp-reading" data-side="${c.reading.side}"><span class="evidence-tag">${esc(T('ข้ออนุมาน', 'Inference'))}</span> ${esc(readingText(c.reading, names[c.reading.ref]))}</p>` : '';
  const lone = c.alone ? `<p class="hint cmp-alone">${esc(c.alone === 'province' ? T(`ใน${provinceName(province)}ยังไม่มีราคาอื่นให้เทียบ`, `No other price in ${provinceName(province)} to compare with yet`) : T(`ใน${districtWord(area?.province)}นี้ยังไม่มีราคาอื่นให้เทียบ`, 'No other price in this district to compare with yet'))}</p>` : '';
  return `<section class="price-compare" aria-label="${esc(T(`เทียบ${DATASET.unitPriceTh}`, `${cap(DATASET.unitPriceEn)}, compared`))}"><div class="section-heading">${heading('price', T(`เทียบ${DATASET.unitPriceTh}`, `${cap(DATASET.unitPriceEn)}, compared`))}<span class="hint">${esc(PER_UNIT())}</span></div>
    <table title="${esc(T('แถบแสดงต่ำสุดถึงสูงสุด ช่วงหนาคือครึ่งกลางของประกาศ ระยะเท่ากันคือสัดส่วนเท่ากัน', 'Each bar runs from the lowest to the highest; the thick part holds the middle half of the listings; equal steps are equal ratios'))}"><thead><tr><th scope="col"><span class="sr-only">${esc(T('พื้นที่', 'Area'))}</span></th><th scope="col">${esc(T('ค่ากลาง', 'Median'))}</th><th scope="col">${esc(T('ต่ำสุด–สูงสุด', 'Lowest–highest'))}</th></tr></thead><tbody>${c.levels.map(row).join('')}</tbody></table>${lone}${reading}</section>`;
}

/* ---------- vocabularies (source details only) ---------- */

/** How the row's district was matched at build time (row.admin). */
export const adminText = admin => ({
  name: T('จากชื่อเขต/อำเภอที่ทีมวิจัยบันทึก', 'from the district the research team recorded'),
  province: T('รู้แค่จังหวัด', 'only the province is known'),
}[admin] || '');
/** What a drawn point is (row.pointFrom, from the sheet's coord_basis and coord_source). */
export const pointText = from => ({
  listing_map: T('หมุดจากแผนที่ของประกาศ', 'pin from the listing’s own map'),
  team_check: T('หมุดจากการตรวจของทีมวิจัย', 'pin from the research team’s check'),
  road: T('จุดระดับถนน ไม่ใช่ตัวอาคาร', 'a point at road level, not the building'),
  camera: T('จุดกล้องของภาพถนนที่เห็นป้าย อยู่บนถนน ไม่ใช่ตัวอาคาร', 'the camera position of the street image that shows the sign: on the road, not the building'),
  named_road: T('จุดประมาณบนถนนที่ประกาศระบุ', 'an approximate point on the road the listing names'),
  landmark: T('จุดประมาณจากสถานที่ใกล้เคียงที่ประกาศระบุ', 'an approximate point from a nearby place the listing names'),
  coarse: T('จุดละเอียดราว 100 เมตร', 'a point good to about 100 m'),
}[from] || '');
/** The sheet's own listing_status, kept for the record beside the evidence date the page reads. */
export const sheetStatusText = status => ({
  available: T('หน้าประกาศยังแสดง', 'the page still showing'), open_undated: T('ยังเปิด ไม่มีวันลงประกาศ', 'open, without a listing date'), older: T('ประกาศเก่า', 'an older listing'),
}[status] || '');
/**
 * How a listing was tied to a building of the map (js/listing-building.js), in the words of the record. One footprint is a
 * row of shophouses with many units: the page calls it a building row and says its house number is not confirmed.
 */
export function buildingText(link, r) {
  if (!link) return '';
  const m = num(Math.max(1, Math.round(link.distanceM || 0)));
  if (link.rule === 'camera') return T('อาคารที่กล้องถนนหันหา', 'the building the street camera faces');
  if (link.rule === 'same') return T('อาคารเดียวกับประกาศหลัก', 'the building of the listing it repeats');
  if (link.rule === 'inside') return T('อาคารที่หมุดตกอยู่', 'the building the pin falls in');
  return T(`อาคารที่ใกล้หมุดที่สุด ${m} ม.`, `the building nearest the pin, ${m} m away`);
}
export const HOUSE_NOT_CONFIRMED = () => T('ยังไม่ยืนยันเลขที่อาคาร', 'house number not confirmed');
/** Why a listing whose point is estimated from its words stands at no building. */
export const ONLY_NEARBY = () => T('จุดนี้บอกเพียงว่าควรมองหาแถวไหน จึงยังไม่ผูกกับอาคาร', 'this point only says where to look, so it is tied to no building yet');
export const NO_BUILDING = () => T('ยังไม่พบอาคารในแผนที่ตรงจุดนี้', 'no building of the map found at this point yet');
/** The label of a point the sheet has not verified. */
export const UNVERIFIED = () => T('ตำแหน่งยังไม่ยืนยัน', 'position not verified');
/** The label of a point that marks a stretch of road or a neighbourhood, never a building (js/listing-building.js#isApproximate). */
export const APPROXIMATE = () => T('ตำแหน่งโดยประมาณ', 'approximate position');
/** What a publication tier means, in a reader's words (a row of a source that allows no outside use is not in the file). */
export const tierText = tier => ({
  facts: T('แสดงข้อเท็จจริงจากประกาศ', 'facts from the listing shown'),
  pointer: T('แสดงที่นับ วันที่ตรวจ และลิงก์ต้นทาง', 'place in the count, check date and source link shown'),
}[tier] || '');
/**
 * What is known about using a row's source (row.right, and the day its terms were read: sources[].read): the site has given
 * permission, or its terms were read and hold no ban on using listing data — never said as a permission it gave.
 */
export const rightText = (r, rights = {}, read = '') => {
  if ((rights?.gate?.facts || ['yes']).includes(r.right)) return T('เว็บนี้ให้อนุญาตแล้ว', 'this site has given permission');
  if (r.siteKind === 'street') return T('เห็นป้ายจากภาพถนน ไม่แสดงภาพและไม่มีลิงก์ภาพ', 'a sign seen in street imagery; neither the image nor a link to it is shown');
  if (read) return T(`อ่านเงื่อนไขของเว็บเมื่อ ${dateText(read)} ไม่พบข้อห้ามใช้ข้อมูลประกาศ`, `terms read on ${dateText(read)}: no ban on using listing data found`);
  return T(`ยังไม่ได้ขออนุญาตเว็บนี้ · ${tierText(r.tier)}`, `this site has not been asked for permission · ${tierText(r.tier)}`);
};
/** Where a row was seen, without naming an advertiser. */
export const siteText = r => (r.siteKind === 'portal' && r.site ? T(`เว็บประกาศ ${r.site}`, `listing site ${r.site}`)
  : r.siteKind === 'street' ? T(`ป้ายหน้าอาคารในภาพถนน${r.sv ? ` (ภาพ ${dateText(r.sv)})` : ''}`, `a sign on the building in street imagery${r.sv ? ` (image of ${dateText(r.sv)})` : ''}`)
    : T('เว็บของผู้ประกาศเอง (ไม่ระบุชื่อ)', 'the advertiser’s own site (not named)'));
export const siteShort = r => (r.siteKind === 'portal' && r.site ? r.site
  : r.siteKind === 'street' ? T('ป้ายในภาพถนน', 'Street sign') : T('เว็บผู้ประกาศ', 'Advertiser’s site'));

/** “Meezub, ZmyHome, Teedin108 และอีก 5 เว็บ”: the three sites with most listings by name, then how many more. */
export function siteNames(sources = [], top = 3) {
  const sites = (sources || []).filter(s => s.kind === 'portal').map(s => ({name: s.name, n: s.listed + s.review})).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
  if (!sites.length) return '';
  const rest = sites.length - top, names = sites.slice(0, top).map(s => s.name).join(', ');
  return rest > 0 ? T(`${names} และอีก ${num(rest)} เว็บ`, `${names} and ${num(rest)} more ${plural(rest, 'site', 'sites')}`) : names;
}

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
  const sources = [siteNames(ctx.sources), ctx.sources?.some(s => s.kind === 'street') ? T('ป้ายในภาพถนน', 'signs in street imagery') : '', trend].filter(Boolean);
  const name = `CityMETER ${DATASET.nameEn}`;
  return `<p class="hint panel-foot provenance"><span class="prov-part" data-prov="dataset">${pic('dataset')}<span class="sr-only">${esc(T('ชุดข้อมูล ', 'Dataset '))}</span>${esc(name)}</span> <span class="prov-part" data-prov="source"><span class="sr-only">${esc(T('แหล่ง', 'Source: '))}</span>${esc(T('จาก ', 'from '))}${esc(sources.join(' · '))}</span><span class="prov-part" data-prov="date">${pic('date')}<span class="sr-only">${esc(T('วันที่ ', 'Date: '))}</span>${esc(T('ตรวจ ', 'checked '))}${esc(dateRangeText(from, to))}${read ? esc(T(` · ข้อมูล ณ ${dateText(read)}`, ` · data as of ${dateText(read)}`)) : ''}</span><span class="prov-part" data-prov="boundary">${pic('area')}<span class="sr-only">${esc(T('ขอบเขต ', 'Boundary '))}</span>${boundary}</span><span class="prov-part prov-method"><a href="${METHOD_URL}" target="_blank" rel="noopener">${esc(T('วิธีนับ', 'How it is counted'))}</a></span></p>`;
}

/* ---------- shared fragments ---------- */

const bar = (n, max) => Math.max(3, Math.round((n / max) * 100));
/** Bars per listing status in the status's series colour + shape cue; value = listings. Each is a filter. */
function groupBars(byGroup) {
  const list = byGroup.filter(g => g.count > 0).sort((a, b) => b.count - a.count || a.index - b.index);
  if (!list.length) return `<p class="hint">${esc(T('ไม่มีประกาศ', 'No listings'))}</p>`;
  const max = Math.max(1, ...list.map(g => g.count));
  return `<ul class="mix-list" aria-label="${esc(T('วันที่ของหลักฐาน (ประกาศ)', 'Date of the evidence (listings)'))}">${list.map(g => `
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
    const u = x.url ? safeURL(x.url) : '', name = x.keep ? thai(x.label) : esc(x.label);
    const inner = `<span class="mix-label">${u ? `<a class="site-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${name}</a>` : name}</span>
      <span class="mix-track" aria-hidden="true"><span class="mix-fill size-fill" style="width:${bar(x.count, max)}%"></span></span>
      <span class="mix-value data-number">${num(x.count)}</span>`;
    return x.action ? `<li><button type="button" class="mix-row" data-action="${esc(x.action)}" data-value="${esc(x.value)}" title="${esc(x.title || '')}">${inner}</button></li>` : `<li${x.title ? ` title="${esc(x.title)}"` : ''}>${inner}</li>`;
  }).join('')}</ul>`;
}

/**
 * Where the listings were seen: every site by name, with a way to its front page, then the signs. Below, the sites this page
 * uses nothing of (meta.refer: their terms ask for permission first) — a way there, nothing more.
 */
function sourcesSection(s, ctx = {}) {
  const home = new Map((ctx.sources || []).map(x => [x.name, x.url || '']));
  const items = [...s.portals.map(p => ({label: p.name, keep: true, count: p.count, url: home.get(p.name)})),
    {label: T('ป้ายหน้าอาคารในภาพถนน', 'Signs on buildings in street imagery'), count: s.street}];
  const bars = plainBars(items, T('ประกาศมาจากเว็บไหน (ประกาศ)', 'Where the listings are from (listings)'));
  if (!bars) return '';
  return `<section class="panel-section" data-section="sources"><div class="section-heading">${heading('dataset', T('ประกาศมาจากเว็บไหน', 'Where the listings are from'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${bars}<p class="hint">${esc(T('รูป รายละเอียด และผู้ติดต่ออยู่ที่เว็บต้นทาง', 'Photographs, details and contacts are on the source site'))}</p>${referLine(ctx)}</section>`;
}
/** The sites the page only sends its readers to. '' when the data names none. */
export function referLine(ctx = {}) {
  const sites = (ctx.meta?.refer || []).map(x => ({name: T(x.name, x.nameEn || x.name), url: safeURL(x.url)})).filter(x => x.url);
  if (!sites.length) return '';
  return `<p class="hint refer-line">${esc(T('เว็บเหล่านี้ก็มีประกาศ หน้านี้ไม่ได้นำมาแสดง เปิดดูที่เว็บได้โดยตรง', 'These sites carry listings too; none of theirs is shown here. Open them directly'))}: ${sites.map(x => `<a class="site-link" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${thai(x.name)}</a>`).join(' · ')}</p>`;
}

/**
 * How far the listings were checked: how many were (they pass the sheet's count rule) and how many wait, by
 * reason — each bar is the status filter that shows those rows. Below: the duplicates (shown under the listing they
 * repeat, never counted) and the listings of the register that are not shown at all, with the reason.
 */
function statusSection(mix, ctx = {}) {
  if (!mix?.total && !mix?.duplicates) return '';
  const items = [{label: T('ตรวจแล้ว', 'Checked'), count: mix.listed, action: 'filter-cohort', value: 'listed', title: ctx.countRule || ''},
    ...mix.waits.map(x => ({label: x.label, count: x.count, action: 'filter-cohort', value: x.value, title: T(`ดู ${listings(x.count)}นี้`, `Show these ${num(x.count)}`)}))];
  const dup = mix.duplicates ? `<p class="fact-line">${pic('building', 'fact-icon')}<button type="button" class="link-button" data-action="filter-cohort" data-value="review:duplicate">${esc(T(`ประกาศซ้ำของอาคารเดียวกัน ${listings(mix.duplicates)}`, `${num(mix.duplicates)} second ${plural(mix.duplicates, 'listing', 'listings')} of a building`))}</button> ${esc(T('แสดงใต้ประกาศหลัก ไม่นับซ้ำ', 'shown under the listing repeated, never counted twice'))}</p>` : '';
  return `<section class="panel-section" data-section="status"><div class="section-heading">${heading('date', T('ตรวจแล้วแค่ไหน', 'How far checked'))}<span class="hint">${esc(T(`ตรวจแล้ว ${num(mix.listed)} จาก ${listings(mix.total)}`, `${num(mix.listed)} of ${listings(mix.total)} checked`))}</span></div>${plainBars(items, T('ตรวจแล้วแค่ไหน (ประกาศ)', 'How far checked (listings)'))}${dup}</section>`;
}

/**
 * Which sites the page uses and on what ground (meta.rights), and the day their terms were read; then the listings that are
 * not on the page because their site asks for permission first, or because its terms could not be read.
 */
function rightsSection(ctx = {}) {
  const meta = ctx.meta || {}, c = meta.counts || {};
  const text = T(meta.rights?.th || '', meta.rights?.en || '');
  if (!text && !c.withheld && !c.removed) return '';
  const out = [c.withheld ? T(` · ไม่แสดง ${listings(c.withheld)}จาก ${num(c.withheldSites)} เว็บที่ต้องขออนุญาตก่อนหรือยังอ่านเงื่อนไขไม่ได้`,
    ` · ${listings(c.withheld)} from ${num(c.withheldSites)} ${plural(c.withheldSites, 'site', 'sites')} that require permission first, or whose terms could not be read, ${plural(c.withheld, 'is', 'are')} not shown`) : '',
  c.removed ? T(` · ตัดออก ${listings(c.removed)}ที่หน้าต้นทางถูกลบแล้ว`, ` · ${listings(c.removed)} whose page is gone ${plural(c.removed, 'is', 'are')} left out`) : ''].join('');
  const held = out ? `<p class="fact-line">${pic('dataset', 'fact-icon')}<span>${esc(T(`ทีมวิจัยพบ ${listings(c.masterRows)}`, `The research team found ${listings(c.masterRows)}`))}${esc(out)}</span></p>` : '';
  return `<section class="panel-section" data-section="rights"><div class="section-heading">${heading('dataset', T('ใช้ประกาศจากเว็บไหนได้บ้าง', 'Which sites are used'))}<span class="hint">${meta.rights?.readOn ? esc(T(`อ่านเงื่อนไข ${dateText(meta.rights.readOn)}`, `terms read ${dateText(meta.rights.readOn)}`)) : ''}</span></div>${text ? `<p class="hint">${esc(text)}</p>` : ''}${held}</section>`;
}

/** The line under a listing in a list: the date of its evidence · site · where · its status in the sheet. */
function rowMeta(r, {showArea = false, index = null, reasons = []} = {}) {
  const area = showArea && index && r.area ? index.byId.get(r.area) : null;
  return [evidenceText(r), siteShort(r),
    area ? placeName(area) : showArea && !r.area ? (r.province ? provinceName(r.province) : T('ไม่ระบุจังหวัด', 'province not stated')) : '',
    checkStatus(r, reasons).short].filter(Boolean).join(' · ');
}
/** The amount line of a listing: its price per unit, its whole amount said as such, or that it states none. */
export const amountHTML = r => (unitPriceOf(r) != null ? `<strong class="row-price"><span class="data-number">${num(r.unitAsk)}</span> ${esc(PER_UNIT())}</strong>`
  : isAmountOnly(r) ? `<strong class="row-price is-whole">${esc(amountText(r))}</strong>` : `<strong class="row-price is-none">${esc(T('ไม่ระบุราคา', 'no price stated'))}</strong>`);
/** A row's words as HTML: the road of a facts row stays Thai. */
export const nameHTML = r => {
  const [head, road] = r.tier === 'facts' && r.road ? [r.name.slice(0, r.name.lastIndexOf(' · ')), roadLabel(r.road)] : [r.name, ''];
  return road ? `${esc(head)} · ${thai(road)}` : esc(head);
};

/**
 * Listings: the cue (shape = status, colour = price), what it asks, its words, then the meta line. `fill(row)`: the colour its
 * price has on the map. A duplicate stands under the row it repeats, marked so.
 */
export function listingList(rows, opts = {}) {
  return `<ul class="outlet-list">${rows.map(r => `<li${r.dupOf ? ' class="is-duplicate"' : ''}><button type="button" class="brand-row" data-action="select-listing" data-id="${esc(r.id)}">${cueMarkup(r.series, {className: 'row-cue', fill: opts.fill?.(r) || ''})}<span class="row-text">${amountHTML(r)}<span class="row-name">${r.dupOf ? `${esc(T('↳ ซ้ำ · ', '↳ Duplicate · '))}` : ''}${nameHTML(r)}</span><span class="row-meta">${esc(rowMeta(r, opts))}</span></span></button></li>`).join('')}</ul>`;
}
const moreButton = count => `<p class="list-more"><button type="button" class="link-button" data-action="open-table">${esc(T(`ดูทั้งหมด ${listings(count)}`, `See all ${listings(count)}`))}</button></p>`;

/** Districts ranked by the measure, bars in the map's 41-sample ramp colour (classOf). */
function areaRanking(list, classOf, unit, {title, note = '', limit = 10, showProvince = false, id = 'rank-title'} = {}) {
  const price = unit.id === 'price';
  const top = list.filter(a => (price ? a.value != null : a.value > 0)).slice(0, limit);
  if (!top.length) return '';
  const max = Math.max(1, ...top.map(a => a.value));
  const shown = a => num(Math.round(a.value));
  return `<section class="panel-section" aria-labelledby="${esc(id)}">
    <div class="section-heading">${heading(price ? 'price' : 'area', title, id)}<span class="hint">${esc(note)}</span></div>
    <ol class="rank-list">${top.map((a, i) => {
      const other = price ? [a.priceN > 1 ? rangeText({n: a.priceN, min: a.priceMin, max: a.priceMax}) : '', fromListings(a.priceN)].filter(Boolean).join(' · ') : a.priceN ? `${T('ค่ากลาง', 'median')} ${unitPriceText(a.priceMedian)} (${fromListings(a.priceN)})` : '';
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

/** The district(s) with the most listings outside the leading province — every district tied at that value. */
function outsideLine(insight, unit, province) {
  const o = insight.outside;
  if (!o || province || o.value < 2) return '';
  const tied = o.tied || [o], home = provinceName(insight.home), shown = tied.slice(0, 3), rest = tied.length - shown.length;
  const linkTo = a => `${areaButton(a)} ${esc(provinceName(a.province))}`;
  return `<p class="aha-secondary">${pic('rank')}${esc(T(`มากที่สุดนอก${home}`, `Most outside ${home}`))}: ${shown.map(linkTo).join(' · ')}${rest ? ` +${num(rest)}` : ''} · ${nw(`<strong class="data-number">${num(o.value)}</strong> ${esc(unit.one)}`)}</p>`;
}

const ahaOpen = (cls, eyebrow) => `<section class="aha${cls}" aria-label="${esc(T('ข้อค้นพบ', 'Finding'))}"><p class="eyebrow">${esc(eyebrow)}</p>`;
const chartsButton = (cls = 'btn quiet') => `<button type="button" data-action="open-charts" class="${cls}">${esc(T('เปรียบเทียบพื้นที่', 'Compare areas'))}</button>`;
const tableButton = (cls = 'btn') => `<button type="button" data-action="open-table" class="${cls}">${esc(T('ดูรายชื่อ', 'See the list'))}</button>`;
function focusToggle(focusMode, count, areas) {
  return focusMode === 'auto'
    ? `<button type="button" data-action="clear-focus" class="btn">${esc(T('ดูทุกพื้นที่', 'All areas'))}</button>`
    : `<button type="button" data-action="explore-top" class="btn primary">${esc(T(`โฟกัส ${num(count)} ${words(areas)}นี้`, `Focus on ${plural(count, 'this district', `these ${num(count)} districts`)}`))}</button>`;
}

/** “ตรวจแล้ว 1,087 · รอตรวจ 185” / “1,087 checked · 185 wait for a check”. */
const checkedAndWaiting = (passing, waiting) => {
  const one = (n, th, en) => nw(EN() ? `<strong class="data-number">${num(n)}</strong> ${esc(en)}` : `${esc(th)} <strong class="data-number">${num(n)}</strong>`);
  return `${one(passing, 'ตรวจแล้ว', 'checked')} · ${one(waiting, 'รอตรวจ', `${plural(waiting, 'waits', 'wait')} for a check`)}`;
};
/**
 * The headline of the default view: both numbers side by side — the listings collected (the rows of the view) and how
 * many of them were checked (they pass the sheet's count rule) — then how many wait. Never a number of buildings.
 */
function bothNumbers(total, ctx) {
  const passing = ctx.passing || 0, waiting = Math.max(0, total - passing);
  return `<span class="aha-number data-number">${num(total)}</span><span class="aha-headline">${esc(REGISTER_NOUN())} · ${checkedAndWaiting(passing, waiting)}</span>`;
}

/** Both numbers of the register in one line, under a finding that leads with prices. */
function registerLine(total, ctx) {
  const passing = ctx.passing || 0, waiting = Math.max(0, total - passing);
  return `<p class="aha-secondary">${pic('dataset')}${nw(`<strong class="data-number">${num(total)}</strong> ${esc(REGISTER_NOUN())}`)} · ${checkedAndWaiting(passing, waiting)}</p>`;
}
const areaOfInsight = (a, level) => (level === 'province' ? `<button type="button" class="link-button" data-action="select-province" data-id="${esc(a.id)}">${esc(provinceName(a.id))}</button>` : areaButton(a));

/**
 * The price Aha: the median asking price per unit of the whole selection, the values the middle half lies between, how many
 * listings and places stand behind it; the lowest and the highest area when two or more hold COMPARE_MIN_N prices; what the
 * median leaves out; both numbers of the register. Every value is computed from the selection.
 */
function priceAha(insight, province, ctx) {
  const s = insight.stats, eyebrow = `${T('ข้อค้นพบ', 'Finding')} · ${T(DATASET.priceTh, cap(DATASET.priceEn))}${province ? ` · ${provinceName(province)}` : ''}`;
  const left = s.amountOnly ? `<p class="aha-secondary">${pic('price')}${esc(wholeOnly(s.amountOnly))}</p>` : '';
  if (!s.n) {
    return `${ahaOpen('', eyebrow)}<h2><span class="aha-headline">${esc(cap(noUnitPrice()))}</span></h2>${left}${registerLine(insight.total, ctx)}
      <div class="aha-actions"><button type="button" data-action="set-metric" data-value="count" class="btn">${esc(T('ดูจำนวนประกาศ', 'Show the number of listings'))}</button>${tableButton()}</div></section>`;
  }
  const places = insight.level === 'province' ? T(`ใน ${provincesText(insight.pricedProvinces)}`, `in ${provincesText(insight.pricedProvinces)}`)
    : insight.pricedDistricts ? T(`ใน ${districts(insight.pricedDistricts, province ? districtWord(province) : '')}`, `in ${districts(insight.pricedDistricts)}`) : '';
  const spread = s.n >= 4 ? `${esc(T('ครึ่งหนึ่งอยู่ระหว่าง', 'Half lie between'))} ${nw(`<strong class="data-number">${num(Math.round(s.q1))}–${num(Math.round(s.q3))}</strong>`)} · `
    : s.n > 1 ? `${esc(T('ต่ำสุด–สูงสุด', 'Lowest–highest'))} ${nw(`<strong class="data-number">${rangeText(s)}</strong>`)} · ` : '';
  const x = insight.extremes, one = a => `${areaOfInsight(a, insight.level)} ${nw(`<strong class="data-number">${num(Math.round(a.priceMedian))}</strong> <small>${esc(fromListings(a.priceN))}</small>`)}`;
  const where = insight.level === 'province' ? T('จังหวัด', 'provinces') : T(province ? districtWord(province) : 'เขต/อำเภอ', 'districts'), tie = t => (t ? esc(T(' (ร่วม)', ' (tied)')) : '');
  const ends = x ? `<p class="aha-secondary">${pic('rank')}${esc(T(`เทียบ ${num(x.of)} ${where}ที่มีราคา ${num(COMPARE_MIN_N)} ประกาศขึ้นไป`, `Of the ${num(x.of)} ${where} with ${num(COMPARE_MIN_N)} or more priced listings`))} · ${esc(T('ค่ากลางต่ำสุด', 'lowest median'))}: ${one(x.low)}${tie(x.lowTied)} · ${esc(T('สูงสุด', 'highest'))}: ${one(x.high)}${tie(x.highTied)}</p>` : '';
  return `${ahaOpen('', eyebrow)}
      <h2><span class="aha-number data-number">${esc(medianText(s))}</span><span class="aha-headline">${esc(PER_UNIT())} · ${esc(T('ค่ากลาง', 'median'))}</span></h2>
      <p class="aha-copy">${spread}${nw(esc(`${fromListings(s.n)}${places ? T('', ' ') : ''}${places}`))}</p>
      ${ends}${left}${registerLine(insight.total, ctx)}
      <div class="aha-actions">${chartsButton('btn primary')}${tableButton()}</div></section>`;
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
  const register = T('ภาพรวม', 'Overview');
  let aha;
  if (!summary.count && focusMode !== 'explicit') {
    aha = `${ahaOpen('', finding)}<h2>${esc(T('ไม่พบประกาศตามตัวกรองนี้', 'No listing matches these filters'))}</h2>
      <div class="aha-actions"><button type="button" data-action="clear-filter" data-id="all" class="btn">${esc(T('ล้างตัวกรอง', 'Clear filters'))}</button></div></section>`;
  } else if (focusMode === 'explicit') {
    const figure = price && summary.priceN ? `${nw(`${esc(T('ค่ากลาง', 'Median'))} <strong class="data-number">${medianText(summary.price)}</strong> ${esc(PER_UNIT())}`)} · ${nw(esc(fromListings(summary.priceN)))} · ` : '';
    aha = `${ahaOpen(' is-focused', T(`โฟกัส ${num(count)} ${w}`, `Focus: ${districts(count)}`))}
      <h2>${insight.areas.map(placeHTML).join(' · ')}</h2>
      <p class="aha-copy">${figure}${nw(`<strong class="data-number">${num(insight.count)}</strong> ${esc(T('ประกาศ', plural(insight.count, 'listing', 'listings')))}`)}</p>
      <div class="aha-actions"><button type="button" data-action="clear-focus" class="btn">${esc(T('ดูทุกพื้นที่', 'All areas'))}</button>${chartsButton()}</div></section>`;
  } else if (price) {
    aha = priceAha(insight, province, ctx);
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
    aha = `${ahaOpen('', finding)}<h2><span class="aha-number data-number">${num(summary.count)}</span><span class="aha-headline">${esc(T(`${noun} · รู้แค่จังหวัด`, `${noun} · only the province is known`))}</span></h2>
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
      ctx.cohort ? '' : T(`ตรวจแล้ว ${num(summary.listed)}`, `${num(summary.listed)} checked`))}
    ${price && ctx.hasPrices ? metricTile(summary.price.n, T('มีราคาต่อคูหา', 'with a price per unit'), 'price', summary.price.amountOnly ? wholeOnly(summary.price.amountOnly) : '',
    summary.price.amountOnly ? T(`อีก ${num(summary.price.amountOnly)} ไม่ทราบจำนวนคูหา`, `${num(summary.price.amountOnly)} more: units not known`) : '') : priceTile(summary.price, ctx)}
    ${metricTile(summary.areas, T(narrowed ? w : 'เขต/อำเภอ', plural(summary.areas, 'district', 'districts')), 'area')}
    ${metricTile(summary.provinces, T('จังหวัด', plural(summary.provinces, 'province', 'provinces')), 'province')}
  </section>`;
  const scopeText = province ? provinceName(province) : T('ประเทศไทย', 'Thailand');
  const provinceValue = p => (price ? (p.value == null ? '—' : num(Math.round(p.value))) : num(p.value));
  const provinceSub = p => (!price ? unit.one : p.value == null ? `${noUnitPrice()} · ${listings(p.count)}` : [p.priceN > 1 ? rangeText({n: p.priceN, min: p.priceMin, max: p.priceMax}) : '', fromListings(p.priceN)].filter(Boolean).join(' · '));
  const provinceRows = p => `<li><button type="button" class="province-row" data-action="select-province" data-id="${esc(p.code)}" aria-label="${esc(provinceName(p.code))} · ${esc(p.value == null ? '' : `${provinceValue(p)} ${unit.one} · `)}${esc(provinceSub(p))}"><i class="province-swatch${p.fill ? '' : ' legend-nodata'}"${p.fill ? ` style="background:${esc(p.fill)}"` : ''} aria-hidden="true"></i><span class="province-name">${esc(provinceName(p.code))}${price ? `<small>${esc(provinceSub(p))}</small>` : ''}</span><span class="province-count data-number">${esc(provinceValue(p))}${price ? '' : `<small>${esc(unit.one)}</small>`}</span></button></li>`;
  const shown = provinces.slice(0, 8), more = provinces.slice(8);
  const unknown = unknownProvince ? `<p class="hint">${esc(T(`ไม่ระบุจังหวัด ${listings(unknownProvince)}`, `Province not stated: ${listings(unknownProvince)}`))}</p>` : '';
  const provinceList = provinces.length > 1 ? `<section class="panel-section" aria-labelledby="province-title">
    <div class="section-heading">${heading('province', price ? T(`${DATASET.unitPriceTh} รายจังหวัด`, `${cap(DATASET.unitPriceEn)}, by province`) : T(`จังหวัดที่มี${DATASET.nounTh}`, `Provinces with ${DATASET.nounEnPlural}`), 'province-title')}<span class="hint">${esc(price ? T(`ค่ากลาง ${PER_UNIT()}`, `median, ${PER_UNIT()}`) : provincesText(provinces.length))}</span></div>
    <ul class="province-list">${shown.map(provinceRows).join('')}</ul>
    ${more.length ? `<details class="more-provinces"><summary>${esc(T(`อีก ${provincesText(more.length)}`, `${provincesText(more.length)} more`))}</summary><ul class="province-list">${more.map(provinceRows).join('')}</ul></details>` : ''}
    ${unknown}</section>` : '';
  const rw = province ? districtWord(province) : T('เขต/อำเภอ', 'district');
  const measuredCount = overview.ranking.filter(a => (price ? a.value != null : a.value > 0)).length;
  const ranking = areaRanking(overview.ranking, classOf, unit, {
    title: price ? T(`${DATASET.unitPriceTh} ราย${rw}`, `${cap(DATASET.unitPriceEn)}, by district`) : T(`${rw}ที่มี${DATASET.nounTh}`, `Districts with ${DATASET.nounEnPlural}`),
    note: price ? T(`ค่ากลาง ${PER_UNIT()}`, `median, ${PER_UNIT()}`) : districts(measuredCount, province ? rw : ''), showProvince: !province});
  const unpriced = price ? overview.ranking.filter(a => a.value == null && a.count > 0) : [];
  const unpricedLine = unpriced.length ? `<p class="hint unpriced-areas">${esc(cap(noUnitPrice()))}: ${unpriced.map(a => `${areaButton(a)} ${nw(esc(listings(a.count)))}`).join(' · ')}</p>` : '';
  const mix = overview.count ? `<section class="panel-section"><div class="section-heading">${heading('date', T('วันที่ของหลักฐาน', 'Date of the evidence'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${groupBars(overview.mix.byGroup)}</section>` : '';
  const sb = overview.count ? sizeBars(overview.sizes) : '';
  const sizes = sb ? `<section class="panel-section"><div class="section-heading">${heading('relief', T('จำนวนชั้น', 'Floors'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${sb}</section>` : '';
  const sources = overview.count ? sourcesSection(overview.sources, ctx) : '';
  const status = statusSection(ctx.checkMix, ctx);
  // A province against the country: its prices, the country's, and what the difference means.
  const compared = province && ctx.compare ? compareBlock(ctx.compare, {province, fillOf: ctx.fillOf}) : '';
  return `${aha}${compared}${metrics}${provinceList}${ranking}${unpricedLine}${mix}${status}${sizes}${sources}${rightsSection(ctx)}${trendSection(ctx)}${actionBar({kind: 'overview', province: province ? provinceName(province) : ''})}${provenance(ctx, esc(scopeText), {trend: trendOf(ctx)})}`;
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

/* ---------- District (เขต/อำเภอ) ---------- */

/** Under the tiles of a district: its prices against its province and the country, then what its median leaves out. */
function priceFacts(p, prov, ctx) {
  const s = p.price, out = [];
  if (ctx.compare) out.push(compareBlock(ctx.compare, {area: p.area, province: p.area.province, fillOf: ctx.fillOf}));
  if (s.amountOnly) out.push(`<p class="fact-line">${pic('price', 'fact-icon')}<span>${esc(wholeOnly(s.amountOnly))}</span></p>`);
  return out.join('');
}

export function renderArea(p, classOf, ctx = {}) {
  if (!p) return '';
  const unit = ctx.unit, a = p.area, price = unit.id === 'price';
  const place = placeName(a), placeHtml = placeHTML(a), prov = provinceName(a.province);
  const tie = t => (t ? T(' (ร่วม)', ' (tied)') : '');
  const rank = p.rank ? `<p class="rank-line">${pic('rank')}${esc(T(`${price ? `${DATASET.priceShortTh}สูงอันดับ` : 'อันดับ'} ${num(p.rank)}${tie(p.rankTied)} จาก ${num(p.rankOf)} เขต/อำเภอที่มี${price ? 'ราคาต่อคูหา' : 'ประกาศ'}`,
    `${price ? `${DATASET.priceShortEn} rank` : 'Rank'} ${num(p.rank)}${tie(p.rankTied)} of ${districts(p.rankOf)} with ${price ? 'a price per unit' : 'listings'}`))}${p.rankProvince && p.rankProvinceOf > 1 ? esc(T(` · ${num(p.rankProvince)}${tie(p.rankProvinceTied)} จาก ${num(p.rankProvinceOf)} ใน${prov}`, ` · ${num(p.rankProvince)}${tie(p.rankProvinceTied)} of ${num(p.rankProvinceOf)} in ${prov}`)) : ''}</p>` : '';
  const listLimit = 30;
  const share = p.count && p.provinceCount ? `${num(p.count)}/${num(p.provinceCount)}` : '—';
  const shareDetail = p.count && p.provinceCount ? T(`${num(p.count)} จาก ${listings(p.provinceCount)}ของ${prov}`, `${num(p.count)} of ${listings(p.provinceCount)} in ${prov}`) : '';
  const other = EN() ? (a.nameEn ? `<p class="subtle" lang="th" translate="no">${esc(areaLabelTh(a))}</p>` : '') : a.nameEn ? `<p class="subtle">${esc(a.nameEn)}</p>` : '';
  const head = `<section class="detail-head">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <p class="eyebrow">${esc(districtWord(a.province))} · <button type="button" class="link-button" data-action="select-province" data-id="${esc(a.province)}">${esc(prov)}</button></p>
      <h2>${placeHtml}</h2>${other}
      ${rank}
      <div class="metrics compact">${priceTile(p.price, ctx, place)}${metricTile(p.count, T('ประกาศ', plural(p.count, 'listing', 'listings')), 'building', ctx.countNote || '',
        ctx.cohort ? '' : T(`ตรวจแล้ว ${num(p.check.listed)}`, `${num(p.check.listed)} checked`))}${metricTile(share, T(`ของ${prov}`, `of ${prov}`), 'province', shareDetail)}${ctx.hasPoints ? metricTile(p.points, T('มีจุด', plural(p.points, 'point', 'points')), 'maps',
        T(`${num(p.points)} จาก ${listings(p.count)}มีจุดบนแผนที่ · หมุดของประกาศ ${num(p.pins)} · ${UNVERIFIED()} ${num(p.points - p.pins)}`, `${num(p.points)} of ${listings(p.count)} ${plural(p.points, 'has', 'have')} a point on the map · ${num(p.pins)} ${plural(p.pins, 'is a', 'are')} listing ${plural(p.pins, 'pin', 'pins')} · ${num(p.points - p.pins)} ${UNVERIFIED()}`),
        p.points - p.pins ? T(`${num(p.points - p.pins)} ยังไม่ยืนยัน`, `${num(p.points - p.pins)} not verified`) : '') : ''}</div>
      ${priceFacts(p, prov, ctx)}
      ${selectionNote(p, placeHtml, ctx)}
      ${actionBar({kind: 'area', area: {place, province: prov}})}
      <div class="detail-actions">${p.count ? `${tableButton()}${chartsButton()}` : ''}${link(productionLink({province: a.province, area: a.id}), T('ดูใน CityMETER', 'View in CityMETER'), 'btn quiet source-link')}</div>
    </section>
`;
  const boundary = `${placeHtml} ${esc(prov)}`;
  if (!p.count) return `${head}${trendSection(ctx)}${provenance(ctx, boundary, {trend: trendOf(ctx)})}`;
  const sb = sizeBars(p.sizes);
  return `${head}    <section class="panel-section"><div class="section-heading">${heading('building', T('ประกาศ', 'Listings'))}<span class="hint">${esc(T('ราคาต่อคูหาสูงก่อน', 'highest price per unit first'))}</span></div>${listingList(p.rows.slice(0, listLimit), {reasons: ctx.reasons, fill: ctx.fill})}
      ${p.rows.length > listLimit ? moreButton(p.count) : ''}</section>
    <section class="panel-section"><div class="section-heading">${heading('date', T('วันที่ของหลักฐาน', 'Date of the evidence'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${groupBars(p.byGroup)}</section>
    ${sb ? `<section class="panel-section"><div class="section-heading">${heading('relief', T('จำนวนชั้น', 'Floors'))}<span class="hint">${esc(T('ประกาศ', 'listings'))}</span></div>${sb}</section>` : ''}
    ${statusSection(p.check, ctx)}
    ${sourcesSection(p.sources, ctx)}
    ${trendSection(ctx)}
    ${provenance(ctx, boundary, {trend: trendOf(ctx)})}`;
}

/* ---------- Building (display-time reading: js/listing-building.js) ---------- */

/** Where the map took a building from, for a title or the provenance line. */
export const buildingSource = kind => (kind === 'cm' ? 'CityMETER Building V4' : 'OpenStreetMap');
export function renderBuilding(b, ctx = {}) {
  if (!b) return '';
  const area = b.area ? placeHTML(b.area) : '';
  // “สูงราว”: a height is an OpenStreetMap tag (or the tile schema's default), or the CityMETER model's estimate; the title says which.
  const height = b.height != null ? `<span title="${esc(T(`ความสูงจาก ${buildingSource(b.heightFrom)}`, `Height from ${buildingSource(b.heightFrom)}`))}">${esc(T(`สูงราว ${num(Math.round(b.height))} ม.`, `about ${num(Math.round(b.height))} m tall`))}</span>` : '';
  return `<section class="detail-head building">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <p class="eyebrow">${pic('building')} ${b.area ? `<button type="button" class="link-button" data-action="select-area" data-id="${esc(b.area.id)}">${area}</button>` : esc(T('แนวอาคาร', 'Building row'))}${height ? ` · ${height}` : ''}</p>
      <h2>${esc(T('ประกาศที่ผูกกับแนวอาคารนี้', 'Listings tied to this building row'))}</h2>
      <p class="subtle">${esc(T(`หนึ่งแนวอาคารมีได้หลายคูหา · ${HOUSE_NOT_CONFIRMED()}`, `One building row can hold many units · ${HOUSE_NOT_CONFIRMED()}`))}</p>
      <div class="metrics compact">${priceTile(b.price, ctx)}${metricTile(b.count, T('ประกาศ', plural(b.count, 'listing', 'listings')), 'building')}</div>
    </section>
    <section class="panel-section"><div class="section-heading">${heading('building', T('ประกาศ', 'Listings'))}<span class="hint">${num(b.count)}</span></div>${listingList(b.rows.slice(0, 40), {showArea: b.areaCount > 1, index: ctx.index, reasons: ctx.reasons, fill: ctx.fill})}
      ${b.count > 40 ? moreButton(b.count) : ''}</section>
    ${provenance(ctx, `${esc(T(`ขอบอาคารจาก ${buildingSource(b.kind)}`, `building outline from ${buildingSource(b.kind)}`))}${area ? ` · ${area}` : ''}`)}`;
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
  const checkedChip = r.checked ? chip('date', esc(T(`ทีมวิจัยตรวจ ${dateText(r.checked)}`, `checked by the team ${dateText(r.checked)}`)), T('วันที่ทีมวิจัยเห็นประกาศนี้', 'The day the research team saw this listing')) : '';
  const priceTitle = T(`${DATASET.priceTh}ตามประกาศ · ไม่ใช่ราคาตามสัญญา ราคาซื้อขายจริง หรือราคาประเมิน`, `The ${DATASET.priceEn} the listing stated · not a contract, a transaction or a valuation`);
  // What the listing asks leads its record: per unit with how it was made, or the whole amount said as such, then its date.
  const when = evidenceText(r), perUnit = unitPriceOf(r);
  const priceBlock = facts ? `<div class="listing-price" title="${esc(priceTitle)}"><p class="eyebrow">${esc(T(DATASET.priceTh, cap(DATASET.priceEn)))}</p>${perUnit != null
    ? `<p class="listing-amount"><i class="price-swatch" style="background:${esc(ctx.fill?.(r) || 'var(--data-no-data)')}" aria-hidden="true"></i><span class="data-number">${num(perUnit)}</span> ${esc(PER_UNIT())}</p><p class="listing-made">${esc(madeText(r))}</p>`
    : r.ask ? `<p class="listing-amount is-whole">${esc(T('ทั้งประกาศ', 'Whole listing'))} <span class="data-number">${num(r.ask)}</span> ${esc(T(DATASET.priceUnitTh, DATASET.priceUnitEn))}</p><p class="listing-made">${esc(T('ไม่ทราบจำนวนคูหา จึงไม่คิดราคาต่อคูหา', 'number of units not known, so no price per unit'))}</p>`
      : `<p class="listing-amount is-none">${esc(T('ไม่ระบุราคา', 'No price stated'))}</p>`}${when ? `<p class="listing-when" data-date-basis="${esc(r.dateBasis)}">${pic('date')}${esc(cap(when))}</p>` : ''}</div>` : '';
  const otherChip = r.askOther ? chip('price', `${esc(T(DATASET.otherPriceTh, cap(DATASET.otherPriceEn)))} ${nw(`${num(Math.round(r.askOther))} ${esc(T(DATASET.otherUnitTh, DATASET.otherUnitEn))}`)}`, T('ราคาอีกแบบที่ประกาศเดียวกันขอ ทั้งประกาศ', 'The other amount the same listing asks, for the whole listing')) : '';
  const size = SIZE_BANDS.find(b => b.id === r.size);
  const floorsChip = r.floors ? chip('relief', nw(esc(floorsText(r.floors))), size ? T(`ช่วง ${size.th}`, `band: ${size.en}`) : '') : '';
  const unitsChip = r.units ? chip('building', nw(esc(unitsText(r.units)))) : '';
  const frontChip = r.frontage || r.depth ? chip('distance', nw(esc([r.frontage ? T(`หน้ากว้าง ${dec(r.frontage)} ม.`, `frontage ${dec(r.frontage)} m`) : '', r.depth ? T(`ลึก ${dec(r.depth)} ม.`, `depth ${dec(r.depth)} m`) : ''].filter(Boolean).join(' · ')))) : '';
  const spaceChip = r.space ? chip('area', nw(esc(T(`พื้นที่ใช้สอย ${sqm(r.space)}`, `floor space ${sqm(r.space)}`)))) : '';
  const groundChip = r.ground ? chip('area', nw(esc(T(`ชั้นล่าง ${sqm(r.ground)}`, `ground floor ${sqm(r.ground)}`)))) : '';
  const landChip = r.land ? chip('area', nw(esc(T(`ที่ดิน ${dec(r.land)} ตร.ว.`, `land ${dec(r.land)} sq. wa`))), T('1 ตารางวา = 4 ตารางเมตร', '1 square wa = 4 m²')) : '';
  const roadChip = r.road ? chip('', `${esc(T('ติด ', 'on '))}${thai(roadLabel(r.road))}${r.corner === 'yes' ? esc(T(' · ห้องมุม', ' · corner unit')) : ''}`) : '';
  const bd = d.building;
  const buildingChip = bd?.others ? `<button type="button" class="fact-chip" data-action="select-building" data-id="${esc(bd.key)}" title="${esc(T(`อีก ${listings(bd.others)}ผูกกับแนวอาคารเดียวกันบนแผนที่`, `${listings(bd.others)} more tied to the same building row on the map`))}">${pic('building')}${esc(T(`อีก ${listings(bd.others)}ในแนวอาคารนี้`, `${listings(bd.others)} more in this building row`))}</button>` : '';
  // The building of the map this listing is tied to, and by what evidence; or that none was found; nothing while it is read.
  const link_ = bd?.link || null, camera = link_?.rule === 'camera' ? T(` · ห่างกล้อง ${num(Math.max(1, Math.round(link_.distanceM)))} ม.`, ` · ${num(Math.max(1, Math.round(link_.distanceM)))} m from the camera`) : '';
  const buildingLine = r.signNotFound ? `<p class="fact-line" data-building="sign-not-found">${pic('building', 'fact-icon')}<span>${esc(T('ทีมวิจัยหาป้ายนี้ในภาพถนนซ้ำแล้วไม่พบ จึงไม่ผูกกับอาคารใด', 'The research team looked for this sign again in street imagery and did not find it: tied to no building'))}</span></p>`
    : link_ ? `<p class="fact-line" data-building="${esc(link_.rule)}">${pic('building', 'fact-icon')}<span><strong>${esc(T('แนวอาคาร', 'Building row'))}</strong>: ${esc(buildingText(link_, r))}${esc(camera)} · ${esc(HOUSE_NOT_CONFIRMED())}</span></p>`
      : bd?.none ? `<p class="fact-line" data-building="none">${pic('building', 'fact-icon')}<span>${esc(cap(NO_BUILDING()))}</span></p>`
        : isApproximate(r) && hasPoint(r) ? `<p class="fact-line" data-building="approximate">${pic('building', 'fact-icon')}<span>${esc(cap(ONLY_NEARBY()))}</span></p>` : '';
  // The source stands right under the price: its name, what the reader finds there, and the way to the listing's own page.
  const from = (ctx.sources || []).find(s => s.kind === 'portal' && s.name === r.site), go = r.url || from?.url || '';
  const credit = r.siteKind === 'portal' && r.site ? `<div class="listing-credit" data-site="${esc(r.site)}"><p class="eyebrow">${esc(T('ประกาศจาก', 'Listed on'))}</p><p class="credit-name">${thai(r.site)}</p><p class="hint">${esc(r.url ? T('รูป รายละเอียด และผู้ติดต่ออยู่ที่หน้าประกาศ', 'Photographs, details and the contact are on the listing page') : T('เปิดหน้าประกาศโดยตรงไม่ได้ ค้นต่อที่เว็บต้นทาง', 'No direct way to the listing page: search for it on the source site'))}</p>${link(go, T(`ดูประกาศที่ ${r.site}`, `See it on ${r.site}`), 'btn primary source-go')}</div>`
    : r.siteKind === 'street' ? `<p class="fact-line" data-site="street">${pic('maps', 'fact-icon')}<span>${esc(cap(siteText(r)))}</span></p>` : '';
  const lead = facts ? '' : `<p class="fact-line">${pic('dataset', 'fact-icon')}${esc(T('ยังไม่ได้ขออนุญาตเว็บนี้ จึงแสดงแค่ที่นับ วันที่ตรวจ และลิงก์ต้นทาง', 'This site has not been asked for permission: only the place in the count, the check date and the source link are shown'))}</p>`;
  // How far it was checked: checked (it passes the sheet's count rule), or it waits (with the reason), or it repeats another row.
  const status = checkStatus(r, ctx.reasons || []);
  const statusChip = `<span class="fact-chip${status.passes ? '' : ' is-quiet'}" data-status="${esc(status.id)}" title="${esc(status.passes ? ctx.countRule || '' : T('ประกาศนี้ยังตรวจไม่ครบ', 'This listing has not been fully checked'))}">${pic('date')}${esc(status.label)}</span>`;
  const unverified = isUnverifiedPoint(r) && !link_;
  const estimated = unverified && isApproximate(r);      // the words of the point itself: a place to look from, never the building
  const pointChip = unverified ? `<span class="fact-chip is-quiet" data-point="${estimated ? 'approximate' : 'unverified'}" title="${esc(pointText(r.pointFrom))}">${pic('maps')}${esc(estimated ? APPROXIMATE() : UNVERIFIED())}</span>` : '';
  const places = isApproximate(r) ? 3 : 5;      // an approximate position is not written finer than it is
  const coords = hasPoint(r) ? `${r.latitude.toFixed(places)}, ${r.longitude.toFixed(places)}` : '';
  const point = coords ? `<span class="data-number">${esc(coords)}</span><br><span class="hint">${isUnverifiedPoint(r) ? `${esc(isApproximate(r) ? APPROXIMATE() : UNVERIFIED())} · ` : ''}${esc(pointText(r.pointFrom))}</span>`
    : `<span>${esc(T('ไม่มีจุดบนแผนที่', 'No point on the map'))}</span><br><span class="hint">${esc(facts ? T('ยังไม่มีพิกัดของประกาศนี้', 'no coordinate for this listing yet') : T('จุดเป็นข้อมูลจากประกาศ จึงยังไม่เผยแพร่', 'a point is a fact from the listing, not published yet'))}</span>`;
  const same = d.sameArea.count && d.area ? `<p class="fact-line">${pic('area', 'fact-icon')}${esc(T('ในพื้นที่เดียวกัน', 'In the same district:'))} <button type="button" class="link-button" data-action="select-area" data-id="${esc(d.area.id)}">${esc(T(`อีก ${listings(d.sameArea.count)}`, `${num(d.sameArea.count)} more ${plural(d.sameArea.count, 'listing', 'listings')}`))}</button></p>` : '';
  // A duplicate names the row it repeats; a row that has duplicates lists them (visible, never counted twice).
  const repeats = d.parent ? `<p class="fact-line" data-duplicate="of">${pic('building', 'fact-icon')}${esc(T('ประกาศซ้ำของอาคารเดียวกับ', 'A second listing of the same building as'))} <button type="button" class="link-button" data-action="select-listing" data-id="${esc(d.parent.id)}">${nameHTML(d.parent)}</button> · ${esc(T('ไม่นับซ้ำ', 'not counted twice'))}</p>` : '';
  const repeated = d.duplicates?.length ? `<section class="panel-section" data-duplicate="list"><div class="section-heading">${heading('building', T('ประกาศซ้ำของอาคารเดียวกัน', 'Second listings of the same building'))}<span class="hint">${esc(T('ไม่นับซ้ำ', 'not counted twice'))}</span></div>${listingList(d.duplicates, {reasons: ctx.reasons, fill: ctx.fill})}</section>`
    : r.dup && !d.parent ? `<p class="fact-line">${pic('building', 'fact-icon')}${esc(T('อาคารนี้มีประกาศอื่นด้วย นับครั้งเดียว', 'This building has another listing too: counted once'))}</p>` : '';
  return `<section class="detail-head store">
      <button type="button" class="btn quiet back" data-action="back">${esc(T('กลับ', 'Back'))}</button>
      <div class="identity"><span class="identity-cue">${cueMarkup(r.series, {fill: ctx.fill?.(r) || ''})}</span><div>
        <p class="eyebrow eyebrow-cue">${esc(d.group?.label || '')}</p>
        <h2>${nameHTML(r)}</h2></div></div>
      ${priceBlock}${credit}${facts && ctx.compare && perUnit != null ? compareBlock(ctx.compare, {area: d.area, province: r.province, fillOf: ctx.fillOf}) : ''}
      <div class="fact-chips">${statusChip}${otherChip}${floorsChip}${unitsChip}${frontChip}${groundChip}${spaceChip}${landChip}${roadChip}${areaChip}${checkedChip}${pointChip}${buildingChip}</div>
      ${buildingLine}${lead}${repeats}${same}
      <details class="source-details"><summary>${esc(T('ที่มาและพิกัด', 'Source and position'))}</summary>
        <dl class="facts">
          <dt>${esc(T('แหล่ง', 'Source'))}</dt><dd>${esc(siteText(r))}${r.url ? ` · ${link(r.url, T('หน้าประกาศ', 'listing page'))}` : ''}</dd>
          <dt>${esc(T('วันที่ตรวจ', 'Checked'))}</dt><dd>${esc(r.checked ? dateText(r.checked) : T('ไม่ได้บันทึกไว้', 'not recorded'))}</dd>
          <dt>${esc(T('วันที่ของหลักฐาน', 'Date of the evidence'))}</dt><dd>${esc(when ? cap(when) : T('ไม่มี', 'none'))} · ${esc(d.group?.label || '')}</dd>
          <dt>${esc(T('หน้าประกาศเมื่อตรวจ', 'The page when checked'))}</dt><dd>${esc(sheetStatusText(r.status))}</dd>
          <dt>${esc(T('ตรวจแล้วแค่ไหน', 'How far checked'))}</dt><dd>${esc(status.label)}</dd>
          <dt>${esc(T('การใช้ข้อมูลของเว็บนี้', 'Use of this site’s data'))}</dt><dd>${esc(rightText(r, ctx.meta?.rights, from?.read))}</dd>
          ${r.listed ? `<dt>${esc(T('วันลงประกาศ', 'Listed'))}</dt><dd>${esc(dateText(r.listed))}</dd>` : ''}
          ${r.updated ? `<dt>${esc(T('ปรับปรุงล่าสุด', 'Updated'))}</dt><dd>${esc(dateText(r.updated))}</dd>` : ''}
          ${r.ask ? `<dt>${esc(T(DATASET.priceTh, cap(DATASET.priceEn)))}</dt><dd>${esc(perUnit != null ? `${unitPriceText(perUnit)} · ${madeText(r)}` : amountText(r))} · ${esc(T('ตามที่ประกาศขอ', 'as the listing asks'))}</dd>` : ''}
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
