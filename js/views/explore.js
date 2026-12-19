// Explorar: início com categorias, busca e listas por categoria.
import { h, CATS, CAT_IDS, CITIES, norm, daysUntil, dateRange, todayISO, isFree, fmtMD, distKm, fmtKm, debounce } from '../util.js';
import * as store from '../store.js';
import { icon, photoImg, placeholder, flag, ring } from '../ui.js';
import { editPlace, seasonStatus } from './place.js';
import { stayStrip } from '../stay.js';

const COVERS = {
  london: { pontos: 'ldn-tower-bridge', passeios: 'ldn-london-eye', natal: 'ldn-winter-wonderland', restaurantes: 'ldn-borough-market', onedirection: 'ldn-trafalgar' },
  madrid: { pontos: 'mad-palacio-real', passeios: 'mad-bernabeu', natal: 'mad-xmas-plaza-mayor', restaurantes: 'mad-san-gines', onedirection: '1d-calderon' },
};
function catCover(city, cat, list) {
  const pref = store.place(COVERS[city]?.[cat]);
  if (pref && !pref.hidden) { const c = store.coverOf('place', pref.id); if (c) return c; }
  for (const p of list) { const c = store.coverOf('place', p.id); if (c) return c; }
  return null;
}

function countdown(city) {
  const t = store.trip();
  const seg = t[city];
  const C = CITIES[city];
  const first = [t.madrid.from, t.london.from].filter(Boolean).sort()[0];
  if (!first) return h('a', { class: 'countdown setup', href: '#/roteiro' }, icon('calendar-days', 18), h('span', null, 'Definir as datas da viagem →'));
  const today = todayISO();
  if (seg.from && today >= seg.from && today <= seg.to) {
    const n = dateRange(seg.from, today).length;
    return h('a', { class: 'countdown live', href: '#/roteiro/' + today }, icon('sparkles', 18), h('span', null, `Dia ${n} em ${C.label} · ver o roteiro de hoje →`));
  }
  const d = daysUntil(first);
  if (d > 0) return h('div', { class: 'countdown' }, h('strong', null, d), h('span', null, d === 1 ? 'dia para a viagem!' : 'dias para a viagem'));
  return null;
}

// ================= INÍCIO =================
export function homeView(app) {
  const city = app.city, C = CITIES[city];
  const all = store.places({ city });
  const results = h('div', { class: 'search-results' });
  const stay = stayStrip(app, city);
  const grid = h('div', { class: 'cat-grid' }, CAT_IDS.map((cat) => {
    const list = store.places({ city, cat });
    const cover = catCover(city, cat, list);
    return h('a', { class: 'cat-card cat-' + cat, href: '#/lista/' + cat },
      cover ? photoImg(cover, 't', { alt: '' }) : null,
      h('div', { class: 'cat-shade' }),
      h('div', { class: 'cat-txt' },
        h('span', { class: 'cat-ic', 'aria-hidden': 'true' }, icon(CATS[cat].icon, 18)),
        h('span', null,
          h('strong', null, CATS[cat].label),
          h('span', { class: 'cat-n' }, list.length + (list.length === 1 ? ' lugar' : ' lugares')))));
  }));
  const q = h('input', { type: 'search', class: 'search', placeholder: `Buscar em ${C.label}: lugar, comida, rua…`, 'aria-label': 'Buscar',
    oninput: debounce(() => runSearch(), 150) });
  q.value = app.ui.homeQuery || '';
  function runSearch() {
    app.ui.homeQuery = q.value;
    const term = norm(q.value.trim());
    if (term.length < 2) { results.replaceChildren(); grid.hidden = false; favBox.hidden = false; if (stay) stay.hidden = false; return; }
    grid.hidden = true; favBox.hidden = true; if (stay) stay.hidden = true;
    const hit = (...fields) => fields.some((x) => norm(x).includes(term));
    const ps = all.filter((p) => hit(p.name, p.address, p.info)).sort((a, b) => (norm(b.name).includes(term) - norm(a.name).includes(term)) || a.name.localeCompare(b.name));
    const fs = store.allFoods(city).filter((f) => hit(f.name, f.where, f.desc));
    const ss = store.allSubs(city).filter((s) => hit(s.name, s.desc, s.address));
    results.replaceChildren(
      !ps.length && !fs.length && !ss.length ? h('p', { class: 'muted center' }, 'Nada encontrado.') : null,
      ps.length ? h('h3', { class: 'res-h' }, 'Lugares') : null, ps.map((p) => placeRow(p)),
      fs.length ? h('h3', { class: 'res-h' }, 'Comidas') : null, fs.map((f) => miniRow('#/comida/' + f.id, store.coverOf('food', f.id), ['restaurantes', 'utensils'], f.name, [f.price, f.where, store.place(f.placeId)?.name].filter(Boolean).join(' · '))),
      ss.length ? h('h3', { class: 'res-h' }, 'Mais lugares') : null, ss.map((s) => miniRow(s.linkId ? '#/lugar/' + s.linkId : '#/sub/' + s.id, store.coverOf('sub', s.id), ['pontos', 'map-pin'], s.name, 'dentro de ' + (store.place(s.parentId)?.name || ''))));
  }
  const favs = all.filter((p) => p.fav);
  const favBox = h('section', { class: 'fav-box' },
    favs.length ? [h('h2', { class: 'h-sec' }, icon('heart', 20, true), 'Favoritos'), h('div', { class: 'hscroll' }, favs.map((p) => {
      const c = store.coverOf('place', p.id);
      return h('a', { class: 'fav-card', href: '#/lugar/' + p.id }, c ? photoImg(c, 't', { alt: '' }) : placeholder(p.cat), h('span', null, p.name));
    }))] : null);
  const done = all.filter((p) => p.done).length;
  const view = h('div', { class: 'home' },
    h('section', C.hero ? { class: 'hero has-photo', style: `--hero:url('${new URL(C.hero, location.href).href}'); --hero-pos:${C.heroPos || '62% 45%'}` } : { class: 'hero' },
      h('p', { class: 'hero-kicker' }, 'Viagem de novembro · Madrid → Londres'),
      h('h1', { class: 'hero-title' }, flag(city, 34), h('span', null, C.label)),
      h('div', { class: 'hero-row' },
        countdown(city),
        done ? h('p', { class: 'hero-ring' }, ring(done / all.length * 100, 30, 4), h('span', null, h('b', null, `${done} de ${all.length}`), ' lugares visitados')) : null)),
    h('div', { class: 'search-wrap float' }, icon('search', 18), q),
    stay, results, grid, favBox,
    h('div', { class: 'home-actions' },
      h('button', { class: 'btn ghost', onclick: () => editPlace(app, null, { city }) }, icon('plus', 18), ' Novo lugar')));
  if (q.value) setTimeout(runSearch);
  return view;
}

