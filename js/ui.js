// Componentes de interface reaproveitados: folha (sheet), confirmação, fotos,
// galeria, visualizador, bloquinho, ícones, bandeiras, anel e avatar.
import { h, debounce, toast, icon, CATS, CITIES } from './util.js';
import * as store from './store.js';
export { icon, iconHTML } from './util.js';

// ---------- bandeiras redondas (SVG) ----------
let flagN = 0;
export function flag(city, size = 18) {
  const uk = city === 'london';
  const svg = h('svg', { viewBox: uk ? '15 0 30 30' : '0 0 24 24', 'aria-hidden': 'true' });
  if (uk) {
    const id = 'ukx' + (++flagN); // id único por bandeira (o recorte das diagonais vermelhas)
    svg.innerHTML = `<clipPath id="${id}"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><rect width="60" height="30" fill="#012169"/><path d="M0,0L60,30M60,0L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0L60,30M60,0L0,30" clip-path="url(#${id})" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/>`;
  } else {
    svg.innerHTML = '<rect width="24" height="24" fill="#AA151B"/><rect y="6" width="24" height="12" fill="#F1BF00"/>';
  }
  return h('span', { class: 'flag', style: `width:${size}px;height:${size}px` }, svg);
}
export const cityName = (c) => CITIES[c]?.label || '';

// símbolo do Partiu
export function brandMark(size = 20, cls = '') {
  return h('svg', { class: cls, viewBox: '27 8 60 86', width: Math.round(size * 60 / 86), height: size, 'aria-hidden': 'true',
    html: '<path fill="currentColor" fill-rule="evenodd" d="M27 8H57A30 30 0 0 1 73.62 62.98L31.16 91.23Q27 94 27 89ZM69.5 38A12.5 12.5 0 1 0 44.5 38A12.5 12.5 0 1 0 69.5 38Z"/>' });
}

// ícone num quadradinho com o fundo suave da cor
export function icSq(name, color, cls = '') {
  const size = /\bsm\b/.test(cls) ? 15 : /\blg2\b/.test(cls) ? 22 : 18;
  return h('span', { class: 'ic-sq ' + cls, style: color ? `--c:${color}` : null, 'aria-hidden': 'true' }, icon(name, size));
}
export const catIc = (cat, cls = '') => icSq(CATS[cat]?.icon || 'map-pin', CATS[cat]?.color, cls);

// anel de progresso (0–100)
export function ring(pct, size = 44, sw = 5) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
  return h('svg', { class: 'ring', width: size, height: size, viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' },
    h('circle', { class: 'trk', cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': sw }),
    p > 0 ? h('circle', { class: 'val', cx: size / 2, cy: size / 2, r, fill: 'none', 'stroke-width': sw, 'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': (c * (1 - p / 100)).toFixed(2) }) : null);
}

// avatar com a inicial (pessoa "a" em vermelho, "b" em violeta)
export function avatar(name, who = 'a', cls = '') {
  const t = String(name || '?').trim();
  const w = t.split(/\s+/);
  const ini = (w.length > 1 ? w[0][0] + w[w.length - 1][0] : t[0] || '?').toUpperCase();
  return h('span', { class: `avatar ${who} ${cls}`, 'aria-hidden': 'true' }, ini);
}

// ---------- folha inferior (modal) ----------
const sheets = [];
export function openSheet({ title, body, onClose, tall = false }) {
  const root = document.getElementById('sheets');
  const panel = h('div', { class: 'sheet' + (tall ? ' tall' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' },
    h('div', { class: 'sheet-grip' }),
    h('div', { class: 'sheet-head' },
      h('h2', null, title || ''),
      h('button', { class: 'icon-btn', 'aria-label': 'Fechar', onclick: () => close() }, icon('close'))),
    h('div', { class: 'sheet-body' }, body));
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, panel);
  root.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  document.body.classList.add('sheet-open');
  const s = { close, el: panel };
  function close() {
    const i = sheets.indexOf(s);
    if (i < 0) return;
    sheets.splice(i, 1);
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 220);
    if (!sheets.length) document.body.classList.remove('sheet-open');
    if (onClose) onClose();
  }
  sheets.push(s);
  return s;
}
export function closeAllSheets() { [...sheets].reverse().forEach((s) => s.close()); }
export const sheetOpen = () => sheets.length > 0;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close(); });

