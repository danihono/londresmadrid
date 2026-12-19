// Página de detalhe: lugar, comida e "mais lugares" (sub-lugar). Também os formulários de edição.
import { h, CATS, CAT_IDS, CITIES, richText, priceBRL, gmapsLink, directionsLink, seasonText, inSeason, dateRange, fmtDay, fmtMD, toast, isFree, geocode, stripLegacyPrefixes } from '../util.js';
import * as store from '../store.js';
import { icon, gallery, notepad, openSheet, confirmSheet, field, input, textarea, select, photoImg, placeholder, icSq } from '../ui.js';
import { openActivitySheet } from './roteiro.js';

const go = (hash) => { location.hash = hash; };

function topbar(app, title, backTo, actions = []) {
  const t = h('div', { class: 'd-bar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Voltar', onclick: () => app.back(backTo) }, icon('back')),
    h('span', { class: 'd-bar-title' }, h('span', null, title)),
    h('div', { class: 'd-bar-actions' }, actions));
  return t;
}
// mostra o título na barra quando o h1 sai da tela
function watchTitle(root) {
  requestAnimationFrame(() => {
    const h1 = root.querySelector('.d-title'), bar = root.querySelector('.d-bar');
    if (!h1 || !bar || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => bar.classList.toggle('show-title', !e.isIntersecting), { rootMargin: '-80px 0px 0px 0px' });
    io.observe(h1);
  });
}

// cor de cada tipo de informação (ícone no quadradinho)
const INFO = { pin: ['map-pin', '#E0344B'], clock: ['clock', '#2F7FD1'], money: ['banknote', '#1E9E5E'], cal: ['calendar-days', '#8E52C9'], store: ['store', '#E07B24'] };
function infoRow(kind, label, content, extra) {
  if (!content) return null;
  const [ic, c] = INFO[kind];
  return h('div', { class: 'info-row' },
    icSq(ic, c),
    h('div', { class: 'info-main' }, h('span', { class: 'sr-only' }, label + ': '), content, extra || null));
}
// mensagem com ícone (ex.: posição encontrada)
const say = (el, ic, text) => el.replaceChildren(...(ic ? [icon(ic, 14), ' '] : []), text);

export function seasonStatus(p) {
  if (!p.season) return null;
  const t = store.trip()[p.city];
  const days = dateRange(t?.from, t?.to);
  if (!days.length) return null;
  const open = days.filter((d) => inSeason(p.season, d));
  if (open.length === days.length) return { ok: true, text: 'Aberto em todos os seus dias aqui' };
  if (open.length) return { ok: true, text: `Aberto em ${open.length} dos seus ${days.length} dias (${fmtDay(open[0])} a ${fmtDay(open[open.length - 1])})` };
  return { ok: false, text: `Fechado nas suas datas (abre ${fmtMD(p.season.from)}, fecha ${fmtMD(p.season.to)})` };
}

function catChips(p) {
  const cats = [p.cat, ...(p.also || [])].filter((c, i, a) => CATS[c] && a.indexOf(c) === i);
  const tags = p.tags || [];
  return h('div', { class: 'chips static' },
    cats.map((c) => h('a', { class: 'chip cat-' + c, href: '#/lista/' + c }, icon(CATS[c].icon, 16), CATS[c].short)),
    tags.includes('natal') && p.cat !== 'natal' ? h('span', { class: 'chip natal' }, icon('tree-pine', 16), 'Decoração de Natal') : null,
    isFree(p) ? h('span', { class: 'chip free' }, 'Grátis') : null,
    tags.includes('reserva') ? h('span', { class: 'chip warn' }, icon('ticket', 16), 'Reservar antes') : null);
}

