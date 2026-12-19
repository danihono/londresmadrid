// Hospedagem de cada cidade: dado PRIVADO do app (fica no celular e vai pela sincronização
// do código da viagem). Nunca vai para os arquivos públicos do site.
import { h, CITIES, toast, geocode, addressQueries } from './util.js';
import * as store from './store.js';
import { icon, openSheet, confirmSheet, field, input, textarea, icSq } from './ui.js';

const ID = (city) => 'stay-' + city;

export function stayOf(city) {
  const s = store.cfg(ID(city));
  return s && !s.hidden && (s.address || s.lat != null) ? s : null;
}

export const telHref = (phone) => 'tel:' + String(phone || '').replace(/[^\d+]/g, '');

export function stayDirections(s) {
  const dest = s.address || `${s.lat},${s.lng}`;
  return 'https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=' + encodeURIComponent(dest);
}
export function stayMaps(s) {
  const q = s.lat != null ? `${s.lat},${s.lng}` : s.address;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado: ' + text); } catch (e) { toast(text); }
}

// linhas com andar, código da reserva (copia ao tocar) e telefone (liga ao tocar)
export function stayFacts(s) {
  return h('div', { class: 'stay-facts' },
    s.floor ? h('span', { class: 'sf' }, icon('building-2', 15), s.floor) : null,
    s.code ? h('button', { type: 'button', class: 'sf sf-btn', onclick: () => copy(s.code) }, icon('key-round', 15), h('b', null, s.code), icon('copy', 14)) : null,
    s.phone ? h('a', { class: 'sf sf-btn', href: telHref(s.phone) }, icon('phone', 15), s.phone) : null);
}

// cartão do Explorar
export function stayStrip(app, city) {
  const s = stayOf(city);
  if (!s) return null;
  return h('section', { class: 'stay-card' },
    h('div', { class: 'stay-head' },
      icSq('house', '#E8A92E', 'lg2 stay-ic'),
      h('div', { class: 'stay-body' },
        h('strong', null, s.name || 'Nossa hospedagem'),
        h('span', { class: 'muted small' }, s.address))),
    stayFacts(s),
    h('div', { class: 'stay-btns' },
      h('a', { class: 'btn small primary', href: stayDirections(s), target: '_blank', rel: 'noopener' }, icon('train-front-tunnel', 16), 'Como chegar'),
      s.lat != null ? h('a', { class: 'btn small', href: '#/mapa/casa' }, icon('map', 16), ' No mapa') : null,
      h('button', { class: 'btn small ghost', onclick: () => editStay(app, city) }, 'Editar')));
}

