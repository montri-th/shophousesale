/**
 * Comparison charts rendered as plain HTML — no chart vendor.
 *
 * Three views share the committed selection (scopeRows) and the map's membership:
 *  - areas (URL view key `areas`): on the price measure a strip plot — one row per province (or per district inside one),
 *    one dot per listing at its asking price per unit in the colour the same price has on the map, a tick at the median, the
 *    number of listings beside it; a dot opens its listing, a name opens its area. On the count measure listings per
 *    เขต/อำเภอ, bars in the map's colour (the same 41-sample rank ramp over the same districts)
 *  - mix: district × listing status, a numeric table of listings with equal cells (its own 41-sample count ramp)
 *  - sources: listings by where they were seen — listing sites by name, then the groups that carry no name — in one
 *    neutral bar colour (a source is not a category of the map)
 * Marks emit {type: 'area' | 'province' | 'listing', id}.
 */
import {buildChartModel, stripModel, areaMatrix, sourceRanking} from './chart-model.js';
import {buildMetricRamp, classify, rampLegendHTML} from './scales.js';
import {cueMarkup} from './cues.js';
import {areaLabel, areaLabelTh} from './areas.js';
import {provinceName, evidenceText, fromListings, noUnitPrice} from './model.js';
import {DATASET} from './dataset.js';
import {T, EN, num, plural, shortBaht} from './words.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const place = a => areaLabel(a);
/** A district name without English stays Thai on an English page, marked so. */
const placeHTML = a => (EN() && !a.nameEn ? `<span lang="th" translate="no">${esc(areaLabelTh(a))}</span>` : esc(areaLabel(a)));
const where = (a, national) => (national ? provinceName(a.province) : '');
const listings = n => T(`${num(n)} ประกาศ`, `${num(n)} ${plural(n, 'listing', 'listings')}`);
const districts = n => T(`${num(n)} เขต/อำเภอ`, `${num(n)} ${plural(n, 'district', 'districts')}`);

function empty(element, message) {
  element.innerHTML = `<div class="chart-empty"><p>${esc(message)}</p></div>`;
}

