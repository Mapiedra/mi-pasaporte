// Juego 8 · ¿Dónde está?  Se ve una bandera y hay que ponerla en su país,
// arrastrándola al globo/mapa o tocando el país. Cada acierto deja una banderita clavada.
import { COUNTRIES } from '../countries.js';
import { settings } from '../storage.js';
import { speak } from '../speech.js';
import { sfx } from '../sounds.js';
import { pool, region, level, whereIs, noun } from '../pool.js';
import { el, flagImg, flagUrl, roundQueue, progressBar, celebrate, tryAgain, nudge, roundEnd, onResize } from '../ui.js';
import { loadWorld, createGlobe, viewForRegion } from '../globe.js';

const ROUND = 8;
const byCode = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
const COLORS = { ok: '#8fd19e', wrong: '#f4b6a6', hint: '#fde4a8' };

/** Botones del globo (los usa también el pasaporte). */
export function globeControls(getGlobe, onMode) {
  const modeBtn = el('button.gbtn.gbtn-mode', { type: 'button' });
  const paintMode = () => {
    const m = settings.get('mapMode') || 'globe';
    modeBtn.textContent = m === 'globe' ? '🗺️ Mapa' : '🌍 Globo';
    modeBtn.setAttribute('aria-label', m === 'globe' ? 'Ver mapa plano' : 'Ver globo');
  };
  modeBtn.addEventListener('click', () => {
    const m = (settings.get('mapMode') || 'globe') === 'globe' ? 'map' : 'globe';
    settings.set('mapMode', m); sfx.pop(); paintMode(); onMode(m);
    speak(m === 'globe' ? 'Globo' : 'Mapa');
  });
  paintMode();
  return el('div.globe-controls', {},
    modeBtn,
    el('button.gbtn', { type: 'button', 'aria-label': 'Acercar', onclick: () => getGlobe()?.zoomBy(1.6) }, '➕'),
    el('button.gbtn', { type: 'button', 'aria-label': 'Alejar', onclick: () => getGlobe()?.zoomBy(1 / 1.6) }, '➖'),
    el('button.gbtn', { type: 'button', 'aria-label': 'Volver a la zona', onclick: () => { const m = settings.get('mapMode') || 'globe'; getGlobe()?.flyTo(viewForRegion(region().id, m), { zoom: viewForRegion(region().id, m).zoom }); } }, '🎯'));
}

