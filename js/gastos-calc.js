// Contas da aba Gastos, sem tela (dá para testar no Node).
// Valores sempre em centavos (inteiros) para a soma das partes bater exato.
// Um gasto: { title, cat, total, cur, n, first, card, share, a1..aN, b1..bN }
//   share = % da pessoa "a"; aK / bK = hora em que a parte da parcela K foi paga (ou null).

export const EXP_CATS = {
  voo: { label: 'Voo', icon: 'plane', color: '#2F7FD1' },
  hospedagem: { label: 'Hospedagem', icon: 'bed-double', color: '#E8A92E' },
  passeio: { label: 'Ingresso / passeio', icon: 'ticket', color: '#8E52C9' },
  transporte: { label: 'Transporte', icon: 'train-front', color: '#1E9E5E' },
  seguro: { label: 'Seguro', icon: 'shield-check', color: '#0E8FA8' },
  comida: { label: 'Comida', icon: 'utensils', color: '#E07B24' },
  compras: { label: 'Compras', icon: 'shopping-bag', color: '#E0344B' },
  outros: { label: 'Outros', icon: 'package', color: '#7A746B' },
};
export const expCat = (c) => EXP_CATS[c] || EXP_CATS.outros;
export const catIcon = (c) => expCat(c).icon;

export const MAX_N = 48;
export const cents = (v) => Math.round((Number(v) || 0) * 100);