/** The strip plot (price measure). `ramp`: the fixed price ramp of the file. */
function strip(element, rows, index, select, selectedId, ramp) {
  const m = stripModel(rows, index);
  if (!m.rows.length) { empty(element, `${T('ตัวกรองนี้', 'This selection:')} ${noUnitPrice()}`); return; }
  const nameOf = g => (g.level === 'province' ? provinceName(g.id) : place(g)), nameHTML = g => (g.level === 'province' ? esc(provinceName(g.id)) : placeHTML(g));
  const unit = T(DATASET.perUnitTh, DATASET.perUnitEn), grid = m.axis.ticks.map(v => `<i style="left:${m.axis.at(v).toFixed(2)}%"></i>`).join('');
  const lines = m.rows.map(g => {
    const pressed = g.id === selectedId, s = g.stats, range = s.min === s.max ? num(Math.round(s.min)) : `${num(Math.round(s.min))}–${num(Math.round(s.max))}`;
    const dots = g.dots.map((d, i) => {
      const say = `${nameOf(g)} · ${num(d.value)} ${unit} · ${d.row.name}${evidenceText(d.row) ? ` · ${evidenceText(d.row)}` : ''}`;
      return `<button type="button" class="strip-dot" data-listing="${esc(d.row.id)}" tabindex="${i ? -1 : 0}" style="left:${d.x.toFixed(2)}%;--lift:${d.lift};background:${classify(d.value, ramp).fill}" title="${esc(say)}" aria-label="${esc(say)}"></button>`;
    }).join('');
    return `<li class="strip-row${pressed ? ' is-selected' : ''}" style="--lifts:${g.lifts}"><button type="button" class="strip-name" data-${g.level}="${esc(g.id)}" aria-pressed="${pressed}"
      aria-label="${esc(`${nameOf(g)} · ${T('ค่ากลาง', 'median')} ${num(Math.round(s.median))} ${unit} · ${range} · ${fromListings(s.n)}`)}"><span class="strip-area">${nameHTML(g)}</span><small><b class="data-number">${num(Math.round(s.median))}</b> ${esc(fromListings(s.n))}</small></button>
      <span class="strip-track"><span class="strip-grid" aria-hidden="true">${grid}</span>${s.n > 1 ? `<span class="strip-median" aria-hidden="true" style="left:${g.median.toFixed(2)}%"></span>` : ''}${dots}</span></li>`;
  }).join('');
  const axis = m.axis.ticks.map(v => `<span class="data-number" style="left:${m.axis.at(v).toFixed(2)}%">${esc(shortBaht(v))}</span>`).join('');
  const none = m.unpriced.length ? `<p class="hint strip-none">${esc(cap(noUnitPrice()))}: ${m.unpriced.map(g => `<button type="button" class="link-button" data-${g.level}="${esc(g.id)}">${nameHTML(g)}</button> <span class="data-number">${num(g.count)}</span>`).join(' · ')}</p>` : '';
  element.innerHTML = `<p class="chart-caption">${esc(T(`${DATASET.unitPriceTh} (${unit}) · 1 จุด = 1 ประกาศ กดเพื่อเปิด · ขีดตั้ง = ค่ากลาง · ราคาเพิ่มหนึ่งเท่าตัว = ระยะเท่ากันทั้งแกน`,
    `${cap(DATASET.unitPriceEn)} (${unit}) · 1 dot = 1 listing, press to open it · upright tick = median · each doubling of the price takes the same distance`))}</p>
    <div class="strip"><div class="strip-axis" aria-hidden="true"><span></span><span class="strip-ticks">${axis}</span></div><ol class="strip-rows">${lines}</ol></div>${none}`;
  element.querySelectorAll('[data-listing]').forEach(b => b.addEventListener('click', () => select({type: 'listing', id: b.dataset.listing})));
  for (const type of ['province', 'district']) element.querySelectorAll(`[data-${type}]`).forEach(b => b.addEventListener('click', () => select({type: type === 'district' ? 'area' : 'province', id: b.dataset[type]})));
  // One tab stop per row; the arrow keys walk its dots.
  element.querySelectorAll('.strip-track').forEach(track => track.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const list = [...track.querySelectorAll('.strip-dot')], next = list[list.indexOf(document.activeElement) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (!next) return;
    e.preventDefault();
    list.forEach(d => { d.tabIndex = d === next ? 0 : -1; });
    next.focus();
  }));
}

function areas(element, model, select, selectedId, unit, national) {
  // Every district of the reading, not only the 20 drawn: the same ramp as the map's district layer.
  const ramp = buildMetricRamp(model.values, {metric: model.metric, unit: unit.one});
  const max = Math.max(1, ...model.areas.map(a => a.value));
  const other = a => (a.priceN ? `${T(DATASET.medianTh, DATASET.medianEn)} ${num(Math.round(a.priceMedian))} (${fromListings(a.priceN)})` : '');
  const rows = model.areas.map((a, i) => {
    const cls = classify(a.value, ramp);
    const pressed = a.id === selectedId;
    return `<li><button type="button" class="bar-row${pressed ? ' is-selected' : ''}" data-area="${esc(a.id)}" aria-pressed="${pressed}"
      aria-label="${esc(T(`อันดับ ${i + 1}`, `Rank ${i + 1}`))} · ${esc(place(a))} · ${esc([where(a, national), `${num(a.value)} ${unit.one}`, other(a)].filter(Boolean).join(' · '))}">
      <span class="bar-rank data-number" aria-hidden="true">${i + 1}</span>
      <span class="bar-label">${placeHTML(a)}<small>${esc([where(a, national), other(a)].filter(Boolean).join(' · '))}</small></span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${Math.max(2, Math.round((a.value / max) * 100))}%;background:${cls.fill}"></span></span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${num(a.value)}</b><small>${esc(unit.one)}</small></span>
    </button></li>`;
  }).join('');
  const caption = T(`${unit.subject}ต่อเขต/อำเภอ · ${num(model.areas.length)} จาก ${districts(model.totalAreas)} · สีเดียวกับแผนที่`,
    `${cap(unit.subject)} by district · ${num(model.areas.length)} of ${districts(model.totalAreas)} · same colours as the map`);
  element.innerHTML = `<p class="chart-caption">${esc(caption)}</p><ol class="chart-bars">${rows}</ol>`;
  element.querySelectorAll('[data-area]').forEach(b => b.addEventListener('click', () => select({type: 'area', id: b.dataset.area})));
}
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

