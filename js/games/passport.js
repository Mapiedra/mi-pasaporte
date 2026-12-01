// 7 · Mi pasaporte.  Todas las banderas por continente para explorar, con los sellos ganados.
import { COUNTRIES } from '../countries.js';
import { settings, totalStars } from '../storage.js';
import { speak, sayItem } from '../speech.js';
import { sfx } from '../sounds.js';
import { CONTINENTS, contOf, region, LEVELS } from '../pool.js';
import { el, flagImg, fitGrid } from '../ui.js';

const TABS = [...CONTINENTS, { id: 'terr', label: 'Territorios', icon: '🏝️', color: 'purple' }];

export function mount(view, { scope, setRepeat }) {
  const stars = settings.get('stars');
  const total = totalStars();
  let modal = null;
  let offGrid = null;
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
        el('p.place', {}, `${cont.icon} ${cont.label} · ${c.sub}`),
        el('p.tags', {},
          c.groups.includes('es') ? el('span.tag', {}, '💬 Hablan español') : null,
          c.groups.includes('eu') ? el('span.tag', {}, '⭐ Unión Europea') : null,
          c.terr ? el('span.tag', {}, '🏝️ Territorio') : null,
          el('span.tag', {}, `${lvl.icon} ${lvl.label}`)),
        el('div.stars', {}, n ? `Sellos: ${'🛂'.repeat(Math.min(n, 8))}${n > 8 ? ` ×${n}` : ''}` : 'Aún sin sello'),
        el('div.end-actions', {},
          el('button.btn.btn-primary', { type: 'button', onclick: () => sayItem(c) }, '🔊 Otra vez'),
          el('button.btn', { type: 'button', onclick: close }, '✖ Cerrar'))));
    document.body.append(modal);
    const cn = c.terr ? '' : ` está en ${cont.label}`;
    speak(`${c.say}${cn}`, { interrupt: false });
  }
  function close() { modal?.remove(); modal = null; }

  const tabsEl = el('div.tabs', { role: 'tablist' });
  const area = el('div.fit-area.passport-area');

  function render() {
    tabsEl.replaceChildren(...TABS.map((t) => el('button.tab', {
      type: 'button', role: 'tab', 'aria-selected': String(t.id === tab), dataset: { color: t.color },
      onclick: () => { if (tab !== t.id) { tab = t.id; sfx.pop(); speak(t.label); render(); } },
    }, el('span', { 'aria-hidden': 'true' }, t.icon), el('span.tab-label', {}, t.label))));

    const list = COUNTRIES
      .filter((c) => (tab === 'terr' ? c.terr : !c.terr && c.cont === tab))
      .sort((a, b) => a.sub.localeCompare(b.sub, 'es') || a.name.localeCompare(b.name, 'es'));
    const grid = el('div.passport-grid', {}, list.map((c) => {
      const n = stars[c.code] || 0;
      return el(`button.passport-item${n ? '.stamped' : ''}`, { type: 'button', 'aria-label': c.name, onclick: () => open(c) },
        el('span.pi-flag', {}, flagImg(c)),
        el('span.name', {}, c.name),
        n ? el('span.stamp', { 'aria-hidden': 'true' }, '✔') : null);
    }));
    area.replaceChildren(grid);
    area.scrollTop = 0;
    offGrid?.();
    offGrid = fitGrid(scope, grid, list.length, { gap: (w) => (w < 500 ? 8 : 10), ratio: 0.92, min: 96, max: 200 });
  }

  view.replaceChildren(
    el('p.garage-head', {}, total ? `Tu pasaporte tiene 🛂 ${total} ${total === 1 ? 'sello' : 'sellos'}` : 'Toca una bandera para escucharla'),
    tabsEl,
    area,
  );
  render();
  setRepeat(() => speak('Este es tu pasaporte. Toca una bandera para escucharla'));
  speak('Este es tu pasaporte');
  return close;
}
