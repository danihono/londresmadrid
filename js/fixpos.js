// Lugares sem posição no mapa: procura todos de uma vez pelo endereço/nome (Nominatim,
// chamado pelo próprio celular, 1 busca por segundo) e salva lat/lng (sincroniza normal).
import { h, CITIES, toast, geocode, addressQueries, icon } from './util.js';
import * as store from './store.js';

const noPos = (p) => p.lat === null || p.lat === undefined || p.lat === '' || !Number.isFinite(Number(p.lat));
export const missingPos = (city) => store.places(city ? { city } : {}).filter(noPos);

const st = { running: false, done: 0, total: 0, notFound: [] };
const subs = new Set();
const emit = () => subs.forEach((fn) => fn({ ...st }));
export const posStatus = () => ({ ...st });
export function onPosStatus(fn) { subs.add(fn); return () => subs.delete(fn); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fixPositions(city) {
  if (st.running) return st;
  const list = missingPos(city);
  if (!list.length) { toast('Todos os lugares já estão no mapa'); return st; }
  Object.assign(st, { running: true, done: 0, total: list.length, notFound: [] });
  emit();
  let found = 0, first = true;
  try {
    for (const p of list) {
      const town = CITIES[p.city]?.label === 'Londres' ? 'London' : (CITIES[p.city]?.label || '');
      const name = (p.name || '').trim();
      const qs = [...(p.address ? addressQueries(p.address, CITIES[p.city]?.label) : []),
        name && p.address ? `${name}, ${p.address}` : null, name ? `${name}, ${town}` : null].filter(Boolean);
      let r = null;
      for (const q of [...new Set(qs)]) {
        if (!first) await sleep(1100); // limite do Nominatim: 1 busca por segundo
        first = false;
        try { r = await geocode([q], p.city); } catch (e) { r = null; if (!navigator.onLine) throw e; }
        if (r) break;
      }
      if (r) { await store.put('place', p.id, { lat: r.lat, lng: r.lng }); found++; }
      else st.notFound.push({ id: p.id, name: name || 'Sem nome' });
      st.done++;
      emit();
    }
    toast(found === list.length ? `${found} lugar${found === 1 ? '' : 'es'} colocado${found === 1 ? '' : 's'} no mapa`
      : `${found} de ${list.length} no mapa. Não achei: ${st.notFound.map((x) => x.name).join(', ')}`, null, 'map-pin');
  } catch (e) {
    toast('Sem internet agora. Tente de novo depois.');
  } finally {
    st.running = false;
    emit();
  }
  return st;
}

// botão/aviso reaproveitado no mapa e em Ajustes
export function fixPosButton(city, { cls = 'btn small' } = {}) {
  const b = h('button', { class: cls, type: 'button', onclick: () => fixPositions(city) });
  const draw = (s) => { b.disabled = s.running; b.replaceChildren(icon(s.running ? 'refresh-cw' : 'map-pin', 15), s.running ? `Procurando… ${s.done}/${s.total}` : 'Achar no mapa'); };
  draw(st);
  const off = onPosStatus(draw);
  b.cleanup = off;
  return b;
}