function matrix(element, rows, index, groups, select, selectedId) {
  const m = areaMatrix(rows, index, groups, {areaLimit: 12});
  if (!m.areas.length) { empty(element, T('ไม่มีเขต/อำเภอในตัวกรองนี้', 'No district in this selection')); return; }
  const ramp = buildMetricRamp(m.cells.map(c => c.value), {metric: 'count', unit: T('ประกาศ', 'listings')});
  const head = m.groups.map(g => `<th scope="col" title="${esc(g.label)}"><span class="matrix-col">${cueMarkup(g.series)}<span>${esc(g.short || g.label)}</span></span></th>`).join('');
  const body = m.areas.map(a => {
    const pressed = a.id === selectedId;
    const cells = m.groups.map(g => {
      const cell = m.cells.find(c => c.areaId === a.id && c.group === g.index);
      const cls = classify(cell.value, ramp);
      // measured_zero: sample 0 + the theme's dataState.zero outline (EVID-05 treatment), never a blank cell.
      const style = cls.state === 'measured_zero' ? `background:${cls.fill};color:${cls.ink};box-shadow:inset 0 0 0 2px var(--data-zero-outline)` : `background:${cls.fill};color:${cls.ink}`;
      const text = `${place(a)} × ${g.label} · ${T(`${num(cell.value)} จาก ${listings(cell.total)}`, `${num(cell.value)} of ${listings(cell.total)}`)}`;
      return `<td><button type="button" class="matrix-cell is-${cls.state}" data-area="${esc(a.id)}" style="${style}"
        aria-label="${esc(text)}" title="${esc(text)}"><span class="data-number${cls.plate ? ' on-plate' : ''}">${num(cell.value)}</span></button></td>`;
    }).join('');
    return `<tr${pressed ? ' class="is-selected"' : ''}><th scope="row"><button type="button" class="matrix-row" data-area="${esc(a.id)}" aria-pressed="${pressed}">${placeHTML(a)}<small class="data-number">${num(a.value)}</small></button></th>${cells}</tr>`;
  }).join('');
  const columns = `<colgroup><col class="matrix-head-col">${m.groups.map(() => '<col class="matrix-cell-col">').join('')}</colgroup>`;
  element.innerHTML = `<p class="chart-caption">${esc(T(`${districts(m.areas.length)}ที่มีประกาศมากที่สุด × ${num(m.groups.length)} สถานะ · ตัวเลข = ประกาศ`, `The ${districts(m.areas.length)} with the most listings × ${num(m.groups.length)} statuses · figures = listings`))}</p>
    <div class="matrix-scroll"><table class="matrix" style="--matrix-columns:${m.groups.length}">${columns}<thead><tr><th scope="col" class="matrix-corner">${esc(T('พื้นที่ · ประกาศ', 'Area · listings'))}</th>${head}</tr></thead><tbody>${body}</tbody></table></div>
    <p class="chart-legend"><span class="legend-title">${esc(T('ประกาศในช่อง · สีเข้ม = มาก', 'Listings in the cell · darker = more'))}</span>${rampLegendHTML(ramp)}<span class="legend-step"><i class="legend-zero" aria-hidden="true"></i>${esc(T('0 = ไม่พบในตัวกรองนี้', '0 = none in this selection'))}</span></p>`;
  element.querySelectorAll('[data-area]').forEach(b => b.addEventListener('click', () => select({type: 'area', id: b.dataset.area})));
}

