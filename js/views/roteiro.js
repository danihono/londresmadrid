// Roteiro: dias da viagem, linha do tempo com atividades e trajetos (linhas de metrô).
import { h, CATS, CITIES, dateRange, fmtDay, todayISO, toMin, fromMin, fmtDur, inSeason, norm, toast, seasonText, parseISO, toISO } from '../util.js';
import * as store from '../store.js';
import { icon, openSheet, confirmSheet, field, input, textarea, select, photoImg, notepad, flag, catIc } from '../ui.js';
import { LINES, line as getLine, lineLabel } from '../lines.js';
import { itemIcon } from '../legacy-emoji.js';

// ícones para "Outra coisa" (atividade que não é um lugar do app)
const FREE_ICONS = {
  'map-pin': 'Pino', plane: 'Avião', 'plane-landing': 'Pouso', 'plane-takeoff': 'Decolagem', 'train-front': 'Trem', bus: 'Ônibus', 'car-taxi-front': 'Táxi',
  luggage: 'Mala', 'bed-double': 'Hotel', house: 'Casa', utensils: 'Refeição', coffee: 'Café', sandwich: 'Lanche', croissant: 'Padaria', beer: 'Cerveja',
  wine: 'Vinho', 'shopping-bag': 'Compras', gift: 'Presente', ticket: 'Ingresso', camera: 'Fotos', landmark: 'Monumento', castle: 'Castelo', drama: 'Teatro',
  music: 'Música', film: 'Cinema', 'ferris-wheel': 'Roda-gigante', 'tree-pine': 'Natal', star: 'Estrela',
};

const PPM = 1.5; // pixels por minuto (90 px por hora)
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function tripDays() {
  const t = store.trip();
  const map = new Map();
  for (const city of ['madrid', 'london']) for (const d of dateRange(t[city].from, t[city].to)) {
    if (!map.has(d)) map.set(d, []);
    map.get(d).push(city);
  }
  // dias com atividades fora das datas também aparecem
  for (const it of store.allItems()) if (it.date && !map.has(it.date)) map.set(it.date, [cityGuess(it.date)]);
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, cities]) => ({ date, cities }));
}
export function cityOfDay(date) {
  const t = store.trip();
  const inL = t.london.from && date >= t.london.from && date <= t.london.to;
  const inM = t.madrid.from && date >= t.madrid.from && date <= t.madrid.to;
  if (inL && inM) return 'london';
  return inL ? 'london' : inM ? 'madrid' : null;
}
function cityGuess(date) { return cityOfDay(date) || 'london'; }

function itemRange(it) {
  const s = toMin(it.start) ?? 9 * 60;
  let e = it.type === 'move' ? s + (Number(it.dur) || 15) : (toMin(it.end) ?? s + 60);
  if (e <= s) e += it.type === 'move' ? 15 : 24 * 60;
  return [s, e];
}

