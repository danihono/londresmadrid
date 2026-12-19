// Início do app: rotas, troca de cidade, tema, service worker.
import { h, $, CITIES, toast } from './util.js';
import * as store from './store.js';
import * as sync from './sync.js';
import { icon, closeAllSheets, flag } from './ui.js';
import { homeView, listView } from './views/explore.js';
import { placeView, foodView, subView } from './views/place.js';
import { mapView } from './views/map.js';
import { roteiroView } from './views/roteiro.js';
import { settingsView } from './views/settings.js';
import { gastosView } from './views/gastos.js';
import { importStays } from './stay.js';
import { importRoteiroView } from './import-roteiro.js';

const app = {
  city: localStorage.getItem('city') || 'london',
  ui: { filters: {}, homeQuery: '', lastDay: null },
  installPrompt: null,
  setCity(c, { silent = false } = {}) {
    if (!CITIES[c] || c === this.city) return;
    this.city = c;
    localStorage.setItem('city', c);
    document.documentElement.dataset.city = c; // tom do fundo (orbs) de cada cidade
    drawCitySwitch();
    if (!silent) render();
  },
  back(fallback) {
    if (stack.length > 1) history.back();
    else location.hash = fallback || '#/explorar';
  },
  applyTheme() {
    const t = localStorage.getItem('theme') || 'auto';
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0B0B0F' : '#F4EFE6');
  },
  checkUpdate: (manual) => checkUpdate(manual),
};
window.__app = app;

// ---------- rotas ----------
const ROUTES = [
  [/^\/?(explorar)?$/, 'explorar', () => homeView(app)],
  [/^\/lista\/([\w-]+)$/, 'explorar', (m) => listView(app, m[1])],
  [/^\/lugar\/([\w-]+)$/, 'detail', (m) => placeView(app, m[1])],
  [/^\/comida\/([\w-]+)$/, 'detail', (m) => foodView(app, m[1])],
  [/^\/sub\/([\w-]+)$/, 'detail', (m) => subView(app, m[1])],
  [/^\/mapa$/, 'mapa', () => mapView(app, 'all')],
  [/^\/mapa\/(dia|lugar)\/([\w-]+)$/, 'mapa', (m) => mapView(app, m[1], m[2])],
  [/^\/mapa\/casa$/, 'mapa', () => mapView(app, 'casa')],
  [/^\/hospedagem\/importar\/([\w-]+)$/, 'ajustes', (m) => importView(m[1])],
  [/^\/roteiro\/importar\/([\w-]+)$/, 'roteiro', (m) => importRoteiroView(m[1], { stack })],
  [/^\/roteiro(?:\/(\d{4}-\d{2}-\d{2}))?$/, 'roteiro', (m) => roteiroView(app, m[1])],
  [/^\/gastos$/, 'gastos', () => gastosView(app)],
  [/^\/ajustes$/, 'ajustes', () => settingsView(app)],
];

// link com a hospedagem depois do # (não vai para o servidor): salva e tira da barra/histórico
let importing = false;
function importView(b64) {
  const el = h('div', { class: 'empty-page' }, icon('house', 34), h('p', null, 'Adicionando a hospedagem…'));
  el.update = () => {}; // salvar dispara re-desenho: não importar de novo
  if (importing) return el;
  importing = true;
  importStays(b64).finally(() => { importing = false; }).then(({ saved, missing }) => {
    stack.length = 0;
    location.replace('#/mapa/casa');
    if (!saved.length) toast('O link não tinha hospedagem.');
    else if (missing.length) toast('Hospedagem adicionada. Não achei no mapa: ' + missing.map((c) => CITIES[c].label).join(', ') + ' (veja em Ajustes).', null, 'house');
    else toast('Hospedagem adicionada: ' + saved.map((c) => CITIES[c].label).join(' e '), null, 'house');
  }).catch((e) => {
    console.error(e);
    stack.length = 0;
    location.replace('#/ajustes');
    toast('Não consegui ler esse link.');
  });
  return el;
}

let current = null, currentPath = null, pendingRender = false;
const stack = [location.hash || '#/explorar'];
const scrollPos = new Map();

function render() {
  const path = decodeURIComponent(location.hash.replace(/^#/, '')) || '/explorar';
  let route = ROUTES.find(([rx]) => rx.test(path));
  if (!route) { location.replace('#/explorar'); return; }
  const [rx, tab, fn] = route;
  const same = path === currentPath;
  if (currentPath) scrollPos.set(currentPath, window.scrollY);
  if (current?.cleanup) current.cleanup();
  const el = fn(path.match(rx));
  current = el;
  currentPath = path;
  const view = $('#view');
  if (!same) { el.classList.add('enter'); setTimeout(() => el.classList.remove('enter'), 900); } // animação só ao abrir a tela
  view.replaceChildren(el);
  document.body.dataset.tab = tab;
  document.body.classList.toggle('is-map', tab === 'mapa');
  document.body.classList.remove('tabs-mini');
  for (const a of document.querySelectorAll('.tabbar a')) a.classList.toggle('on', a.dataset.tab === (tab === 'detail' ? lastTab : tab));
  if (tab !== 'detail') lastTab = tab;
  const y = same ? scrollPos.get(path) : (backNav ? scrollPos.get(path) : 0);
  window.scrollTo(0, y || 0);
  backNav = false;
  onScroll();
}

// rolagem: desfoque no topo, barra de abas encolhe ao descer, foto do início com paralaxe
let lastY = 0, scrollTick = false;
function onScroll() {
  const y = window.scrollY;
  const b = document.body;
  b.classList.toggle('scrolled', y > 8);
  if (y > lastY + 6 && y > 140) b.classList.add('tabs-mini');
  else if (y < lastY - 6 || y < 60) b.classList.remove('tabs-mini');
  lastY = y;
  const hero = document.querySelector('.hero.has-photo');
  if (hero) { hero.style.setProperty('--sy', Math.max(0, Math.min(y, 600))); hero.style.setProperty('--pull', Math.max(0, -y)); }
}
window.addEventListener('scroll', () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => { scrollTick = false; onScroll(); });
}, { passive: true });
let lastTab = 'explorar', backNav = false;

