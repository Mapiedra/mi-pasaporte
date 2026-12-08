// Arranque, navegación y pantallas de inicio y ajustes.
import { REGIONS, LEVELS, region, level, byCode } from './pool.js';
import { settings, totalStars, resetStars } from './storage.js';
import { speak, stopSpeaking, unlockSpeech, spanishVoices, hasSpeech, sayItem } from './speech.js';
import { unlockAudio, sfx } from './sounds.js';
import { el, createScope } from './ui.js';
import * as quiz from './games/quiz.js';
import * as listen from './games/listen.js';
import * as puzzle from './games/puzzle.js';
import * as memory from './games/memory.js';
import * as spell from './games/spell.js';
import * as continent from './games/continent.js';
import * as passport from './games/passport.js';
import * as where from './games/where.js';

export const GAMES = [
  { id: 'quiz', title: '¿Qué país es?', say: '¿Qué país es?', icon: '🔤', color: 'blue', mod: quiz, hint: 'Mira la bandera y elige el país' },
  { id: 'listen', title: 'Escucha y toca', say: 'Escucha y toca', icon: '👂', color: 'green', mod: listen, hint: 'Escucha el país y toca su bandera' },
  { id: 'where', title: '¿Dónde está?', say: '¿Dónde está?', icon: '📍', color: 'green', mod: where, hint: 'Pon la bandera en el globo' },
  { id: 'continent', title: '¿De dónde es?', say: '¿De dónde es?', icon: '🗺️', color: 'amber', mod: continent, hint: 'Di en qué continente está' },
  { id: 'puzzle', title: 'Puzle', say: 'Puzle', icon: '🧩', color: 'purple', mod: puzzle, hint: 'Monta la bandera pieza a pieza' },
  { id: 'memory', title: 'Parejas', say: 'Parejas', icon: '🃏', color: 'teal', mod: memory, hint: 'Busca las banderas iguales' },
  { id: 'spell', title: 'Escribe el país', say: 'Escribe el país', icon: '✏️', color: 'red', mod: spell, hint: 'Ordena las letras' },
  { id: 'passport', title: 'Mi pasaporte', say: 'Mi pasaporte', icon: '🛂', color: 'navy', mod: passport, hint: 'Todas las banderas y tus sellos' },
];

const view = document.getElementById('view');
const titleEl = document.getElementById('title');
const repeatBtn = document.getElementById('repeat');
const homeBtn = document.getElementById('home');
const gearBtn = document.getElementById('gear');

let current = null; // { scope, cleanup }
let repeatFn = null;

function setRepeat(fn) {
  repeatFn = fn;
  repeatBtn.hidden = !fn;
}
repeatBtn.addEventListener('click', () => repeatFn?.());

function applyCalm() {
  document.documentElement.classList.toggle('calm', !!settings.get('calm'));
}

