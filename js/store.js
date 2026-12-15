// Dados do app.
// Conteúdo base: data/<cidade>.json (vem do repositório).
// Tudo que vocês mudam vira um "registro" (kind:id) com os campos alterados,
// salvo no IndexedDB e aplicado por cima do conteúdo base. Cada campo guarda a
// hora da última alteração, e a mais recente vence (também na sincronização).
import { uid, CITIES } from './util.js';

const DB_NAME = 'viagem-ml';
let db;
let base = { london: null, madrid: null };
const recs = new Map();
const listeners = new Set();
let hooks = { push: null, uploadPhoto: null, fetchPhoto: null };

// ---------- IndexedDB ----------
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('records', { keyPath: 'key' });
      d.createObjectStore('blobs');
      d.createObjectStore('meta');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(storeName, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(storeName, mode);
    const s = t.objectStore(storeName);
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const idbAll = (s) => tx(s, 'readonly', (st) => st.getAll());
const idbAllKeys = (s) => tx(s, 'readonly', (st) => st.getAllKeys());
export const getBlob = (k) => tx('blobs', 'readonly', (st) => st.get(k));
export const putBlob = (k, v) => tx('blobs', 'readwrite', (st) => st.put(v, k));
export const delBlob = (k) => tx('blobs', 'readwrite', (st) => st.delete(k));
export const getMeta = (k) => tx('meta', 'readonly', (st) => st.get(k));
export const setMeta = (k, v) => tx('meta', 'readwrite', (st) => st.put(v, k));
export const delMeta = (k) => tx('meta', 'readwrite', (st) => st.delete(k));
export const allMetaKeys = () => idbAllKeys('meta');

// ---------- init ----------
export async function init() {
  db = await openDB();
  const [l, m, rs] = await Promise.all([loadBase('london'), loadBase('madrid'), idbAll('records')]);
  base.london = l; base.madrid = m;
  for (const r of rs) recs.set(r.key, r);
  rebuild();
}
async function loadBase(city) {
  try {
    const r = await fetch(`data/${city}.json`);
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } catch (e) {
    console.warn('sem conteúdo base de', city, e);
    return { places: [], foods: [], subs: [] };
  }
}

export function setHooks(h) { Object.assign(hooks, h); }
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(ev) { for (const fn of listeners) { try { fn(ev); } catch (e) { console.error(e); } } }

// ---------- índice mesclado ----------
let IDX = { place: new Map(), food: new Map(), sub: new Map(), photo: new Map(), it: new Map(), day: new Map(), cfg: new Map() };

function rebuild() {
  const idx = { place: new Map(), food: new Map(), sub: new Map(), photo: new Map(), it: new Map(), day: new Map(), cfg: new Map() };
  for (const city of Object.keys(CITIES)) {
    const b = base[city] || {};
    for (const p of b.places || []) idx.place.set(p.id, { ...p, city, _base: true });
    for (const f of b.foods || []) idx.food.set(f.id, { ...f, city, _base: true });
    for (const s of b.subs || []) idx.sub.set(s.id, { ...s, city, _base: true });
  }
  for (const r of recs.values()) {
    const m = idx[r.kind];
    if (!m) continue;
    const prev = m.get(r.id);
    m.set(r.id, prev ? { ...prev, ...r.data, _edited: true } : { ...r.data, id: r.id, _user: true });
  }
  // cidade de comidas/sub-lugares criados pelo usuário vem do lugar-pai
  for (const f of idx.food.values()) if (!f.city) f.city = idx.place.get(f.placeId)?.city;
  for (const s of idx.sub.values()) if (!s.city) s.city = idx.place.get(s.parentId)?.city;
  IDX = idx;
}

const visible = (x) => x && !x.hidden;
export const place = (id) => IDX.place.get(id);
export const food = (id) => IDX.food.get(id);
export const sub = (id) => IDX.sub.get(id);
export const cfg = (id) => IDX.cfg.get(id) || {};
// gastos (aba Gastos): registros cfg com id exp-…
export const expenses = () => [...IDX.cfg.values()].filter((x) => visible(x) && String(x.id || '').startsWith('exp-'));
export const getAny = (kind, id) => IDX[kind]?.get(id);

export function places({ city, cat } = {}) {
  let out = [...IDX.place.values()].filter(visible);
  if (city) out = out.filter((p) => p.city === city);
  if (cat) out = out.filter((p) => p.cat === cat || (p.also || []).includes(cat));
  return out;
}
export const foodsOf = (pid) => [...IDX.food.values()].filter((f) => visible(f) && f.placeId === pid).sort(byOrder);
export const subsOf = (pid) => [...IDX.sub.values()].filter((s) => visible(s) && s.parentId === pid).sort(byOrder);
export const allFoods = (city) => [...IDX.food.values()].filter((f) => visible(f) && (!city || f.city === city));
export const allSubs = (city) => [...IDX.sub.values()].filter((s) => visible(s) && (!city || s.city === city));
function byOrder(a, b) { return (a.order ?? (a._user ? 1e12 + (a.created || 0) : 0)) - (b.order ?? (b._user ? 1e12 + (b.created || 0) : 0)); }

// fotos de um dono (lugar, comida ou sub-lugar): base + do usuário
export function photosOf(kind, id) {
  const owner = getAny(kind, id);
  if (!owner) return [];
  const hide = new Set(owner.hidePhotos || []);
  const out = [];
  for (const p of owner.photos || []) {
    const key = 'b:' + p.src;
    if (!hide.has(key)) out.push({ ...p, key, base: true });
  }
  const mine = [...IDX.photo.values()].filter((p) => visible(p) && p.owner === id).sort((a, b) => (a.created || 0) - (b.created || 0));
  for (const p of mine) out.push({ ...p, key: p.id, user: true });
  if (owner.cover) {
    const i = out.findIndex((p) => p.key === owner.cover);
    if (i > 0) out.unshift(...out.splice(i, 1));
  }
  return out;
}
export const coverOf = (kind, id) => photosOf(kind, id)[0];

// ---------- roteiro ----------
export function itemsOn(date) {
  return [...IDX.it.values()].filter((i) => visible(i) && i.date === date).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}
export const allItems = () => [...IDX.it.values()].filter(visible);
export const dayInfo = (date) => IDX.day.get(date) || {};

export function trip() {
  const t = cfg('trip');
  return { madrid: t.madrid || { from: '', to: '' }, london: t.london || { from: '', to: '' } };
}
export function rates() {
  const r = cfg('rates');
  return { gbp: r.gbp ?? 7.4, eur: r.eur ?? 6.3 };
}

// ---------- gravação ----------
export async function put(kind, id, fields, { silent = false } = {}) {
  const key = kind + ':' + id;
  const now = Date.now();
  const r = recs.get(key) || { key, kind, id, data: {}, fts: {} };
  for (const [f, v] of Object.entries(fields)) { r.data[f] = v === undefined ? null : v; r.fts[f] = now; }
  r.updatedAt = now;
  r.dirty = true;
  recs.set(key, r);
  rebuild();
  await tx('records', 'readwrite', (st) => st.put(r));
  if (hooks.push) hooks.push(r, Object.keys(fields));
  if (!silent) emit({ type: 'local', key });
  return r;
}

export async function create(kind, data) {
  const id = uid(kind === 'place' ? 'p' : kind === 'food' ? 'f' : kind === 'sub' ? 's' : kind === 'it' ? 'i' : 'x');
  await put(kind, id, { ...data, created: Date.now() });
  return id;
}
export const remove = (kind, id) => put(kind, id, { hidden: true });

// desfaz uma edição: volta o campo ao conteúdo base (apaga do registro)
export async function revertField(kind, id, fields) {
  const upd = {};
  const b = baseOf(kind, id);
  for (const f of fields) upd[f] = b ? (b[f] ?? null) : null;
  return put(kind, id, upd);
}
export function baseOf(kind, id) {
  const list = kind === 'place' ? 'places' : kind === 'food' ? 'foods' : kind === 'sub' ? 'subs' : null;
  if (!list) return null;
  for (const c of Object.keys(CITIES)) {
    const x = (base[c]?.[list] || []).find((y) => y.id === id);
    if (x) return x;
  }
  return null;
}

// registros vindos da nuvem ou de um backup: mescla campo a campo
export async function applyRemote(docs, { fromBackup = false } = {}) {
  const changed = [];
  for (const d of docs) {
    if (!d || !d.key || !d.kind) continue;
    const r = recs.get(d.key) || { key: d.key, kind: d.kind, id: d.id, data: {}, fts: {} };
    let touched = false;
    const pushFields = [];
    for (const [f, ts] of Object.entries(d.fts || {})) {
      if (!(f in (d.data || {}))) continue;
      if ((r.fts[f] || 0) < ts) { r.data[f] = d.data[f]; r.fts[f] = ts; touched = true; if (fromBackup) pushFields.push(f); }
    }
    if (touched) {
      r.updatedAt = Math.max(r.updatedAt || 0, d.updatedAt || 0);
      if (fromBackup) r.dirty = true;
      recs.set(d.key, r);
      changed.push(r);
      if (fromBackup && hooks.push) hooks.push(r, pushFields);
    }
  }
  if (!changed.length) return 0;
  rebuild();
  await tx('records', 'readwrite', (st) => { for (const r of changed) st.put(r); });
  emit({ type: 'remote', keys: changed.map((r) => r.key) });
  return changed.length;
}

export async function markClean(key, updatedAt) {
  const r = recs.get(key);
  if (r && r.updatedAt === updatedAt && r.dirty) {
    r.dirty = false;
    await tx('records', 'readwrite', (st) => st.put(r));
  }
}
export const dirtyRecords = () => [...recs.values()].filter((r) => r.dirty);
// ao entrar numa viagem compartilhada pela primeira vez neste aparelho:
// tudo que já existe aqui precisa subir para ela
export async function markAllDirty() {
  const all = [...recs.values()];
  for (const r of all) r.dirty = true;
  if (all.length) await tx('records', 'readwrite', (st) => { for (const r of all) st.put(r); });
  return all.length;
}
export const allRecords = () => [...recs.values()];
export const record = (key) => recs.get(key);

// ---------- fotos do usuário ----------
async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* cai para <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function encode(bmp, max, quality, limitBytes) {
  const w0 = bmp.width, h0 = bmp.height;
  const s = Math.min(1, max / Math.max(w0, h0));
  const w = Math.round(w0 * s), hh = Math.round(h0 * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  c.getContext('2d').drawImage(bmp, 0, 0, w, hh);
  let q = quality, blob;
  for (let i = 0; i < 6; i++) {
    blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
    if (!limitBytes || blob.size <= limitBytes) break;
    q -= 0.1;
  }
  return { blob, w, h: hh };
}
export async function addPhotos(ownerKind, ownerId, files, onProgress) {
  const ids = [];
  let n = 0;
  for (const file of files) {
    if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) continue;
    try {
      const bmp = await loadBitmap(file);
      const full = await encode(bmp, 1600, 0.82, 880 * 1024);
      const thumb = await encode(bmp, 420, 0.74, 120 * 1024);
      if (bmp.close) bmp.close();
      const id = uid('ph');
      await putBlob(id + '_f', full.blob);
      await putBlob(id + '_t', thumb.blob);
      await setMeta('up:' + id, Date.now());
      await put('photo', id, { owner: ownerId, ownerKind, w: full.w, h: full.h, created: Date.now() + n }, { silent: true });
      ids.push(id);
      if (hooks.uploadPhoto) hooks.uploadPhoto(id);
    } catch (e) {
      console.error('foto', e);
    }
    n++;
    if (onProgress) onProgress(n, files.length);
  }
  emit({ type: 'local' });
  return ids;
}

const urlCache = new Map();
const inflight = new Map();
// endereço (URL) da foto: base -> arquivo do repositório; do usuário -> blob local (ou nuvem)
export function photoURL(p, size = 't') {
  if (p.t || p.f) return size === 't' ? (p.t || p.f) : (p.f || p.t); // foto do Wikimedia (carregada pelo celular)
  if (p.base) return `${p.src}-${size}.jpg`;
  return null;
}
export async function userPhotoURL(id, size = 't') {
  const key = id + '_' + size;
  if (urlCache.has(key)) return urlCache.get(key);
  if (inflight.has(key)) return inflight.get(key);
  const pr = (async () => {
    let b = await getBlob(key);
    if (!b && size === 'f') b = await getBlob(id + '_t');
    if (!b && hooks.fetchPhoto) {
      b = await hooks.fetchPhoto(id, size);
      if (b) await putBlob(key, b);
    }
    if (!b) return null;
    const u = URL.createObjectURL(b);
    urlCache.set(key, u);
    return u;
  })();
  inflight.set(key, pr);
  try { return await pr; } finally { inflight.delete(key); }
}

// endereços de todas as fotos base, miniatura e grande (para baixar offline)
export function allBasePhotoURLs() {
  const out = new Set();
  for (const city of Object.keys(CITIES)) {
    const b = base[city] || {};
    for (const list of [b.places, b.foods, b.subs]) for (const x of list || []) for (const p of x.photos || []) {
      const ph = { ...p, base: true };
      out.add(photoURL(ph, 't')); out.add(photoURL(ph, 'f'));
    }
  }
  return [...out];
}
export const userPhotoIds = () => [...IDX.photo.values()].filter(visible).map((p) => p.id);

// ---------- backup ----------
function blobToDataURL(b) {
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}
export async function exportBackup() {
  const records = [...recs.values()].map(({ dirty, ...r }) => r);
  const blobs = {};
  for (const id of userPhotoIds()) {
    for (const s of ['t', 'f']) {
      const b = await getBlob(id + '_' + s);
      if (b) blobs[id + '_' + s] = await blobToDataURL(b);
    }
  }
  return { app: 'viagem-madrid-londres', version: 1, exported: new Date().toISOString(), records, blobs };
}
export async function importBackup(json) {
  if (!json || json.app !== 'viagem-madrid-londres') throw new Error('Arquivo não é um backup deste app');
  let nb = 0;
  for (const [k, dataUrl] of Object.entries(json.blobs || {})) {
    if (await getBlob(k)) continue;
    const b = await (await fetch(dataUrl)).blob();
    await putBlob(k, b);
    await setMeta('up:' + k.replace(/_[tf]$/, ''), Date.now());
    nb++;
  }
  const n = await applyRemote(json.records || [], { fromBackup: true });
  if (hooks.uploadPhoto) for (const k of Object.keys(json.blobs || {})) if (k.endsWith('_f')) hooks.uploadPhoto(k.slice(0, -2));
  return { records: n, photos: nb };
}
