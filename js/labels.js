/**
 * Price tags on the map's marks, and the hover card.
 *
 * From TAG_MIN_ZOOM every listing on view with a price per unit carries a small tag — its status cue in the colour of its
 * price and the price in the short form (5,500 · 12,000 · 3.6 ล.) — so a reader compares listings without opening one. A
 * listing whose amount is for unknown units, or that states none, carries no tag: a figure on the map is always per unit.
 * Tags never cover each other, the map's controls, an open popup or the building being looked at. Each is tried above its
 * mark, then below, beside it and farther out (TAG_OFFSETS) with a thin line back to the mark; one that finds no free place
 * steps aside, and its mark stays. In a crowd the listings nearest the middle of the view keep their tags first
 * (rankTags), so panning brings the others out. During a camera move the placed tags follow their marks every frame (no
 * re-ranking); the set is placed again when the move ends. Tags are buttons (Tab, Enter opens the listing); on a fine
 * pointer, hover or focus opens a card: the price with how it was made, the date of the evidence and what it is, the status
 * and the floors. Full sentences live in the accessible names and the card; the provenance line stays in the panel.
 */
import {cueMarkup} from './cues.js';
import {floorsText, hasPoint, markerOf, unitPriceOf, evidenceText} from './model.js';
import {T, shortBaht} from './words.js';

export const TAG_MIN_ZOOM = 10.5;
export const TAG_MAX = Object.freeze({desktop: 60, phone: 16});
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Pure: the marks inside the view that carry a price per unit: [{row, x, y, d}] (d = distance² to the middle). */
export function tagCandidates(rows, project, box, {skip = ''} = {}) {
  const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2, out = [];
  for (const row of rows) {
    if (row.id === skip || unitPriceOf(row) == null || !hasPoint(row)) continue;
    const p = project(markerOf(row));
    if (p.x < box.left || p.x > box.right || p.y < box.top || p.y > box.bottom) continue;
    out.push({row, x: p.x, y: p.y, d: (p.x - cx) ** 2 + (p.y - cy) ** 2});
  }
  return out;
}
/** Pure: nearest the middle of the view first, then the higher importance, then the id (stable). */
export const rankTags = cands => cands.sort((a, b) => a.d - b.d || (b.row.importance || 0) - (a.row.importance || 0) || String(a.row.id).localeCompare(String(b.row.id)));

/**
 * Places a tag of w × h may take round its mark, nearest first: above, below, right, left, the four corners, then the same
 * round farther out. `lift` clears the mark itself. Pure → [[dx, dy] of the tag's centre].
 */
export function tagOffsets(w, h, lift) {
  const out = [];
  for (const far of [0, 22, 46, 74]) {
    const v = lift + h / 2 + far, s = lift + w / 2 + far;
    out.push([0, -v], [0, v], [s, 0], [-s, 0], [s * 0.8, -v * 0.8], [-s * 0.8, -v * 0.8], [s * 0.8, v * 0.8], [-s * 0.8, v * 0.8]);
  }
  return out;
}

/**
 * Pure: place measured tags. cands ranked; size(row) → {w, h}; radius(row) → the mark's radius px. A tag keeps off
 * `blockers`, the tags already placed and the marks of the other listings (`marks`: [{id, x, y, r, priced}], every mark in
 * view); when that leaves no place it may stand over a mark that carries no price, never over a priced one. `soft` boxes (the
 * building being looked at) are kept clear by every tag; only the open listing's own (`own`) may stand on them at last.
 * → [{row, x, y, w, h, box, ax, ay, moved}] (x, y = the tag's top-left; ax, ay = its mark).
 */