function toggles(kind, id, item) {
  return h('div', { class: 'toggles' },
    h('button', { class: 'tog' + (item.fav ? ' on fav' : ''), 'aria-pressed': String(!!item.fav), onclick: () => store.put(kind, id, { fav: !item.fav }) },
      icon('heart', 20, !!item.fav), item.fav ? 'Favorito' : 'Favoritar'),
    h('button', { class: 'tog' + (item.done ? ' on done' : ''), 'aria-pressed': String(!!item.done), onclick: () => store.put(kind, id, { done: !item.done }) },
      icon(item.done ? 'circle-check' : 'check', 20), item.done ? 'Já fui' : 'Marcar "já fui"'));
}

// ================= LUGAR =================
export function placeView(app, id) {
  const p = store.place(id);
  if (!p || p.hidden) return notFound(app, 'place', p);
  if (p.city && p.city !== app.city) app.setCity(p.city, { silent: true });
  const rates = store.rates();
  const brl = priceBRL(p.price, rates);
  const st = seasonStatus(p);
  const foods = store.foodsOf(id);
  const subs = store.subsOf(id);
  const inPlan = store.allItems().filter((i) => i.placeId === id).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const root = h('article', { class: 'detail' },
    topbar(app, p.name, '#/lista/' + p.cat, [
      h('button', { class: 'icon-btn', 'aria-label': 'Editar', onclick: () => editPlace(app, id) }, icon('edit')),
    ]),
    gallery('place', id, { cat: p.cat }),
    h('header', { class: 'd-head' },
      h('h1', { class: 'd-title' }, p.name),
      catChips(p)),
    h('section', { class: 'info-card' },
      infoRow('pin', 'Endereço', p.address ? h('a', { href: gmapsLink(p), target: '_blank', rel: 'noopener', class: 'addr' }, p.address) : h('span', { class: 'muted' }, 'Sem endereço'),
        h('div', { class: 'info-links' },
          h('a', { class: 'mini-btn', href: gmapsLink(p), target: '_blank', rel: 'noopener' }, icon('ext', 14), ' Google Maps'),
          h('a', { class: 'mini-btn', href: directionsLink(p), target: '_blank', rel: 'noopener' }, icon('train-front-tunnel', 14), ' Como chegar'),
          p.lat ? h('a', { class: 'mini-btn', href: '#/mapa/lugar/' + id }, icon('map', 14), ' No mapa') : null)),
      infoRow('clock', 'Horário', p.hours || h('span', { class: 'muted' }, '—')),
      infoRow('money', 'Entrada', p.price ? h('span', null, p.price, brl ? h('span', { class: 'brl' }, ' ' + brl) : null) : h('span', { class: 'muted' }, '—')),
      p.season ? infoRow('cal', 'Temporada', h('span', null, seasonText(p.season)),
        st ? h('div', { class: 'season-st ' + (st.ok ? 'ok' : 'bad') }, icon(st.ok ? 'circle-check' : 'triangle-alert', 15), st.text) : null) : null),
    toggles('place', id, p),
    h('div', { class: 'quick' },
      h('button', { class: 'btn soft', onclick: () => openActivitySheet(app, { placeId: id }) }, icon('cal', 18), ' Pôr no roteiro')),
    p.info ? h('section', { class: 'sec' }, h('h2', null, 'Sobre'), h('div', { class: 'prose' }, richText(p.info.trim()))) : null,
    sectionFoods(app, id, foods, p),
    sectionSubs(app, id, subs, p),
    h('section', { class: 'sec' }, notepad('place', id)),
    inPlan.length ? h('section', { class: 'sec' }, h('h2', null, icon('calendar-days', 22), 'No roteiro'),
      h('ul', { class: 'plan-list' }, inPlan.map((i) => h('li', null, h('a', { href: '#/roteiro/' + i.date }, icon('clock', 16), `${fmtDay(i.date)} · ${i.start || ''}${i.end ? '–' + i.end : ''}`))))) : null,
    h('div', { class: 'd-foot' },
      h('button', { class: 'btn ghost', onclick: () => editPlace(app, id) }, icon('edit', 18), ' Editar informações')),
  );
  watchTitle(root);
  return root;
}