// ================= TELA =================
export function roteiroView(app, date) {
  const days = tripDays();
  const t = store.trip();
  if (!days.length) {
    return h('div', { class: 'roteiro' },
      h('div', { class: 'page-head' }, h('h1', null, 'Roteiro')),
      h('section', { class: 'setup-card' },
        h('h2', null, 'Quando é a viagem?'),
        h('p', { class: 'muted' }, 'Coloque as datas de Madrid e de Londres. Eu crio um dia para cada data, e aí vocês montam a programação com horários e trajetos de metrô.'),
        h('button', { class: 'btn primary', onclick: () => tripSheet(app) }, icon('calendar-days', 18), 'Definir datas')));
  }
  if (!date || !days.some((d) => d.date === date)) {
    const today = todayISO();
    date = days.some((d) => d.date === today) ? today : (app.ui.lastDay && days.some((d) => d.date === app.ui.lastDay) ? app.ui.lastDay : days[0].date);
  }
  app.ui.lastDay = date;
  const day = days.find((d) => d.date === date);
  const city = day.cities[day.cities.length - 1];
  if (city !== app.city) app.setCity(city, { silent: true });
  const idx = days.indexOf(day);

  const strip = h('div', { class: 'day-strip', role: 'tablist' }, days.map((d, i) => {
    const n = store.itemsOn(d.date).filter((x) => x.type !== 'move').length;
    const [wd, dm] = fmtDay(d.date).split(' ');
    return h('a', { class: 'day-pill' + (d.date === date ? ' on' : '') + ' c-' + d.cities.join('-'), href: '#/roteiro/' + d.date, role: 'tab', 'aria-selected': String(d.date === date) },
      h('span', { class: 'dp-wd' }, wd), h('strong', null, dm.split('/')[0]),
      h('span', { class: 'dp-city', 'aria-label': d.cities.map((c) => CITIES[c].label).join(' e ') }, d.cities.map((c) => flag(c, 13))),
      n ? h('span', { class: 'dp-n' }, n) : null);
  }));
  requestAnimationFrame(() => strip.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }));

  const dInfo = store.dayInfo(date);
  const cityLabel = day.cities.map((c) => CITIES[c].label).join(' → ');
  const items = store.itemsOn(date);

  return h('div', { class: 'roteiro' },
    h('div', { class: 'page-head' },
      h('h1', null, 'Roteiro'),
      h('button', { class: 'btn small', onclick: () => tripSheet(app) }, icon('calendar-cog', 16), 'Datas')),
    strip,
    h('section', { class: 'day-head' },
      h('div', { class: 'day-nav' },
        h('button', { class: 'icon-btn', 'aria-label': 'Dia anterior', disabled: idx === 0, onclick: () => { location.hash = '#/roteiro/' + days[idx - 1].date; } }, icon('back')),
        h('div', { class: 'day-title' },
          h('h2', null, cap(fmtDay(date, true))),
          h('span', { class: 'muted' }, `Dia ${idx + 1} de ${days.length} · ${cityLabel}`),
          dInfo.title ? h('span', { class: 'day-label' }, dInfo.title) : null),
        h('button', { class: 'icon-btn flip', 'aria-label': 'Próximo dia', disabled: idx === days.length - 1, onclick: () => { location.hash = '#/roteiro/' + days[idx + 1].date; } }, icon('back'))),
      h('div', { class: 'day-actions' },
        h('button', { class: 'btn primary small', onclick: () => openActivitySheet(app, { date }) }, icon('plus', 16), ' Atividade'),
        h('button', { class: 'btn small', onclick: () => openTransitSheet(app, { date }) }, icon('train-front-tunnel', 16), 'Trajeto'),
        h('a', { class: 'btn small ghost', href: '#/mapa/dia/' + date }, icon('map', 16), ' Mapa do dia'),
        h('button', { class: 'btn small ghost', onclick: () => dayTitleSheet(date) }, icon('edit', 16), ' Nome do dia'))),
    items.length ? null : h('p', { class: 'hint-box' }, icon('lightbulb', 18), h('span', null, 'Toque num horário vazio da linha do tempo, ou em "+ Atividade", para começar o dia. Depois ligue as atividades com "Trajeto".')),
    timeline(app, date, items),
    h('section', { class: 'sec' }, notepad('day', date, { title: 'Anotações do dia' })));
}