export function placeTags(cands, size, radius, box, {max = TAG_MAX.desktop, blockers = [], soft = [], own = '', marks = null} = {}) {
  const placed = [], all = (marks || cands.map(c => ({id: c.row.id, x: c.x, y: c.y, r: radius(c.row), priced: true})))
    .map(m => ({id: m.id, priced: m.priced, left: m.x - m.r, right: m.x + m.r, top: m.y - m.r, bottom: m.y + m.r}));
  for (const c of cands) {
    if (placed.length >= max) break;
    const {w, h} = size(c.row), lift = radius(c.row) + 5, others = all.filter(m => m.id !== c.row.id), offsets = tagOffsets(w, h, lift);
    const free = (keepOff, clear = soft) => offsets.find(([dx, dy]) => {
      const b = {left: c.x + dx - w / 2 - 2, right: c.x + dx + w / 2 + 2, top: c.y + dy - h / 2 - 2, bottom: c.y + dy + h / 2 + 2};
      return b.left >= box.left && b.right <= box.right && b.top >= box.top && b.bottom <= box.bottom
        && !placed.some(p => overlaps(b, p.box)) && !blockers.some(k => overlaps(b, k)) && !clear.some(k => overlaps(b, k)) && !keepOff.some(m => overlaps(b, m));
    });
    const at = free(others) || free(others.filter(m => m.priced)) || (c.row.id === own && soft.length ? free(others.filter(m => m.priced), []) : null);
    if (!at) continue;
    const x = Math.round(c.x + at[0] - w / 2), y = Math.round(c.y + at[1] - h / 2);
    placed.push({row: c.row, x, y, w, h, box: {left: x - 2, right: x + w + 2, top: y - 2, bottom: y + h + 2}, ax: c.x, ay: c.y, moved: offsets.indexOf(at) >= 8});
  }
  return placed;
}

/**
 * Mount on a MapLibre map and its container. options:
 *  onSelect(row) · bounds() → {left, right, top, bottom, exclusions} (js/pins.js) · avoid() → boxes · radius(row, zoom) → px ·
 *  fill(row) → the colour of its price · isPhone() · finePointer() · amountText(row) → the words of its price ·
 *  madeText(row) → how the price per unit was made · groupName(row).
 * Returns {update(rows, {selectedId}), layout, hover(row|null, anchor?), refresh, dispose}.
 */
