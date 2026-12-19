// Ajustes: sincronização, datas, cotação, aparência, offline, backup, instalar.
import { h, toast, fmtDay } from '../util.js';
import * as store from '../store.js';
import * as sync from '../sync.js';
import { icon, field, input, confirmSheet, icSq, flag } from '../ui.js';
import { tripSheet } from './roteiro.js';
import { stayOf, editStay } from '../stay.js';
import { missingPos, fixPosButton } from '../fixpos.js';
import { CITIES } from '../util.js';

export const APP_VERSION = '2.0.0';

// cartão com o ícone num quadrado colorido (como nos Ajustes do iPhone)
function card([ic, color], title, ...kids) {
  return h('section', { class: 'set-card' }, h('h2', null, icSq(ic, color, 'solid'), title), ...kids);
}

export function settingsView(app) {
  const cards = [syncCard(app), tripCard(app), stayCard(app), posCard(), ratesCard(), themeCard(app), offlineCard(), backupCard(), installCard(app), aboutCard(app)];
  const root = h('div', { class: 'settings' }, h('div', { class: 'page-head' }, h('h1', null, 'Ajustes')), cards);
  root.cleanup = () => cards.forEach((c) => c && c.cleanup && c.cleanup());
  return root;
}

// ---------- sincronização ----------
const SITE = () => location.origin + location.pathname;

function syncCard(app) {
  const box = h('div', { class: 'sync-box' });
  let mode = 'start'; // start | join (desconectado)
  const draw = () => {
    const s = sync.status();
    if (!s.configured) {
      box.replaceChildren(
        h('p', null, 'Por enquanto tudo fica salvo só neste aparelho.'),
        h('p', { class: 'muted small' }, 'Para os dois celulares verem as mesmas coisas, falta ligar o Firebase (veja o README do projeto). Enquanto isso, dá para passar tudo de um celular para o outro com o Backup aqui embaixo.'));
      return;
    }
    if (s.error && !s.ready) { box.replaceChildren(h('p', { class: 'form-err' }, s.error)); return; }
    if (!s.code) { box.replaceChildren(...(mode === 'join' ? joinForm() : startView())); return; }

    const dot = !s.online ? 'off' : s.error ? 'err' : (s.pending || s.photosPending) ? 'pend' : 'ok';
    const label = !s.online ? 'Sem internet — salvando no aparelho, envio depois'
      : s.error ? s.error
      : s.pending || s.photosPending ? `Enviando…${s.photosPending ? ` (${s.photosPending} foto(s))` : ''}`
      : s.lastSync ? 'Tudo sincronizado' : 'Conectando…';
    const pretty = sync.formatCode(s.code);
    box.replaceChildren(
      h('div', { class: 'sync-st' }, h('span', { class: 'dot ' + dot }), h('span', null, label)),
      s.lastSync ? h('p', { class: 'muted small' }, `Última sincronização às ${new Date(s.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`) : null,
      h('div', { class: 'f-label' }, 'Código da viagem'),
      h('div', { class: 'trip-code', translate: 'no' }, pretty),
      h('div', { class: 'row-btns left' },
        h('button', { class: 'btn small', onclick: () => copyText(s.code) }, icon('copy', 16), ' Copiar'),
        navigator.share ? h('button', { class: 'btn small', onclick: () => shareCode(s.code) }, icon('share', 16), ' Enviar') : null),
      h('p', { class: 'muted small' }, 'No outro celular: Ajustes → Sincronização → ', h('strong', null, 'Já tenho um código'), '. Quem tiver esse código vê e edita a viagem — mande só para quem vai com você.'),
      h('div', { class: 'row-btns left' },
        s.photosPending ? h('button', { class: 'btn small', onclick: () => sync.flushPhotos() }, 'Enviar fotos agora') : null,
        h('button', { class: 'btn small ghost', onclick: async () => {
          if (await confirmSheet('Desconectar este celular?', { ok: 'Desconectar', danger: false, detail: 'O que já está aqui continua no aparelho. Só para de sincronizar. Para voltar, cole o código de novo.' })) {
            mode = 'start'; await sync.disconnect(); toast('Desconectado');
          }
        } }, 'Desconectar deste celular')));
  };

  function startView() {
    const err = h('p', { class: 'form-err' });
    const create = h('button', { class: 'btn primary', onclick: async () => {
      create.disabled = true; err.textContent = '';
      try { await sync.createCode(); toast('Código criado! Envie para o outro celular.'); }
      catch (x) { err.textContent = x.message || String(x); create.disabled = false; }
    } }, 'Criar código da viagem');
    return [
      h('p', null, 'Sem login nem senha: os dois celulares usam o mesmo ', h('strong', null, 'código da viagem'), '.'),
      h('p', { class: 'muted small' }, 'Só um de vocês cria o código e manda para o outro, que cola aqui. O que cada um já fez no celular é juntado. Funciona mesmo editando sem internet (sobe quando a conexão voltar).'),
      create,
      h('button', { class: 'btn', onclick: () => { mode = 'join'; draw(); } }, 'Já tenho um código'),
      err,
    ];
  }

  function joinForm() {
    const inp = input('', { placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX', autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: 'false', class: 'code-input', 'aria-label': 'Código da viagem' });
    const err = h('p', { class: 'form-err' });
    const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Conectar');
    setTimeout(() => inp.focus(), 50);
    return [h('form', { class: 'form', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      if (!sync.isValidCode(inp.value)) { err.textContent = 'Código inválido. Ele tem 20 letras e números (os traços não importam).'; return; }
      btn.disabled = true; btn.textContent = 'Conectando…';
      try { await sync.connect(inp.value); toast('Conectado! Sincronizando…'); }
      catch (x) { err.textContent = x.message || String(x); btn.disabled = false; btn.textContent = 'Conectar'; }
    } },
      field('Código da viagem', inp, 'Cole o código que o outro celular mandou.'),
      err,
      h('div', { class: 'row-btns left' }, btn,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => { mode = 'start'; draw(); } }, 'Voltar')))];
  }

  draw();
  const off = sync.onStatus(draw);
  const el = card(['refresh-cw', '#2F7FD1'], 'Sincronização', box);
  el.cleanup = off;
  return el;
}