function timeline(app, date, items) {
  const ranges = items.map(itemRange);
  let from = 7 * 60, to = 23 * 60;
  for (const [s, e] of ranges) { from = Math.min(from, Math.floor(s / 60) * 60); to = Math.max(to, Math.ceil(e / 60) * 60); }
  to = Math.min(to, 30 * 60);
  const height = (to - from) * PPM;
  const tl = h('div', { class: 'timeline', style: `height:${height}px` });
  for (let m = from; m <= to; m += 60) {
    tl.append(h('div', { class: 'tl-hour', style: `top:${(m - from) * PPM}px` }, h('span', null, fromMin(m % 1440).slice(0, 5))));
    if (m < to) tl.append(h('div', { class: 'tl-half', style: `top:${(m + 30 - from) * PPM}px` }));
  }
  if (date === todayISO()) {
    const now = new Date(); const nm = now.getHours() * 60 + now.getMinutes();
    if (nm >= from && nm <= to) tl.append(h('div', { class: 'tl-now', style: `top:${(nm - from) * PPM}px` }));
  }
  // faixas (lanes) para itens que se sobrepõem
  const order = items.map((it, i) => ({ it, s: ranges[i][0], e: ranges[i][1] })).sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], clusterEnd = -1;
  const flush = () => {
    const lanes = [];
    for (const o of cluster) {
      let l = lanes.findIndex((end) => end <= o.s);
      if (l < 0) { l = lanes.length; lanes.push(0); }
      lanes[l] = o.e; o.lane = l;
    }
    for (const o of cluster) { o.lanes = lanes.length; }
    cluster = [];
  };
  for (const o of order) {
    if (o.s >= clusterEnd && cluster.length) flush();
    cluster.push(o); clusterEnd = Math.max(clusterEnd, o.e);
    if (cluster.length === 1) clusterEnd = o.e;
  }
  flush();
  const dayCity = cityOfDay(date);
  for (const o of order) {
    const top = (o.s - from) * PPM;
    const hh = Math.max((o.e - o.s) * PPM, o.it.type === 'move' ? 30 : 40);
    const style = `top:${top}px;height:${hh}px;--lane:${o.lane};--lanes:${o.lanes}`;
    tl.append(o.it.type === 'move' ? moveBlock(app, o.it, style, hh) : actBlock(app, o.it, style, hh, o.lanes > 1, dayCity));
  }
  // toque num espaço vazio cria atividade naquele horário
  tl.addEventListener('click', (e) => {
    if (e.target !== tl && !e.target.classList.contains('tl-hour') && !e.target.classList.contains('tl-half')) return;
    const y = e.clientY - tl.getBoundingClientRect().top;
    const m = Math.round((from + y / PPM) / 30) * 30;
    openActivitySheet(app, { date, start: fromMin(Math.max(0, m)) });
  });
  return h('div', { class: 'tl-wrap' }, tl);
}

function actBlock(app, it, style, hh, overlap, dayCity) {
  const p = it.placeId ? store.place(it.placeId) : null;
  const cat = p?.cat || 'free';
  const warns = [];
  if (p?.hidden) warns.push('lugar apagado');
  if (p?.season && inSeason(p.season, it.date) === false) warns.push(`fechado nesta data (${seasonText(p.season)})`);
  if (p && dayCity && p.city !== dayCity) warns.push(`fica em ${CITIES[p.city].label}`);
  if (overlap) warns.push('horário sobreposto');
  const cover = p && hh >= 70 ? store.coverOf('place', p.id) : null;
  const title = p ? p.name : (it.title || 'Atividade');
  return h('div', { class: `tl-item act cat-${cat}` + (overlap ? ' overlap' : '') + (hh < 56 ? ' compact' : ''), style, role: 'button', tabindex: '0',
    onclick: (e) => { e.stopPropagation(); if (p && !p.hidden) location.hash = '#/lugar/' + p.id; else openActivitySheet(app, { item: it }); },
    onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } },
    cover ? h('div', { class: 'tl-thumb' }, photoImg(cover, 't', { alt: '' })) : null,
    h('span', { class: 'ic-sq', 'aria-hidden': 'true' }, icon(p ? (CATS[p.cat]?.icon || 'map-pin') : itemIcon(it), 16)),
    h('div', { class: 'tl-body' },
      h('span', { class: 'tl-time' }, `${it.start}${it.end ? '–' + it.end : ''}`),
      h('strong', { class: 'tl-title' }, title),
      it.note && hh >= 80 ? h('span', { class: 'tl-note' }, it.note) : null,
      warns.length ? h('span', { class: 'tl-warn' }, icon('triangle-alert', 13), h('span', null, warns.join(' · '))) : null),
    h('button', { class: 'tl-edit', 'aria-label': 'Editar atividade', onclick: (e) => { e.stopPropagation(); openActivitySheet(app, { item: it }); } }, icon('edit', 16)));
}

