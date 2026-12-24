/**
 * Shophouse for Sale · page language (citymeter-shell, js/shell/i18n.js). js/app.js imports this module first, so an English
 * page is translated before anything renders. Two sources of English:
 *   - the words that stand in index.html are in js/lang-en.js, keyed by the Thai the page shows;
 *   - what the code writes at run time is written in the page's language where it is written (js/words.js `T`).
 * Names come from the data's own English and are never translated here: provinces and districts from the area index
 * (OpenGISData-Thailand names, DOPA-credited, data/area-index.json metadata.englishNames), listing statuses from
 * groups[].en. A name without English stays Thai (keepThai): a road as the research sheet writes it, a district the
 * index has no English for.
 */
import {LANG, registerDictionary, registerNames, keepThai, startTranslation} from './shell/i18n.js';
import {roadLabel} from './model.js';
import PAGE_EN from './lang-en.js';

if (LANG === 'en') {
  registerDictionary(PAGE_EN);
  startTranslation();
  // The English is a draft until reviewed: the help dialog says so.
  const note = () => {
    const intro = document.querySelector('.usage-dialog .help-intro');
    if (!intro || document.getElementById('draft-english-note')) return;
    const p = document.createElement('p');
    p.id = 'draft-english-note';
    p.className = 'help-intro';
    p.textContent = 'English is a draft translation from the Thai. Names with no English in the data stay in Thai, and the product statement is in Thai.';
    intro.after(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note, {once: true}); else note();
}

/** Register the English the data carries. index = js/areas.js buildAreaIndex, raw = data/listings.json. */
export function registerDataNames({index, raw}) {
  if (LANG !== 'en') return;
  const labels = {};
  for (const g of raw?.groups || []) {
    if (g.th && g.en) labels[g.th] = g.en;
    if (g.short && g.shortEn) labels[g.short] = g.shortEn;
  }
  registerDictionary({exact: labels});
  const pairs = [], thaiOnly = [];
  for (const p of index?.provinces || []) if (p.nameEn) pairs.push([p.name, p.nameEn], [`จังหวัด${p.name}`, p.nameEn]);
  const bangkok = (index?.provinces || []).find(p => p.id === 'BKK')?.nameEn;
  if (bangkok) pairs.push(['กรุงเทพฯ', bangkok], ['กรุงเทพ', bangkok]);
  for (const a of index?.areas || []) {
    const word = a.province === 'BKK' ? 'เขต' : 'อำเภอ';
    if (a.nameEn) pairs.push([a.name, a.nameEn], [`${word}${a.name}`, a.nameEn]);
    else thaiOnly.push(a.name, `${word}${a.name}`);
  }
  registerNames(pairs);
  // Names with no English in the data stay Thai: the roads of the rows as the page writes them, and such districts.
  const roads = new Set();
  for (const r of raw?.rows || []) if (r.road) roads.add(roadLabel(r.road));
  keepThai([...roads, ...thaiOnly]);
}