async function copyText(code) {
  const txt = sync.formatCode(code);
  try { await navigator.clipboard.writeText(txt); toast('Código copiado'); }
  catch (e) { toast('Não deu para copiar. Segure o código para selecionar.'); }
}
async function shareCode(code) {
  const text = `Código da nossa viagem no app Partiu: ${sync.formatCode(code)}\n\nAbra ${SITE()} → Ajustes → Sincronização → "Já tenho um código" e cole.`;
  try { await navigator.share({ title: 'Código da viagem', text }); }
  catch (e) { if (e && e.name !== 'AbortError') copyText(code); }
}

// ---------- viagem ----------
function tripCard(app) {
  const t = store.trip();
  const line = (city, label, r) => h('div', { class: 'kv' }, h('span', null, flag(city, 18), label), h('strong', null, r.from ? `${fmtDay(r.from)} → ${fmtDay(r.to)}` : 'sem data'));
  return card(['calendar-days', '#E0344B'], 'Datas da viagem', line('madrid', 'Madrid', t.madrid), line('london', 'Londres', t.london),
    h('button', { class: 'btn small', onclick: () => tripSheet(app) }, 'Alterar datas'));
}

function stayCard(app) {
  const rows = Object.entries(CITIES).map(([k, c]) => {
    const st = stayOf(k);
    return h('div', { class: 'set-row' },
      h('span', null, flag(k, 22), h('span', null, h('strong', null, c.label), h('br'),
        h('span', { class: 'muted small' }, st ? [st.address, st.floor].filter(Boolean).join(' · ') + (st.lat == null ? ' · sem posição no mapa' : '') : 'Não cadastrada'))),
      h('button', { class: 'btn small', onclick: () => editStay(app, k) }, st ? 'Editar' : 'Adicionar'));
  });
  return card(['house', '#E8A92E'], 'Hospedagem', h('p', { class: 'small muted' }, 'Fica só no app de vocês (e vai pelo código da viagem). Não aparece no site público.'), ...rows);
}