function lineBadge(l) {
  return h('span', { class: 'line-badge', style: `--lc:${l.c};--lt:${l.t};${l.border ? `box-shadow:inset 0 0 0 2px ${l.border}` : ''}` }, l.icon ? icon(l.icon, 13) : null, lineLabel(l));
}

function moveBlock(app, it, style, hh) {
  const city = cityOfDay(it.date) || app.city;
  const legs = (it.legs || []).filter((g) => g.line);
  const first = legs[0], last = legs[legs.length - 1];
  const route = first ? [first.from, last.to].filter(Boolean).join(' → ') : '';
  return h('div', { class: 'tl-item move' + (hh < 50 ? ' compact' : ''), style, role: 'button', tabindex: '0', 'aria-label': 'Trajeto ' + route,
    onclick: (e) => { e.stopPropagation(); openTransitSheet(app, { item: it }); },
    onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } },
    h('div', { class: 'mv-line' }, legs.map((g) => { const l = getLine(city, g.line); return l ? lineBadge(l) : null; }),
      route ? h('span', { class: 'mv-route' }, route) : null,
      h('span', { class: 'mv-time' }, `${fmtDur(Number(it.dur) || 15)}`)),
    hh >= 50 && legs.some((g) => g.dir) ? h('span', { class: 'mv-dir' }, legs.filter((g) => g.dir).map((g) => 'sentido ' + g.dir).join(' · ')) : null,
    hh >= 50 && it.note ? h('span', { class: 'mv-dir' }, it.note) : null);
}

// ================= FOLHAS =================
function dayOptions(current) {
  const days = tripDays();
  const opts = days.map((d) => [d.date, `${fmtDay(d.date)} · ${d.cities.map((c) => CITIES[c].label).join('→')}`]);
  if (current && !days.some((d) => d.date === current)) opts.unshift([current, fmtDay(current)]);
  return opts;
}
function lastEnd(date) {
  const its = store.itemsOn(date);
  let m = 0;
  for (const it of its) m = Math.max(m, itemRange(it)[1]);
  return m ? fromMin(Math.min(m, 23 * 60)) : '09:00';
}

