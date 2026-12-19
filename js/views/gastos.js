// Gastos: o que foi pago, em quantas vezes, a parte de cada um e o que já foi acertado.
// Fica só no app de vocês: cada gasto é um registro cfg:exp-… e os nomes ficam em
// cfg:people. Vai para o outro celular pelo código da viagem; nada disso está no site.
import { h, toast, uid, fmtDay } from '../util.js';
import * as store from '../store.js';
import { icon, openSheet, confirmSheet, field, input, textarea, select, icSq, ring, avatar } from '../ui.js';
import {
  EXP_CATS, catIcon, expCat, MAX_N, parseMoney, fmtMoney, fmtBRL, moneyInput,
  schedule, nOf, shareOf, summary, byMonth, localISO, daysBetween, buildICS, toBRL,
} from '../gastos-calc.js';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const W = ['a', 'b'];
const people = () => { const p = store.cfg('people'); return { a: (p.a || '').trim(), b: (p.b || '').trim() }; };
const nm = (w) => people()[w] || (w === 'a' ? 'Pessoa 1' : 'Pessoa 2');
const cur = (e) => e.cur || 'BRL';
// replaceChildren escreve "null" na tela: tira os vazios antes
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
// data com o ano só quando não é o ano de hoje
const fmtDue = (iso) => fmtDay(iso, true) + (iso.slice(0, 4) !== localISO().slice(0, 4) ? ' de ' + iso.slice(0, 4) : '');
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

// ícone da categoria do gasto num quadradinho colorido
const catSq = (c, cls = '') => icSq(catIcon(c), expCat(c).color, cls);
// valor com o símbolo da moeda menor ("R$", "£", "€", "US$"); sem moeda, em reais
function money(v, c) {
  const t = c ? fmtMoney(v, c) : fmtBRL(v);
  const m = t.match(/^(-?)(R\$|US\$|£|€)\s?(.*)$/);
  return m ? [m[1], h('small', { class: 'cur' }, m[2]), m[3]] : t;
}
// parcelas como bolinhas: cheia = quitada, meia = só um pagou
function dots(sch) {
  const done = sch.filter((p) => p.paidA && p.paidB).length;
  return h('div', { class: 'dots', role: 'img', 'aria-label': `${done} de ${sch.length} parcelas quitadas` },
    sch.map((p) => h('i', { class: p.paidA && p.paidB ? 'on' : (p.paidA || p.paidB) ? 'half' : '' })));
}

function bar(part, whole, cls = '') {
  return h('div', { class: 'bar ' + cls, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct(part, whole)) },
    h('span', { style: `width:${Math.min(100, pct(part, whole))}%` }));
}
function whenText(due, today) {
  const d = daysBetween(today, due);
  return d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d < 0 ? `há ${-d} dia${d === -1 ? '' : 's'}` : `em ${d} dias`;
}
const monthTitle = (key) => {
  if (key === 'sem-data') return 'Sem data';
  const [y, m] = key.split('-').map(Number);
  return MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1) + ' ' + y;
};
function splitText(e) {
  const s = shareOf(e);
  if (s === 50) return 'Metade cada';
  if (s === 100) return 'Só ' + nm('a');
  if (s === 0) return 'Só ' + nm('b');
  return `${nm('a')} ${String(s).replace('.', ',')}% · ${nm('b')} ${String(100 - s).replace('.', ',')}%`;
}