// formulário (Ajustes, mapa, Explorar)
export function editStay(app, city) {
  const s = store.cfg(ID(city));
  const C = CITIES[city];
  const f = {
    name: input(s.hidden ? '' : s.name, { placeholder: 'Ex.: Apartamento (Airbnb)' }),
    address: input(s.hidden ? '' : s.address, { placeholder: 'Rua, número, cidade, CEP' }),
    floor: input(s.hidden ? '' : s.floor, { placeholder: 'Ex.: 4º andar' }),
    code: input(s.hidden ? '' : s.code, { placeholder: 'Código de confirmação da reserva', autocapitalize: 'characters' }),
    phone: input(s.hidden ? '' : s.phone, { type: 'tel', placeholder: 'Ex.: +34 600 000 000' }),
    notes: textarea(s.hidden ? '' : s.notes, { rows: 3, placeholder: 'Check-in, senha da porta, Wi-Fi…' }),
    lat: input(s.hidden ? '' : s.lat ?? '', { inputmode: 'decimal', placeholder: 'latitude' }),
    lng: input(s.hidden ? '' : s.lng ?? '', { inputmode: 'decimal', placeholder: 'longitude' }),
  };
  const msg = h('span', { class: 'f-hint' });
  const geoBtn = h('button', { type: 'button', class: 'btn small', onclick: async () => {
    if (!f.address.value.trim()) { msg.textContent = 'Preencha o endereço primeiro'; return; }
    msg.textContent = 'Procurando…';
    try {
      const r = await geocode(addressQueries(f.address.value, C.label), city);
      if (!r) { msg.textContent = 'Não achei. Confira o endereço ou use "Estou aqui" quando chegar.'; return; }
      f.lat.value = r.lat; f.lng.value = r.lng; msg.replaceChildren(icon('circle-check', 14), ' ' + r.label);
    } catch (e) { msg.textContent = 'Sem internet agora'; }
  } }, icon('map-pin', 16), 'Pegar do endereço');
  const hereBtn = h('button', { type: 'button', class: 'btn small', onclick: () => {
    msg.textContent = 'Pegando localização…';
    navigator.geolocation.getCurrentPosition((pos) => {
      f.lat.value = pos.coords.latitude.toFixed(6); f.lng.value = pos.coords.longitude.toFixed(6); msg.replaceChildren(icon('circle-check', 14), ' Sua localização atual');
    }, () => { msg.textContent = 'Não consegui a localização'; }, { enableHighAccuracy: true, timeout: 10000 });
  } }, icon('crosshair', 16), 'Estou aqui');
  const err = h('p', { class: 'form-err' });
  const exists = !!stayOf(city);
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const address = f.address.value.trim();
    const lat = parseFloat(String(f.lat.value).replace(',', '.')), lng = parseFloat(String(f.lng.value).replace(',', '.'));
    if (!address && !(isFinite(lat) && isFinite(lng))) { err.textContent = 'Coloque o endereço.'; f.address.focus(); return; }
    await store.put('cfg', ID(city), {
      name: f.name.value.trim(), address, floor: f.floor.value.trim(), code: f.code.value.trim(), phone: f.phone.value.trim(),
      notes: f.notes.value.trim(), lat: isFinite(lat) ? lat : null, lng: isFinite(lng) ? lng : null, hidden: false,
    });
    sheet.close();
    toast('Hospedagem salva');
  } },
    field('Nome', f.name),
    field('Endereço', f.address),
    h('div', { class: 'grid2' }, field('Andar / apto', f.floor), field('Telefone', f.phone)),
    field('Código da reserva', f.code),
    field('Anotações', f.notes),
    h('fieldset', { class: 'fs' }, h('legend', null, icon('map', 18), 'Posição no mapa'),
      h('div', { class: 'grid2' }, f.lat, f.lng),
      h('div', { class: 'row-btns left' }, geoBtn, hereBtn), msg),
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, 'Salvar'),
      exists ? h('button', { class: 'btn ghost danger', type: 'button', onclick: async () => {
        if (!(await confirmSheet('Remover a hospedagem de ' + C.label + '?', { ok: 'Remover' }))) return;
        await store.put('cfg', ID(city), { hidden: true });
        sheet.close();
        toast('Hospedagem removida');
      } }, 'Remover') : null));
  const sheet = openSheet({ title: 'Hospedagem em ' + C.label, body: form, tall: true });
  return sheet;
}

// ---------- link de importação (dados depois do #, que não vão para o servidor) ----------
export function decodePayload(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

export async function importStays(b64) {
  const data = decodePayload(b64);
  const saved = [], missing = [];
  for (const city of Object.keys(CITIES)) {
    const s = data && data[city];
    if (!s || !s.address) continue;
    const rec = { name: s.name || '', address: s.address, floor: s.floor || '', code: s.code || '', phone: s.phone || '', notes: s.notes || '', hidden: false };
    let lat = isFinite(s.lat) ? +s.lat : null, lng = isFinite(s.lng) ? +s.lng : null;
    if (lat == null) {
      try {
        const r = await geocode(addressQueries(s.address, CITIES[city].label), city);
        if (r) { lat = r.lat; lng = r.lng; }
      } catch (e) { /* sem internet: fica sem posição, dá para buscar depois */ }
    }
    if (lat == null) missing.push(city);
    await store.put('cfg', ID(city), { ...rec, lat, lng });
    saved.push(city);
  }
  return { saved, missing };
}
