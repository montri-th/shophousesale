/**
 * Comparison charts rendered as plain HTML — no chart vendor.
 *
 * Three views share the committed selection (scopeRows) and the map's membership:
 *  - areas (URL view key `areas`): listings per เขต/อำเภอ, or the median asking amount of the districts that carry one
 *    (n beside it), bars in the map's colour (the same 41-sample rank ramp over the same districts,
 *    js/scales.js#buildMetricRamp)
 *  - mix: district × listing status, a numeric table of listings with equal cells (its own 41-sample count ramp)
 *  - sources: listings by where they were seen — listing sites by name, then the groups that carry no name — in one
 *    neutral bar colour (a source is not a category of the map)
 * District marks emit {type:'area', id}.
 */
import {buildChartModel, areaMatrix, sourceRanking} from './chart-model.js';
import {buildMetricRamp, classify, rampLegendHTML} from './scales.js';
import {cueMarkup} from './cues.js';
import {areaLabel, areaLabelTh} from './areas.js';
import {provinceName, PRICE_MIN_N} from './model.js';
import {DATASET} from './dataset.js';
import {T, EN, num, plural} from './words.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const place = a => areaLabel(a);
/** A district name without English stays Thai on an English page, marked so. */
const placeHTML = a => (EN() && !a.nameEn ? `<span lang="th" translate="no">${esc(areaLabelTh(a))}</span>` : esc(areaLabel(a)));
const where = (a, national) => (national ? provinceName(a.province) : '');
const listings = n => T(`${num(n)} ประกาศ`, `${num(n)} ${plural(n, 'listing', 'listings')}`);
const amounts = n => T(`${num(n)} ราคา`, `${num(n)} ${plural(n, 'asking amount', 'asking amounts')}`);
const districts = n => T(`${num(n)} เขต/อำเภอ`, `${num(n)} ${plural(n, 'district', 'districts')}`);

function empty(element, message) {
  element.innerHTML = `<div class="chart-empty"><p>${esc(message)}</p></div>`;
}

function areas(element, model, select, selectedId, unit, national) {
  // Every district of the reading, not only the 20 drawn: the same ramp as the map's district layer.
  const ramp = buildMetricRamp(model.values, {metric: model.metric, unit: unit.one});
  const price = model.metric === 'price';
  const max = Math.max(1, ...model.areas.map(a => a.value));
  const other = a => (price ? `${amounts(a.priceN)} · ${listings(a.count)}` : a.priceN >= PRICE_MIN_N ? `${T(DATASET.medianTh, DATASET.medianEn)} ฿${num(Math.round(a.priceMedian))} (${amounts(a.priceN)})` : '');
  const shown = a => (price ? `฿${num(Math.round(a.value))}` : num(a.value));
  const rows = model.areas.map((a, i) => {
    const cls = classify(a.value, ramp);
    const pressed = a.id === selectedId;
    return `<li><button type="button" class="bar-row${pressed ? ' is-selected' : ''}" data-area="${esc(a.id)}" aria-pressed="${pressed}"
      aria-label="${esc(T(`อันดับ ${i + 1}`, `Rank ${i + 1}`))} · ${esc(place(a))} · ${esc([where(a, national), `${shown(a)} ${unit.one}`, other(a)].filter(Boolean).join(' · '))}">
      <span class="bar-rank data-number" aria-hidden="true">${i + 1}</span>
      <span class="bar-label">${placeHTML(a)}<small>${esc([where(a, national), other(a)].filter(Boolean).join(' · '))}</small></span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${Math.max(2, Math.round((a.value / max) * 100))}%;background:${cls.fill}"></span></span>
      <span class="bar-value" aria-hidden="true"><b class="data-number">${esc(shown(a))}</b><small>${esc(price ? T(DATASET.pricePerTh, DATASET.pricePerEn).replace(/^\//, '') : unit.one)}</small></span>
    </button></li>`;
  }).join('');
  const caption = price
    ? T(`${DATASET.medianTh}ต่อเขต/อำเภอ · ${num(model.areas.length)} จาก ${districts(model.totalAreas)} ที่มีอย่างน้อย ${num(PRICE_MIN_N)} ราคา · สีเดียวกับแผนที่`,
      `${cap(DATASET.medianEn)} by district · ${num(model.areas.length)} of ${districts(model.totalAreas)} with at least ${num(PRICE_MIN_N)} asking amounts · same colours as the map`)
    : T(`${unit.subject}ต่อเขต/อำเภอ · ${num(model.areas.length)} จาก ${districts(model.totalAreas)} · สีเดียวกับแผนที่`,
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
export function renderInsightChart({elementId, view = 'areas', rows = [], index, groups, theme, selectedAreaId = '', unit, national = true} = {}, onSelect = () => {}) {
  const element = document.getElementById(elementId);
  if (!element) return () => {};
  const select = typeof onSelect === 'function' ? onSelect : () => {};
  element.replaceChildren();
  if (theme) element.dataset.chartTheme = theme;
  const labels = {areas: T(`เขต/อำเภอเรียงตาม${unit.subject}`, `Districts by ${unit.subject}`), mix: T('สถานะประกาศในแต่ละเขต/อำเภอ', 'Listing status in each district'), sources: T('ประกาศตามแหล่งที่พบ', 'Listings by where they were seen')};
  element.setAttribute('aria-label', labels[view] || labels.areas);
  if (!Array.isArray(rows) || !rows.length) { empty(element, T('ไม่พบประกาศตามตัวกรอง', 'No listing matches the filters')); return () => element.replaceChildren(); }
  try {
    if (view === 'sources') sources(element, rows);
    else if (view === 'mix') matrix(element, rows, index, groups, select, selectedAreaId);
    else {
      const model = buildChartModel(rows, index, groups, {metric: unit.id});
      if (!model.areas.length) {
        empty(element, unit.id === 'price' ? T(`ยังไม่มีเขต/อำเภอที่มี${DATASET.priceTh}อย่างน้อย ${num(PRICE_MIN_N)} ราคาในตัวกรองนี้`, `No district has at least ${num(PRICE_MIN_N)} asking amounts in this selection yet`)
          : T('ประกาศในตัวกรองนี้ระบุแค่จังหวัด', 'The listings of this selection name a province only'));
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