// marca/desmarca a parte de uma pessoa numa parcela (campo próprio: os dois celulares não se atropelam)
function toggle(e, k, w, paid) {
  store.put('cfg', e.id, { [w + k]: paid ? null : Date.now() });
}
function chk(e, p, w) {
  const v = p[w];
  if (!v) return null;
  const paid = w === 'a' ? p.paidA : p.paidB;
  return h('button', {
    class: 'chk' + (paid ? ' on' : ''), type: 'button', 'aria-pressed': String(paid),
    'aria-label': `${nm(w)} ${paid ? 'pagou' : 'não pagou'} ${fmtMoney(v, cur(e))}, parcela ${p.k} de ${p.n}`,
    onclick: (ev) => { ev.stopPropagation(); toggle(e, p.k, w, paid); },
  }, h('span', { class: 'chk-box' }, paid ? icon('check', 14) : null), h('span', { class: 'chk-txt' }, h('span', { class: 'chk-name' }, nm(w)), h('span', { class: 'chk-val' }, money(v, cur(e)))));
}

// ---------- tela ----------
export function gastosView(app) {
  const root = h('div', { class: 'gastos' });
  const ui = app.ui.gastos || (app.ui.gastos = { mode: 'mes', showPaid: false });
  const draw = () => {
    const pp = people();
    if (!pp.a || !pp.b) { root.replaceChildren(head(app, false), setupCard()); return; }
    const exps = store.expenses();
    const today = localISO();
    const s = summary(exps, store.rates(), today);
    fill(root,
      head(app, true),
      exps.length ? kpis(s, today) : null,
      h('div', { class: 'g-actions' },
        h('button', { class: 'btn primary', onclick: () => editExpense(app) }, icon('plus', 18), ' Gasto'),
        exps.length ? h('button', { class: 'btn', onclick: () => calendarSheet() }, icon('calendar-plus', 18), 'Calendário') : null),
      exps.length ? null : h('p', { class: 'hint-box' }, icon('lightbulb', 18), h('span', null, 'Coloque cada coisa que foi paga: o que é, o valor, em quantas vezes e quando vence a 1ª parcela. Depois é só ir marcando o ', icon('check', 14), ' de quem já pagou a sua parte em cada parcela.')),
      exps.length ? h('div', { class: 'g-seg-wrap' }, h('div', { class: 'seg', role: 'tablist' },
        [['mes', 'Por mês'], ['gasto', 'Por gasto']].map(([k, l]) => h('button', { class: ui.mode === k ? 'on' : '', role: 'tab', 'aria-selected': String(ui.mode === k), onclick: () => { ui.mode = k; draw(); } }, l)))) : null,
      exps.length ? (ui.mode === 'mes' ? monthList(app, exps, ui, draw) : expList(app, exps)) : null);
  };
  draw();
  root.update = draw;
  return root;
}

function head(app, ready) {
  return h('div', { class: 'page-head' }, h('h1', null, 'Gastos'),
    ready ? h('button', { class: 'icon-btn', 'aria-label': 'Nomes', onclick: () => peopleSheet() }, icon('gear')) : null);
}

function setupCard() {
  const a = input('', { placeholder: 'Ex.: seu nome', autocomplete: 'off', 'aria-label': 'Primeiro nome' });
  const b = input('', { placeholder: 'Ex.: o nome dela', autocomplete: 'off', 'aria-label': 'Segundo nome' });
  const err = h('p', { class: 'form-err' });
  return h('section', { class: 'set-card g-setup' },
    h('h2', null, 'Quem divide os gastos?'),
    h('p', { class: 'muted small' }, 'Os nomes aparecem nos checks e nos números. Ficam só no app de vocês (vão para o outro celular pelo código da viagem).'),
    h('form', { class: 'form', onsubmit: async (ev) => {
      ev.preventDefault();
      if (!a.value.trim() || !b.value.trim()) { err.textContent = 'Coloque os dois nomes.'; return; }
      document.activeElement?.blur();
      await store.put('cfg', 'people', { a: a.value.trim(), b: b.value.trim() });
    } }, h('div', { class: 'grid2' }, a, b), err, h('button', { class: 'btn primary', type: 'submit' }, 'Começar')));
}