export function mount(view, { scope, setRepeat }) {
  let globe = null;
  view.replaceChildren(el('div.loading', {}, '🌍 Preparando el mapa…'));

  loadWorld().then((world) => {
    if (!scope.alive) return;
    start(world);
  }).catch(() => {
    view.replaceChildren(el('div.loading', {}, 'No se ha podido cargar el mapa. Comprueba la conexión y vuelve a entrar.'));
  });

  function start(world) {
    // Solo países que se puedan situar en el mapa
    const list = pool().filter((c) => world.byCode[c.code]);
    const queue = roundQueue(ROUND, list);
    const won = [];
    const solved = new Set();
    const progress = progressBar(ROUND);
    let i = 0;
    let target = null, misses = 0, wrongCode = null, busy = false;

    // ----- Estructura -----
    const canvas = el('canvas.globe-canvas', { 'aria-label': 'Globo terráqueo. Toca un país o arrastra la bandera hasta él.' });
    const box = el('div.globe-box', {}, canvas);
    const flagCard = el('div.drag-flag', { role: 'button', 'aria-label': 'Bandera: arrástrala a su país' });
    const nameEl = el('p.where-name');
    const side = el('div.where-side', {},
      el('p.prompt', {}, '¿Dónde está?'),
      flagCard, nameEl,
      el('p.where-hint.muted', {}, `Arrastra la bandera o toca ${noun() === 'país' ? 'el país' : 'la comunidad'}`),
      globeControls(() => globe, (m) => { globe.setMode(m); globe.setView(viewForRegion(region().id, m)); }));
    view.replaceChildren(progress.node, el('div.play', {}, el('div.layout.where-layout', {}, box, side)));

    const mode = settings.get('mapMode') || 'globe';
    globe = createGlobe(canvas, {
      world, mode, calm: !!settings.get('calm'), view: viewForRegion(region().id, mode),
      colorOf, onTap: (code, pos) => check(code, pos), regions: region().id === 'espana',
    });
    scope.onDispose(() => globe.destroy());
    scope.onDispose(onResize(box, (w, h) => globe.setSize(w, h)));

    function colorOf(code) {
      if (solved.has(code)) return COLORS.ok;
      if (code === wrongCode) return COLORS.wrong;
      // Nivel fácil: se resalta suavemente el continente del país buscado
      if (target && level().id === 1) {
        const c = byCode[code];
        if (c && (target.ccaa ? c.ccaa && c.sub === target.sub : !c.ccaa && c.cont === target.cont)) return COLORS.hint;
      }
      return null;
    }

    // ----- Arrastrar la bandera -----
    let drag = null;
    flagCard.addEventListener('pointerdown', (e) => {
      if (busy) return;
      try { flagCard.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      const r = flagCard.getBoundingClientRect();
      const ghost = flagImg(target, 'flag drag-ghost');
      ghost.style.width = `${Math.min(140, r.width)}px`;
      document.body.append(ghost);
      drag = { id: e.pointerId, ghost, sx: e.clientX, sy: e.clientY, moved: false };
      moveGhost(e);
    });
    flagCard.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true; moveGhost(e); } });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.ghost.remove();
      const moved = drag.moved;
      drag = null;
      if (!moved) { speak(`¿Dónde está ${target.say}?`); return; }
      const code = globe.pickClient(e.clientX, e.clientY);
      if (code === undefined) return; // soltada fuera del mapa: no pasa nada
      const cr = canvas.getBoundingClientRect();
      check(code, { x: e.clientX - cr.left, y: e.clientY - cr.top });
    };
    flagCard.addEventListener('pointerup', endDrag);
    flagCard.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) { drag.ghost.remove(); drag = null; } });
    function moveGhost(e) {
      const w = drag.ghost.offsetWidth || 120, h = w * 0.75;
      drag.ghost.style.left = `${e.clientX - w / 2}px`;
      drag.ghost.style.top = `${e.clientY - h - 10}px`; // por encima del dedo, para ver dónde se suelta
    }

    // ----- Preguntas -----
    function ask() {
      if (!scope.alive) return;
      if (i >= ROUND) { globe.destroy(); return roundEnd(view, { items: won, onAgain: () => start(world), title: '¡Has dado la vuelta al mundo!' }); }
      target = queue[i];
      misses = 0; wrongCode = null; busy = false;
      globe.pulse(null);
      flagCard.replaceChildren(flagImg(target));
      flagCard.classList.remove('pop-in'); void flagCard.offsetWidth; flagCard.classList.add('pop-in');
      nameEl.textContent = target.name;
      progress.set(i);
      globe.setColors(colorOf);
      // Nivel fácil con todo el mundo: el globo gira solo hacia el continente del país
      if (level().id === 1 && !region().continent) {
        const v = viewForRegion(target.cont, settings.get('mapMode') || 'globe');
        globe.flyTo(v, { zoom: v.zoom, dur: 700 });
      }
      const say = () => speak(`¿Dónde está ${target.say}? Pon la bandera en el mapa`);
      setRepeat(say);
      say();
    }

    async function check(code, pos) {
      if (busy || !target) return;
      // Tocar muy cerca del país buscado también vale (y más aún si es diminuto, como el Vaticano)
      if (code !== target.code && pos) {
        const near = world.byCode[target.code]?.tiny ? 28 : 14;
        if (globe.distanceTo(target.code, pos.x, pos.y) < near) code = target.code;
      }
      if (code === target.code) {
        busy = true;
        solved.add(code); wrongCode = null;
        globe.pulse(null);
        globe.addPin(code, flagUrl(target));
        globe.setColors(colorOf);
        won.push(target);
        progress.set(i + 1);
        const m = settings.get('mapMode') || 'globe';
        globe.flyTo(code, { zoom: Math.max(globe.state.zoom, Math.min(globe.zoomFor(code), m === 'globe' ? 3 : 4)) });
        await celebrate(target, { text: whereIs(target) });
        await scope.wait(700);
        if (!scope.alive) return;
        i++;
        // Volvemos a la vista de la zona para la siguiente bandera
        const v = viewForRegion(region().id, m);
        globe.flyTo(v, { zoom: v.zoom, dur: 600 });
        ask();
        return;
      }
      misses++;
      nudge(flagCard);
      if (code && byCode[code]) {
        wrongCode = code; globe.setColors(colorOf);
        sfx.retry();
        await speak(`Esto es ${byCode[code].say}`);
        setTimeout(() => { if (wrongCode === code) { wrongCode = null; globe.setColors(colorOf); } }, 1200);
      } else {
        sfx.retry();
        await speak('Eso es el mar');
      }
      if (!scope.alive || busy) return;
      if (misses >= 2) {
        // Ayuda: el globo va hasta el país y lo hace latir
        globe.pulse(target.code);
        globe.flyTo(target.code, { zoom: Math.min(globe.zoomFor(target.code), 4) });
        await tryAgain(`Mira, ${target.say} está aquí. Pon la bandera`);
      } else {
        await tryAgain('Prueba otra vez');
      }
    }

    ask();
  }

  return () => globe?.destroy();
}
