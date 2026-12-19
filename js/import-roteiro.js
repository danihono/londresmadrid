// Importar um roteiro pronto (link com os dados depois do #, que não vão para o servidor).
// Formato: JSON comprimido (deflate-raw) em base64url:
//   { v, src, name, city, trip:{london:{from,to}}, days:{data: título}, items:[{id, type, date, ...}] }
// Os itens têm id fixo: abrir o mesmo link de novo atualiza, não duplica.
import { h, CITIES, toast, fmtDay, icon } from './util.js';
import * as store from './store.js';
import { confirmSheet } from './ui.js';

async function decode(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = Uint8Array.from(atob(s + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  if (!('DecompressionStream' in window)) throw new Error('Este navegador é antigo demais para abrir o link (atualize o iOS).');
  const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}

export async function importRoteiro(b64) {
  const data = await decode(b64);
  if (!data || !Array.isArray(data.items) || !data.items.length) throw new Error('Link sem roteiro');
  const dates = [...new Set(data.items.map((i) => i.date))].sort();
  const newIds = new Set(data.items.map((i) => i.id));
  const old = store.allItems().filter((i) => dates.includes(i.date) && !newIds.has(i.id));
  const acts = data.items.filter((i) => i.type !== 'move').length;
  const moves = data.items.length - acts;
  const ok = await confirmSheet(`Importar "${data.name || 'roteiro'}"?`, {
    ok: 'Importar', danger: false,
    detail: `${dates.length} dias (${fmtDay(dates[0], true)} a ${fmtDay(dates[dates.length - 1], true)}): ${acts} atividades e ${moves} trajetos.`
      + (old.length ? ` As ${old.length} atividade(s) que já estão nesses dias vão ser substituídas (dá para desfazer).` : ''),
  });
  if (!ok) return null;
  const prevTitles = Object.keys(data.days || {}).map((d) => [d, store.dayInfo(d).title || null]);

  // datas da cidade: só amplia, sem mexer na outra cidade
  const t = store.trip();
  let tripChanged = false;
  for (const [city, r] of Object.entries(data.trip || {})) {
    if (!CITIES[city] || !r.from || !r.to) continue;
    const cur = t[city];
    const from = cur.from && cur.from < r.from ? cur.from : r.from;
    const to = cur.to && cur.to > r.to ? cur.to : r.to;
    if (from !== cur.from || to !== cur.to) { t[city] = { from, to }; tripChanged = true; }
  }
  if (tripChanged) await store.put('cfg', 'trip', { madrid: t.madrid, london: t.london });

  for (const i of old) await store.put('it', i.id, { hidden: true }, { silent: true });
  for (const { id, ...it } of data.items) {
    const fields = { placeId: null, title: null, emoji: null, icon: null, end: null, dur: null, legs: null, note: '', ...it, hidden: false };
    if (!store.allItems().some((x) => x.id === id)) fields.created = Date.now();
    await store.put('it', id, fields, { silent: true });
  }
  for (const [date, title] of Object.entries(data.days || {})) await store.put('day', date, { title }, { silent: true });
  await store.put('cfg', 'lastImport', { src: data.src || '', at: Date.now() }); // dispara o re-desenho
  return { dates, acts, moves, old: old.map((i) => i.id), ids: [...newIds], name: data.name, prevTitles };
}

export async function undoImport(res) {
  for (const id of res.ids) await store.put('it', id, { hidden: true }, { silent: true });
  for (const id of res.old) await store.put('it', id, { hidden: false }, { silent: true });
  for (const [d, title] of res.prevTitles) await store.put('day', d, { title }, { silent: true });
  await store.put('cfg', 'lastImport', { src: '', at: Date.now() });
}

export function importRoteiroView(b64, { stack }) {
  const el = h('div', { class: 'empty-page' }, icon('calendar-days', 34), h('p', null, 'Lendo o roteiro…'));
  el.update = () => {};
  if (importRoteiroView.busy) return el;
  importRoteiroView.busy = true;
  importRoteiro(b64).then((res) => {
    stack.length = 0;
    if (!res) { location.replace('#/roteiro'); return; }
    location.replace('#/roteiro/' + res.dates[0]);
    toast(`Roteiro importado (${res.acts + res.moves} itens)`, { label: 'Desfazer', fn: async () => { await undoImport(res); toast('Importação desfeita'); } }, 'calendar-check');
  }).catch((e) => {
    console.error(e);
    stack.length = 0;
    location.replace('#/roteiro');
    toast(e && /navegador/.test(e.message) ? e.message : 'Não consegui ler esse link.');
  }).finally(() => { importRoteiroView.busy = false; });
  return el;
}