// pilha própria de navegação: sabe se foi "voltar" (para restaurar a rolagem)
window.addEventListener('hashchange', () => {
  const hsh = location.hash || '#/explorar';
  if (stack.length > 1 && stack[stack.length - 2] === hsh) { stack.pop(); backNav = true; }
  else stack.push(hsh);
  if (stack.length > 60) stack.splice(0, stack.length - 60);
  closeAllSheets();
  render();
});

// re-desenha quando os dados mudam (sem atrapalhar quem está digitando)
function onData(ev) {
  const a = document.activeElement;
  const typing = a && $('#view').contains(a) && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !['button', 'checkbox', 'radio'].includes(a.type)));
  if (typing) { pendingRender = true; return; }
  if (current?.update) { current.update(); return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingRender) { pendingRender = false; setTimeout(() => { if (!$('#view').contains(document.activeElement)) render(); }, 50); } });

// ---------- cabeçalho ----------
function drawCitySwitch() {
  const box = $('#city-switch');
  box.replaceChildren(...Object.entries(CITIES).map(([k, c]) => h('button', {
    class: k === app.city ? 'on' : '', 'aria-pressed': String(k === app.city),
    onclick: () => {
      app.setCity(k);
      if (location.hash.startsWith('#/mapa/')) location.hash = '#/mapa';
    } }, flag(k, 22), h('span', null, c.label))));
}

function drawTabbar() {
  const tabs = [['explorar', 'Explorar', 'compass', '#/explorar'], ['mapa', 'Mapa', 'map', '#/mapa'], ['roteiro', 'Roteiro', 'calendar-days', '#/roteiro'], ['gastos', 'Gastos', 'wallet', '#/gastos'], ['ajustes', 'Ajustes', 'settings', '#/ajustes']];
  // a "lente" de vidro desliza até a aba ativa (posição pelo CSS)
  $('#tabbar').replaceChildren(h('span', { class: 'tab-lens', 'aria-hidden': 'true' }), ...tabs.map(([k, l, ic, href]) => h('a', { href, 'data-tab': k, onclick: (e) => {
    // tocar de novo na aba ativa volta ao começo dela
    if (document.body.dataset.tab === k && location.hash === href) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  } }, icon(ic, 25), h('span', null, l))));
}

function syncBadge() {
  const el = $('#sync-dot');
  const draw = (s) => {
    if (!s.configured || !s.code) { el.hidden = true; return; }
    el.hidden = false;
    el.className = 'sync-dot ' + (!s.online ? 'off' : s.error ? 'err' : (s.pending || s.photosPending) ? 'pend' : 'ok');
    el.title = !s.online ? 'Offline' : s.error ? s.error : (s.pending || s.photosPending) ? 'Enviando…' : 'Sincronizado';
  };
  sync.onStatus(draw);
  draw(sync.status());
}

// ---------- service worker / atualização ----------
let reg = null;
async function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  try {
    reg = await navigator.serviceWorker.register('sw.js');
    if (!reg) return;
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Atualizando o app…');
          w.postMessage('skipWaiting');
        }
      });
    });
    if (reg.waiting && navigator.serviceWorker.controller) reg.waiting.postMessage('skipWaiting');
    // versão nova ativa: recarrega, mas sem interromper quem está digitando no bloquinho
    let reloaded = false;
    const editing = () => document.activeElement?.matches?.('textarea, input:not([type=file]), [contenteditable]');
    const reload = () => {
      if (reloaded) return;
      if (editing()) { document.activeElement.addEventListener('blur', () => setTimeout(reload, 900), { once: true }); return; }
      reloaded = true; location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', reload);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
  } catch (e) { console.warn('SW', e); }
}
async function checkUpdate(manual) {
  if (!reg) { if (manual) toast('Atualização automática indisponível aqui'); return; }
  try {
    await reg.update();
    if (manual && !reg.installing && !reg.waiting) toast('Você já está na versão mais nova');
    if (reg.waiting) { toast('Atualizando o app…'); reg.waiting.postMessage('skipWaiting'); }
  } catch (e) { if (manual) toast('Sem internet'); }
}

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); app.installPrompt = e; });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => app.applyTheme());

// ---------- partida ----------
async function main() {
  document.documentElement.dataset.city = app.city;
  app.applyTheme();
  drawCitySwitch();
  drawTabbar();
  try {
    await store.init();
  } catch (e) {
    console.error(e);
    $('#view').replaceChildren(h('div', { class: 'empty-page' }, h('p', null, 'Não consegui abrir o banco de dados do aparelho. Se estiver em aba anônima, abra numa aba normal.'), h('pre', { class: 'small' }, String(e))));
    return;
  }
  store.onChange(onData);
  render();
  $('#boot')?.remove();
  syncBadge();
  sync.init();
  registerSW();
  setInterval(() => checkUpdate(false), 15 * 60 * 1000);
}
main();