export function openActivitySheet(app, { date, placeId, item, start } = {}) {
  const isNew = !item;
  const it = item || {};
  const days = tripDays();
  if (!days.length && !it.date && !date) {
    toast('Primeiro defina as datas da viagem');
    tripSheet(app);
    return;
  }
  let d0 = it.date || date;
  if (!d0) {
    const p = store.place(placeId);
    const forCity = days.filter((d) => d.cities.includes(p?.city));
    d0 = (forCity[0] || days[0]).date;
  }
  let chosen = it.placeId || placeId || null;
  let mode = isNew && !chosen ? 'place' : (chosen ? 'place' : 'free');
  const s0 = it.start || start || lastEnd(d0);
  const f = {
    date: select(d0, dayOptions(d0)),
    start: input(s0, { type: 'time', step: 300 }),
    end: input(it.end || fromMin(Math.min((toMin(s0) || 540) + 120, 23 * 60 + 59)), { type: 'time', step: 300 }),
    title: input(it.title, { placeholder: 'Ex.: Check-in no hotel, almoço, voo…' }),
    note: textarea(it.note, { rows: 3, placeholder: 'Ingresso, reserva, lembrete…' }),
    q: input('', { type: 'search', placeholder: 'Buscar lugar do app…' }),
  };
  const chosenBox = h('div', { class: 'chosen' });
  const results = h('div', { class: 'pick-list' });
  function drawChosen() {
    const p = chosen ? store.place(chosen) : null;
    chosenBox.replaceChildren(p ? h('div', { class: 'chosen-card' },
      h('span', null, catIc(p.cat, 'sm'), h('strong', null, p.name)),
      h('button', { type: 'button', class: 'btn small ghost', onclick: () => { chosen = null; drawChosen(); drawResults(); f.q.focus(); } }, 'Trocar')) : null);
    f.q.parentElement && (f.q.parentElement.hidden = !!p);
    results.hidden = !!p;
  }
  function drawResults() {
    const dc = cityOfDay(f.date.value) || app.city;
    const term = norm(f.q.value.trim());
    let list = store.places().filter((p) => !term || norm(p.name).includes(term) || norm(p.address).includes(term));
    list.sort((a, b) => (b.city === dc) - (a.city === dc) || (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.name.localeCompare(b.name));
    list = list.slice(0, term ? 40 : 25);
    results.replaceChildren(...list.map((p) => h('button', { type: 'button', class: 'pick', onclick: () => { chosen = p.id; drawChosen(); } },
      catIc(p.cat, 'sm'), h('span', { class: 'pick-name' }, p.name), p.city !== dc ? flag(p.city, 16) : null)));
  }
  f.q.addEventListener('input', drawResults);
  f.date.addEventListener('change', drawResults);
  const placePane = h('div', { class: 'pane' }, chosenBox, h('div', { class: 'search-wrap' }, icon('search', 18), f.q), results);
  // ícone do item livre: o escolhido (ou o equivalente ao emoji antigo)
  let chosenIcon = itemIcon(it);
  const icons = FREE_ICONS[chosenIcon] ? Object.keys(FREE_ICONS) : [chosenIcon, ...Object.keys(FREE_ICONS)];
  const ipick = h('div', { class: 'ipick', role: 'radiogroup', 'aria-label': 'Ícone' });
  const drawIcons = () => ipick.replaceChildren(...icons.map((n) => h('button', { type: 'button', class: n === chosenIcon ? 'on' : '', role: 'radio', 'aria-checked': String(n === chosenIcon), 'aria-label': FREE_ICONS[n] || 'Ícone atual', title: FREE_ICONS[n] || '',
    onclick: () => { chosenIcon = n; drawIcons(); } }, icon(n, 21))));
  drawIcons();
  const freePane = h('div', { class: 'pane free-title' }, f.title, ipick);
  const tabs = h('div', { class: 'seg' },
    h('button', { type: 'button', class: mode === 'place' ? 'on' : '', onclick: (e) => setMode('place', e) }, 'Lugar do app'),
    h('button', { type: 'button', class: mode === 'free' ? 'on' : '', onclick: (e) => setMode('free', e) }, 'Outra coisa'));
  function setMode(m) {
    mode = m;
    tabs.children[0].classList.toggle('on', m === 'place'); tabs.children[1].classList.toggle('on', m === 'free');
    placePane.hidden = m !== 'place'; freePane.hidden = m !== 'free';
  }
  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    if (mode === 'place' && !chosen) { err.textContent = 'Escolha um lugar da lista (ou use "Outra coisa").'; return; }
    if (mode === 'free' && !f.title.value.trim()) { err.textContent = 'Escreva o que é a atividade.'; return; }
    if (!f.start.value) { err.textContent = 'Coloque o horário de início.'; return; }
    const data = {
      type: 'act', date: f.date.value, start: f.start.value, end: f.end.value || null,
      placeId: mode === 'place' ? chosen : null,
      title: mode === 'free' ? f.title.value.trim() : null, icon: mode === 'free' ? chosenIcon : null,
      note: f.note.value.trim(),
    };
    if (isNew) await store.create('it', data); else await store.put('it', it.id, data);
    sheet.close();
    toast(isNew ? 'Adicionado ao roteiro' : 'Salvo', isNew && !location.hash.startsWith('#/roteiro') ? { label: 'Ver dia', fn: () => { location.hash = '#/roteiro/' + data.date; } } : null);
  } },
    tabs, placePane, freePane,
    field('Dia', f.date),
    h('div', { class: 'grid2' }, field('Começa', f.start), field('Termina', f.end)),
    field('Nota', f.note),
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Adicionar' : 'Salvar'),
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmSheet('Tirar do roteiro?', { ok: 'Tirar' }))) return;
        await store.remove('it', it.id); sheet.close();
        toast('Removido', { label: 'Desfazer', fn: () => store.put('it', it.id, { hidden: false }) });
      } }, icon('trash', 18), ' Tirar do roteiro') : null,
      !isNew && it.placeId ? h('a', { class: 'btn ghost', href: '#/lugar/' + it.placeId, onclick: () => sheet.close() }, 'Abrir lugar') : null));
  const sheet = openSheet({ title: isNew ? 'Nova atividade' : 'Editar atividade', body: form, tall: true });
  setMode(mode);
  drawResults(); drawChosen();
}

