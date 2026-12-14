// Sincronização entre os celulares via Firebase Firestore, sem login.
// Os dois aparelhos usam o mesmo "código da viagem" (20 caracteres aleatórios):
// ele faz parte do caminho dos documentos, e as regras só aceitam caminhos com
// um código válido, sem permitir listar viagens. Quem tem o código vê e edita.
// Sem configuração (js/firebase-config.js vazio) o app funciona só no aparelho.
// Coleções:
//   trips/{código}/records/{kind:id} -> { key, kind, id, data:{campo:valor}, fts:{campo:hora}, updatedAt }
//   trips/{código}/photos/{fotoId}_t e _f -> { b: Bytes (JPEG), at }
import * as store from './store.js';
import { FIREBASE_CONFIG } from './firebase-config.js';

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem 0/O, 1/I/L
const CODE_LEN = 20;
const CODE_RX = /^[2-9A-HJ-NP-Z]{20}$/;
const META_KEY = 'tripCode';

let fb = null, db = null, code = null, unsub = null;
// o que a nuvem já tem: key -> { campo: hora } (para não sobrescrever campo mais novo)
const remoteFts = new Map();
let synced = false; // já recebeu a viagem do servidor nesta conexão
const listeners = new Set();
const st = { configured: false, ready: false, code: null, online: navigator.onLine, pending: 0, lastSync: null, error: '', photosPending: 0 };

export const status = () => ({ ...st });
export function onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { st.code = code; for (const fn of listeners) fn(status()); }

window.addEventListener('online', () => { st.online = true; notify(); if (code) flushPhotos(); });
window.addEventListener('offline', () => { st.online = false; notify(); });

// ---------- código da viagem ----------
export function normalizeCode(s) {
  return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}
export const isValidCode = (s) => CODE_RX.test(normalizeCode(s));
export function formatCode(c) { return (c || '').match(/.{1,5}/g)?.join('-') || ''; }
function randomCode() {
  const out = [];
  const buf = new Uint8Array(CODE_LEN);
  crypto.getRandomValues(buf);
  for (const b of buf) out.push(ALPHABET[b & 31]); // 256 é múltiplo de 32: sem viés
  return out.join('');
}

export async function init() {
  st.configured = !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
  store.setHooks({ push, uploadPhoto, fetchPhoto });
  if (!st.configured) { notify(); return; }
  try {
    fb = await import('../vendor/firebase.js');
    const app = fb.initializeApp(FIREBASE_CONFIG);
    try {
      db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    } catch (e) {
      console.warn('cache offline do Firestore indisponível', e);
      db = fb.initializeFirestore(app, {});
    }
    if (FIREBASE_CONFIG.useEmulator) fb.connectFirestoreEmulator(db, '127.0.0.1', 8085); // só para testes locais
    st.ready = true;
    const saved = await store.getMeta(META_KEY);
    if (saved && CODE_RX.test(saved)) { code = saved; start(); }
    notify();
  } catch (e) {
    console.error(e);
    st.error = 'Não consegui iniciar o Firebase: ' + (e.message || e);
    notify();
  }
}

// cria uma viagem nova e já conecta este aparelho a ela
export async function createCode() { return connect(randomCode()); }

// conecta este aparelho à viagem do código; o que já existe aqui é juntado a ela
export async function connect(input) {
  if (!db) throw new Error('A sincronização não está configurada.');
  const c = normalizeCode(input);
  if (!CODE_RX.test(c)) throw new Error('Código inválido. Confira se copiou os 20 caracteres.');
  if (c === code) return c;
  stop();
  code = c;
  await store.setMeta(META_KEY, c);
  await store.markAllDirty();
  for (const id of store.userPhotoIds()) {
    if ((await store.getBlob(id + '_t')) || (await store.getBlob(id + '_f'))) await store.setMeta('up:' + id, 1);
  }
  start();
  notify();
  return c;
}

// para de sincronizar neste aparelho (os dados continuam aqui)
export async function disconnect() {
  stop();
  code = null;
  st.lastSync = null; st.pending = 0; st.error = '';
  await store.delMeta(META_KEY);
  notify();
}

const recCol = () => fb.collection(db, 'trips', code, 'records');
const photoDoc = (name) => fb.doc(db, 'trips', code, 'photos', name);

function denied(e) {
  return e && e.code === 'permission-denied' ? 'O Firebase recusou (confira as regras coladas no console).' : (e && (e.message || String(e))) || 'Erro';
}

