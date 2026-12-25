/**
 * Analytical scales — LDS 0.9.7 (v0.9.7-owner.1, color-srgb-10), copied exactly from the approved source; parity is
 * checked by scripts/check-lds-parity.mjs against the file (handoff/VERIFICATION.md). DATAVIZ-02/03: the approved light
 * 41-sample LUT is consumed unchanged on both themes; nothing is interpolated here.
 *
 * Families used by this product (selected from metric + unit + denominator), both from
 * Landometer-Design-System-v0.9.7.md machine.analyticalScales (SHA-256 d3085cbc…96):
 *   `count` — listings per area (“ประกาศ”), a total with no denominator.
 *   `price` — the LDS family for a value under one unit and one period (use: appraisal, rent, revenue …): the asking
 *             price per unit of a listing, and the median of an area's listings (DATA_METHOD.md §5). ONE ramp for the
 *             whole file (buildFixedRamp): built once from the price per unit of every listing, so the same price has the
 *             same colour on an area, a mark, a tag, a list and the chart, whatever is filtered or framed. A higher
 *             amount is magnitude, not benefit: the legend says ต่ำ → สูง (lower → higher), never cheap or dear.
 * The EVID-05 treatments (zero outline, no-data ground) are the base `dataState` values for both families.
 *
 * All 41 samples (the family's standing rule: a colour scale always uses the 41 LDS samples; the CityMETER · Shopping
 * centers method of 2026-10-25, `buildRamp`): the colour of a value is the LUT sample of its rank among the
 * measured nonzero values of the areas being read (the selected province's เขต/อำเภอ, or every one when the
 * country is read; the province frames; the matrix cells). Each distinct value takes the sample of its mid-rank
 * percentile, rescaled so the lowest value sits on sample 0 and the highest on sample 40 (one value alone sits on
 * sample 40). Equal values share one sample; nothing falls between samples; the highest value closes the ramp
 * (no clamp, no open class); the renderer, the legend, the labels and the charts read the same `levels`. The LDS
 * class tables (`classColors`, n ∈ {3,5,7,9} at index round(i × 40 / (n − 1))) remain for static tokens. Zero
 * is a measured fact (EVID-05 measured_zero: sample 0 + the zero outline), never a level; missing is no_data.
 */
import {T} from './words.js';

const freeze = Object.freeze;

export const COUNT_SCALE = freeze({
  scaleId: 'count', kind: 'sequential', labelTh: 'จำนวนรวม',
  anchors: freeze(['#F4F0E7', '#7DBAC0', '#213E70']),
  lut: freeze(['#F4F0E7', '#EEEDE5', '#E8EBE3', '#E3E8E1', '#DDE5DF', '#D7E3DD', '#D1E0DB', '#CBDDD9', '#C5DAD7', '#C0D8D6',
    '#BAD5D4', '#B4D2D2', '#AED0D0', '#A8CDCE', '#A2CACC', '#9CC8CA', '#96C5C8', '#90C2C6', '#8ABFC4', '#83BDC2', '#7DBAC0',
    '#78B3BC', '#73ADB8', '#6EA7B4', '#69A0B0', '#649AAC', '#5F93A8', '#5A8DA4', '#5587A0', '#50809C', '#4C7A98', '#477494',
    '#436E90', '#3E688C', '#3A6288', '#355C84', '#315680', '#2D507C', '#294A78', '#254474', '#213E70']),
  noData: '#D5DAD6', zeroOutline: '#7D877F',
  scaleVersion: '4ff5c1fb4be71ecd13c48685b38371b528bcd4ce369ce964a75354c2eb4d0980',
  themePolicy: 'identical-light-values-on-both-themes',
});

/** LDS `price` (light record; the dark record is identical — themePolicy). */
export const PRICE_SCALE = freeze({
  scaleId: 'price', kind: 'sequential', labelTh: 'ราคา (ราคาที่ประกาศขอ)',
  anchors: freeze(['#F4F4DD', '#74C4C2', '#216D58']),
  lut: freeze(['#F4F4DD', '#EEF2DC', '#E8EFDA', '#E2EDD9', '#DCEBD8', '#D6E8D6', '#D0E6D5', '#C9E3D4', '#C3E1D2', '#BDDFD1',
    '#B7DCD0', '#B0DACE', '#AAD7CD', '#A4D5CC', '#9DD3CA', '#97D0C9', '#90CEC8', '#89CBC6', '#82C9C5', '#7BC6C3',
    '#74C4C2', '#70BFBC', '#6CBBB7', '#68B6B1', '#63B2AC', '#5FADA6', '#5BA9A1', '#57A59B', '#53A096', '#4F9C91',
    '#4B978B', '#479386', '#438F81', '#3F8B7C', '#3B8676', '#368271', '#327E6C', '#2E7A67', '#2A7562', '#25715D',
    '#216D58']),
  noData: '#D5DAD6', zeroOutline: '#7D877F',
  scaleVersion: 'a4fcda655f3e10c43e8deab212d7da20335392a87c823a390ab81a69d38cfccc',
  themePolicy: 'identical-light-values-on-both-themes',
});

