// Mapa: todos os pontos por categoria, "onde estou", modo "dia do roteiro".
import { h, CATS, CAT_IDS, CITIES, fmtDay, gmapsLink, directionsLink, toast } from '../util.js';
import * as store from '../store.js';
import { icon, iconHTML, photoImg, placeholder } from '../ui.js';
import { tripDays, openActivitySheet } from './roteiro.js';
import { CARTO_KEY } from '../map-config.js';
import { stayOf, stayFacts, stayDirections, stayMaps, editStay } from '../stay.js';
import { missingPos, fixPosButton, onPosStatus } from '../fixpos.js';

let L = null, map = null, mapEl = null, layer = null, meMarker = null, meCircle = null, watchId = null, lastCity = null, lastMode = null;
const S = { cats: new Set(CAT_IDS) };

// fundo do mapa: OpenStreetMap (sem chave) ou CARTO Voyager se houver chave
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
function tileLayer() {
  if (CARTO_KEY) {
    return L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=' + encodeURIComponent(CARTO_KEY), {
      subdomains: 'abcd', maxZoom: 19, crossOrigin: true,
      attribution: OSM_ATTR + ' &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
    });
  }
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, crossOrigin: true, attribution: OSM_ATTR });
}

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((res, rej) => {
    const css = h('link', { rel: 'stylesheet', href: 'vendor/leaflet/leaflet.css' });
    document.head.append(css);
    const s = h('script', { src: 'vendor/leaflet/leaflet.js' });
    s.onload = () => res(window.L);
    s.onerror = rej;
    document.head.append(s);
  });
}

// pino em gota (girado 45°): a ponta fica 42 px abaixo do topo, no meio
function pinIcon(cat, inner, extra = '') {
  return L.divIcon({
    className: 'pin-wrap',
    html: `<span class="pin cat-${cat} ${extra}"><span>${inner}</span></span>`,
    iconSize: [36, 36], iconAnchor: [18, 42], popupAnchor: [0, -38],
  });
}

