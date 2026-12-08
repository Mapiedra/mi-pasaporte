// 7 · Mi pasaporte.  Todas las banderas por continente, en lista o en el globo, con los sellos ganados.
import { COUNTRIES } from '../countries.js';
import { settings, totalStars } from '../storage.js';
import { speak, sayItem } from '../speech.js';
import { sfx } from '../sounds.js';
import { CONTINENTS, contOf, region, LEVELS, REGIONS, whereIs } from '../pool.js';
import { el, flagImg, fitGrid, onResize } from '../ui.js';
import { loadWorld, createGlobe, viewForRegion } from '../globe.js';
import { globeControls } from './where.js';

const TABS = [...CONTINENTS, REGIONS.find((r) => r.id === 'espana'), { id: 'terr', label: 'Territorios', icon: '🏝️', color: 'purple' }];
const inTab = (c, tab) => (tab === 'espana' ? !!c.ccaa : tab === 'terr' ? c.terr : !c.terr && !c.ccaa && c.cont === tab);
const byCode = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
const STAMPED = '#8fd19e', TAB_SOFT = '#fbeccb';

export function mount(view, { scope, setRepeat }) {
  const stars = settings.get('stars');
  const total = totalStars();
  let modal = null;
  let offGrid = null;
  let globe = null, offGlobe = null;
  let showGlobe = false;
  // Empezamos en el continente elegido en el inicio (o Europa).
  let tab = region().continent ? region().id : 'europa';

  function open(c) {
    sfx.pop();
    sayItem(c);
    const n = stars[c.code] || 0;
    close();
    const cont = contOf(c.cont);
    const lvl = LEVELS.find((l) => l.id === c.level);
    modal = el('div.modal', { onclick: (e) => { if (e.target === modal) close(); } },
      el('div.modal-card.pop-in', {},
        el('div.modal-flag', {}, flagImg(c)),
        el('h2', {}, c.name),
        el('p.place', {}, c.ccaa ? `🇪🇸 España · ${c.sub}` : `${cont.icon} ${cont.label} · ${c.sub}`),
        el('p.tags', {},
          c.groups.includes('es') ? el('span.tag', {}, '💬 Hablan español') : null,
          c.groups.includes('eu') ? el('span.tag', {}, '⭐ Unión Europea') : null,
          c.terr ? el('span.tag', {}, '🏝️ Territorio') : null,
          el('span.tag', {}, `${lvl.icon} ${lvl.label}`)),
        el('div.stars', {}, n ? `Sellos: ${'🛂'.repeat(Math.min(n, 8))}${n > 8 ? ` ×${n}` : ''}` : 'Aún sin sello'),
        el('div.end-actions', {},
          el('button.btn.btn-primary', { type: 'button', onclick: () => sayItem(c) }, '🔊 Otra vez'),
          el('button.btn', { type: 'button', onclick: () => { close(); showOnGlobe(c.code); } }, '🌍 Ver en el globo'),
          el('button.btn', { type: 'button', onclick: close }, '✖ Cerrar'))));
    document.body.append(modal);
    speak(whereIs(c), { interrupt: false });
  }
  function close() { modal?.remove(); modal = null; }

  const tabsEl = el('div.tabs.tabs-7', { role: 'tablist' });
  const area = el('div.fit-area.passport-area');

  const tabView = (id) => {
    const m = settings.get('mapMode') || 'globe';
    return viewForRegion(id === 'terr' ? 'world' : id, m);
  };

  function colorOf(code) {
    if (stars[code]) return STAMPED;
    const c = byCode[code];
    if (c && inTab(c, tab)) return TAB_SOFT;
    return null;
  }

  function renderTabs() {
    tabsEl.replaceChildren(...TABS.map((t) => el('button.tab', {
      type: 'button', role: 'tab', 'aria-selected': String(t.id === tab), dataset: { color: t.color },
      onclick: () => {
        if (tab === t.id && !showGlobe) return;
        tab = t.id; sfx.pop(); speak(t.label); renderTabs();
        if (showGlobe && globe) { const v = tabView(tab); globe.setRegions(tab === 'espana'); globe.setColors(colorOf); globe.flyTo(v, { zoom: v.zoom }); } else renderList();
      },
    }, el('span', { 'aria-hidden': 'true' }, t.icon), el('span.tab-label', {}, t.label))),
    el('button.tab.view-toggle', {
      type: 'button', 'aria-pressed': String(showGlobe),
      onclick: () => { sfx.pop(); setGlobe(!showGlobe); },
    }, el('span', { 'aria-hidden': 'true' }, showGlobe ? '📋' : '🌍'), el('span.tab-label', {}, showGlobe ? 'Lista' : 'Globo')));
  }

  function renderList() {
    const list = COUNTRIES
      .filter((c) => inTab(c, tab))
      .sort((a, b) => a.sub.localeCompare(b.sub, 'es') || a.name.localeCompare(b.name, 'es'));
    const grid = el('div.passport-grid', {}, list.map((c) => {
      const n = stars[c.code] || 0;
      return el(`button.passport-item${n ? '.stamped' : ''}`, { type: 'button', 'aria-label': c.name, onclick: () => open(c) },
        el('span.pi-flag', {}, flagImg(c)),
        el('span.name', {}, c.name),
        n ? el('span.stamp', { 'aria-hidden': 'true' }, '✔') : null);
    }));
    area.classList.remove('globe-mode');
    area.replaceChildren(grid);
    area.scrollTop = 0;
    offGrid?.();
    offGrid = fitGrid(scope, grid, list.length, { gap: (w) => (w < 500 ? 8 : 10), ratio: 0.92, min: 96, max: 200 });
  }

  async function renderGlobe() {
    offGrid?.(); offGrid = null;
    area.classList.remove('scroll-y');
    area.classList.add('globe-mode');
    area.replaceChildren(el('div.loading', {}, '🌍 Preparando el globo…'));
    const world = await loadWorld().catch(() => null);
    if (!scope.alive || !showGlobe) return;
    if (!world) { area.replaceChildren(el('div.loading', {}, 'No se ha podido cargar el mapa.')); return; }
    const canvas = el('canvas.globe-canvas', { 'aria-label': 'Globo terráqueo. Toca un país para ver su bandera.' });
    const box = el('div.globe-box', {}, canvas);
    area.replaceChildren(el('div.passport-globe', {}, box,
      globeControls(() => globe, (m) => { globe.setMode(m); globe.setView(tabView(tab)); })));
    const mode = settings.get('mapMode') || 'globe';
    globe = createGlobe(canvas, {
      world, mode, calm: !!settings.get('calm'), view: tabView(tab), colorOf, regions: tab === 'espana',
      onTap: (code) => { if (code && byCode[code]) open(byCode[code]); },
    });
    offGlobe = onResize(box, (w, h) => globe.setSize(w, h));
  }

  function setGlobe(on) {
    showGlobe = on;
    if (!on) { offGlobe?.(); offGlobe = null; globe?.destroy(); globe = null; }
    renderTabs();
    return on ? renderGlobe() : renderList();
  }

  /** Desde la ficha: abre el globo y vuela hasta el país, que late un momento. */
  async function showOnGlobe(code) {
    const c = byCode[code];
    tab = c.ccaa ? 'espana' : c.terr ? 'terr' : c.cont;
    if (!showGlobe || !globe) await setGlobe(true);
    else { renderTabs(); globe.setRegions(tab === 'espana'); globe.setColors(colorOf); }
    if (!globe) return;
    globe.pulse(code);
    await globe.flyTo(code, { zoom: Math.min(globe.zoomFor(code), 5) });
    speak(`Aquí está ${c.say}`);
    setTimeout(() => globe?.pulse(null), 3500);
  }

  view.replaceChildren(
    el('p.garage-head', {}, total ? `Tu pasaporte tiene 🛂 ${total} ${total === 1 ? 'sello' : 'sellos'}` : 'Toca una bandera para escucharla'),
    tabsEl,
    area,
  );
  renderTabs();
  renderList();
  setRepeat(() => speak('Este es tu pasaporte. Toca una bandera para escucharla'));
  speak('Este es tu pasaporte');
  return () => { close(); offGlobe?.(); globe?.destroy(); };
}