function peopleSheet() {
  const p = people();
  const a = input(p.a), b = input(p.b);
  const s = openSheet({ title: 'Nomes', body: h('form', { class: 'form', onsubmit: async (ev) => {
    ev.preventDefault();
    if (!a.value.trim() || !b.value.trim()) return;
    await store.put('cfg', 'people', { a: a.value.trim(), b: b.value.trim() });
    s.close(); toast('Nomes salvos');
  } }, field('Pessoa 1', a), field('Pessoa 2', b), h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', type: 'submit' }, 'Salvar'))) });
}

// ---------- números ----------
// cada número com um formato: anel (% pago), barra de composição (parte de cada um),
// régua (quando vence o próximo) e bolinhas (parcelas, na lista por gasto)
function kpis(s, today) {
  const next = s.next;
  const paidPct = pct(s.paid, s.total);
  const owe = [['a', 'b'], ['b', 'a']].filter(([x, y]) => s.owe[x + y] > 0)
    .map(([x, y]) => h('p', { class: 'g-owe' }, avatar(nm(x), x, 'sm'), h('span', null, h('strong', null, `${nm(x)} → ${nm(y)}`), ': ', h('span', { class: 'v' }, fmtBRL(s.owe[x + y])), ' em aberto')));
  const parts = s.a.part + s.b.part;
  return h('section', { class: 'kpis' },
    h('div', { class: 'kpi main' },
      h('div', { class: 'kpi-top' },
        h('div', null,
          h('span', { class: 'kpi-l' }, 'Total da viagem'),
          h('strong', { class: 'kpi-v' }, money(s.total))),
        h('div', { class: 'kpi-ring', role: 'img', 'aria-label': `${paidPct}% pago` }, ring(paidPct, 66, 6), h('b', null, paidPct + '%'))),
      h('div', { class: 'kpi-pills' },
        h('span', { class: 'kpi-pill' }, h('span', { class: 'dot ok' }), 'Pago', h('strong', null, money(s.paid))),
        h('span', { class: 'kpi-pill' }, h('span', { class: 'dot' }), 'Falta', h('strong', null, money(s.open)))),
      h('span', { class: 'kpi-foot' }, `${paidPct}% pago · ${s.count} gasto${s.count === 1 ? '' : 's'}`)),
    h('div', { class: 'kpi-people' },
      parts > 0 ? h('div', { class: 'comp', role: 'img', 'aria-label': `Parte de ${nm('a')}: ${pct(s.a.part, parts)}%. Parte de ${nm('b')}: ${100 - pct(s.a.part, parts)}%.` },
        s.a.part > 0 ? h('span', { style: `flex:${s.a.part}` }) : null, s.b.part > 0 ? h('span', { class: 'b', style: `flex:${s.b.part}` }) : null) : null,
      h('div', { class: 'grid2' }, W.map((w) => h('div', { class: 'kpi person p-' + w },
        h('div', { class: 'p-head' }, avatar(nm(w), w, 'sm'), h('span', { class: 'kpi-l' }, nm(w))),
        h('strong', { class: 'kpi-v sm' }, money(s[w].part)),
        bar(s[w].paid, s[w].part, 'thin'),
        h('span', { class: 'kpi-line' }, h('span', null, 'Pago'), h('strong', null, money(s[w].paid))),
        h('span', { class: 'kpi-line' }, h('span', null, 'Falta'), h('strong', null, money(s[w].open))))))),
    s.overdue.total ? h('div', { class: 'kpi warn' }, icon('triangle-alert', 18), h('strong', null, 'Atrasado: ' + fmtBRL(s.overdue.total)),
      h('span', { class: 'muted' }, W.filter((w) => s.overdue[w]).map((w) => `${nm(w)} ${fmtBRL(s.overdue[w])}`).join(' · '))) : null,
    next ? nextKpi(next, s, today)
      : h('div', { class: 'kpi next done' }, icSq('party-popper', '#1E9E5E'), h('span', null, 'Nada em aberto daqui para frente')),
    owe.length ? h('div', { class: 'kpi owe' }, owe, h('span', { class: 'kpi-sub' }, 'Parte de um que ainda não foi paga no cartão do outro.')) : null);
}

function nextKpi(next, s, today) {
  const d = Math.max(0, daysBetween(today, next.due));
  const span = d <= 30 ? 30 : Math.ceil(d / 30) * 30; // régua de 30 dias (ou mais, se o vencimento for depois)
  return h('div', { class: 'kpi next' },
    h('span', { class: 'kpi-l' }, 'Próximo pagamento'),
    h('div', { class: 'next-row' },
      h('div', { class: 'next-date' }, h('strong', null, fmtDue(next.due)), h('span', { class: 'muted' }, whenText(next.due, today))),
      h('strong', { class: 'next-v' }, money(next.total))),
    h('div', { class: 'ruler', style: `--n:${span}`, 'aria-hidden': 'true' },
      h('span', { class: 'ticks' }), h('span', { class: 'mk', style: `--x:${(d / span) * 100}%` }),
      h('span', { class: 'lbl l' }, 'hoje'), h('span', { class: 'lbl r' }, `${span} dias`)),
    h('span', { class: 'kpi-sub' }, W.filter((w) => next[w]).map((w) => `${nm(w)} ${fmtBRL(next[w])}`).join(' · ')),
    h('div', { class: 'next-items' }, next.items.map((it) => h('span', { class: 'tag' }, catSq(it.cat, 'sm'), `${it.title || 'Gasto'}${it.n > 1 ? ` ${it.k}/${it.n}` : ''}`))),
    s.month.total ? h('span', { class: 'kpi-sub' }, 'Ainda vence este mês: ', h('strong', null, fmtBRL(s.month.total))) : null);
}

// ---------- por mês ----------
function monthList(app, exps, ui, redraw) {
  const months = byMonth(exps);
  const thisMonth = localISO().slice(0, 7);
  const hidden = months.filter((m) => m.done && !ui.showPaid);
  const out = [];
  for (const m of months) {
    if (m.done && !ui.showPaid) continue;
    let open = 0;
    for (const { e, p } of m.rows) for (const w of W) if (!(w === 'a' ? p.paidA : p.paidB)) open += toBRL(p[w], cur(e), store.rates());
    out.push(h('section', { class: 'g-month' + (m.key === thisMonth ? ' now' : '') },
      h('div', { class: 'g-mhead' }, h('h2', null, monthTitle(m.key)),
        h('span', { class: 'badge g-mopen ' + (open ? 'warn' : 'ok') }, open ? 'Falta ' + fmtBRL(open) : 'Tudo pago')),
      m.rows.map(({ e, p }) => payRow(app, e, p))));
  }
  return h('div', { class: 'g-list' },
    hidden.length ? h('button', { class: 'btn small ghost g-showpaid', onclick: () => { ui.showPaid = true; redraw(); } }, `Ver ${hidden.length} ${hidden.length === 1 ? 'mês já pago' : 'meses já pagos'}`)
      : ui.showPaid && months.some((m) => m.done) ? h('button', { class: 'btn small ghost g-showpaid', onclick: () => { ui.showPaid = false; redraw(); } }, 'Esconder meses já pagos') : null,
    out.length ? out : h('p', { class: 'hint-box' }, icon('party-popper', 18), h('span', null, 'Tudo pago!')));
}

function payRow(app, e, p) {
  const done = p.paidA && p.paidB;
  return h('div', { class: 'pay-row' + (done ? ' done' : '') },
    h('button', { class: 'pr-main', type: 'button', onclick: () => openExpense(app, e.id) },
      catSq(e.cat),
      h('span', { class: 'pr-txt' },
        h('strong', null, e.title || 'Gasto'),
        h('span', { class: 'muted' }, [p.n > 1 ? `${p.k}/${p.n}` : 'à vista', p.due ? fmtDay(p.due) : null].filter(Boolean).join(' · '))),
      h('span', { class: 'pr-val' }, money(p.value, cur(e)))),
    h('div', { class: 'pr-chks' }, chk(e, p, 'a'), chk(e, p, 'b')));
}

// ---------- por gasto ----------
function expList(app, exps) {
  const sorted = [...exps].sort((x, y) => (x.first || '9').localeCompare(y.first || '9') || (x.created || 0) - (y.created || 0));
  return h('div', { class: 'g-list g-cards' }, sorted.map((e) => {
    const sch = schedule(e);
    const n = sch.length;
    const paidN = sch.filter((p) => p.paidA && p.paidB).length;
    const total = sch.reduce((a, p) => a + p.value, 0);
    const paid = sch.reduce((a, p) => a + (p.paidA ? p.a : 0) + (p.paidB ? p.b : 0), 0);
    return h('button', { class: 'exp-card', type: 'button', onclick: () => openExpense(app, e.id) },
      catSq(e.cat, 'lg2'),
      h('span', { class: 'ec-body' },
        h('strong', { class: 'ec-title' }, e.title || 'Gasto'),
        h('span', { class: 'ec-sub' }, h('span', { class: 'v' }, money(total, cur(e))), n > 1 ? ` · ${n}× ${fmtMoney(sch[n > 1 ? 1 : 0].value, cur(e))}` : ' · à vista'),
        h('span', { class: 'ec-sub muted' }, e.card ? [icon('credit-card', 14), ' ' + nm(e.card) + ' · '] : null, splitText(e)),
        n > 1 && n <= 24 ? dots(sch) : bar(paid, total, 'thin'),
        h('span', { class: 'ec-sub muted' }, paidN === n ? [icon('circle-check', 14), ' Quitado'] : `${paidN}/${n} parcela${n === 1 ? '' : 's'} quitada${n === 1 ? '' : 's'} · falta ${fmtMoney(total - paid, cur(e))}`)));
  }));
}

// ---------- detalhe de um gasto ----------
export function openExpense(app, id) {
  const body = h('div', { class: 'g-detail' });
  const draw = () => {
    const e = store.expenses().find((x) => x.id === id);
    if (!e) { s.close(); return; }
    const sch = schedule(e);
    const today = localISO();
    const late = sch.filter((p) => p.due && p.due <= today && !(p.paidA && p.paidB));
    fill(body,
      h('div', { class: 'gd-head' },
        catSq(e.cat, 'lg2'),
        h('div', null,
          h('strong', { class: 'gd-total' }, money(sch.reduce((a, p) => a + p.value, 0), cur(e))),
          h('span', { class: 'muted' }, sch.length > 1 ? `${sch.length}× de ${fmtMoney(sch[1].value, cur(e))}` : 'à vista'),
          h('span', { class: 'muted' }, e.card ? [icon('credit-card', 14), ' Cartão de ' + nm(e.card) + ' · '] : null, splitText(e)))),
      e.notes ? h('p', { class: 'gd-notes' }, e.notes) : null,
      h('div', { class: 'row-btns left' },
        h('button', { class: 'btn small', onclick: () => editExpense(app, id) }, icon('edit', 16), ' Editar'),
        late.length ? h('button', { class: 'btn small', onclick: async () => {
          const upd = {};
          for (const p of late) { if (!p.paidA) upd['a' + p.k] = Date.now(); if (!p.paidB) upd['b' + p.k] = Date.now(); }
          await store.put('cfg', id, upd);
          toast(`${late.length} parcela${late.length === 1 ? '' : 's'} marcada${late.length === 1 ? '' : 's'} como paga${late.length === 1 ? '' : 's'}`);
        } }, icon('check', 16), `Marcar as que já venceram (${late.length})`) : null),
      h('div', { class: 'gd-list' }, sch.map((p) => h('div', { class: 'pay-row' + (p.paidA && p.paidB ? ' done' : '') },
        h('div', { class: 'pr-main static' },
          h('span', { class: 'pr-k' }, sch.length > 1 ? `${p.k}/${p.n}` : '1×'),
          h('span', { class: 'pr-txt' }, h('strong', null, p.due ? fmtDue(p.due) : 'Sem data'),
            p.due && !(p.paidA && p.paidB) && p.due >= today ? h('span', { class: 'muted' }, whenText(p.due, today)) : null),
          h('span', { class: 'pr-val' }, money(p.value, cur(e)))),
        h('div', { class: 'pr-chks' }, chk(e, p, 'a'), chk(e, p, 'b'))))),
      h('div', { class: 'form-actions' },
        h('button', { class: 'btn ghost danger', onclick: async () => {
          if (!(await confirmSheet(`Apagar "${e.title || 'Gasto'}"?`, { detail: 'Some da lista e dos números nos dois celulares.' }))) return;
          await store.put('cfg', id, { hidden: true });
          toast('Gasto apagado');
        } }, icon('trash', 16), ' Apagar gasto')));
  };
  const e0 = store.expenses().find((x) => x.id === id);
  const off = store.onChange(() => draw());
  const s = openSheet({ title: (e0 ? e0.title : '') || 'Gasto', body, tall: true, onClose: off });
  draw();
  return s;
}

// ---------- editor ----------
export function editExpense(app, id) {
  const e = id ? (store.expenses().find((x) => x.id === id) || {}) : {};
  const isNew = !id;
  let cat = e.cat || 'voo';
  let card = e.card ?? (localStorage.getItem('lastCard') ?? 'b');
  const s0 = shareOf(e);
  let split = isNew || s0 === 50 ? 'half' : s0 === 100 ? 'a' : s0 === 0 ? 'b' : 'pct';
  let lastEdited = 'total';

  const f = {
    title: input(e.title || '', { placeholder: 'Ex.: Passagem São Paulo → Madrid', maxlength: 80 }),
    total: input(e.total ? moneyInput(e.total) : '', { inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off' }),
    cur: select(e.cur || 'BRL', [['BRL', 'R$'], ['EUR', '€'], ['GBP', '£']], { 'aria-label': 'Moeda' }),
    n: select(String(nOf(e)), Array.from({ length: MAX_N }, (_, i) => [String(i + 1), i === 0 ? '1× (à vista)' : `${i + 1}×`])),
    inst: input('', { inputmode: 'decimal', placeholder: '0,00', autocomplete: 'off' }),
    first: input(e.first || localISO(), { type: 'date' }),
    pct: input(split === 'pct' ? String(s0).replace('.', ',') : '50', { inputmode: 'decimal', class: 'pct-in', 'aria-label': '% de ' + nm('a') }),
    notes: textarea(e.notes || '', { rows: 2, placeholder: 'Ex.: comprado na LATAM, fatura vence dia 10' }),
  };
  const n = () => Number(f.n.value) || 1;
  const fillInst = () => { const t = parseMoney(f.total.value); f.inst.value = Number.isFinite(t) && t > 0 ? moneyInput(Math.round((t / n()) * 100) / 100) : ''; };
  const fillTotal = () => { const v = parseMoney(f.inst.value); f.total.value = Number.isFinite(v) && v > 0 ? moneyInput(Math.round(v * n() * 100) / 100) : ''; };
  fillInst();
  f.total.addEventListener('input', () => { lastEdited = 'total'; fillInst(); preview(); });
  f.inst.addEventListener('input', () => { lastEdited = 'inst'; fillTotal(); preview(); });
  f.n.addEventListener('change', () => { if (lastEdited === 'inst' && f.inst.value) fillTotal(); else fillInst(); preview(); });
  f.cur.addEventListener('change', () => preview());
  f.pct.addEventListener('input', () => preview());

  const share = () => split === 'half' ? 50 : split === 'a' ? 100 : split === 'b' ? 0 : Math.max(0, Math.min(100, parseMoney(f.pct.value) || 0));
  const prev = h('p', { class: 'g-preview' });
  function preview() {
    const t = parseMoney(f.total.value);
    if (!(t > 0)) { prev.textContent = ''; return; }
    const sch = schedule({ total: t, n: n(), share: share() });
    const p = sch[sch.length > 1 ? 1 : 0];
    const c = f.cur.value;
    prev.replaceChildren(
      h('strong', null, sch.length > 1 ? `${sch.length}× de ${fmtMoney(p.value, c)}` : `À vista: ${fmtMoney(p.value, c)}`),
      sch[0].value !== p.value ? ` (a 1ª fica ${fmtMoney(sch[0].value, c)})` : '',
      h('br'), !p.b ? `Tudo de ${nm('a')}` : !p.a ? `Tudo de ${nm('b')}` : `${nm('a')} ${fmtMoney(p.a, c)} + ${nm('b')} ${fmtMoney(p.b, c)}${sch.length > 1 ? ' por parcela' : ''}`);
  }

  const catChips = h('div', { class: 'chips g-cats', role: 'radiogroup', 'aria-label': 'Categoria' });
  const drawCats = () => catChips.replaceChildren(...Object.entries(EXP_CATS).map(([k, c]) => h('button', { type: 'button', class: 'chip' + (k === cat ? ' on' : ''), role: 'radio', 'aria-checked': String(k === cat), onclick: () => { cat = k; drawCats(); } }, icon(c.icon, 16), c.label)));
  drawCats();
  const seg = (opts, get, set) => {
    const el = h('div', { class: 'seg' });
    const draw = () => el.replaceChildren(...opts.map(([v, l]) => h('button', { type: 'button', class: get() === v ? 'on' : '', 'aria-pressed': String(get() === v), onclick: () => { set(v); draw(); } }, l)));
    draw();
    return el;
  };
  const pctRow = h('div', { class: 'pct-row' }, f.pct, h('span', null, '% de ' + nm('a') + ' (o resto é de ' + nm('b') + ')'));
  pctRow.hidden = split !== 'pct';
  const cardSeg = seg([['a', nm('a')], ['b', nm('b')], ['', 'Outro']], () => card, (v) => { card = v; });
  const splitSeg = seg([['half', 'Metade'], ['a', 'Só ' + nm('a')], ['b', 'Só ' + nm('b')], ['pct', '%']], () => split, (v) => { split = v; pctRow.hidden = v !== 'pct'; preview(); });

  const err = h('p', { class: 'form-err' });
  const form = h('form', { class: 'form', onsubmit: async (ev) => {
    ev.preventDefault();
    const total = parseMoney(f.total.value);
    if (!(total > 0)) { err.textContent = 'Coloque o valor.'; f.total.focus(); return; }
    if (!f.first.value) { err.textContent = 'Coloque a data da 1ª parcela.'; return; }
    const data = {
      title: f.title.value.trim() || EXP_CATS[cat].label, cat, total: Math.round(total * 100) / 100, cur: f.cur.value,
      n: n(), first: f.first.value, card, share: share(), notes: f.notes.value.trim(), hidden: false,
    };
    const nid = id || uid('exp');
    localStorage.setItem('lastCard', card);
    if (isNew) data.created = Date.now();
    await store.put('cfg', nid, data);
    sheet.close();
    toast(isNew ? 'Gasto adicionado' : 'Gasto salvo');
  } },
    field('O que é', f.title),
    catChips,
    h('div', { class: 'g-money' }, field('Valor total', f.total), field('Moeda', f.cur)),
    h('div', { class: 'grid2' }, field('Parcelas', f.n), field('Valor da parcela', f.inst)),
    field('1ª parcela vence em', f.first, 'As outras caem no mesmo dia dos meses seguintes.'),
    h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Cartão de quem'), cardSeg),
    h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Divisão'), splitSeg, pctRow),
    prev,
    field('Anotações', f.notes),
    err,
    h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Adicionar gasto' : 'Salvar')));
  preview();
  const sheet = openSheet({ title: isNew ? 'Novo gasto' : 'Editar gasto', body: form, tall: true });
  if (isNew) setTimeout(() => f.title.focus(), 250);
  return sheet;
}

// ---------- calendário ----------
const ICS_PATH = 'cal/gastos.ics';
function calendarSheet() {
  let who = localStorage.getItem('calWho') || 'ab';
  if (!['a', 'b', 'ab'].includes(who)) who = 'ab';
  const info = h('p', { class: 'g-cal-info' });
  const addBtn = h('button', { class: 'btn primary', onclick: () => go(false) }, icon('calendar-plus', 18), 'Adicionar ao Calendário');
  const dlBtn = h('button', { class: 'btn ghost small', onclick: () => go(true) }, icon('download', 16), ' Baixar o arquivo (.ics)');
  const build = () => buildICS(store.expenses(), store.rates(), people(), who);
  const drawInfo = () => {
    const { count } = build();
    const s = summary(store.expenses(), store.rates());
    const dues = s.dues.filter((d) => (who === 'ab' ? d.total : d[who]) > 0);
    info.replaceChildren(count
      ? h('span', null, h('strong', null, `${count} dia${count === 1 ? '' : 's'} de pagamento`), dues.length > 1 ? `, de ${fmtDue(dues[0].due)} a ${fmtDue(dues[dues.length - 1].due)}` : dues.length ? `: ${fmtDue(dues[0].due)}` : '', '.')
      : h('span', null, 'Nada em aberto daqui para frente para ', who === 'ab' ? 'vocês' : nm(who), '.'));
    addBtn.disabled = dlBtn.disabled = !count;
  };
  async function go(download) {
    const { ics, count } = build();
    if (!count) return;
    localStorage.setItem('calWho', who);
    const name = 'gastos-viagem' + (who === 'ab' ? '' : '-' + nm(who).toLowerCase().normalize('NFD').replace(/[^\w]/g, '')) + '.ics';
    if (!download && navigator.serviceWorker?.controller && 'caches' in window) {
      try {
        const url = new URL(ICS_PATH, location.href.split('#')[0]).href;
        const c = await caches.open('ics');
        await c.put(url, new Response(ics, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } }));
        location.assign(url + '?v=' + Date.now());
        return;
      } catch (err) { console.warn('ics via SW', err); }
    }
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: name, style: 'display:none' });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toast('Arquivo baixado: abra ele para pôr no Calendário');
  }
  const whoSeg = h('div', { class: 'seg' });
  const drawSeg = () => whoSeg.replaceChildren(...[['a', nm('a')], ['b', nm('b')], ['ab', 'Os dois']].map(([v, l]) => h('button', { type: 'button', class: who === v ? 'on' : '', 'aria-pressed': String(who === v), onclick: () => { who = v; drawSeg(); drawInfo(); } }, l)));
  drawSeg(); drawInfo();
  openSheet({ title: 'Pôr no Calendário', body: h('div', { class: 'form' },
    h('p', null, 'Cria no Calendário do celular um evento em cada dia em que tem parcela para pagar, com aviso ', h('strong', null, 'na véspera e no dia, às 9h'), '.'),
    h('div', { class: 'field' }, h('span', { class: 'f-label' }, 'Parcelas de quem'), whoSeg),
    info,
    h('div', { class: 'form-actions' }, addBtn, dlBtn),
    h('p', { class: 'muted small' }, 'No iPhone aparece "Adicionar tudo". Se mudarem as parcelas depois, apague os eventos antigos ("… pagar …") e adicione de novo. Os valores não saem do celular: o arquivo é montado aqui mesmo.')) });
}