export function confirmSheet(text, { ok = 'Apagar', danger = true, detail = '' } = {}) {
  return new Promise((res) => {
    let done = false;
    const s = openSheet({
      title: text,
      onClose: () => { if (!done) res(false); },
      body: h('div', { class: 'confirm' },
        detail ? h('p', { class: 'muted' }, detail) : null,
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn ghost', onclick: () => { done = true; res(false); s.close(); } }, 'Cancelar'),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { done = true; res(true); s.close(); } }, ok))),
    });
  });
}

// ---------- foto ----------
export function photoImg(p, size = 't', attrs = {}) {
  const img = h('img', { alt: attrs.alt || '', loading: attrs.eager ? 'eager' : 'lazy', decoding: 'async', class: attrs.class || '' });
  if (p.w && p.h) { img.width = p.w; img.height = p.h; }
  if (p.base) {
    const u = store.photoURL(p, size);
    if (/^https?:/.test(u)) img.crossOrigin = 'anonymous'; // permite guardar a foto para usar offline
    img.src = u;
  }
  else {
    img.classList.add('loading');
    store.userPhotoURL(p.id, size).then((u) => {
      if (u) img.src = u; else img.classList.add('missing');
      img.classList.remove('loading');
    });
  }
  img.addEventListener('error', () => { img.classList.add('missing'); }, { once: true });
  return img;
}

export function placeholder(cat, ic) {
  return h('div', { class: 'ph-empty cat-' + (cat || 'x') }, icon(ic || CATS[cat]?.icon || 'camera', 26));
}

// seletor de arquivos: câmera ou galeria, várias de uma vez
export function pickPhotos(ownerKind, ownerId) {
  const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none' });
  document.body.append(inp);
  inp.addEventListener('change', async () => {
    const files = [...inp.files];
    inp.remove();
    if (!files.length) return;
    toast(`Preparando ${files.length} foto(s)…`);
    const ids = await store.addPhotos(ownerKind, ownerId, files, (n, t) => { if (t > 1) toast(`Foto ${n} de ${t}…`); });
    toast(ids.length ? `${ids.length} foto(s) adicionada(s)` : 'Não consegui ler essa imagem');
  });
  inp.click();
}

// carrossel de fotos com contador e botão "+ Foto"
export function gallery(kind, id, { cat, ic } = {}) {
  const photos = store.photosOf(kind, id);
  const strip = h('div', { class: 'gal-strip' });
  const counter = h('span', { class: 'gal-count' });
  photos.forEach((p, i) => {
    strip.append(h('button', { class: 'gal-item', 'aria-label': `Foto ${i + 1}`, onclick: () => lightbox(kind, id, i) },
      photoImg(p, 'f', { eager: i === 0 })));
  });
  if (!photos.length) strip.append(h('button', { class: 'gal-item empty', onclick: () => pickPhotos(kind, id) }, placeholder(cat, ic), h('span', { class: 'gal-empty-txt' }, 'Toque para adicionar fotos')));
  const upd = () => {
    const i = Math.round(strip.scrollLeft / (strip.clientWidth || 1));
    counter.textContent = photos.length ? `${Math.min(i + 1, photos.length)}/${photos.length}` : '';
  };
  strip.addEventListener('scroll', upd, { passive: true });
  setTimeout(upd);
  return h('div', { class: 'gallery' }, strip,
    photos.length > 1 ? counter : null,
    h('button', { class: 'gal-add', onclick: () => pickPhotos(kind, id) }, icon('camera', 18), h('span', null, 'Foto')));
}

// visualizador em tela cheia, com remover / capa / crédito
export function lightbox(kind, id, start = 0) {
  const photos = store.photosOf(kind, id);
  if (!photos.length) return;
  const strip = h('div', { class: 'lb-strip' });
  photos.forEach((p) => strip.append(h('div', { class: 'lb-item' }, photoImg(p, 'f', { eager: true }))));
  const cap = h('div', { class: 'lb-cap' });
  const wrap = h('div', { class: 'lightbox', role: 'dialog', 'aria-label': 'Fotos' },
    h('div', { class: 'lb-top' },
      h('button', { class: 'icon-btn light', 'aria-label': 'Fechar', onclick: () => close() }, icon('close')),
      h('span', { class: 'lb-n' }),
      h('div', { class: 'lb-actions' },
        h('button', { class: 'icon-btn light', title: 'Usar como capa', 'aria-label': 'Usar como capa', onclick: () => setCover() }, icon('star')),
        h('button', { class: 'icon-btn light', title: 'Remover foto', 'aria-label': 'Remover foto', onclick: () => del() }, icon('trash')))),
    strip, cap);
  document.body.append(wrap);
  document.body.classList.add('sheet-open');
  const cur = () => Math.round(strip.scrollLeft / (strip.clientWidth || 1));
  const upd = () => {
    const i = cur(), p = photos[i];
    if (!p) return;
    wrap.querySelector('.lb-n').textContent = `${i + 1} / ${photos.length}`;
    cap.replaceChildren(p.credit ? (p.url ? h('a', { href: p.url, target: '_blank', rel: 'noopener' }, icon('camera', 14), p.credit) : h('span', null, icon('camera', 14), p.credit)) : (p.user ? h('span', null, icon('camera', 14), 'Foto de vocês') : h('span')));
  };
  strip.addEventListener('scroll', upd, { passive: true });
  requestAnimationFrame(() => { strip.scrollLeft = start * strip.clientWidth; upd(); });
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') strip.scrollBy({ left: strip.clientWidth, behavior: 'smooth' });
    if (e.key === 'ArrowLeft') strip.scrollBy({ left: -strip.clientWidth, behavior: 'smooth' });
  };
  document.addEventListener('keydown', onKey);
  function close() { wrap.remove(); document.removeEventListener('keydown', onKey); document.body.classList.remove('sheet-open'); }
  async function setCover() {
    const p = photos[cur()];
    await store.put(kind, id, { cover: p.key });
    toast('Capa definida');
  }
  async function del() {
    const p = photos[cur()];
    if (!(await confirmSheet('Remover esta foto?'))) return;
    if (p.base) {
      const owner = store.getAny(kind, id);
      await store.put(kind, id, { hidePhotos: [...(owner.hidePhotos || []), p.key] });
    } else {
      await store.remove('photo', p.id);
    }
    close();
    toast('Foto removida', p.base ? { label: 'Desfazer', fn: async () => { const o = store.getAny(kind, id); await store.put(kind, id, { hidePhotos: (o.hidePhotos || []).filter((k) => k !== p.key) }); } }
      : { label: 'Desfazer', fn: () => store.put('photo', p.id, { hidden: false }) });
  }
}

