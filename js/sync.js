// Sincronização entre os celulares via Firebase (Firestore + login por e-mail/senha).
// Sem configuração (js/firebase-config.js vazio) o app funciona só no aparelho.
// Coleções:
//   records/{kind:id} -> { key, kind, id, data:{campo:valor}, fts:{campo:hora}, updatedAt, by }
//   photos/{fotoId}_t e photos/{fotoId}_f -> { b: Bytes (JPEG), owner, at }
import * as store from './store.js';
import { FIREBASE_CONFIG } from './firebase-config.js';

let fb = null, auth = null, db = null, user = null, unsub = null;
const listeners = new Set();
const st = { configured: false, ready: false, user: null, online: navigator.onLine, pending: 0, lastSync: null, error: '', photosPending: 0 };

export const status = () => ({ ...st });
export function onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function notify() { st.user = user ? { email: user.email, uid: user.uid } : null; for (const fn of listeners) fn(status()); }

window.addEventListener('online', () => { st.online = true; notify(); if (user) flushPhotos(); });
window.addEventListener('offline', () => { st.online = false; notify(); });

export async function init() {
  st.configured = !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
  store.setHooks({ push, uploadPhoto, fetchPhoto });
  if (!st.configured) { notify(); return; }
  try {
    fb = await import('../vendor/firebase.js');
    const app = fb.initializeApp(FIREBASE_CONFIG);
    auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
    try {
      db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    } catch (e) {
      console.warn('cache offline do Firestore indisponível', e);
      db = fb.initializeFirestore(app, {});
    }
    if (FIREBASE_CONFIG.useEmulator) { // só para testes locais
      fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fb.connectFirestoreEmulator(db, '127.0.0.1', 8085);
    }
    st.ready = true;
    fb.onAuthStateChanged(auth, (u) => {
      user = u;
      if (u) start(); else stop();
      notify();
    });
  } catch (e) {
    console.error(e);
    st.error = 'Não consegui iniciar o Firebase: ' + (e.message || e);
    notify();
  }
}

export async function login(email, pass) {
  if (!auth) throw new Error('Sincronização não configurada');
  await fb.signInWithEmailAndPassword(auth, email.trim(), pass);
}
export async function logout() { if (auth) await fb.signOut(auth); }

function start() {
  stop();
  st.error = '';
  unsub = fb.onSnapshot(fb.collection(db, 'records'), { includeMetadataChanges: true }, (snap) => {
    const docs = [];
    for (const ch of snap.docChanges()) if (ch.type !== 'removed') docs.push(ch.doc.data());
    if (docs.length) store.applyRemote(docs);
    st.pending = snap.metadata.hasPendingWrites ? 1 : 0;
    if (!snap.metadata.fromCache) st.lastSync = Date.now();
    notify();
  }, (err) => {
    console.error(err);
    st.error = err.code === 'permission-denied' ? 'Sem permissão no Firestore (confira as regras e a conta).' : (err.message || String(err));
    notify();
  });
  // envia o que foi feito antes de entrar (ou offline com o app fechado)
  for (const r of store.dirtyRecords()) push(r, Object.keys(r.data));
  flushPhotos();
}
function stop() { if (unsub) { unsub(); unsub = null; } }

function push(r, fields) {
  if (!user || !db) return;
  const data = {}, fts = {};
  for (const f of fields) { data[f] = r.data[f] ?? null; fts[f] = r.fts[f] || Date.now(); }
  const doc = { key: r.key, kind: r.kind, id: r.id, data, fts, updatedAt: r.updatedAt, by: user.email || user.uid };
  const mergeFields = ['key', 'kind', 'id', 'updatedAt', 'by', ...fields.flatMap((f) => [new fb.FieldPath('data', f), new fb.FieldPath('fts', f)])];
  const ref = fb.doc(db, 'records', r.key);
  const upd = r.updatedAt;
  fb.setDoc(ref, doc, { mergeFields })
    .then(() => store.markClean(r.key, upd))
    .catch((e) => { console.error('push', e); st.error = e.code === 'permission-denied' ? 'Sem permissão para gravar (confira as regras).' : (e.message || String(e)); notify(); });
}

async function uploadPhoto(id) {
  if (!user || !db || !navigator.onLine) return;
  try {
    for (const s of ['t', 'f']) {
      const b = await store.getBlob(id + '_' + s);
      if (!b) continue;
      const bytes = fb.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer()));
      await fb.setDoc(fb.doc(db, 'photos', id + '_' + s), { b: bytes, at: Date.now(), by: user.email || user.uid });
    }
    await store.delMeta('up:' + id);
  } catch (e) {
    console.error('upload foto', e);
  }
  countPending();
}
let flushing = false;
async function flushPhotos() {
  if (flushing || !user) return;
  flushing = true;
  try {
    const keys = (await store.allMetaKeys()).filter((k) => String(k).startsWith('up:'));
    for (const k of keys) await uploadPhoto(k.slice(3));
  } finally { flushing = false; countPending(); }
}
async function countPending() {
  st.photosPending = (await store.allMetaKeys()).filter((k) => String(k).startsWith('up:')).length;
  notify();
}

async function fetchPhoto(id, size) {
  if (!user || !db) return null;
  try {
    let snap = await fb.getDoc(fb.doc(db, 'photos', id + '_' + size));
    if (!snap.exists() && size === 'f') snap = await fb.getDoc(fb.doc(db, 'photos', id + '_t'));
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