export function openTransitSheet(app, { date, item } = {}) {
  const isNew = !item;
  const it = item || { legs: [{ line: '', from: '', to: '', dir: '' }] };
  const d0 = it.date || date;
  const city = cityOfDay(d0) || app.city;
  const lines = LINES[city];
  const legs = (it.legs || []).map((g) => ({ ...g }));
  if (!legs.length) legs.push({ line: '', from: '', to: '', dir: '' });
  const f = {
    date: select(d0, dayOptions(d0)),
    start: input(it.start || lastEnd(d0), { type: 'time', step: 300 }),
    dur: input(it.dur ?? 20, { type: 'number', min: 1, max: 600, inputmode: 'numeric' }),
    note: textarea(it.note, { rows: 2, placeholder: 'Ex.: comprar Oyster/contactless, saída 3…' }),
  };
  const durBtns = h('div', { class: 'chips' }, [10, 15, 20, 30, 45, 60].map((m) => h('button', { type: 'button', class: 'chip', onclick: () => { f.dur.value = m; } }, m + ' min')));
  const legsBox = h('div', { class: 'legs' });
  function drawLegs() {
    legsBox.replaceChildren(...legs.map((g, i) => {
      const grid = h('div', { class: 'line-grid' }, lines.map((l) => h('button', { type: 'button', class: 'line-pick' + (g.line === l.id ? ' on' : ''), title: l.name,
        style: `--lc:${l.c};--lt:${l.t};${l.border ? `box-shadow:inset 0 0 0 2px ${l.border}` : ''}`,
        onclick: () => { g.line = l.id; drawLegs(); } }, l.icon ? icon(l.icon, 15) : null, lineLabel(l))));
      const from = input(g.from, { placeholder: i === 0 ? 'Estação onde entra' : 'Baldeação em…', oninput: (e) => { g.from = e.target.value; } });
      const to = input(g.to, { placeholder: 'Estação onde desce', oninput: (e) => { g.to = e.target.value; } });
      const dir = input(g.dir, { placeholder: 'Sentido (ex.: Cockfosters)', oninput: (e) => { g.dir = e.target.value; } });
      const sel = getLine(city, g.line);
      return h('fieldset', { class: 'fs leg' },
        h('legend', null, legs.length > 1 ? `Trecho ${i + 1}` : 'Linha', sel ? ' · ' : '', sel ? lineBadge(sel) : null),
        grid,
        h('div', { class: 'grid2' }, field('De', from), field('Até', to)),
        field('Sentido / direção', dir),
        legs.length > 1 ? h('button', { type: 'button', class: 'btn small ghost', onclick: () => { legs.splice(i, 1); drawLegs(); } }, 'Remover trecho') : null);
    }));
  }
  drawLegs();
  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    if (!legs.some((g) => g.line)) { err.textContent = 'Escolha a linha (ou "A pé", ônibus…).'; return; }
    const data = { type: 'move', date: f.date.value, start: f.start.value || '09:00', dur: Math.max(1, Number(f.dur.value) || 15), legs: legs.filter((g) => g.line), note: f.note.value.trim() };
    if (isNew) await store.create('it', data); else await store.put('it', it.id, data);
    sheet.close(); toast(isNew ? 'Trajeto adicionado' : 'Salvo');
  } },
    field('Dia', f.date),
    h('div', { class: 'grid2' }, field('Sai às', f.start), field('Duração (min)', f.dur)),
    durBtns,
    legsBox,
    h('button', { type: 'button', class: 'btn small', onclick: () => { legs.push({ line: '', from: legs[legs.length - 1]?.to || '', to: '', dir: '' }); drawLegs(); } }, icon('plus', 16), ' Baldeação (outro trecho)'),
    field('Nota', f.note),
    err,
    h('div', { class: 'form-actions' },
      h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Adicionar trajeto' : 'Salvar'),
      !isNew ? h('button', { type: 'button', class: 'btn danger ghost', onclick: async () => {
        if (!(await confirmSheet('Apagar este trajeto?'))) return;
        await store.remove('it', it.id); sheet.close();
        toast('Trajeto apagado', { label: 'Desfazer', fn: () => store.put('it', it.id, { hidden: false }) });
      } }, icon('trash', 18), ' Apagar') : null));
  const sheet = openSheet({ title: (isNew ? 'Novo trajeto' : 'Trajeto') + ' · ' + CITIES[city].label, body: form, tall: true });
}