// lugares que vocês adicionaram sem latitude/longitude não aparecem no mapa
function posCard() {
  const miss = missingPos();
  if (!miss.length) return null;
  const btn = fixPosButton(null, { cls: 'btn primary small' });
  const c = card(['map-pin-off', '#E07B24'], 'Lugares sem posição no mapa',
    h('p', { class: 'small muted' }, `${miss.length} lugar${miss.length === 1 ? '' : 'es'} não aparece${miss.length === 1 ? '' : 'm'} no mapa porque não ${miss.length === 1 ? 'tem' : 'têm'} posição. O app procura todos pelo endereço ou pelo nome (leva uns segundos por lugar).`),
    h('div', { class: 'pos-list' }, miss.map((p) => h('span', { class: 'tag' }, CITIES[p.city] ? flag(p.city, 14) : null, p.name || 'Sem nome'))),
    h('div', { class: 'row-btns left' }, btn));
  c.cleanup = btn.cleanup;
  return c;
}

function ratesCard() {
  const r = store.rates();
  const gbp = input(String(r.gbp).replace('.', ','), { inputmode: 'decimal' });
  const eur = input(String(r.eur).replace('.', ','), { inputmode: 'decimal' });
  const save = async () => {
    const g = parseFloat(gbp.value.replace(',', '.')), e = parseFloat(eur.value.replace(',', '.'));
    if (!(g > 0) || !(e > 0)) { toast('Valores inválidos'); return; }
    await store.put('cfg', 'rates', { gbp: g, eur: e });
    toast('Cotação salva');
  };
  return card(['coins', '#1E9E5E'], 'Cotação (para mostrar em R$)',
    h('div', { class: 'grid2' }, field('£ 1 libra = R$', gbp), field('€ 1 euro = R$', eur)),
    h('p', { class: 'muted small' }, 'Atualize perto da viagem (inclua o IOF/spread do cartão se quiser ser realista).'),
    h('button', { class: 'btn small', onclick: save }, 'Salvar cotação'));
}

function themeCard(app) {
  const cur = localStorage.getItem('theme') || 'auto';
  const seg = h('div', { class: 'seg' }, [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([k, l]) =>
    h('button', { class: cur === k ? 'on' : '', onclick: (e) => {
      localStorage.setItem('theme', k); app.applyTheme();
      seg.querySelectorAll('button').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on');
    } }, l)));
  return card(['sun-moon', '#8E52C9'], 'Aparência', seg);
}