function miniRow(href, cover, [cat, ic], title, sub) {
  return h('a', { class: 'row', href },
    h('div', { class: 'row-img' }, cover ? photoImg(cover, 't', { alt: '' }) : placeholder(cat, ic)),
    h('div', { class: 'row-body' }, h('strong', null, title), sub ? h('span', { class: 'row-sub' }, sub) : null));
}

export function placeRow(p, extra) {
  const c = store.coverOf('place', p.id);
  const st = p.season ? seasonStatus(p) : null;
  const short = (p.address || '').split(',')[0];
  return h('a', { class: 'row', href: '#/lugar/' + p.id },
    h('div', { class: 'row-img' }, c ? photoImg(c, 't', { alt: '' }) : placeholder(p.cat)),
    h('div', { class: 'row-body' },
      h('strong', null, p.name,
        p.fav ? h('span', { class: 'mark fav', title: 'Favorito', 'aria-label': 'Favorito' }, icon('heart', 15, true)) : null,
        p.done ? h('span', { class: 'mark done', title: 'Já fui', 'aria-label': 'Já fui' }, icon('circle-check', 15)) : null),
      h('span', { class: 'row-sub' }, [short, extra].filter(Boolean).join(' · ')),
      h('span', { class: 'row-tags' },
        isFree(p) ? h('span', { class: 'tag free' }, 'Grátis') : (p.price ? h('span', { class: 'tag' }, p.price.length > 22 ? p.price.slice(0, 22) + '…' : p.price) : null),
        p.season ? h('span', { class: 'tag ' + (st ? (st.ok ? 'ok' : 'bad') : '') }, icon('calendar-days', 13), `${fmtMD(p.season.from)}–${fmtMD(p.season.to)}`) : null,
        (p.tags || []).includes('natal') && p.cat !== 'natal' ? h('span', { class: 'tag natal', title: 'Natal', 'aria-label': 'Natal' }, icon('tree-pine', 13)) : null,
        (p.tags || []).includes('reserva') ? h('span', { class: 'tag warn' }, icon('ticket', 13), 'reservar') : null)),
    icon('chevron-right', 18));
}

