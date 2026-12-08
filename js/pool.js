// Qué banderas entran en juego según la zona (continente o grupo) y el nivel elegidos.
import { COUNTRIES } from './countries.js';
import { settings } from './storage.js';
import { shuffle } from './ui.js';

export const byCode = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

export const CONTINENTS = [
  { id: 'europa', label: 'Europa', icon: '🏰', color: 'blue' },
  { id: 'america', label: 'América', icon: '🌎', color: 'green' },
  { id: 'asia', label: 'Asia', icon: '🏯', color: 'red' },
  { id: 'africa', label: 'África', icon: '🦁', color: 'amber' },
  { id: 'oceania', label: 'Oceanía', icon: '🐨', color: 'teal' },
];
export const contOf = (id) => CONTINENTS.find((c) => c.id === id);

/** «Galicia está en el norte de España» / «Japón está en Asia». */
const ZONE = { Norte: 'el norte', Sur: 'el sur', Este: 'el este', Centro: 'el centro', Islas: 'las islas' };
export function whereIs(c) {
  if (c.ccaa) return `${c.say} está en ${ZONE[c.sub] || c.sub} de España`;
  return c.terr ? c.say : `${c.say} está en ${contOf(c.cont).label}`;
}

export const REGIONS = [
  { id: 'world', label: 'Todo el mundo', icon: '🌍', test: (x) => !x.ccaa },
  ...CONTINENTS.map((c) => ({ ...c, test: (x) => !x.ccaa && x.cont === c.id, continent: true })),
  { id: 'es', label: 'Hablan español', icon: '💬', test: (x) => x.groups.includes('es') },
  { id: 'eu', label: 'Unión Europea', icon: '⭐', test: (x) => x.groups.includes('eu') },
  // Comunidades y ciudades autónomas: se comportan como un «continente» con sus zonas (Norte, Sur…)
  { id: 'espana', label: 'España', icon: '🇪🇸', color: 'red', test: (x) => !!x.ccaa, continent: true, place: 'España', hint: 'Comunidades autónomas' },
];

export const LEVELS = [
  { id: 1, label: 'Fácil', icon: '⭐', hint: 'Las banderas más conocidas' },
  { id: 2, label: 'Medio', icon: '⭐⭐', hint: 'Muchos más países' },
  { id: 3, label: 'Difícil', icon: '⭐⭐⭐', hint: 'Todos los países del mundo' },
  { id: 4, label: 'Experto', icon: '🏆', hint: 'Países, territorios y banderas que se parecen' },
];

export const region = () => REGIONS.find((r) => r.id === settings.get('region')) || REGIONS[0];
/** Cómo se llama lo que se adivina: país o comunidad. */
export const noun = () => (region().id === 'espana' ? 'comunidad' : 'país');

export const level = () => LEVELS.find((l) => l.id === settings.get('level')) || LEVELS[0];

/** Banderas de la zona y nivel actuales (si hay muy pocas, se completan con las siguientes más fáciles). */
export function pool(min = 6) {
  const inRegion = COUNTRIES.filter(region().test);
  const L = level().id;
  const p = inRegion.filter((c) => c.level <= L);
  if (p.length >= min) return p;
  return [...inRegion].sort((a, b) => a.level - b.level).slice(0, Math.max(min, p.length));
}

/**
 * Opciones incorrectas para una pregunta. En niveles altos se eligen banderas de la
 * misma zona y, en experto, banderas que se parecen de verdad.
 */
export function distractors(target, n, list = pool()) {
  const L = level().id;
  const out = [];
  const add = (cands) => {
    for (const c of shuffle(cands)) {
      if (out.length >= n) return;
      if (c && c !== target && !out.includes(c) && c.name !== target.name) out.push(c);
    }
  };
  if (L >= 4) add(target.similar.map((code) => byCode[code]));
  if (L >= 3) add(list.filter((c) => c.sub === target.sub));
  add(list);
  if (out.length < n) add(COUNTRIES.filter((c) => !!c.ccaa === !!target.ccaa && c.level <= Math.max(L, 2)));
  return out;
}
