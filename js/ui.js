// Componentes de interface reaproveitados: folha (sheet), confirmação, fotos,
// galeria, visualizador, bloquinho, ícones.
import { h, debounce, toast } from './util.js';
import * as store from './store.js';

// ---------- ícones (SVG simples) ----------
const P = {
  back: 'M15 18l-6-6 6-6',
  close: 'M18 6L6 18M6 6l12 12',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  map: 'M9 4L3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20',
  cal: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5 5-2z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  locate: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 2v3M12 19v3M2 12h3M19 12h3M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  note: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a3 3 0 0 1 3-3h1M18 9v6a3 3 0 0 1-3 3h-1',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7zM4 7V6a2 2 0 0 1 2-2h10v3M15.5 13.5h.01',
  walk: 'M13 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM10 22l2-7 3 3v6M9 9l3-2 3 3 3 1M12 7l-2 6',
};
export function icon(name, size = 22, fill = false) {
  return h('svg', { class: 'ic', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', fill: fill ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': fill ? '0' : '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    h('path', { d: P[name] || '' }));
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

export function placeholder(cat, emoji) {
  return h('div', { class: 'ph-empty cat-' + (cat || 'x') }, h('span', null, emoji || '📷'));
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
export function gallery(kind, id, { cat, emoji } = {}) {
  const photos = store.photosOf(kind, id);
  const strip = h('div', { class: 'gal-strip' });
  const counter = h('span', { class: 'gal-count' });
  photos.forEach((p, i) => {
    strip.append(h('button', { class: 'gal-item', 'aria-label': `Foto ${i + 1}`, onclick: () => lightbox(kind, id, i) },
      photoImg(p, 'f', { eager: i === 0 })));
  });
  if (!photos.length) strip.append(h('button', { class: 'gal-item empty', onclick: () => pickPhotos(kind, id) }, placeholder(cat, emoji), h('span', { class: 'gal-empty-txt' }, 'Toque para adicionar fotos')));
  const upd = () => {
    const i = Math.round(strip.scrollLeft / (strip.clientWidth || 1));
    counter.textContent = photos.length ? `${Math.min(i + 1, photos.length)}/${photos.length}` : '';
  };
  strip.addEventListener('scroll', upd, { passive: true });
  setTimeout(upd);
  return h('div', { class: 'gallery' }, strip,
    photos.length > 1 ? counter : null,
    h('button', { class: 'gal-add', onclick: () => pickPhotos(kind, id) }, icon('camera', 18), ' Foto'));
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
    cap.replaceChildren(p.credit ? (p.url ? h('a', { href: p.url, target: '_blank', rel: 'noopener' }, '📷 ' + p.credit) : h('span', null, '📷 ' + p.credit)) : h('span', null, p.user ? '📷 Foto de vocês' : ''));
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
  const save = debounce(async (v) => { await store.put(kind, id, { notes: v, notepad: true }, { silent: true }); status.textContent = 'salvo ✓'; }, 600);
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
      h('strong', null, '📝 ', title), status,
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