// ================= LISTA =================
let myPos = null;
export function listView(app, cat) {
  const city = app.city;
  if (!CATS[cat]) { location.hash = '#/explorar'; return h('div'); }
  const F = (app.ui.filters[cat] ||= { q: '', chip: 'all', sort: 'az' });
  const listEl = h('div', { class: 'list' });
  const countEl = h('span', { class: 'count' });
  const chips = [
    ['all', 'Todos'],
    cat !== 'natal' ? ['natal', [icon('tree-pine', 16), 'Natal']] : ['open', [icon('check', 16), 'Abertos na viagem']],
    ['free', 'Grátis'], ['fav', [icon('heart', 16), 'Favoritos']], ['todo', 'Falta ir'], ['done', [icon('check', 16), 'Já fui']],
  ].filter(Boolean);
  const chipBox = h('div', { class: 'chips scroll' }, chips.map(([k, l]) => h('button', { class: 'chip' + (F.chip === k ? ' on' : ''), onclick: (e) => {
    F.chip = k; chipBox.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); e.currentTarget.classList.add('on'); draw();
  } }, l)));
  const sortLabel = (t) => [icon('locate-fixed', 16), t];
  const sortBtn = h('button', { class: 'chip sort' + (F.sort === 'near' ? ' on' : ''), onclick: () => {
    if (F.sort === 'near') { F.sort = 'az'; sortBtn.classList.remove('on'); draw(); return; }
    sortBtn.replaceChildren(...sortLabel('…'));
    navigator.geolocation.getCurrentPosition((pos) => {
      myPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      F.sort = 'near'; sortBtn.classList.add('on'); sortBtn.replaceChildren(...sortLabel('Mais perto')); draw();
    }, () => { sortBtn.replaceChildren(...sortLabel('Mais perto')); alert('Não consegui sua localização. Verifique a permissão de localização.'); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  } }, sortLabel('Mais perto'));
  const q = h('input', { type: 'search', class: 'search', placeholder: 'Buscar nesta lista…', 'aria-label': 'Buscar nesta lista', oninput: debounce(() => { F.q = q.value; draw(); }, 120) });
  q.value = F.q;

  function draw() {
    let list = store.places({ city, cat });
    const term = norm(F.q.trim());
    if (term) list = list.filter((p) => norm(p.name).includes(term) || norm(p.address).includes(term) || norm(p.info).includes(term));
    if (F.chip === 'natal') list = list.filter((p) => p.cat === 'natal' || (p.tags || []).includes('natal') || (p.also || []).includes('natal'));
    if (F.chip === 'open') list = list.filter((p) => { const s = seasonStatus(p); return !p.season || !s || s.ok; });
    if (F.chip === 'free') list = list.filter(isFree);
    if (F.chip === 'fav') list = list.filter((p) => p.fav);
    if (F.chip === 'done') list = list.filter((p) => p.done);
    if (F.chip === 'todo') list = list.filter((p) => !p.done);
    let dist = null;
    if (F.sort === 'near' && myPos) {
      dist = new Map(list.map((p) => [p.id, p.lat ? distKm(myPos, p) : 9999]));
      list.sort((a, b) => dist.get(a.id) - dist.get(b.id));
    } else list.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    countEl.textContent = list.length;
    listEl.replaceChildren(...(list.length ? list.map((p) => placeRow(p, dist && dist.get(p.id) < 9999 ? fmtKm(dist.get(p.id)) : '')) : [h('p', { class: 'muted center pad' }, 'Nada por aqui com esse filtro.')]));
  }
  draw();
  const C = CATS[cat];
  return h('div', { class: 'list-page' },
    h('div', { class: 'list-head cat-' + cat },
      h('button', { class: 'icon-btn', 'aria-label': 'Voltar', onclick: () => app.back('#/explorar') }, icon('back')),
      h('h1', null, h('span', { class: 'ic-sq' }, icon(C.icon, 20)), h('span', null, C.label)), countEl),
    h('div', { class: 'list-tools' }, h('div', { class: 'search-wrap' }, icon('search', 18), q), h('div', { class: 'chips-row' }, chipBox, sortBtn)),
    cat === 'natal' ? natalNote(city) : null,
    listEl,
    h('div', { class: 'home-actions' }, h('button', { class: 'btn ghost', onclick: () => editPlace(app, null, { cat, city }) }, icon('plus', 18), ' Adicionar em ' + C.short)));
}

function natalNote(city) {
  const t = store.trip()[city];
  if (t.from) return null;
  return h('p', { class: 'hint-box' }, icon('calendar-days', 18), h('span', null, 'Coloque as datas da viagem no Roteiro para eu avisar quais mercados estarão abertos nos seus dias.'));
}