/** The family of a measure: listings → count, asking amount → price. */
export const scaleFor = metric => (metric === 'price' ? PRICE_SCALE : COUNT_SCALE);

/** WCAG relative-luminance contrast ratio (used for ink choice and tests). */
export function contrastRatio(hexA, hexB) {
  const lum = hex => {
    const c = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [a, b] = [lum(hexA), lum(hexB)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Label ink on a class fill: the foundation text pair that reaches the higher contrast. */
export function inkFor(fill) {
  const dark = '#182327', light = '#FFFFFF';
  return contrastRatio(fill, dark) >= contrastRatio(fill, light) ? dark : light;
}

/** Exact class colours for n ∈ {3,5,7,9}: index round(i × 40 / (n − 1)). */
export function classColors(n = 5, scale = COUNT_SCALE) {
  if (![3, 5, 7, 9].includes(n)) throw new RangeError('Class count must be 3, 5, 7 or 9');
  return Array.from({length: n}, (_, i) => scale.lut[Math.round((i * 40) / (n - 1))]);
}

/**
 * Numbers set directly on a data fill need 4.5:1. Three `count` samples (27–29) reach it with neither foundation
 * ink, so text on them sits on a neutral plate (LDS: keep the data colour, add a backplate) — `plate` in classify().
 */
export const needsPlate = fill => contrastRatio(fill, inkFor(fill)) < 4.5;

export const RAMP_STEPS = 41;
const INTEGER = new Intl.NumberFormat('th-TH', {maximumFractionDigits: 0});

/** The 41-sample rank ramp of one reading (see the header). `unit` names what is counted, for legends. */
export function buildRamp(values, {scale = COUNT_SCALE, unit = 'ประกาศ'} = {}) {
  const measured = (Array.isArray(values) ? values : []).filter(x => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  const distinct = [];
  for (const v of measured) {
    const last = distinct.at(-1);
    if (last && last.value === v) last.n++;
    else distinct.push({value: v, n: 1});
  }
  const total = measured.length;
  let below = 0;
  const mid = distinct.map(d => { const p = (below + d.n / 2) / total; below += d.n; return p; });
  const span = mid.length > 1 ? mid.at(-1) - mid[0] : 0;
  const levels = distinct.map((d, j) => {
    const index = span > 0 ? Math.round(((mid[j] - mid[0]) / span) * (RAMP_STEPS - 1)) : RAMP_STEPS - 1;
    const fill = scale.lut[index];
    return {value: d.value, areas: d.n, index, fill, ink: inkFor(fill)};
  });
  const format = x => INTEGER.format(x);
  return {
    scaleId: scale.scaleId, scaleVersion: scale.scaleVersion, unit, method: 'rank', steps: RAMP_STEPS, lut: scale.lut,
    min: measured.length ? measured[0] : 0, max: measured.length ? measured.at(-1) : 0,
    levels, levelCount: new Set(levels.map(l => l.index)).size, ticks: rampTicks(levels, format), format,
    zero: {fill: scale.lut[0], ink: inkFor(scale.lut[0]), outline: scale.zeroOutline, label: '0'}, scale,
  };
}

/**
 * The fixed ramp of a file: every measured value once and for all. A value between two of them (a median of two prices)
 * takes the sample at the same share of the way between their two samples, rounded to a LUT index — always one of the 41
 * samples, never a mixed colour. `short` writes the ticks (min · quartiles · median · max); `format` the exact values.
 */
export function buildFixedRamp(values, {scale = PRICE_SCALE, unit = '', format = null, short = null} = {}) {
  const ramp = buildRamp(values, {scale, unit}), measured = (values || []).filter(x => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  const model = {...ramp, method: 'rank-fixed', fixed: true, format: format || ramp.format};
  const n = measured.length, at = share => measured[Math.max(0, Math.ceil(share * n) - 1)];
  const middle = n ? (n % 2 ? measured[n >> 1] : (measured[(n >> 1) - 1] + measured[n >> 1]) / 2) : null;
  return {...model, median: middle, ticks: fixedTicks(n ? [[measured[0], 'min'], [at(0.25), ''], [middle, 'median'], [at(0.75), ''], [measured[n - 1], 'max']] : [], model, short || format || ramp.format)};
}
/** LUT index of a value on a fixed ramp. */
export function sampleOf(value, model) {
  const levels = model.levels;
  if (!levels?.length) return RAMP_STEPS - 1;
  if (value <= levels[0].value) return levels[0].index;
  if (value >= levels.at(-1).value) return levels.at(-1).index;
  let i = 0;
  while (levels[i + 1].value <= value) i++;
  const a = levels[i], b = levels[i + 1];
  return Math.round(a.index + ((value - a.value) / (b.value - a.value)) * (b.index - a.index));
}
/** Ticks of a fixed ramp at their own samples: the lowest, the median and the highest always (key), the quartiles where they fit. */
function fixedTicks(picks, model, short, {widthPx = RAMP_MIN_WIDTH, gapPx = 5} = {}) {
  const list = picks.map(([value, role]) => ({value, role, key: Boolean(role), index: sampleOf(value, model), label: short(value)}));
  const per = widthPx / RAMP_STEPS;
  const box = t => { const x = (t.index + 0.5) * per, w = tickLabelWidth(t.label); return t.index <= 2 ? [x - 2, x - 2 + w] : t.index >= RAMP_STEPS - 3 ? [x + 2 - w, x + 2] : [x - w / 2, x + w / 2]; };
  const apart = (a, b) => box(a)[1] + gapPx <= box(b)[0] || box(b)[1] + gapPx <= box(a)[0];
  const kept = [];
  for (const t of [...list.filter(x => x.key), ...list.filter(x => !x.key)]) {
    if (kept.some(k => k.value === t.value)) continue;
    if (t.key || kept.every(k => apart(k, t))) kept.push(t);
  }
  return kept.sort((a, b) => a.index - b.index || a.value - b.value);
}

/** The ramp of one reading under a measure (listings → count, a price → price). */
export const buildMetricRamp = (values, {metric = 'count', unit = 'ประกาศ'} = {}) => buildRamp(values, {scale: scaleFor(metric), unit});
/** The count ramp (count family) of one reading. */
export const buildCountRamp = (values, {unit = 'ประกาศ'} = {}) => buildRamp(values, {scale: COUNT_SCALE, unit});

/**
 * Width the ticks are spaced for (px): the legend ramp on wider screens (`.legend-ramp`, 204 px). A narrower ramp — the
 * phone dock (0.3.5) — hides the ticks that would touch at its own width when it renders (js/app.js#spaceTicks).
 */
export const RAMP_MIN_WIDTH = 204;
/** Width of a tick label at 12 px tabular figures (px): digits 6.8, separators 3.3, anything else 7.2. */
export const tickLabelWidth = label => [...String(label)].reduce((w, c) => w + (/\d/.test(c) ? 6.8 : /[.,]/.test(c) ? 3.3 : 7.2), 0);

/**
 * Legend ticks: the lowest and highest values plus the values nearest samples 10, 20 and 30, each placed at its
 * own sample (the lowest anchored at the start, the highest at the end, the rest centred). A tick whose label
 * would touch its neighbour's on a ramp `widthPx` wide is dropped; the highest value always stays (0.3.5: the
 * phone showed “11,026” over “153,200” when the spacing counted samples only).
 */
export function rampTicks(levels, fmt = String, {widthPx = RAMP_MIN_WIDTH, gapPx = 5} = {}) {
  if (!levels.length) return [];
  const picks = [];
  for (const target of [0, 10, 20, 30, 40]) {
    let best = levels[0];
    for (const l of levels) if (Math.abs(l.index - target) < Math.abs(best.index - target)) best = l;
    if (!picks.includes(best)) picks.push(best);
  }
  const top = levels.at(-1);
  if (!picks.includes(top)) picks.push(top);
  const perSample = widthPx / RAMP_STEPS;
  const box = t => {
    const x = (t.index + 0.5) * perSample, w = tickLabelWidth(fmt(t.value));
    const edge = t.index <= 2 ? 'start' : t.index >= RAMP_STEPS - 3 ? 'end' : 'mid';
    return edge === 'start' ? [x - 2, x - 2 + w] : edge === 'end' ? [x + 2 - w, x + 2] : [x - w / 2, x + w / 2];
  };
  const fits = (a, b) => b.index - a.index >= 8 && box(a)[1] + gapPx <= box(b)[0];
  const kept = [];
  for (const l of picks.sort((a, b) => a.index - b.index)) {
    if (l === top) {
      while (kept.length > 1 && !fits(kept.at(-1), l)) kept.pop();
      if (kept.length === 1 && kept[0] !== l && !fits(kept[0], l) && kept[0].index !== l.index) kept.pop();
      if (!kept.includes(l)) kept.push(l);
      continue;
    }
    if (!kept.length || fits(kept.at(-1), l)) kept.push(l);
  }
  return kept.map(l => ({index: l.index, value: l.value, label: fmt(l.value)}));
}

/** The level that holds `value`: the highest level whose value is ≤ value (levels ascend). */
function levelOf(value, levels) {
  let lo = 0, hi = levels.length - 1, found = levels[0];
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (levels[m].value <= value) { found = levels[m]; lo = m + 1; } else hi = m - 1;
  }
  return found;
}

/**
 * Resolve one value to its EVID-05 state and treatment.
 *  measured: finite > 0 → the LUT sample of its level · measured_zero: 0 → sample 0 + zero outline
 *  no_data: null fill (caller draws the hatch) · out_of_scope: nothing drawn
 */
export function classify(value, model, state = 'measured') {
  if (state === 'out_of_scope') return {state, fill: null, ink: null, label: T('นอกขอบเขตข้อมูล', 'Outside the data coverage')};
  if (state === 'no_data' || value == null || !Number.isFinite(value)) return {state: 'no_data', fill: null, ink: null, label: T('ไม่มีข้อมูล', 'No data')};
  const fmt = model?.format || String;
  if (value <= 0) return {state: 'measured_zero', fill: model.zero.fill, ink: model.zero.ink, outline: model.zero.outline, label: '0'};
  if (!model.levels?.length) { const top = (model.lut || COUNT_SCALE.lut)[40]; return {state: 'measured', fill: top, ink: inkFor(top), label: fmt(value), index: 40, plate: needsPlate(top)}; }
  if (model.fixed) { const index = sampleOf(value, model), fill = model.lut[index]; return {state: 'measured', fill, ink: inkFor(fill), label: fmt(value), index, plate: needsPlate(fill)}; }
  const level = levelOf(value, model.levels);
  return {state: 'measured', fill: level.fill, ink: level.ink, label: fmt(value), index: level.index, plate: needsPlate(level.fill)};
}

const escHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/**
 * Legend markup for a ramp: all 41 samples in order (the scale itself), ticks at the samples their values take,
 * and the zero swatch when zero occurs (`zeroTitle` says what zero means here). The accessible name states the
 * method, the range and the unit in text.
 */
export function rampLegendHTML(model, {zero = false, zeroTitle = ''} = {}) {
  if (!model?.levels?.length) return '';
  const fmt = model.format || String;
  const cells = model.lut.map((c, i) => `<i style="background:${c}" data-step="${i}"></i>`).join('');
  const edge = i => (i <= 2 ? ' is-start' : i >= model.steps - 3 ? ' is-end' : '');
  const ticks = model.ticks.map(t => `<span class="ramp-tick${edge(t.index)}${t.key ? ' is-key' : ''}"${t.role ? ` data-role="${t.role}"` : ''} style="left:${(((t.index + 0.5) / model.steps) * 100).toFixed(2)}%">${escHTML(t.label)}</span>`).join('');
  const name = T(`${model.steps} ระดับสีตามลำดับค่า ต่ำสุด ${fmt(model.min)} สูงสุด ${fmt(model.max)} ${model.unit}`, `${model.steps} colour steps by rank of value, lowest ${fmt(model.min)}, highest ${fmt(model.max)} ${model.unit}`);
  const zeroSwatch = zero ? `<span class="legend-step ramp-zero"${zeroTitle ? ` title="${escHTML(zeroTitle)}"` : ''}><i class="legend-zero" style="background:${model.zero.fill}" aria-hidden="true"></i>0</span>` : '';
  const ends = model.fixed ? [`<span class="ramp-dir" aria-hidden="true">${escHTML(T('ต่ำ', 'Lower'))}</span>`, `<span class="ramp-dir" aria-hidden="true">${escHTML(T('สูง', 'Higher'))}</span>`] : ['', ''];
  return `${ends[0]}<span class="legend-ramp" role="img" aria-label="${escHTML(name)}"><span class="ramp-bar" aria-hidden="true">${cells}</span><span class="ramp-ticks" aria-hidden="true">${ticks}</span></span>${ends[1]}${zeroSwatch}`;
}
