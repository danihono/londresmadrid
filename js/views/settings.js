// Ajustes: sincronização, datas, cotação, aparência, offline, backup, instalar.
import { h, toast, fmtDay } from '../util.js';
import * as store from '../store.js';
import * as sync from '../sync.js';
import { icon, field, input, confirmSheet } from '../ui.js';
import { tripSheet } from './roteiro.js';

export const APP_VERSION = '1.0.0';

function card(title, ...kids) {
  return h('section', { class: 'set-card' }, h('h2', null, title), ...kids);
}

export function settingsView(app) {
  const cards = [syncCard(app), tripCard(app), ratesCard(), themeCard(app), offlineCard(), backupCard(), installCard(app), aboutCard(app)];
  const root = h('div', { class: 'settings' }, h('div', { class: 'page-head' }, h('h1', null, '⚙️ Ajustes')), cards);
  root.cleanup = () => cards.forEach((c) => c && c.cleanup && c.cleanup());
  return root;
}

// ---------- sincronização ----------
function syncCard(app) {
  const box = h('div');
  const draw = () => {
    const s = sync.status();
    if (!s.configured) {
      box.replaceChildren(
        h('p', null, 'Por enquanto tudo fica salvo só neste aparelho.'),
        h('p', { class: 'muted small' }, 'Para os dois celulares verem as mesmas coisas, falta ligar o Firebase (veja o README do projeto). Enquanto isso, dá para passar tudo de um celular para o outro com o Backup aqui embaixo.'));
      return;
    }
    if (s.error && !s.user && !s.ready) { box.replaceChildren(h('p', { class: 'form-err' }, s.error)); return; }
    if (!s.user) {
      const email = input('', { type: 'email', autocomplete: 'username', placeholder: 'seu e-mail', inputmode: 'email' });
      const pass = input('', { type: 'password', autocomplete: 'current-password', placeholder: 'senha' });
      const err = h('p', { class: 'form-err' });
      const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Entrar e sincronizar');
      box.replaceChildren(h('form', { class: 'form', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ''; btn.disabled = true; btn.textContent = 'Entrando…';
        try { await sync.login(email.value, pass.value); toast('Conectado! Sincronizando…'); }
        catch (x) {
          const c = x.code || '';
          err.textContent = c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') ? 'E-mail ou senha incorretos.'
            : c.includes('api-key') || c.includes('configuration') ? 'Configuração do Firebase inválida (confira o js/firebase-config.js).'
            : c.includes('network') ? 'Sem internet agora.' : c.includes('too-many') ? 'Muitas tentativas. Espere um pouco.' : (x.message || String(x));
        } finally { btn.disabled = false; btn.textContent = 'Entrar e sincronizar'; }
      } },
        h('p', { class: 'muted small' }, 'Entre com a conta criada no Firebase. Tudo que vocês fizerem aparece no outro celular, mesmo editando sem internet (sobe quando a conexão voltar).'),
        field('E-mail', email), field('Senha', pass), err, btn));
      return;
    }
    const dot = !s.online ? 'off' : s.error ? 'err' : (s.pending || s.photosPending) ? 'pend' : 'ok';
    const label = !s.online ? 'Sem internet — salvando no aparelho, envio depois'
      : s.error ? s.error
      : s.pending || s.photosPending ? `Enviando…${s.photosPending ? ` (${s.photosPending} foto(s))` : ''}`
      : 'Tudo sincronizado';
    box.replaceChildren(
      h('div', { class: 'sync-st' }, h('span', { class: 'dot ' + dot }), h('span', null, label)),
      h('p', { class: 'muted small' }, 'Conectado como ', h('strong', null, s.user.email || 'conta'), s.lastSync ? ` · última sincronização ${new Date(s.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''),
      h('div', { class: 'row-btns left' },
        s.photosPending ? h('button', { class: 'btn small', onclick: () => sync.flushPhotos() }, 'Enviar fotos agora') : null,
        h('button', { class: 'btn small ghost', onclick: async () => {
          if (await confirmSheet('Sair da conta?', { ok: 'Sair', danger: false, detail: 'O que já está no aparelho continua aqui. Só para de sincronizar.' })) sync.logout();
        } }, 'Sair')));
  };
  draw();
  const off = sync.onStatus(draw);
  const el = card('🔄 Sincronização', box);
  el.cleanup = off;
  return el;
}

// ---------- viagem ----------
function tripCard(app) {
  const t = store.trip();
  const line = (flag, label, r) => h('div', { class: 'kv' }, h('span', null, flag + ' ' + label), h('strong', null, r.from ? `${fmtDay(r.from)} → ${fmtDay(r.to)}` : 'sem data'));
  return card('📅 Datas da viagem', line('🇪🇸', 'Madrid', t.madrid), line('🇬🇧', 'Londres', t.london),
    h('button', { class: 'btn small', onclick: () => tripSheet(app) }, 'Alterar datas'));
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
  return card('💱 Cotação (para mostrar em R$)',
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
  return card('🎨 Aparência', seg);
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
      info.textContent = `Usando ${(e.usage / 1048576).toFixed(0)} MB neste aparelho${persisted ? ' · armazenamento protegido ✓' : ''}.`;
    }
  };
  est();
  btn.addEventListener('click', async () => {
    btn.disabled = true; bar.hidden = false;
    if (navigator.storage?.persist) { try { await navigator.storage.persist(); } catch (e) { /* ok */ } }
    const srcs = store.allBasePhotoSrcs();
    const urls = srcs.flatMap((s) => [`${s}-t.jpg`, `${s}-f.jpg`]);
    const cache = await caches.open('img-v1');
    let done = 0, fail = 0;
    const total = urls.length + store.userPhotoIds().length;
    const step = () => { bar.value = Math.round((done / total) * 100); btn.textContent = `Baixando… ${done}/${total}`; };
    const queue = [...urls];
    async function worker() {
      while (queue.length) {
        const u = queue.shift();
        try {
          if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); else fail++; }
        } catch (e) { fail++; }
        done++; step();
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (sync.status().user) await sync.downloadAllUserPhotos(() => { done++; step(); });
    btn.disabled = false; bar.hidden = true;
    btn.replaceChildren(icon('check', 18), fail ? ` Pronto (${fail} falharam — tente de novo)` : ' Fotos baixadas');
    est();
  });
  return card('📶 Usar sem internet',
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
  return card('💾 Backup', h('p', { class: 'small' }, 'Um arquivo com tudo que vocês adicionaram (anotações, fotos, roteiro, edições). Importar junta com o que já existe, sem apagar nada.'),
    h('div', { class: 'row-btns left' }, exp, imp), msg);
}

// ---------- instalar ----------
function installCard(app) {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return card('📲 Instalar no celular',
    app.installPrompt ? h('button', { class: 'btn primary', onclick: async () => { app.installPrompt.prompt(); app.installPrompt = null; } }, 'Instalar app') : null,
    ios ? h('ol', { class: 'small steps' },
      h('li', null, 'Abra este site no Safari.'),
      h('li', null, 'Toque em Compartilhar (quadrado com a seta para cima).'),
      h('li', null, 'Escolha "Adicionar à Tela de Início".'))
      : h('p', { class: 'small' }, 'No Chrome do Android: menu ⋮ → "Instalar app" (ou "Adicionar à tela inicial").'));
}

function aboutCard(app) {
  return card('ℹ️ Sobre',
    h('p', { class: 'small' }, 'Fotos dos PDFs de vocês e do Wikimedia Commons (o autor e a licença aparecem ao abrir cada foto). Mapa © OpenStreetMap e CARTO. Preços e horários são da temporada 2026: confirmem perto da viagem.'),
    h('p', { class: 'muted small' }, 'Versão ' + APP_VERSION),
    h('button', { class: 'btn small ghost', onclick: () => app.checkUpdate(true) }, 'Procurar atualização'));
}