function route() {
  current?.cleanup?.();
  current?.scope.dispose();
  stopSpeaking();
  setRepeat(null);
  window.scrollTo(0, 0);

  const id = location.hash.replace(/^#\/?/, '');
  const game = GAMES.find((g) => g.id === id);
  const scope = createScope();
  homeBtn.hidden = !id;

  if (game) {
    titleEl.textContent = game.title;
    document.title = `${game.title} · Mi Pasaporte`;
    view.className = `view game game-${game.id}`;
    const cleanup = game.mod.mount(view, { scope, setRepeat, game });
    current = { scope, cleanup };
  } else if (id === 'ajustes') {
    titleEl.textContent = 'Ajustes';
    document.title = 'Ajustes · Mi Pasaporte';
    view.className = 'view settings scroll-y';
    renderSettings(scope);
    current = { scope };
  } else {
    titleEl.textContent = 'Mi Pasaporte';
    document.title = 'Mi Pasaporte';
    view.className = 'view home';
    renderHome();
    current = { scope };
  }
  view.focus({ preventScroll: true });
}

/** Ventana con opciones grandes (zona o nivel). */
function picker(title, options, current, onPick) {
  const modal = el('div.modal', { onclick: (e) => { if (e.target === modal) modal.remove(); } },
    el('div.modal-card.picker-card.pop-in', {},
      el('h2', {}, title),
      el('div.picker-grid', { dataset: { n: options.length } }, options.map((o) =>
        el('button.picker-option', {
          type: 'button', 'aria-pressed': String(o.id === current), dataset: { color: o.color || '' },
          onclick: () => { modal.remove(); sfx.pop(); onPick(o); },
        },
        el('span.picker-icon', { 'aria-hidden': 'true' }, o.icon),
        el('span.picker-label', {}, o.label),
        o.hint ? el('span.picker-hint', {}, o.hint) : null))),
      el('button.btn', { type: 'button', onclick: () => modal.remove() }, '✖ Cerrar')));
  document.body.append(modal);
  speak(title);
}

function renderHome() {
  const stars = totalStars();
  const r = region(), l = level();
  view.replaceChildren(
    el('div.home-head', {},
      el('button.chooser', { type: 'button', onclick: () => picker('¿Dónde viajamos?', REGIONS, r.id, (o) => {
        settings.set('region', o.id); speak(o.label); renderHome();
      }) }, el('span.chooser-icon', { 'aria-hidden': 'true' }, r.icon), el('span', {}, r.label), el('span.chooser-caret', { 'aria-hidden': 'true' }, '▾')),
      el('button.chooser', { type: 'button', onclick: () => picker('¿Qué nivel?', LEVELS, l.id, (o) => {
        settings.set('level', o.id); speak(`Nivel ${o.label}`); renderHome();
      }) }, el('span.chooser-icon', { 'aria-hidden': 'true' }, l.icon), el('span', {}, l.label), el('span.chooser-caret', { 'aria-hidden': 'true' }, '▾')),
      el('p.home-stars', {}, stars ? `🛂 ${stars} ${stars === 1 ? 'sello' : 'sellos'}` : ''),
      el('div.install-slot.home-install')),
    el('div.home-area', {},
      el('div.game-grid', {}, GAMES.map((g) =>
        el('a.game-card', {
          href: `#/${g.id}`,
          dataset: { color: g.color },
          onclick: () => { sfx.pop(); speak(g.say); },
        },
        el('span.game-icon', { 'aria-hidden': 'true' }, g.icon),
        el('span.game-title', {}, g.title),
        el('span.game-hint', {}, g.hint))))),
  );
  refreshInstall();
  setRepeat(() => speak('¡Elige un juego!'));
}

// ---------- Ajustes (para adultos) ----------

function segmented(label, key, values, fmt = String) {
  const group = el('div.segmented', { role: 'radiogroup', 'aria-label': label });
  const paint = () => group.querySelectorAll('button').forEach((b) =>
    b.setAttribute('aria-checked', String(Number(b.dataset.v) === settings.get(key))));
  values.forEach((v) => group.append(el('button', {
    type: 'button', role: 'radio', dataset: { v },
    onclick: () => { settings.set(key, v); paint(); },
  }, fmt(v))));
  paint();
  return el('div.setting', {}, el('span.setting-label', {}, label), group);
}

function toggle(label, key, onChange) {
  const input = el('input', { type: 'checkbox', checked: !!settings.get(key),
    onchange: (e) => { settings.set(key, e.target.checked); onChange?.(); } });
  return el('label.setting.toggle', {}, el('span.setting-label', {}, label), input);
}

function renderSettings(scope) {
  const voiceSelect = el('select', { onchange: (e) => settings.set('voice', e.target.value) });
  const fillVoices = () => {
    const vs = spanishVoices();
    voiceSelect.replaceChildren(el('option', { value: '' }, 'Automática (español)'),
      ...vs.map((v) => el('option', { value: v.name, selected: v.name === settings.get('voice') }, `${v.name} (${v.lang})`)));
  };
  fillVoices();
  if (hasSpeech) speechSynthesis.addEventListener('voiceschanged', fillVoices);

  view.replaceChildren(el('div.settings-wrap', {},
    el('h2', {}, 'Juegos'),
    segmented('Opciones para elegir', 'options', [2, 3, 4]),
    segmented('Piezas del puzle', 'puzzle', [2, 3, 4], (v) => `${v * v}`),
    segmented('Parejas', 'pairs', [3, 4, 6, 8]),
    el('h2', {}, 'Voz y sonido'),
    segmented('Velocidad de la voz', 'rate', [0.7, 0.85, 1], (v) => ({ 0.7: 'Lenta', 0.85: 'Normal', 1: 'Rápida' })[v]),
    el('div.setting', {}, el('span.setting-label', {}, 'Voz'), voiceSelect),
    el('button.btn', { type: 'button', onclick: () => sayItem(byCode.es, 'Hola, esta es la bandera de') }, '🔊 Probar voz'),
    hasSpeech ? null : el('p.warn', {}, 'Este navegador no tiene voz. Prueba con Chrome, Edge o Safari.'),
    toggle('Efectos de sonido', 'sounds'),
    toggle('Animaciones mínimas', 'calm', applyCalm),
    el('h2', {}, 'App'),
    el('p.muted', {}, isStandalone() ? '✅ Funcionando como app instalada.' : 'Instálala para abrirla desde la pantalla de inicio, a pantalla completa y sin conexión.'),
    el('div.install-slot'),
    el('h2', {}, 'Progreso'),
    el('button.btn', { type: 'button', onclick: () => {
      if (confirm('¿Borrar todos los sellos del pasaporte?')) { resetStars(); alert('Sellos borrados.'); }
    } }, '🗑️ Borrar sellos'),
    el('a.btn.btn-primary.done', { href: '#/' }, '✔ Listo'),
  ));
  refreshInstall();
  return scope;
}

// Engranaje: hay que mantenerlo pulsado 2 segundos (para que el niño no entre sin querer).
(function setupGear() {
  let timer = null;
  const start = (e) => {
    e.preventDefault();
    gearBtn.classList.add('holding');
    timer = setTimeout(() => { gearBtn.classList.remove('holding'); location.hash = '#/ajustes'; }, 2000);
  };
  const cancel = () => { clearTimeout(timer); gearBtn.classList.remove('holding'); };
  gearBtn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => gearBtn.addEventListener(ev, cancel));
  gearBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  gearBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') location.hash = '#/ajustes'; });
})();