function sectionFoods(app, pid, foods, p) {
  return h('section', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('h2', null, icon('utensils', 22), 'Comidas típicas'), foods.length ? h('span', { class: 'count' }, foods.length) : null),
    foods.length ? h('div', { class: 'food-grid' }, foods.map((f) => foodCard(f))) : h('p', { class: 'muted small' }, 'Nenhuma comida ainda. Achou algo gostoso? Adicione aqui.'),
    h('button', { class: 'btn add', onclick: () => editFood(app, null, pid) }, icon('plus', 18), ' Comida'));
}
function foodCard(f) {
  const cover = store.coverOf('food', f.id);
  const brl = priceBRL(f.price, store.rates());
  return h('a', { class: 'food-card', href: '#/comida/' + f.id },
    h('div', { class: 'fc-img' }, cover ? photoImg(cover, 't', { alt: f.name }) : placeholder('restaurantes', 'utensils'),
      f.price ? h('span', { class: 'fc-price' }, f.price) : null),
    h('div', { class: 'fc-body' },
      h('strong', null, f.name),
      f.where ? h('span', { class: 'fc-where' }, f.where) : null,
      brl ? h('span', { class: 'brl small' }, brl) : null));
}

function sectionSubs(app, pid, subs, p) {
  return h('section', { class: 'sec' },
    h('div', { class: 'sec-head' }, h('h2', null, icon('map-pin', 22), 'Mais lugares aqui'), subs.length ? h('span', { class: 'count' }, subs.length) : null),
    subs.length ? h('div', { class: 'sub-list' }, subs.map((s) => subRow(s))) : h('p', { class: 'muted small' }, 'Lojas, cantinhos e lugares dentro deste. Adicione o que descobrirem.'),
    h('button', { class: 'btn add', onclick: () => editSub(app, null, pid) }, icon('plus', 18), ' Lugar aqui dentro'));
}
function subRow(s) {
  const linked = s.linkId ? store.place(s.linkId) : null;
  const cover = store.coverOf('sub', s.id) || (linked ? store.coverOf('place', linked.id) : null);
  const href = linked && !linked.hidden ? '#/lugar/' + linked.id : '#/sub/' + s.id;
  return h('a', { class: 'row', href },
    h('div', { class: 'row-img' }, cover ? photoImg(cover, 't', { alt: '' }) : placeholder('pontos', 'map-pin')),
    h('div', { class: 'row-body' },
      h('strong', null, s.name, linked ? h('span', { class: 'link-ic', title: 'Tem página própria', 'aria-label': 'Tem página própria' }, icon('arrow-up-right', 15)) : null),
      s.desc ? h('span', { class: 'row-sub clamp2' }, s.desc) : null));
}

// ================= COMIDA =================
export function foodView(app, id) {
  const f = store.food(id);
  if (!f || f.hidden) return notFound(app, 'food', f);
  const parent = store.place(f.placeId);
  if (parent?.city && parent.city !== app.city) app.setCity(parent.city, { silent: true });
  const brl = priceBRL(f.price, store.rates());
  const back = parent ? '#/lugar/' + parent.id : '#/explorar';
  const root = h('article', { class: 'detail' },
    topbar(app, f.name, back, [h('button', { class: 'icon-btn', 'aria-label': 'Editar', onclick: () => editFood(app, id) }, icon('edit'))]),
    gallery('food', id, { cat: 'restaurantes', ic: 'utensils' }),
    h('header', { class: 'd-head' },
      h('div', { class: 'kicker' }, icon('utensils', 15), 'Comida típica'),
      h('h1', { class: 'd-title' }, f.name)),
    h('section', { class: 'info-card' },
      infoRow('money', 'Preço', f.price ? h('span', null, f.price, brl ? h('span', { class: 'brl' }, ' ' + brl) : null) : h('span', { class: 'muted' }, '—')),
      infoRow('store', 'Onde', f.where || h('span', { class: 'muted' }, '—')),
      parent ? infoRow('pin', 'Lugar', h('a', { href: '#/lugar/' + parent.id }, parent.name)) : null),
    toggles('food', id, f),
    f.desc ? h('section', { class: 'sec' }, h('h2', null, 'O que é'), h('div', { class: 'prose' }, richText(f.desc))) : null,
    h('section', { class: 'sec' }, notepad('food', id)),
    h('div', { class: 'd-foot' }, h('button', { class: 'btn ghost', onclick: () => editFood(app, id) }, icon('edit', 18), ' Editar comida')));
  watchTitle(root);
  return root;
}

