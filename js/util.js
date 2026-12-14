// Utilidades gerais: criação de elementos, datas, preços, categorias.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// h('div', {class: 'x', onclick: fn}, 'texto', outroNo, [lista])
export function h(tag, attrs, ...kids) {
  const el = tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'g' || tag === 'line' || tag === 'polyline'
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && !(el instanceof SVGElement) && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false || k === '') continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function uid(prefix = 'u') {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function debounce(fn, ms = 400) {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.flush = (...a) => { clearTimeout(t); fn(...a); };
  return d;
}

export function norm(s) {
  return (s || '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// ---------- categorias e cidades ----------
export const CATS = {
  pontos: { label: 'Pontos turísticos', short: 'Pontos', emoji: '🏛️', color: '#B3122E' },
  passeios: { label: 'Passeios', short: 'Passeios', emoji: '🎡', color: '#1F6FB2' },
  natal: { label: 'Mercados de Natal', short: 'Natal', emoji: '🎄', color: '#0E7A45' },
  restaurantes: { label: 'Restaurantes', short: 'Comer', emoji: '🍽️', color: '#D4792A' },
  onedirection: { label: 'One Direction', short: '1D', emoji: '🎤', color: '#7A3FA6' },
};
export const CAT_IDS = Object.keys(CATS);

export const CITIES = {
  madrid: { label: 'Madrid', cur: '€', code: 'EUR', flag: '🇪🇸', center: [40.4168, -3.7038], zoom: 14, hero: 'img/hero/madrid.jpg', heroPos: '58% 40%' },
  london: { label: 'Londres', cur: '£', code: 'GBP', flag: '🇬🇧', center: [51.5072, -0.1276], zoom: 13, hero: 'img/hero/london.jpg' },
};

// ---------- datas ----------
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => toISO(new Date());
export function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
export function dateRange(from, to) {
  const out = [];
  if (!from || !to || from > to) return out;
  for (let d = from; d <= to && out.length < 120; d = addDays(d, 1)) out.push(d);
  return out;
}
export function fmtDay(iso, long = false) {
  const d = parseISO(iso);
  return long
    ? `${WD[d.getDay()]}, ${d.getDate()} de ${MO[d.getMonth()]}`
    : `${WD[d.getDay()]} ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const weekday = (iso) => WD[parseISO(iso).getDay()];
export function fmtMD(md) { // "11-19" -> "19/nov"
  if (!md) return '';
  const [m, d] = md.split('-').map(Number);
  return `${d}/${MO[m - 1]}`;
}
export function daysUntil(iso) {
  const a = parseISO(todayISO()), b = parseISO(iso);
  return Math.round((b - a) / 86400000);
}

// temporada {from:"11-19", to:"01-03"} — aberto na data?
export function inSeason(season, iso) {
  if (!season || !season.from || !season.to || !iso) return null;
  const md = iso.slice(5);
  return season.from <= season.to ? (md >= season.from && md <= season.to) : (md >= season.from || md <= season.to);
}
export function seasonText(season) {
  if (!season) return '';
  if (season.label) return season.label;
  return `${fmtMD(season.from)} a ${fmtMD(season.to)}`;
}

// ---------- horas ----------
export const toMin = (hhmm) => { if (!hhmm) return null; const [a, b] = hhmm.split(':').map(Number); return a * 60 + (b || 0); };
export const fromMin = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export function fmtDur(min) {
  if (!min && min !== 0) return '';
  if (min < 60) return `${min} min`;
  const hh = Math.floor(min / 60), mm = min % 60;
  return mm ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`;
}

// ---------- preço e conversão ----------
const NUM = /(\d+(?:[.,]\d{1,2})?)/;
const RX = new RegExp(String.raw`([£€])\s?` + NUM.source + String.raw`(?:\s?(?:–|-|a|até)\s?[£€]?\s?` + NUM.source + ')?|' + NUM.source + String.raw`\s?([£€])`, 'g');
const toNum = (s) => parseFloat(s.replace(',', '.'));
export function priceBRL(price, rates) {
  if (!price || !rates) return '';
  const vals = [];
  for (const m of String(price).matchAll(RX)) {
    const cur = m[1] || m[5];
    const rate = cur === '£' ? rates.gbp : rates.eur;
    if (!rate) continue;
    if (m[2]) { vals.push(toNum(m[2]) * rate); if (m[3]) vals.push(toNum(m[3]) * rate); }
    else if (m[4]) vals.push(toNum(m[4]) * rate);
  }
  if (!vals.length || Math.max(...vals) === 0) return '';
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const f = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  return lo === hi ? '≈ ' + f(lo) : `≈ ${f(lo)}–${Math.round(hi).toLocaleString('pt-BR')}`;
}
export const isFree = (p) => /gr[aá]tis|free|gratuit|^\s*[£€]?\s?0([.,]00?)?\s*[£€]?\s*$/i.test(p?.price || '') || (p?.tags || []).includes('gratis');

// ---------- links de mapa ----------
export function mapsQuery(p) {
  return [p.name, p.address].filter(Boolean).join(', ');
}
export function gmapsLink(p) {
  if (p.address || p.name) return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapsQuery(p));
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
}
export function directionsLink(p) {
  const dest = p.address ? mapsQuery(p) : `${p.lat},${p.lng}`;
  return 'https://www.google.com/maps/dir/?api=1&travelmode=transit&destination=' + encodeURIComponent(dest);
}

// ---------- endereço -> posição (Nominatim, chamado pelo próprio celular) ----------
export async function geocode(queries, city) {
  const cc = city === 'london' ? 'gb' : 'es';
  for (const q of [...new Set(queries.filter(Boolean))]) {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=${cc}&q=${encodeURIComponent(q)}`)).json();
    if (r.length) return { lat: +(+r[0].lat).toFixed(6), lng: +(+r[0].lon).toFixed(6), label: r[0].display_name.split(',').slice(0, 3).join(',') };
  }
  return null;
}
// tentativas: endereço completo; rua + CEP; só o CEP (CEP do Reino Unido ou da Espanha)
export function addressQueries(address, cityLabel) {
  const a = String(address || '').trim();
  const parts = a.split(',').map((x) => x.trim()).filter(Boolean);
  const pc = (a.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i) || a.match(/\b\d{5}\b/) || [])[0];
  const out = [a];
  if (cityLabel && !a.toLowerCase().includes(cityLabel.toLowerCase()) && !/london|madrid/i.test(a)) out.push(a + ', ' + (cityLabel === 'Londres' ? 'London' : cityLabel));
  if (pc && parts.length > 1) out.push(parts[0] + ', ' + pc);
  if (pc) out.push(pc);
  return [...new Set(out)];
}

export function distKm(a, b) {
  const R = 6371, toR = (x) => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
export const fmtKm = (km) => km < 1 ? `${Math.round(km * 1000 / 10) * 10} m` : `${km.toFixed(1).replace('.', ',')} km`;

// ---------- toast ----------
let toastTimer;
export function toast(msg, action) {
  const el = document.getElementById('toast');
  el.replaceChildren(h('span', null, msg));
  if (action) el.append(h('button', { onclick: () => { el.classList.remove('show'); action.fn(); } }, action.label));
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 8000 : 2600);
}

// texto com quebras de linha e links clicáveis
export function richText(text) {
  const frag = document.createDocumentFragment();
  const parts = String(text || '').split(/\n{2,}/);
  for (const para of parts) {
    const p = h('p');
    const lines = para.split('\n');
    lines.forEach((ln, i) => {
      const bits = ln.split(/(https?:\/\/[^\s)]+)/g);
      for (const b of bits) {
        if (/^https?:\/\//.test(b)) p.append(h('a', { href: b, target: '_blank', rel: 'noopener' }, b.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)));
        else if (b) p.append(b);
      }
      if (i < lines.length - 1) p.append(h('br'));
    });
    frag.append(p);
  }
  return frag;
}