export function mapView(app, mode, arg) {
  const city = app.city;
  const card = h('div', { class: 'map-card', hidden: true });
  const dayList = h('div', { class: 'map-daylist', hidden: true });
  const days = tripDays();
  const daySel = h('select', { class: 'map-day', 'aria-label': 'Mostrar dia do roteiro', onchange: () => {
    location.hash = daySel.value ? '#/mapa/dia/' + daySel.value : '#/mapa';
  } }, h('option', { value: '' }, 'Todos os lugares'), days.map((d) => h('option', { value: d.date }, fmtDay(d.date) + ' · ' + d.cities.map((c) => CITIES[c].label).join(' → '))));
  daySel.value = mode === 'dia' ? arg : '';
  const chips = h('div', { class: 'chips scroll map-chips' + (mode === 'dia' ? ' hidden' : '') }, CAT_IDS.map((c) => h('button', {
    class: 'chip cat-' + c + (S.cats.has(c) ? ' on' : ''), onclick: (e) => {
      S.cats.has(c) ? S.cats.delete(c) : S.cats.add(c);
      e.currentTarget.classList.toggle('on');
      draw();
    } }, icon(CATS[c].icon, 16), CATS[c].short)));

  // lugares sem posição: aviso com botão para achar todos de uma vez
  const missBtn = fixPosButton(city, { cls: 'mm-btn' });
  const missTxt = h('span', null);
  const missBox = h('div', { class: 'map-missing', hidden: true }, missTxt, missBtn);
  const drawMissing = () => {
    const n = mode === 'dia' ? 0 : missingPos(city).length;
    missBox.hidden = !n && !missBtn.disabled;
    missTxt.replaceChildren(icon('map-pin-off', 16), n ? `${n} lugar${n === 1 ? '' : 'es'} sem posição no mapa` : 'Procurando…');
  };
  drawMissing();
  const offMiss = onPosStatus(() => drawMissing());
  if (!mapEl) mapEl = h('div', { class: 'map', id: 'map' });
  const root = h('div', { class: 'map-page' },
    mapEl,
    h('div', { class: 'map-top' }, h('div', { class: 'map-top-row' }, daySel), chips, missBox),
    h('div', { class: 'map-btns' },
      h('button', { class: 'map-btn zoom-btn', 'aria-label': 'Aproximar', title: 'Aproximar', onclick: () => map && map.zoomIn() }, icon('plus')),
      h('button', { class: 'map-btn zoom-btn', 'aria-label': 'Afastar', title: 'Afastar', onclick: () => map && map.zoomOut() }, icon('minus')),
      h('button', { class: 'map-btn home-btn', 'aria-label': 'Hospedagem', title: 'Hospedagem', onclick: () => goHome() }, icon('house')),
      h('button', { class: 'map-btn', 'aria-label': 'Onde estou', title: 'Onde estou', onclick: () => locate(true) }, icon('locate')),
      h('button', { class: 'map-btn fit-btn', 'aria-label': 'Ver tudo', title: 'Ver tudo', onclick: () => fit() }, icon('scan'))),
    dayList, card);

  // os botões ficam logo acima do cartão (a altura do cartão muda conforme o conteúdo)
  if (window.ResizeObserver) new ResizeObserver(() => { if (!card.hidden) root.style.setProperty('--cardh', card.offsetHeight + 'px'); }).observe(card);

  let markers = new Map();
  function selectPlace(p, pan = true) {
    const c = store.coverOf('place', p.id);
    card.hidden = false;
    card.replaceChildren(
      h('button', { class: 'icon-btn mc-close', 'aria-label': 'Fechar', onclick: () => { card.hidden = true; } }, icon('close', 18)),
      h('a', { class: 'mc-main', href: '#/lugar/' + p.id },
        h('div', { class: 'mc-img' }, c ? photoImg(c, 't', { alt: '' }) : placeholder(p.cat)),
        h('div', { class: 'mc-body' },
          h('span', { class: 'mc-cat cat-' + p.cat }, CATS[p.cat] ? icon(CATS[p.cat].icon, 13) : null, CATS[p.cat]?.label || ''),
          h('strong', null, p.name),
          h('span', { class: 'muted small clamp2' }, [p.hours, p.price].filter(Boolean).join(' · ')))),
      h('div', { class: 'mc-actions' },
        h('a', { class: 'btn small primary', href: '#/lugar/' + p.id }, 'Ver detalhes'),
        h('a', { class: 'btn small', href: directionsLink(p), target: '_blank', rel: 'noopener' }, icon('train-front-tunnel', 16), 'Como chegar'),
        h('a', { class: 'btn small ghost', href: gmapsLink(p), target: '_blank', rel: 'noopener' }, 'Maps'),
        h('button', { class: 'btn small ghost', onclick: () => openActivitySheet(app, { placeId: p.id }) }, icon('plus', 16), 'Roteiro')));
    if (pan && p.lat) map.panTo([p.lat, p.lng], { animate: true });
  }

  // hospedagem: pin próprio, sempre visível (não depende dos filtros)
  function selectHome(st) {
    card.hidden = false;
    card.replaceChildren(
      h('button', { class: 'icon-btn mc-close', 'aria-label': 'Fechar', onclick: () => { card.hidden = true; } }, icon('close', 18)),
      h('div', { class: 'mc-main' },
        h('div', { class: 'mc-img mc-home', 'aria-hidden': 'true' }, icon('house', 26)),
        h('div', { class: 'mc-body' },
          h('span', { class: 'mc-cat cat-home' }, icon('house', 13), 'Nossa hospedagem'),
          h('strong', null, st.name || 'Hospedagem'),
          h('span', { class: 'muted small clamp2' }, st.address))),
      stayFacts(st),
      h('div', { class: 'mc-actions' },
        h('a', { class: 'btn small primary', href: stayDirections(st), target: '_blank', rel: 'noopener' }, icon('train-front-tunnel', 16), 'Como chegar'),
        h('a', { class: 'btn small ghost', href: stayMaps(st), target: '_blank', rel: 'noopener' }, 'Maps'),
        h('button', { class: 'btn small ghost', onclick: () => editStay(app, city) }, 'Editar')));
  }
  function goHome() {
    const st = stayOf(city);
    if (!st) { editStay(app, city); return; }
    if (st.lat == null) { toast('Falta a posição no mapa: toque em "Pegar do endereço".'); editStay(app, city); return; }
    map.setView([st.lat, st.lng], Math.max(map.getZoom(), 16));
    selectHome(st);
  }
  function drawHome() {
    const st = stayOf(city);
    if (!st || st.lat == null) return;
    const m = L.marker([st.lat, st.lng], { icon: pinIcon('home', iconHTML('house', 17), 'home'), zIndexOffset: 3000, title: st.name || 'Hospedagem' }).addTo(layer);
    m.on('click', () => selectHome(st));
    markers.set('__home', m);
  }

  function draw() {
    if (!map) return;
    layer.clearLayers();
    markers = new Map();
    drawHome();
    if (mode === 'dia') {
      const items = store.itemsOn(arg).filter((i) => i.type !== 'move' && i.placeId);
      const pts = [];
      let n = 0;
      const rows = [];
      for (const it of items) {
        const p = store.place(it.placeId);
        if (!p || p.hidden || p.lat == null) continue;
        n++;
        const m = L.marker([p.lat, p.lng], { icon: pinIcon(p.cat, String(n), 'num'), zIndexOffset: 1000 - n, title: p.name }).addTo(layer);
        m.on('click', () => selectPlace(p, false));
        markers.set(p.id, m);
        pts.push([p.lat, p.lng]);
        rows.push(h('button', { class: 'dl-row', onclick: () => { map.setView([p.lat, p.lng], 16); selectPlace(p, false); } },
          h('span', { class: 'dl-n cat-' + p.cat }, n), h('span', { class: 'dl-t' }, it.start), h('span', { class: 'dl-name' }, p.name)));
      }
      if (pts.length > 1) L.polyline(pts, { color: '#FF4655', weight: 4, opacity: 0.8, dashArray: '8 8' }).addTo(layer);
      dayList.hidden = false;
      dayList.replaceChildren(h('strong', { class: 'dl-h' }, fmtDay(arg, true)),
        rows.length ? h('div', { class: 'dl-rows' }, rows) : h('p', { class: 'muted small' }, 'Nenhum lugar do app neste dia ainda.'),
        h('a', { class: 'btn small ghost', href: '#/roteiro/' + arg }, 'Abrir roteiro do dia'));
      return pts;
    }
    dayList.hidden = true;
    const pts = [];
    for (const p of store.places({ city })) {
      if (p.lat == null || p.lng == null) continue;
      const cats = [p.cat, ...(p.also || [])];
      if (!cats.some((c) => S.cats.has(c))) continue;
      const cat = S.cats.has(p.cat) ? p.cat : cats.find((c) => S.cats.has(c));
      const m = L.marker([p.lat, p.lng], { icon: pinIcon(cat, iconHTML(CATS[cat]?.icon || 'map-pin', 17), (p.done ? 'done ' : '') + (p.fav ? 'fav' : '')), title: p.name, riseOnHover: true }).addTo(layer);
      m.on('click', () => selectPlace(p, false));
      markers.set(p.id, m);
      pts.push([p.lat, p.lng]);
    }
    return pts;
  }

  function fit() {
    const pts = [...markers.values()].map((m) => m.getLatLng());
    const day = mode === 'dia';
    // margens: topo flutuante (cidade, dia, categorias) e barra de abas embaixo
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [30, 190], paddingBottomRight: [day ? 30 : 76, day ? 330 : 120], maxZoom: 16 });
    else if (pts.length === 1) map.setView(pts[0], 15);
    else map.setView(CITIES[city].center, CITIES[city].zoom);
  }

  function locate(center) {
    if (!navigator.geolocation) { toast('Sem GPS neste aparelho'); return; }
    if (watchId != null && center && meMarker) { map.setView(meMarker.getLatLng(), Math.max(map.getZoom(), 15)); return; }
    let first = true;
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = navigator.geolocation.watchPosition((pos) => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      if (!meMarker) {
        meMarker = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#1A73E8', fillOpacity: 1 });
        meCircle = L.circle(ll, { radius: pos.coords.accuracy, color: '#1A73E8', weight: 1, fillOpacity: 0.08 });
      }
      meMarker.setLatLng(ll).addTo(map); meCircle.setLatLng(ll).setRadius(pos.coords.accuracy).addTo(map);
      if (first && center) map.setView(ll, Math.max(map.getZoom(), 15));
      first = false;
    }, () => toast('Não consegui sua localização. Libere a permissão.'), { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  }

  loadLeaflet().then((Lx) => {
    L = Lx;
    if (!map) {
      map = L.map(mapEl, { zoomControl: false, attributionControl: true, tap: true }).setView(CITIES[city].center, CITIES[city].zoom);
      // crédito do Leaflet só em texto (sem a bandeirinha, que parecia um emoji no meio do vidro)
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      tileLayer().addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on('click', () => { card.hidden = true; });
    } else {
      map.off('click'); map.on('click', () => { card.hidden = true; });
    }
    requestAnimationFrame(() => {
      map.invalidateSize();
      draw();
      if (mode === 'lugar') {
        const p = store.place(arg);
        if (p?.lat != null) { map.setView([p.lat, p.lng], 16); selectPlace(p, false); }
        else fit();
      } else if (mode === 'casa') {
        const st = stayOf(city);
        if (st?.lat != null) { map.setView([st.lat, st.lng], 16); selectHome(st); }
        else fit();
      } else if (mode === 'dia' || lastCity !== city || lastMode !== 'all') fit();
      lastCity = city; lastMode = mode;
      if (watchId != null) locate(false);
    });
  }).catch(() => {
    mapEl.replaceChildren(h('p', { class: 'pad center' }, 'Não consegui carregar o mapa (sem internet na primeira vez?).'));
  });

  root.update = () => { draw(); drawMissing(); };
  root.cleanup = () => {
    missBtn.cleanup(); offMiss();
    if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    if (meMarker) { meMarker.remove(); meCircle.remove(); meMarker = null; }
  };
  return root;
}