// ================= SUB-LUGAR =================
export function subView(app, id) {
  const s = store.sub(id);
  if (!s || s.hidden) return notFound(app, 'sub', s);
  const parent = store.place(s.parentId);
  if (parent?.city && parent.city !== app.city) app.setCity(parent.city, { silent: true });
  const brl = priceBRL(s.price, store.rates());
  const linked = s.linkId ? store.place(s.linkId) : null;
  const back = parent ? '#/lugar/' + parent.id : '#/explorar';
  const root = h('article', { class: 'detail' },
    topbar(app, s.name, back, [h('button', { class: 'icon-btn', 'aria-label': 'Editar', onclick: () => editSub(app, id) }, icon('edit'))]),
    gallery('sub', id, { cat: 'pontos', ic: 'map-pin' }),
    h('header', { class: 'd-head' },
      parent ? h('a', { class: 'kicker', href: '#/lugar/' + parent.id }, icon('map-pin', 15), 'Dentro de ' + parent.name) : null,
      h('h1', { class: 'd-title' }, s.name)),
    linked ? h('a', { class: 'banner', href: '#/lugar/' + linked.id }, `Este lugar tem página própria: ${linked.name} →`) : null,
    (s.address || s.hours || s.price) ? h('section', { class: 'info-card' },
      s.address ? infoRow('pin', 'Endereço', h('a', { href: gmapsLink({ name: s.name, address: s.address }), target: '_blank', rel: 'noopener', class: 'addr' }, s.address)) : null,
      s.hours ? infoRow('clock', 'Horário', s.hours) : null,
      s.price ? infoRow('money', 'Entrada', h('span', null, s.price, brl ? h('span', { class: 'brl' }, ' ' + brl) : null)) : null) : null,
    toggles('sub', id, s),
    s.desc ? h('section', { class: 'sec' }, h('h2', null, 'Sobre'), h('div', { class: 'prose' }, richText(s.desc))) : null,
    h('section', { class: 'sec' }, notepad('sub', id)),
    h('div', { class: 'd-foot' }, h('button', { class: 'btn ghost', onclick: () => editSub(app, id) }, icon('edit', 18), ' Editar')));
  watchTitle(root);
  return root;
}

function notFound(app, kind, x) {
  return h('div', { class: 'empty-page' },
    icon(x?.hidden ? 'trash-2' : 'search', 34),
    h('p', null, x?.hidden ? 'Este item foi apagado.' : 'Não encontrei este item.'),
    x?.hidden ? h('button', { class: 'btn', onclick: () => store.put(kind, x.id, { hidden: false }) }, 'Restaurar') : null,
    h('a', { class: 'btn primary', href: '#/explorar' }, 'Voltar ao início'));
}