// "4.500" -> 4500 · "4.500,00" -> 4500 · "450,5" -> 450.5 · "1,234.56" -> 1234.56
export function parseMoney(input) {
  let s = String(input ?? '').trim().replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return NaN;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) {
    s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lc >= 0) {
    const dec = s.split(',').length === 2 && s.length - lc - 1 <= 2;
    s = dec ? s.replace(',', '.') : s.replace(/,/g, '');
  } else if (ld >= 0) {
    const dec = s.split('.').length === 2 && s.length - ld - 1 <= 2;
    if (!dec) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const CUR = { BRL: 'BRL', EUR: 'EUR', GBP: 'GBP' };
const fmts = {};
export function fmtMoney(c, cur = 'BRL') {
  const k = CUR[cur] || 'BRL';
  fmts[k] = fmts[k] || new Intl.NumberFormat('pt-BR', { style: 'currency', currency: k });
  return fmts[k].format((c || 0) / 100).replace(/\u00a0/g, ' ');
}
export const fmtBRL = (c) => fmtMoney(c, 'BRL');
// número para campo de texto: 1234.5 -> "1.234,50"
export const moneyInput = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function toBRL(c, cur, rates) {
  if (cur === 'EUR') return Math.round(c * (Number(rates?.eur) || 0));
  if (cur === 'GBP') return Math.round(c * (Number(rates?.gbp) || 0));
  return c;
}

// ---------- datas ----------
const pad = (n) => String(n).padStart(2, '0');
export function addMonths(iso, k) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1 + k, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(Math.min(d, last))}`;
}
export function localISO(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function daysBetween(fromISO, toISO) {
  const [a, b, c] = fromISO.split('-').map(Number), [x, y, z] = toISO.split('-').map(Number);
  return Math.round((Date.UTC(x, y - 1, z) - Date.UTC(a, b - 1, c)) / 864e5);
}

// ---------- parcelas ----------
export const nOf = (e) => Math.max(1, Math.min(MAX_N, Math.round(Number(e?.n) || 1)));
export function shareOf(e) {
  const s = Number(e?.share);
  return Number.isFinite(s) && e?.share !== null && e?.share !== '' ? Math.max(0, Math.min(100, s)) : 50;
}

// parcelas do gasto, na moeda dele (centavos): o resto da divisão vai na 1ª
export function schedule(e) {
  const n = nOf(e);
  const total = Math.max(0, cents(e.total));
  const base = Math.floor(total / n);
  const rest = total - base * n;
  const sa = shareOf(e);
  const out = [];
  for (let k = 1; k <= n; k++) {
    const value = base + (k === 1 ? rest : 0);
    const a = Math.round(value * sa / 100);
    const b = value - a;
    out.push({
      k, n, value, a, b,
      due: e.first ? addMonths(e.first, k - 1) : null,
      paidA: a === 0 || !!e['a' + k],
      paidB: b === 0 || !!e['b' + k],
    });
  }
  return out;
}
export const instValue = (e) => schedule(e)[nOf(e) > 1 ? 1 : 0].value; // parcela "normal" (sem o resto)

// ---------- números ----------
const person = () => ({ part: 0, paid: 0, open: 0 });
export function summary(exps, rates, today = localISO()) {
  const s = {
    count: 0, total: 0, paid: 0, open: 0,
    a: person(), b: person(),
    owe: { ab: 0, ba: 0 }, // ab: o que "a" ainda passa para "b" (cartão de b)
    next: null, month: { a: 0, b: 0, total: 0 }, overdue: { a: 0, b: 0, total: 0, count: 0 },
  };
  const ym = today.slice(0, 7);
  const byDue = new Map();
  for (const e of exps) {
    s.count++;
    const cur = e.cur || 'BRL';
    for (const p of schedule(e)) {
      for (const w of ['a', 'b']) {
        const v = toBRL(p[w], cur, rates);
        if (!v) continue;
        const paid = w === 'a' ? p.paidA : p.paidB;
        s[w].part += v;
        s.total += v;
        if (paid) { s[w].paid += v; s.paid += v; continue; }
        s[w].open += v; s.open += v;
        if (e.card && e.card !== w) s.owe[w + e.card] += v;
        if (!p.due) continue;
        if (p.due < today) { s.overdue[w] += v; s.overdue.total += v; s.overdue.count++; continue; }
        if (p.due.slice(0, 7) === ym) { s.month[w] += v; s.month.total += v; }
        const d = byDue.get(p.due) || { due: p.due, a: 0, b: 0, total: 0, items: [] };
        d[w] += v; d.total += v;
        let it = d.items.find((x) => x.id === e.id && x.k === p.k);
        if (!it) d.items.push(it = { id: e.id, title: e.title, cat: e.cat, k: p.k, n: p.n, a: 0, b: 0 });
        it[w] += v;
        byDue.set(p.due, d);
      }
    }
  }
  const dues = [...byDue.keys()].sort();
  if (dues.length) s.next = byDue.get(dues[0]);
  s.dues = dues.map((d) => byDue.get(d));
  return s;
}

// parcelas agrupadas por mês (para a lista "Por mês")
export function byMonth(exps) {
  const months = new Map();
  for (const e of exps) {
    for (const p of schedule(e)) {
      const key = p.due ? p.due.slice(0, 7) : 'sem-data';
      if (!months.has(key)) months.set(key, []);
      months.get(key).push({ e, p });
    }
  }
  const keys = [...months.keys()].sort((x, y) => (x === 'sem-data') - (y === 'sem-data') || x.localeCompare(y));
  return keys.map((key) => {
    const rows = months.get(key).sort((x, y) => (x.p.due || '').localeCompare(y.p.due || '') || (x.e.title || '').localeCompare(y.e.title || ''));
    return { key, rows, done: rows.every(({ p }) => p.paidA && p.paidB) };
  });
}

// ---------- calendário (.ics) ----------
function icsText(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
// dobra linhas com mais de 75 bytes (UTF-8), sem partir um caractere
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '', len = 0, max = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (len + b > max) { out.push(cur); cur = ''; len = 0; max = 74; }
    cur += ch; len += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const icsDate = (iso) => iso.replace(/-/g, '');
function stamp(d = new Date()) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// who: 'a' | 'b' | 'ab'. Um evento de dia inteiro por data com algo em aberto (de hoje em diante).
export function buildICS(exps, rates, names, who = 'ab', today = localISO(), now = new Date()) {
  const s = summary(exps, rates, today);
  const ws = who === 'ab' ? ['a', 'b'] : [who];
  const nm = (w) => names?.[w] || (w === 'a' ? 'Pessoa 1' : 'Pessoa 2');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//viagem-madrid-londres//gastos//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsText('Gastos da viagem')];
  let count = 0;
  for (const d of s.dues) {
    const tot = ws.reduce((acc, w) => acc + d[w], 0);
    if (!tot) continue;
    count++;
    const title = who === 'ab' ? `Viagem: pagar ${fmtBRL(tot)}` : `${nm(who)}: pagar ${fmtBRL(tot)} (viagem)`;
    const lines = [];
    for (const it of d.items) {
      const parts = ws.filter((w) => it[w]).map((w) => (who === 'ab' ? `${nm(w)} ${fmtBRL(it[w])}` : fmtBRL(it[w])));
      if (parts.length) lines.push(`${it.title || 'Gasto'}${it.n > 1 ? ` ${it.k}/${it.n}` : ''}: ${parts.join(' + ')}`);
    }
    lines.push('', 'Marque como pago no app, na aba Gastos.');
    const [y, m, dd] = d.due.split('-').map(Number);
    const end = localISO(new Date(y, m - 1, dd + 1));
    L.push('BEGIN:VEVENT',
      `UID:gastos-${icsDate(d.due)}-${who}@viagem-madrid-londres`,
      'DTSTAMP:' + stamp(now),
      'DTSTART;VALUE=DATE:' + icsDate(d.due),
      'DTEND;VALUE=DATE:' + icsDate(end),
      'SUMMARY:' + icsText(title),
      'DESCRIPTION:' + icsText(lines.join('\n')),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(title), 'TRIGGER:-PT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(title), 'TRIGGER:PT9H', 'END:VALARM',
      'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return { ics: L.map(fold).join('\r\n') + '\r\n', count };
}
