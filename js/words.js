/**
 * Shophouse for Sale · words in the page's language.
 *
 * Thai is the source text. What the code writes at run time is written in the page's language here — `T(thai, english)`
 * — so a number, a place or a date inside a sentence never depends on a pattern of the page dictionary; the words that
 * stand in index.html are translated by the shell from js/lang-en.js. Place names come from the data's own English
 * (the area index) and a name without one stays Thai.
 */
import {LANG} from './shell/i18n.js';

let lang = LANG;
/** The page's language ('th' | 'en'). */
export const language = () => lang;
/** For the tests only: read the views in the other language. */
export const setLanguage = value => { lang = value === 'en' ? 'en' : 'th'; };
export const EN = () => lang === 'en';
/** Thai on a Thai page, English on an English page. */
export const T = (th, en) => (lang === 'en' ? en : th);
/** 1 → singular, otherwise plural (English only; numbers arrive as numbers). */
export const plural = (n, one, many) => (Number(n) === 1 ? one : many);

const NUMBER_TH = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});
const NUMBER_EN = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
const DECIMAL_TH = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 2});
const DECIMAL_EN = new Intl.NumberFormat('en-US', {maximumFractionDigits: 2});
/** A whole number with separators. */
export const num = n => (lang === 'en' ? NUMBER_EN : NUMBER_TH).format(n);
/** A measure that may carry decimals (floors 3.5, land 22.4). */
export const dec = n => (lang === 'en' ? DECIMAL_EN : DECIMAL_TH).format(n);

/**
 * An amount of baht in the short form of map tags, chart axes and legends: 5,500 · 12,000 · 3.6 ล. (3.6M). The exact amount
 * stands beside it in the title and in every list.
 */
export function shortBaht(v) {
  if (!Number.isFinite(v)) return '';
  if (v < 999500) return num(Math.round(v));
  const millions = dec(Math.round(v / 1e5) / 10);
  return lang === 'en' ? `${millions}M` : `${millions} ล.`;
}

const MONTHS_TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "18 ธ.ค. 2569" / "18 Dec 2026" from YYYY-MM-DD; "เม.ย. 2569" / "Apr 2026" from YYYY-MM; '' for anything else. */
export function dateText(iso) {
  const s = String(iso || '');
  const full = /^(\d{4})-(\d{2})-(\d{2})/.exec(s), ym = /^(\d{4})-(\d{2})$/.exec(s);
  if (!full && !ym) return '';
  const y = Number((full || ym)[1]), m = Number((full || ym)[2]);
  if (!(m >= 1 && m <= 12)) return '';
  const month = lang === 'en' ? MONTHS_EN[m - 1] : MONTHS_TH[m - 1], year = lang === 'en' ? y : y + 543;
  return full ? `${Number(full[3])} ${month} ${year}` : `${month} ${year}`;
}
/** "18–19 ธ.ค. 2569" for a range of days (one date when both ends are the same). */
export function dateRangeText(a, b) {
  if (!a || !b || a === b) return dateText(a || b);
  if (a.slice(0, 7) === b.slice(0, 7)) return `${Number(a.slice(8, 10))}–${dateText(b)}`;
  return `${dateText(a)} – ${dateText(b)}`;
}