// ================= FORMULÁRIOS =================
const mdFromBR = (s) => { const m = (s || '').match(/^(\d{1,2})\/(\d{1,2})$/); return m ? `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const brFromMD = (md) => md ? `${md.slice(3)}/${md.slice(0, 2)}` : '';

export function editPlace(app, id, preset = {}) {
  const isNew = !id;
  const p = id ? store.place(id) : { city: app.city, cat: preset.cat || 'pontos', tags: [], also: [], ...preset };
  const f = {
    name: input(p.name, { required: true, placeholder: 'Ex.: Chinatown' }),
    cat: select(p.cat, CAT_IDS.map((c) => [c, CATS[c].label])),
    city: select(p.city || app.city, Object.entries(CITIES).map(([k, c]) => [k, c.label])),
    address: input(p.address, { placeholder: 'Rua, número, CEP' }),
    hours: input(p.hours, { placeholder: 'Ex.: 10h–18h, dom 11h–17h' }),
    price: input(p.price, { placeholder: 'Ex.: Grátis, £12, €7–10' }),
    info: textarea(stripLegacyPrefixes((p.info || '').trim()), { rows: 7, placeholder: 'Informações gerais, dicas…' }),
    sFrom: input(brFromMD(p.season?.from), { placeholder: 'dd/mm', inputmode: 'numeric' }),
    sTo: input(brFromMD(p.season?.to), { placeholder: 'dd/mm', inputmode: 'numeric' }),
    sLabel: input(p.season?.label, { placeholder: 'Ex.: 19/nov a 3/jan' }),
    lat: input(p.lat ?? '', { inputmode: 'decimal', placeholder: 'latitude' }),
    lng: input(p.lng ?? '', { inputmode: 'decimal', placeholder: 'longitude' }),
  };
  const tags = new Set(p.tags || []);
  const also = new Set(p.also || []);
  const tagBox = h('div', { class: 'chips' }, [['natal', [icon('tree-pine', 16), 'Natal']], ['gratis', 'Grátis'], ['reserva', [icon('ticket', 16), 'Reservar']]].map(([t, l]) => {
    const b = h('button', { type: 'button', class: 'chip' + (tags.has(t) ? ' on' : ''), onclick: () => { tags.has(t) ? tags.delete(t) : tags.add(t); b.classList.toggle('on'); } }, l);
    return b;
  }));
  const alsoBox = h('div', { class: 'chips' }, CAT_IDS.map((c) => {
    const b = h('button', { type: 'button', class: 'chip' + (also.has(c) ? ' on' : ''), onclick: () => { also.has(c) ? also.delete(c) : also.add(c); b.classList.toggle('on'); } }, icon(CATS[c].icon, 16), CATS[c].short);
    return b;
  }));
  const geoMsg = h('span', { class: 'f-hint' });
  const geoBtn = h('button', { type: 'button', class: 'btn small', onclick: async () => {
    const q = [f.name.value, f.address.value].filter(Boolean).join(', ');
    if (!q) { geoMsg.textContent = 'Preencha o endereço primeiro'; return; }
    geoMsg.textContent = 'Procurando…';
    try {
      const r = await geocode([f.address.value || q, q], f.city.value);
      if (!r) { geoMsg.textContent = 'Não achei. Tente só a rua e o CEP.'; return; }
      f.lat.value = r.lat.toFixed(6); f.lng.value = r.lng.toFixed(6);
      say(geoMsg, 'circle-check', r.label);
    } catch (e) { geoMsg.textContent = 'Sem internet agora'; }
  } }, icon('map-pin', 16), 'Pegar do endereço');
  const hereBtn = h('button', { type: 'button', class: 'btn small', onclick: () => {
    geoMsg.textContent = 'Pegando localização…';
    navigator.geolocation.getCurrentPosition((pos) => {
      f.lat.value = pos.coords.latitude.toFixed(6); f.lng.value = pos.coords.longitude.toFixed(6); say(geoMsg, 'circle-check', 'Sua localização atual');
    }, () => { geoMsg.textContent = 'Não consegui a localização'; }, { enableHighAccuracy: true, timeout: 10000 });
  } }, icon('crosshair', 16), 'Estou aqui');

  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { err.textContent = 'Dê um nome ao lugar.'; f.name.focus(); return; }
    const from = mdFromBR(f.sFrom.value.trim()), to = mdFromBR(f.sTo.value.trim());
    if ((f.sFrom.value.trim() && !from) || (f.sTo.value.trim() && !to)) { err.textContent = 'Datas da temporada no formato dd/mm (ex.: 19/11).'; return; }
    const lat = parseFloat(String(f.lat.value).replace(',', '.')), lng = parseFloat(String(f.lng.value).replace(',', '.'));
    also.delete(f.cat.value);
    const data = {
      name, cat: f.cat.value, city: f.city.value, address: f.address.value.trim(), hours: f.hours.value.trim(), price: f.price.value.trim(),
      info: f.info.value, tags: [...tags], also: [...also],
      season: from && to ? { from, to, label: f.sLabel.value.trim() } : null,
      lat: isFinite(lat) ? lat : null, lng: isFinite(lng) ? lng : null,
    };
    if (isNew) {
      const nid = await store.create('place', data);
      sheet.close();
      toast('Lugar criado');
      go('#/lugar/' + nid);
    } else {
      const changed = {};
      for (const [k, v] of Object.entries(data)) if (JSON.stringify(v ?? null) !== JSON.stringify(p[k] ?? null)) changed[k] = v;
      if (Object.keys(changed).length) await store.put('place', id, changed);
      sheet.close();
      toast('Salvo');
    }
  } },
    field('Nome', f.name),
    h('div', { class: 'grid2' }, field('Categoria', f.cat), field('Cidade', f.city)),
    field('Endereço', f.address),
    field('Horário', f.hours, 'Para bairros, a média de horário das lojas.'),
    field('Entrada / preço', f.price, 'Escreva £ ou € antes do valor para ver o valor em R$.'),
    field('Informação geral', f.info),
    h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Etiquetas'), tagBox),
    h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Aparece também em'), alsoBox),
    h('fieldset', { class: 'fs' }, h('legend', null, icon('calendar-days', 18), 'Temporada (mercados de Natal)'),
      h('div', { class: 'grid2' }, field('Abre em', f.sFrom), field('Fecha em', f.sTo)),
      field('Texto', f.sLabel)),
    h('fieldset', { class: 'fs' }, h('legend', null, icon('map', 18), 'Posição no mapa'),
      h('div', { class: 'grid2' }, f.lat, f.lng),
      h('div', { class: 'row-btns left' }, geoBtn, hereBtn), geoMsg),
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Criar lugar' : 'Salvar'),
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmSheet(`Apagar "${p.name}"?`, { detail: 'Some da lista, do mapa e do roteiro. Dá para desfazer logo em seguida.' }))) return;
        await store.remove('place', id);
        sheet.close();
        go('#/lista/' + p.cat);
        toast('Lugar apagado', { label: 'Desfazer', fn: () => store.put('place', id, { hidden: false }) });
      } }, icon('trash', 18), ' Apagar lugar') : null));
  const sheet = openSheet({ title: isNew ? 'Novo lugar' : 'Editar lugar', body: form, tall: true });
  if (isNew) setTimeout(() => f.name.focus(), 250);
}

export function editFood(app, id, placeId) {
  const isNew = !id;
  const x = id ? store.food(id) : { placeId };
  const f = {
    name: input(x.name, { placeholder: 'Ex.: Enroladinho de salsicha' }),
    price: input(x.price, { placeholder: 'Ex.: £6,20' }),
    where: input(x.where, { placeholder: 'Restaurante ou barraca' }),
    desc: textarea(x.desc, { rows: 5, placeholder: 'O que é, como é, vale a pena?' }),
  };
  const err = h('p', { class: 'form-err' });
  let pendingFiles = null;
  const photoBtn = isNew ? h('button', { type: 'button', class: 'btn small', onclick: () => {
    const inp = h('input', { type: 'file', accept: 'image/*', multiple: true });
    inp.onchange = () => { pendingFiles = [...inp.files]; photoBtn.replaceChildren(icon('camera', 16), `${pendingFiles.length} foto(s) escolhida(s)`); };
    inp.click();
  } }, icon('camera', 16), 'Escolher fotos') : null;
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { err.textContent = 'Dê um nome à comida.'; return; }
    const data = { name, price: f.price.value.trim(), where: f.where.value.trim(), desc: f.desc.value };
    if (isNew) {
      const nid = await store.create('food', { ...data, placeId });
      if (pendingFiles?.length) await store.addPhotos('food', nid, pendingFiles);
      sheet.close(); toast('Comida adicionada');
    } else {
      await store.put('food', id, data);
      sheet.close(); toast('Salvo');
    }
  } },
    field('Nome', f.name), field('Preço', f.price), field('Restaurante / barraca', f.where), field('O que é', f.desc),
    isNew ? h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Fotos'), photoBtn) : null,
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Adicionar' : 'Salvar'),
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmSheet(`Apagar "${x.name}"?`))) return;
        await store.remove('food', id); sheet.close();
        go('#/lugar/' + x.placeId);
        toast('Comida apagada', { label: 'Desfazer', fn: () => store.put('food', id, { hidden: false }) });
      } }, icon('trash', 18), ' Apagar') : null));
  const sheet = openSheet({ title: isNew ? 'Nova comida' : 'Editar comida', body: form, tall: true });
}

export function editSub(app, id, parentId) {
  const isNew = !id;
  const x = id ? store.sub(id) : { parentId };
  const parent = store.place(x.parentId);
  const city = parent?.city || app.city;
  const f = {
    name: input(x.name, { placeholder: 'Ex.: Fortnum & Mason' }),
    desc: textarea(x.desc, { rows: 5, placeholder: 'O que tem lá, por que ir' }),
    address: input(x.address, { placeholder: 'opcional' }),
    hours: input(x.hours, { placeholder: 'opcional' }),
    price: input(x.price, { placeholder: 'opcional' }),
    link: select(x.linkId || '', [['', '— nenhuma —'], ...store.places({ city }).filter((p) => p.id !== x.parentId).sort((a, b) => a.name.localeCompare(b.name)).map((p) => [p.id, p.name])]),
  };
  let pendingFiles = null;
  const photoBtn = isNew ? h('button', { type: 'button', class: 'btn small', onclick: () => {
    const inp = h('input', { type: 'file', accept: 'image/*', multiple: true });
    inp.onchange = () => { pendingFiles = [...inp.files]; photoBtn.replaceChildren(icon('camera', 16), `${pendingFiles.length} foto(s) escolhida(s)`); };
    inp.click();
  } }, icon('camera', 16), 'Escolher fotos') : null;
  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { err.textContent = 'Dê um nome.'; return; }
    const data = { name, desc: f.desc.value, address: f.address.value.trim(), hours: f.hours.value.trim(), price: f.price.value.trim(), linkId: f.link.value || null };
    if (isNew) {
      const nid = await store.create('sub', { ...data, parentId });
      if (pendingFiles?.length) await store.addPhotos('sub', nid, pendingFiles);
      sheet.close(); toast('Lugar adicionado');
    } else {
      await store.put('sub', id, data); sheet.close(); toast('Salvo');
    }
  } },
    field('Nome', f.name), field('Descrição', f.desc),
    field('Endereço', f.address), h('div', { class: 'grid2' }, field('Horário', f.hours), field('Preço', f.price)),
    field('Tem página própria no app?', f.link, 'Se escolher, tocar nele abre a página completa.'),
    isNew ? h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Fotos'), photoBtn) : null,
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Adicionar' : 'Salvar'),
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmSheet(`Apagar "${x.name}"?`))) return;
        await store.remove('sub', id); sheet.close();
        go('#/lugar/' + x.parentId);
        toast('Apagado', { label: 'Desfazer', fn: () => store.put('sub', id, { hidden: false }) });
      } }, icon('trash', 18), ' Apagar') : null));
  const sheet = openSheet({ title: isNew ? 'Novo lugar aqui dentro' : 'Editar', body: form, tall: true });
}