export function installListingLabels(map, container, {onSelect, bounds, avoid = () => [], radius = () => 6, fill = () => '', isPhone = () => false, finePointer = () => true, amountText = () => '', madeText = () => '', groupName = () => '', noteText = () => ''} = {}) {
  const host = document.createElement('div');
  host.className = 'poi-labels';
  host.setAttribute('aria-label', T('ป้ายราคาของประกาศบนแผนที่', 'Price tags of the listings on the map'));
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.classList.add('label-leaders');
  lines.setAttribute('aria-hidden', 'true');
  host.append(lines);
  const card = document.createElement('div');
  card.className = 'poi-card';
  card.hidden = true;
  card.setAttribute('role', 'status');
  container.append(host, card);
  let rows = [], selectedId = '', placed = [], frame = 0, timer = 0, moving = false, cardRow = null, cardAnchor = null;
  const pool = new Map();  // id → {el, w, h, key}

  const keyOf = row => `${row.series}|${row.unitAsk}|${fill(row)}`;
  function element(row) {
    let e = pool.get(row.id);
    if (e && e.key === keyOf(row)) return e;
    e?.el.remove();
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'poi-label price-tag';
    el.dataset.id = row.id;
    el.setAttribute('aria-label', [row.name, amountText(row), evidenceText(row)].filter(Boolean).join(' · '));
    el.innerHTML = `<span class="hl-cue" aria-hidden="true">${cueMarkup(row.series, {fill: fill(row)})}</span><span class="hl-price data-number">${esc(shortBaht(row.unitAsk))}</span>`;
    el.onclick = () => onSelect?.(row);
    el.onmouseenter = () => { if (finePointer()) showCard(row, el); };
    el.onmouseleave = () => hideCard(row);
    el.onfocus = () => showCard(row, el);
    el.onblur = () => hideCard(row);
    el.hidden = true;
    host.append(el);
    e = {el, w: 0, h: 0, key: keyOf(row)};
    pool.set(row.id, e);
    return e;
  }
  const measure = row => { const e = element(row); if (!e.w) { e.el.hidden = false; e.el.style.transform = 'translate(-9999px, -9999px)'; e.w = e.el.offsetWidth; e.h = e.el.offsetHeight; } return {w: e.w, h: e.h}; };
  const boxIn = el => { const r = el.getBoundingClientRect(), c = container.getBoundingClientRect(); return {left: r.left - c.left - 4, right: r.right - c.left + 4, top: r.top - c.top - 4, bottom: r.bottom - c.top + 4}; };
  function drawLines(list) {
    lines.replaceChildren(...list.filter(p => p.moved).map(p => {
      const x = Math.max(p.x, Math.min(p.ax, p.x + p.w)), y = Math.max(p.y, Math.min(p.ay, p.y + p.h)), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${p.ax.toFixed(1)} ${p.ay.toFixed(1)}`);
      return path;
    }));
  }

  function layout() {
    frame = 0;
    const zoom = map.getZoom(), b = bounds();
    let next = [];
    if (zoom >= TAG_MIN_ZOOM && rows.length) {
      // The open listing's tag is placed first.
      const cands = rankTags(tagCandidates(rows, p => map.project(p), b)).sort((x, y) => (y.row.id === selectedId) - (x.row.id === selectedId));
      const marks = rows.filter(hasPoint).map(r => ({id: r.id, ...map.project(markerOf(r)), r: radius(r, zoom), priced: unitPriceOf(r) != null}));
      next = placeTags(cands, measure, row => radius(row, zoom), b, {marks, max: isPhone() ? TAG_MAX.phone : TAG_MAX.desktop, own: selectedId, soft: avoid(), blockers: [...(b.exclusions || []), ...[...container.querySelectorAll('.maplibregl-popup')].map(boxIn)]});
    }
    const keep = new Set(next.map(p => p.row.id));
    for (const [id, e] of pool) if (!keep.has(id)) { e.el.hidden = true; e.el.classList.remove('is-on'); }
    for (const p of next) {
      const e = element(p.row);
      e.el.hidden = false;
      e.el.classList.toggle('is-selected', p.row.id === selectedId);
      e.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      requestAnimationFrame(() => e.el.classList.add('is-on'));
    }
    placed = next.map(p => ({...p, dx: p.x - p.ax, dy: p.y - p.ay}));
    drawLines(placed);
    // Bounded pool: drop tags not shown (oldest first) beyond 120.
    if (pool.size > 120) for (const [id, e] of pool) { if (pool.size <= 90) break; if (!keep.has(id)) { e.el.remove(); pool.delete(id); } }
    if (cardRow) placeCard();
  }
  /** Follow the marks during a move: same set, same offsets, new anchors. */
  function follow() {
    frame = 0;
    const b = bounds();
    for (const p of placed) {
      const e = pool.get(p.row.id);
      if (!e) continue;
      const a = map.project(markerOf(p.row));
      p.ax = a.x; p.ay = a.y; p.x = Math.round(a.x + p.dx); p.y = Math.round(a.y + p.dy);
      p.off = p.x < b.left - 40 || p.x > b.right + 40 || p.y < b.top - 30 || p.y > b.bottom + 30;
      e.el.hidden = p.off;
      if (!p.off) e.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
    drawLines(placed.filter(p => !p.off));
    if (cardRow) placeCard();
  }
  const schedule = () => { if (frame) return; frame = requestAnimationFrame(() => (moving ? follow() : layout())); };
  // A full layout waits one frame more than the district chips (js/map-layers.js), which keep priority: their boxes
  // are read as blockers.
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = requestAnimationFrame(layout); }); };
  const onMove = () => { if (!moving) { moving = true; } schedule(); clearTimeout(timer); timer = setTimeout(() => { moving = false; later(); }, 260); };
  const onMoveEnd = () => { clearTimeout(timer); moving = false; later(); };
  map.on('move', onMove);
  map.on('moveend', onMoveEnd);
  map.on('resize', schedule);
  // Tag widths are measured once: measure again when a web font finishes loading.
  const onFonts = () => { for (const e of pool.values()) e.w = 0; schedule(); };
  document.fonts?.addEventListener?.('loadingdone', onFonts);

  /* ---------- hover card ---------- */
  function chip(kind, text, title = '') {
    return `<span class="hc-chip"${title ? ` title="${esc(title)}"` : ''}>${kind ? `<i class="pictogram pic-${esc(kind)}" aria-hidden="true"></i>` : ''}${esc(text)}</span>`;
  }
  /** Beside its tag or mark (right, else left, else below), inside the usable map, never over the tag itself. */
  function placeCard() {
    if (!cardRow) return;
    const c = container.getBoundingClientRect();
    let a;
    if (cardAnchor?.isConnected) { const r = cardAnchor.getBoundingClientRect(); a = {left: r.left - c.left, right: r.right - c.left, top: r.top - c.top, bottom: r.bottom - c.top}; }
    else { const p = map.project(markerOf(cardRow)); a = {left: p.x - 8, right: p.x + 8, top: p.y - 8, bottom: p.y + 8}; }
    const w = card.offsetWidth || 280, h = card.offsetHeight || 120, b = bounds();
    let x = a.right + 10, y = a.top - 6;
    if (x + w > b.right) x = a.left - w - 10;
    if (x < b.left) { x = Math.min(Math.max(b.left, a.left), b.right - w); y = a.bottom + 8; }
    if (y + h > b.bottom) y = b.bottom - h;
    card.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(b.top, y))}px)`;
  }
  /** What a card says: the price per unit (or the whole amount), how it was made, the evidence date, then the chips. */
  function showCard(row, anchor = null) {
    if (!row) return;
    cardRow = row; cardAnchor = anchor;
    const chips = [
      `<span class="hc-chip">${cueMarkup(row.series, {fill: fill(row)})}${esc(groupName(row))}</span>`,
      row.floors ? chip('relief', floorsText(row.floors), T('จำนวนชั้นตามประกาศ', 'Floors as the listing states')) : '',
    ].filter(Boolean).join('');
    const amount = amountText(row), made = madeText(row), when = evidenceText(row), note = noteText(row);
    card.innerHTML = `<div class="hc-head"><div>${amount ? `<strong class="hc-price">${esc(amount)}</strong>` : `<strong class="hc-price is-none">${esc(T('ไม่ระบุราคา', 'No price stated'))}</strong>`}${made ? `<span class="hc-sub">${esc(made)}</span>` : ''}</div></div>
      <p class="hc-name">${esc(row.name)}</p>
      ${when ? `<p class="hc-when"><i class="pictogram pic-date" aria-hidden="true"></i>${esc(when)}</p>` : ''}${note ? `<p class="hc-when"><i class="pictogram pic-building" aria-hidden="true"></i>${esc(note)}</p>` : ''}
      <div class="hc-chips">${chips}</div>`;
    card.hidden = false;
    placeCard();
  }
  function hideCard(row = null) {
    if (row && cardRow && row.id !== cardRow.id) return;
    cardRow = null; cardAnchor = null; card.hidden = true;
  }

  return {
    update(list, {selectedId: sel = ''} = {}) { rows = list || []; selectedId = sel; later(); },
    layout: later,
    /** Hover from a pin or a map symbol (fine pointer only); null hides the card. */
    hover(row, anchor = null) { if (!row) hideCard(); else if (finePointer() && (!cardRow || cardRow.id !== row.id)) showCard(row, anchor); },
    placedIds: () => placed.map(p => p.row.id),
    /** Rebuild every tag (after the fonts arrive, or when the colours change). */
    refresh() { for (const e of pool.values()) e.el.remove(); pool.clear(); placed = []; later(); },
    dispose() { cancelAnimationFrame(frame); clearTimeout(timer); map.off('move', onMove); map.off('moveend', onMoveEnd); map.off('resize', schedule); document.fonts?.removeEventListener?.('loadingdone', onFonts); host.remove(); card.remove(); pool.clear(); },
  };
}