// Pantalla "¡Vamos!": el primer toque activa la voz y el sonido (obligatorio en móviles).
function startOverlay() {
  const overlay = document.getElementById('start');
  const go = document.getElementById('go');
  // ?captura: sin pantalla de inicio (solo para hacer capturas de la tienda/instalación).
  if (new URLSearchParams(location.search).has('captura')) { overlay.remove(); return; }
  go.addEventListener('click', () => {
    unlockAudio();
    unlockSpeech();
    sfx.honk();
    overlay.classList.add('hide');
    setTimeout(() => overlay.remove(), 400);
    const id = location.hash.replace(/^#\/?/, '');
    speak(id ? GAMES.find((g) => g.id === id)?.say || '' : '¡Hola! Prepara tu pasaporte. Elige un juego.');
  }, { once: true });
  go.focus();
}

// ---------- Instalar como app ----------
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // mostramos nuestro propio botón
  installPrompt = e;
  refreshInstall();
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  refreshInstall();
  speak('¡Ya tienes Mi Pasaporte en tu pantalla!');
});

function installHelp() {
  const steps = isIOS
    ? [el('li', {}, 'Abre esta página en ', el('b', {}, 'Safari'), '.'),
      el('li', {}, 'Toca el botón ', el('b', {}, 'Compartir'), ' (el cuadrado con la flecha ⬆️).'),
      el('li', {}, 'Elige ', el('b', {}, '«Añadir a pantalla de inicio»'), ' y luego ', el('b', {}, 'Añadir'), '.')]
    : [el('li', {}, 'Abre el menú del navegador (', el('b', {}, '⋮'), ' o ', el('b', {}, '…'), ').'),
      el('li', {}, 'Elige ', el('b', {}, '«Instalar aplicación»'), ' o ', el('b', {}, '«Añadir a pantalla de inicio»'), '.')];
  const modal = el('div.modal', { onclick: (e) => { if (e.target === modal) modal.remove(); } },
    el('div.modal-card.install-card.pop-in', {},
      el('img', { src: 'assets/icons/icon-192.png', alt: '', width: 96, height: 96 }),
      el('h2', {}, 'Instalar Mi Pasaporte'),
      el('ol.install-steps', {}, steps),
      el('button.btn.btn-primary', { type: 'button', onclick: () => modal.remove() }, '¡Entendido!')));
  document.body.append(modal);
}

function installButton() {
  if (isStandalone()) return null;
  return el('button.btn.install-btn', {
    type: 'button',
    onclick: async () => {
      if (installPrompt) {
        installPrompt.prompt();
        await installPrompt.userChoice.catch(() => null);
        installPrompt = null;
        refreshInstall();
      } else {
        installHelp();
      }
    },
  }, '📲 Instalar como app');
}

function refreshInstall() {
  document.querySelectorAll('.install-slot').forEach((slot) => slot.replaceChildren(...[installButton()].filter(Boolean)));
}

applyCalm();
window.addEventListener('hashchange', route);
route();
startOverlay();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