function start() {
  stop();
  st.error = '';
  remoteFts.clear();
  synced = false;
  const mine = code;
  unsub = fb.onSnapshot(recCol(), { includeMetadataChanges: true }, (snap) => {
    if (code !== mine) return;
    const docs = [], confirmed = [];
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') continue;
      const d = ch.doc.data();
      if (!d || !d.key) continue;
      docs.push(d);
      remoteFts.set(d.key, d.fts || {});
      if (!ch.doc.metadata.hasPendingWrites) confirmed.push(d.key);
    }
    if (docs.length) store.applyRemote(docs);
    // conserto: se a nuvem ficou com um campo mais velho do que o deste aparelho
    // (ex.: o outro celular voltou da internet com uma edição antiga), reenvia o nosso
    if (synced) for (const key of confirmed) { const r = store.record(key); if (r) push(r, Object.keys(r.data)); }
    st.pending = snap.metadata.hasPendingWrites ? 1 : 0;
    if (!snap.metadata.fromCache) {
      st.lastSync = Date.now(); st.error = '';
      // primeira resposta do servidor: agora dá para enviar o que ficou pendente
      // (só os campos em que este aparelho tem a versão mais nova)
      if (!synced) { synced = true; pushDirty(); }
    }
    notify();
  }, (err) => {
    console.error(err);
    st.error = denied(err);
    notify();
  });
  flushPhotos();
}
function stop() { if (unsub) { unsub(); unsub = null; } }

function pushDirty() {
  for (const r of store.dirtyRecords()) {
    const fields = newerFields(r, Object.keys(r.data));
    if (fields.length) push(r, fields); else store.markClean(r.key, r.updatedAt);
  }
}
function newerFields(r, fields) {
  const rf = remoteFts.get(r.key) || {};
  return fields.filter((f) => (r.fts[f] || 0) > (rf[f] || 0));
}

function push(r, fields) {
  if (!code || !db) return;
  fields = newerFields(r, fields);
  if (!fields.length) return;
  const data = {}, fts = {};
  for (const f of fields) { data[f] = r.data[f] ?? null; fts[f] = r.fts[f] || Date.now(); }
  const doc = { key: r.key, kind: r.kind, id: r.id, data, fts, updatedAt: r.updatedAt };
  const mergeFields = ['key', 'kind', 'id', 'updatedAt', ...fields.flatMap((f) => [new fb.FieldPath('data', f), new fb.FieldPath('fts', f)])];
  const ref = fb.doc(recCol(), r.key);
  const upd = r.updatedAt;
  // antes da primeira resposta do servidor o registro pode ter outros campos
  // pendentes: só marca como enviado depois que pushDirty conferiu tudo
  const full = synced;
  fb.setDoc(ref, doc, { mergeFields })
    .then(() => { if (full) store.markClean(r.key, upd); })
    .catch((e) => { console.error('push', e); st.error = denied(e); notify(); });
}

async function uploadPhoto(id) {
  if (!code || !db || !navigator.onLine) return;
  try {
    for (const s of ['t', 'f']) {
      const b = await store.getBlob(id + '_' + s);
      if (!b) continue;
      const bytes = fb.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer()));
      await fb.setDoc(photoDoc(id + '_' + s), { b: bytes, at: Date.now() });
    }
    await store.delMeta('up:' + id);
  } catch (e) {
    console.error('upload foto', e);
  }
  countPending();
}
let flushing = false;
async function flushPhotos() {
  if (flushing || !code) return;
  flushing = true;
  try {
    const keys = (await store.allMetaKeys()).filter((k) => String(k).startsWith('up:'));
    for (const k of keys) { if (!code) break; await uploadPhoto(k.slice(3)); }
  } finally { flushing = false; countPending(); }
}
async function countPending() {
  st.photosPending = (await store.allMetaKeys()).filter((k) => String(k).startsWith('up:')).length;
  notify();
}

async function fetchPhoto(id, size) {
  if (!code || !db) return null;
  try {
    let snap = await fb.getDoc(photoDoc(id + '_' + size));
    if (!snap.exists() && size === 'f') snap = await fb.getDoc(photoDoc(id + '_t'));
    if (!snap.exists()) return null;
    return new Blob([snap.data().b.toUint8Array()], { type: 'image/jpeg' });
  } catch (e) {
    return null;
  }
}

export async function downloadAllUserPhotos(onProgress) {
  const ids = store.userPhotoIds();
  let n = 0;
  for (const id of ids) {
    for (const s of ['t', 'f']) {
      if (!(await store.getBlob(id + '_' + s))) {
        const b = await fetchPhoto(id, s);
        if (b) await store.putBlob(id + '_' + s, b);
      }
    }
    onProgress && onProgress(++n, ids.length);
  }
  return ids.length;
}
export { flushPhotos };