// ---------- offline ----------
function offlineCard() {
  const info = h('p', { class: 'muted small' });
  const bar = h('progress', { max: 100, value: 0, hidden: true });
  const btn = h('button', { class: 'btn' }, icon('download', 18), ' Baixar todas as fotos');
  const est = async () => {
    if (navigator.storage?.estimate) {
      const e = await navigator.storage.estimate();
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      info.replaceChildren(`Usando ${(e.usage / 1048576).toFixed(0)} MB neste aparelho${persisted ? ' · armazenamento protegido' : ''}.`, persisted ? icon('shield-check', 14) : '');
    }
  };
  est();
  btn.addEventListener('click', async () => {
    btn.disabled = true; bar.hidden = false;
    if (navigator.storage?.persist) { try { await navigator.storage.persist(); } catch (e) { /* ok */ } }
    const urls = store.allBasePhotoURLs().map((u) => new URL(u, location.href).href);
    const cache = await caches.open('img-v1');
    let done = 0, fail = 0;
    const total = urls.length + store.userPhotoIds().length;
    const step = () => { bar.value = Math.round((done / total) * 100); btn.textContent = `Baixando… ${done}/${total}`; };
    const queue = [...urls];
    async function worker() {
      while (queue.length) {
        const u = queue.shift();
        try {
          if (!(await cache.match(u))) { const r = await fetch(u, { mode: 'cors' }); if (r.ok) await cache.put(u, r); else fail++; }
        } catch (e) { fail++; }
        done++; step();
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (sync.status().code) await sync.downloadAllUserPhotos(() => { done++; step(); });
    btn.disabled = false; bar.hidden = true;
    btn.replaceChildren(icon('check', 18), fail ? ` Pronto (${fail} falharam — tente de novo)` : ' Fotos baixadas');
    est();
  });
  return card(['cloud-download', '#0E8FA8'], 'Usar sem internet',
    h('p', { class: 'small' }, 'O app já funciona offline depois de aberto uma vez. Antes de viajar, toque aqui com Wi-Fi para guardar todas as fotos. O mapa guarda as regiões que vocês já abriram, então dê uma passeada por Madrid e Londres no mapa antes.'),
    btn, bar, info);
}

// ---------- backup ----------
function backupCard() {
  const msg = h('p', { class: 'muted small' });
  const exp = h('button', { class: 'btn small', onclick: async () => {
    exp.disabled = true; msg.textContent = 'Preparando…';
    try {
      const data = await store.exportBackup();
      const name = `viagem-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Backup da viagem' }); msg.textContent = 'Backup compartilhado.'; return; }
        catch (e) { if (e.name === 'AbortError') { msg.textContent = ''; return; } }
      }
      const a = h('a', { href: URL.createObjectURL(file), download: name });
      document.body.append(a); a.click(); a.remove();
      msg.textContent = `Backup salvo (${(file.size / 1048576).toFixed(1)} MB).`;
    } catch (e) { msg.textContent = 'Erro: ' + e.message; }
    finally { exp.disabled = false; }
  } }, icon('share', 16), ' Exportar backup');
  const imp = h('button', { class: 'btn small ghost', onclick: () => {
    const inp = h('input', { type: 'file', accept: 'application/json,.json' });
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      msg.textContent = 'Importando…';
      try {
        const r = await store.importBackup(JSON.parse(await f.text()));
        msg.textContent = `Importado: ${r.records} registro(s) atualizado(s), ${r.photos} foto(s).`;
      } catch (e) { msg.textContent = 'Erro: ' + e.message; }
    };
    inp.click();
  } }, icon('upload', 16), ' Importar backup');
  return card(['archive', '#6B655D'], 'Backup', h('p', { class: 'small' }, 'Um arquivo com tudo que vocês adicionaram (anotações, fotos, roteiro, edições). Importar junta com o que já existe, sem apagar nada.'),
    h('div', { class: 'row-btns left' }, exp, imp), msg);
}

// ---------- instalar ----------
function installCard(app) {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return card(['smartphone', '#2F7FD1'], 'Instalar no celular',
    app.installPrompt ? h('button', { class: 'btn primary', onclick: async () => { app.installPrompt.prompt(); app.installPrompt = null; } }, 'Instalar app') : null,
    ios ? h('ol', { class: 'small steps' },
      h('li', null, 'Abra este site no Safari.'),
      h('li', null, 'Toque em Compartilhar (quadrado com a seta para cima).'),
      h('li', null, 'Escolha "Adicionar à Tela de Início".'))
      : h('p', { class: 'small' }, 'No Chrome do Android: menu ⋮ → "Instalar app" (ou "Adicionar à tela inicial").'));
}

function aboutCard(app) {
  return card(['info', '#6B655D'], 'Sobre',
    h('p', { class: 'small' }, 'Fotos dos PDFs de vocês e do Wikimedia Commons (o autor e a licença aparecem ao abrir cada foto). Mapa © OpenStreetMap e CARTO. Preços e horários são da temporada 2026: confirmem perto da viagem.'),
    h('p', { class: 'muted small' }, 'Versão ' + APP_VERSION),
    h('button', { class: 'btn small ghost', onclick: () => app.checkUpdate(true) }, 'Procurar atualização'));
}