// ---------- bloquinho de anotações ----------
// mostrado se o item tem anotações ou se foi "aberto"; dá para remover
let justOpened = null;
export function notepad(kind, id, { title = 'Bloquinho' } = {}) {
  const item = store.getAny(kind, id) || {};
  const open = item.notepad === true || (item.notepad !== false && !!(item.notes || '').trim());
  if (!open) {
    return h('button', { class: 'btn add-note', onclick: async () => { justOpened = kind + ':' + id; await store.put(kind, id, { notepad: true }); } }, icon('note', 18), ' Bloquinho de anotações');
  }
  const status = h('span', { class: 'np-status' });
  const save = debounce(async (v) => { await store.put(kind, id, { notes: v, notepad: true }, { silent: true }); status.replaceChildren(icon('check', 13), 'salvo'); }, 600);
  const ta = h('textarea', { class: 'np-text', rows: 4, placeholder: 'Escreva aqui…', 'aria-label': title,
    oninput: () => { status.textContent = '…'; autosize(); save(ta.value); },
    onblur: () => save.flush(ta.value) });
  ta.value = item.notes || '';
  function autosize() { ta.style.height = 'auto'; ta.style.height = Math.max(110, ta.scrollHeight + 4) + 'px'; }
  requestAnimationFrame(() => {
    autosize();
    if (justOpened === kind + ':' + id) { justOpened = null; ta.focus(); ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  });
  const confirmBox = h('div', { class: 'np-confirm', hidden: true },
    h('span', null, 'Apagar o bloquinho e as anotações?'),
    h('button', { class: 'btn small ghost', onclick: () => { confirmBox.hidden = true; } }, 'Não'),
    h('button', { class: 'btn small danger', onclick: async () => {
      const old = ta.value;
      await store.put(kind, id, { notes: '', notepad: false });
      toast('Bloquinho removido', { label: 'Desfazer', fn: () => store.put(kind, id, { notes: old, notepad: true }) });
    } }, 'Sim, apagar'));
  return h('section', { class: 'notepad' },
    h('div', { class: 'np-head' },
      h('strong', null, icon('notebook-pen', 18), title), status,
      h('button', { class: 'np-remove', onclick: () => { confirmBox.hidden = false; } }, 'Remover')),
    confirmBox, ta);
}

// campo de formulário
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'f-label' }, label), input, hint ? h('span', { class: 'f-hint' }, hint) : null);
}
export function input(value, attrs = {}) {
  const el = h('input', { type: 'text', ...attrs });
  el.value = value ?? '';
  return el;
}
export function textarea(value, attrs = {}) {
  const el = h('textarea', { rows: 4, ...attrs });
  el.value = value ?? '';
  return el;
}
export function select(value, options, attrs = {}) {
  const el = h('select', attrs, options.map(([v, l]) => h('option', { value: v }, l)));
  el.value = value ?? '';
  return el;
}
