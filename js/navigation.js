/**
 * This demo's navigation on the shared header code: the titles of its controls and its pictogram subset. The
 * nav-7 glyphs and the help dialog are js/shell/navigation.js, the dataset picker js/shell/header.js
 * (citymeter-shell: edit those in every repository at once, js/shell/manifest.json).
 */
import {installNavigation, NAV_GLYPHS, NAV_ICON_CONTRACT} from './shell/navigation.js';
import {installHeader} from './shell/header.js';
import {DATASET} from './dataset.js';
import {T} from './words.js';

export {NAV_GLYPHS, NAV_ICON_CONTRACT};

/**
 * Metric-tile pictograms (a test exception to LDS nav-7 the family carries since 2026-10-22; the subset is built with
 * scripts/build-pictogram-font.py from the same source font, to be registered in LDS if it proves itself). Same family
 * and axes as nav-7, a separate subset so the approved nav-7 bytes stay unchanged. The subset is the file CityMETER ·
 * Office and CityMETER · Hotel 0.3.6 carry, unchanged (same bytes and SHA-256). Glyph → meaning here:
 * building (apartment) = ประกาศ (listings) and อาคาร · area (map) = เขต/อำเภอ · province (location_city) = จังหวัด ·
 * segment (category) = สถานะประกาศ · price (payments) = ราคาที่ขอ · relief (height) = จำนวนชั้น · maps = หมุด ·
 * rank, date, distance and dataset as in Hotel; chain, rail, meeting, compare, construction, hotel, rooms, venue, sea,
 * elevation, forest and streetview stay in the file but are not used.
 */
export const PICTOGRAM_CONTRACT = Object.freeze({
  family: 'LDS Material Symbols Rounded Pictogram',
  file: 'assets/icons/material-pictogram-300.woff2', bytes: 3540,
  sha256: '0e68b6b0207bf62a5c592dba7dfb5149dceb951e5548c931289192cb1244f52b',
  manifest: 'assets/icons/material-pictogram-300.json',
  axes: Object.freeze({FILL: 0, wght: 300, GRAD: 0, opsz: 24}),
  glyphs: Object.freeze({area: '\uE55B', province: '\uE7F1', segment: '\uE72C', venue: '\uE54C', ai: '\uE65F', streetview: '\uE56E', maps: '\uE0C8', building: '\uEA40',
    hotel: '\uE53A', rooms: '\uEFDF', rail: '\uE570', meeting: '\uF233', price: '\uEF63', chain: '\uE97A', compare: '\uE915',
    sea: '\uE176', elevation: '\uE564', relief: '\uEA16', forest: '\uEA99',
    rank: '\uF20C', date: '\uE878', distance: '\uE41C', construction: '\uEA3C', dataset: '\uF20E'}),
  status: 'test exception to LDS nav-7 carried by the demo family (2026-10-22; action and building glyphs 2026-10-29; hotel and terrain glyphs 2026-11-01; rank, date, distance, construction and dataset glyphs 2026-11-01 for short copy)',
  fallback: 'Text labels carry the meaning; pictograms stay hidden until the font has loaded.',
});
const TITLES = {
  'fit-map': T('ปรับแผนที่ให้เห็นพื้นที่ที่โฟกัสหรือพื้นที่ที่เลือก', 'Fit the map to the focused or selected area'),
  'country-map': T('ดูทั้งประเทศรายจังหวัด', 'Show the whole country by province'),
  'toggle-3d': T('สลับ 3 มิติ / 2 มิติ', 'Switch between 3D and 2D'),
  'toggle-neighborhoods': T('แสดงหรือซ่อนสีและขอบเขตเขต/อำเภอ', 'Show or hide district colours and outlines'),
  'close-mobile-panel': T('กลับไปแผนที่', 'Back to the map'),
  'sheet-back': T('กลับไปหน้าก่อน', 'Back to the previous view'),
  'mobile-panel': T('เปิดแผงข้อมูลและตัวกรอง', 'Open the data panel and filters'),
  'open-help': T('เปิดวิธีใช้', 'Open the help'),
  'open-help-sheet': T('เปิดวิธีใช้', 'Open the help'),
  'toggle-insights': T('เปิดหรือย่อกราฟเปรียบเทียบพื้นที่', 'Open or fold the area comparison chart'),
  'open-table': T('เปิดตารางประกาศตามตัวกรอง', 'Open the table of listings in the selection'),
  'toggle-table': T('ปิดตารางและกลับไปแผนที่', 'Close the table and return to the map'),
  'search': T('ค้นหาด้วยรหัสประกาศ ถนน เว็บประกาศ เขต/อำเภอ หรือจังหวัด', 'Search by listing id, road, listing site, district or province'),
  'cohort': T('เลือกประกาศที่นับ หรือรายการที่ยังไม่นับ', 'Choose the counted listings or the rows not counted yet'),
  'group': T('กรองตามสถานะประกาศ', 'Filter by listing status'),
  'size': T('กรองตามจำนวนชั้น', 'Filter by floors'),
  'province': T('กรองตามจังหวัด', 'Filter by province'),
  'prev-page': T('ดูหน้าก่อนหน้าของตาราง', 'Previous page of the table'),
  'next-page': T('ดูหน้าถัดไปของตาราง', 'Next page of the table'),
  'tab-areas': T(`เปรียบเทียบ${DATASET.nounTh}หรือ${DATASET.priceTh}ของแต่ละเขต/อำเภอ`, `Compare ${DATASET.nounEnPlural} or ${DATASET.priceEn}s by district`),
  'tab-mix': T('ดูสถานะประกาศในแต่ละเขต/อำเภอ', 'Listing status in each district'),
  'tab-sources': T('ดูว่าพบประกาศจากแหล่งใด', 'Where the listings were seen'),
};

if (typeof document !== 'undefined') {
  installNavigation({titles: TITLES, pictogramProbe: PICTOGRAM_CONTRACT.glyphs.building});
  installHeader();
}