const SOURCE_WORDS = {
  advertiser: () => T('เว็บของผู้ประกาศเอง (ไม่ระบุชื่อ)', 'Advertisers’ own sites (not named)'),
  street: () => T('ป้ายหน้าอาคารในภาพถนน', 'Signs on buildings in street imagery'),
  withheld: () => T('แหล่งที่ไม่ให้ใช้ภายนอก (ไม่ระบุชื่อ)', 'Sources that do not allow outside use (not named)'),
};
function sources(element, rows) {
  const r = sourceRanking(rows);
  if (!r.sources.length) { empty(element, T('ไม่มีประกาศในตัวกรองนี้', 'No listing in this selection')); return; }
  const max = Math.max(1, ...r.sources.map(o => o.value));
  const list = r.sources.map((o, i) => {
    const name = o.kind === 'portal' ? o.name : SOURCE_WORDS[o.kind]();
    const sub = o.kind === 'portal' ? T('เว็บประกาศ', 'listing site') : '';
    return `<li><div class="bar-row" role="group" aria-label="${esc(T(`อันดับ ${i + 1}`, `Rank ${i + 1}`))} · ${esc(name)} · ${esc(listings(o.value))}">
      <span class="bar-rank data-number" aria-hidden="true">${i + 1}</span>
      <span class="bar-label">${esc(name)}<small>${esc(sub)}</small></span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill chain-fill" style="width:${Math.max(2, Math.round((o.value / max) * 100))}%"></span></span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${num(o.value)}</b><small>${esc(T('ประกาศ', plural(o.value, 'listing', 'listings')))}</small></span></div></li>`;
  }).join('');
  element.innerHTML = `<p class="chart-caption">${esc(T(`ประกาศตามแหล่งที่พบ · รวม ${listings(r.total)}`, `Listings by where they were seen · ${listings(r.total)} in all`))}</p><ol class="chart-bars">${list}</ol>`;
}

/** Render one view into #elementId. Returns an idempotent disposer. */
export function renderInsightChart({elementId, view = 'areas', rows = [], index, groups, theme, selectedAreaId = '', unit, national = true, priceRamp = null} = {}, onSelect = () => {}) {
  const element = document.getElementById(elementId);
  if (!element) return () => {};
  const select = typeof onSelect === 'function' ? onSelect : () => {};
  element.replaceChildren();
  if (theme) element.dataset.chartTheme = theme;
  const labels = {areas: T(`พื้นที่เรียงตาม${unit.subject}`, `Areas by ${unit.subject}`), mix: T('สถานะประกาศในแต่ละเขต/อำเภอ', 'Listing status in each district'), sources: T('ประกาศตามแหล่งที่พบ', 'Listings by where they were seen')};
  element.setAttribute('aria-label', labels[view] || labels.areas);
  if (!Array.isArray(rows) || !rows.length) { empty(element, T('ไม่พบประกาศตามตัวกรอง', 'No listing matches the filters')); return () => element.replaceChildren(); }
  try {
    if (view === 'sources') sources(element, rows);
    else if (view === 'mix') matrix(element, rows, index, groups, select, selectedAreaId);
    else if (unit.id === 'price') strip(element, rows, index, select, selectedAreaId, priceRamp);
    else {
      const model = buildChartModel(rows, index, groups, {metric: unit.id});
      if (!model.areas.length) {
        empty(element, T('ประกาศในตัวกรองนี้ระบุแค่จังหวัด', 'The listings of this selection name a province only'));
        return () => element.replaceChildren();
      }
      areas(element, model, select, selectedAreaId, unit, national);
    }
  } catch (error) {
    console.error('CityMETER chart could not render:', error);
    empty(element, T('แสดงกราฟไม่ได้ · ดูในตารางแทน', 'The chart could not be drawn · see the table'));
  }
  return () => element.replaceChildren();
}