export function tripSheet(app) {
  const t = store.trip();
  const f = {
    mf: input(t.madrid.from, { type: 'date' }), mt: input(t.madrid.to, { type: 'date' }),
    lf: input(t.london.from, { type: 'date' }), lt: input(t.london.to, { type: 'date' }),
  };
  // ao escolher a chegada, sugere a volta / o começo da próxima cidade
  f.mf.addEventListener('change', () => { if (f.mf.value && !f.mt.value) f.mt.value = toISO(new Date(parseISO(f.mf.value).getTime() + 4 * 86400000)); });
  f.mt.addEventListener('change', () => { if (f.mt.value && !f.lf.value) f.lf.value = f.mt.value; });
  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const v = { madrid: { from: f.mf.value, to: f.mt.value }, london: { from: f.lf.value, to: f.lt.value } };
    for (const [c, r] of Object.entries(v)) {
      if ((r.from && !r.to) || (!r.from && r.to)) { err.textContent = `Preencha chegada e saída de ${CITIES[c].label}.`; return; }
      if (r.from && r.from > r.to) { err.textContent = `Em ${CITIES[c].label}, a saída é antes da chegada.`; return; }
      if (r.from && dateRange(r.from, r.to).length > 60) { err.textContent = 'Período longo demais.'; return; }
    }
    await store.put('cfg', 'trip', v);
    sheet.close(); toast('Datas salvas');
    if (location.hash.startsWith('#/roteiro')) location.hash = '#/roteiro';
  } },
    h('p', { class: 'muted small' }, 'O dia da viagem de uma cidade para a outra pode ser o mesmo nas duas.'),
    h('fieldset', { class: 'fs' }, h('legend', null, flag('madrid', 18), 'Madrid'), h('div', { class: 'grid2' }, field('Chegada', f.mf), field('Saída', f.mt))),
    h('fieldset', { class: 'fs' }, h('legend', null, flag('london', 18), 'Londres'), h('div', { class: 'grid2' }, field('Chegada', f.lf), field('Saída', f.lt))),
    err,
    h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', type: 'submit' }, 'Salvar datas')));
  const sheet = openSheet({ title: 'Datas da viagem', body: form });
}

function dayTitleSheet(date) {
  const d = store.dayInfo(date);
  const t = input(d.title, { placeholder: 'Ex.: Dia dos mercados de Natal' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); await store.put('day', date, { title: t.value.trim() }); sheet.close();
  } }, field('Nome do dia', t), h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', type: 'submit' }, 'Salvar')));
  const sheet = openSheet({ title: fmtDay(date, true), body: form });
}
