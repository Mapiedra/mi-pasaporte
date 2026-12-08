// Genera data/world.json: contornos de los países para el globo y el mapa.
// Fuente: Natural Earth 1:50m (dominio público) vía world-atlas (TopoJSON).
// Se decodifica y simplifica con código propio, sin librerías.
// Uso: node scripts/build-map.mjs
import { readFile, writeFile } from 'node:fs/promises';

const SRC = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';
const TOL = 0.05;       // tolerancia de simplificación, en grados
const DECIMALS = 2;     // precisión de las coordenadas guardadas
const TINY_AREA = 0.6;  // países con menos superficie (grados²) se dibujan también como punto

const root = new URL('../', import.meta.url);
const topo = await (await fetch(SRC)).json();
const source = JSON.parse(await readFile(new URL('source/countries-source.json', root), 'utf8'));
const { COUNTRIES } = await import(new URL('js/countries.js', root));

// ---------- TopoJSON → arcos en grados ----------
const [sx, sy] = topo.transform.scale;
const [tx, ty] = topo.transform.translate;
const arcs = topo.arcs.map((arc) => {
  let x = 0, y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; });
});

// Douglas-Peucker sobre cada arco (así las fronteras compartidas siguen encajando)
function simplify(pts, tol) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// Un arco cerrado (una isla entera) empieza y acaba en el mismo punto: se parte en dos
// por el punto más lejano para que la simplificación no lo reduzca a nada.
function simplifyArc(pts, tol) {
  const [fx, fy] = pts[0], [lx, ly] = pts[pts.length - 1];
  if (pts.length > 3 && fx === lx && fy === ly) {
    let far = 1, max = -1;
    pts.forEach(([x, y], i) => { const d = (x - fx) ** 2 + (y - fy) ** 2; if (d > max) { max = d; far = i; } });
    const a = simplify(pts.slice(0, far + 1), tol), b = simplify(pts.slice(far), tol);
    return [...a, ...b.slice(1)];
  }
  return simplify(pts, tol);
}
const simple = arcs.map((a) => simplifyArc(a, TOL));

function ring(indexes) {
  const out = [];
  for (const i of indexes) {
    const a = i < 0 ? [...simple[~i]].reverse() : simple[i];
    out.push(...(out.length ? a.slice(1) : a));
  }
  return out;
}
const area = (r) => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return Math.abs(s / 2);
};

/**
 * Un punto que cae DENTRO del país (el centro geométrico puede quedar fuera en formas
 * curvas como Croacia o Noruega): se trazan líneas horizontales y se toma el centro
 * del tramo interior más ancho.
 */
function interiorPoint(r) {
  let y0 = 90, y1 = -90;
  for (const [, y] of r) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let best = null;
  for (let k = 1; k < 20; k++) {
    const yy = y0 + ((y1 - y0) * k) / 20;
    const xs = [];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > yy) !== (yj > yy)) xs.push(xi + ((yy - yi) * (xj - xi)) / (yj - yi));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      // Preferimos tramos anchos y cerca de la mitad en altura
      const w = (xs[i + 1] - xs[i]) * (1 - Math.abs(k - 10) / 25);
      if (!best || w > best.w) best = { w, x: (xs[i] + xs[i + 1]) / 2, y: yy };
    }
  }
  return best ? [best.x, best.y] : r[0];
}

// ---------- Enlace con nuestros países ----------
const byNum = new Map(source.filter((c) => c.ccn3).map((c) => [String(Number(c.ccn3)), c.cca2.toLowerCase()]));
const byName = { Kosovo: 'xk', 'N. Cyprus': null, Somaliland: null };
const ours = new Set(COUNTRIES.map((c) => c.code));
const latlng = Object.fromEntries(source.map((c) => [c.cca2.toLowerCase(), c.latlng]));

// Varias piezas pueden compartir código (p. ej. islas de Australia): se juntan.
const groups = new Map();
for (const g of topo.objects.countries.geometries) {
  const code = g.id != null ? byNum.get(String(Number(g.id))) : byName[g.properties?.name];
  if (!code || !ours.has(code)) continue;
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  groups.set(code, [...(groups.get(code) || []), ...polys]);
}
/** Añade puntos intermedios a los bordes largos para que en el globo sigan la curva de la Tierra. */
function densify(pts, maxDeg) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    out.push(pts[i]);
    const next = pts[i + 1];
    if (!next) break;
    const [x1, y1] = next;
    if (Math.abs(x1 - x0) > 180) continue; // borde que cruza el antimeridiano: no se rellena
    const steps = Math.floor(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / maxDeg);
    for (let k = 1; k <= steps; k++) out.push([x0 + ((x1 - x0) * k) / (steps + 1), y0 + ((y1 - y0) * k) / (steps + 1)]);
  }
  return out;
}

/** Convierte los polígonos de un territorio en el formato de world.json. */
function shape(polys, ringOf, tinyArea) {
  const rings = [];
  let biggest = null, bigArea = -1, total = 0;
  for (const poly of polys) {
    poly.forEach((r, k) => {
      const pts = densify(ringOf(r), 1);
      if (pts.length < 4) return;
      const A = area(pts);
      if (k === 0) { total += A; if (A > bigArea) { bigArea = A; biggest = pts; } }
      rings.push(pts);
    });
  }
  if (!rings.length) return null;
  // Islotes minúsculos fuera (aligeran el dibujo); se conservan si el país no tiene nada más grande.
  const MIN_RING = tinyArea < 0.1 ? 0.0005 : 0.01;
  for (let i = rings.length - 1; i >= 0; i--) if (rings.length > 1 && area(rings[i]) < MIN_RING && rings[i] !== biggest) rings.splice(i, 1);
  // Contornos que cruzan la línea de cambio de fecha (180°, p. ej. Rusia y Fiyi): se «desenrollan»
  // para que sean continuos (el globo los dibuja bien) y se guarda una copia desplazada 360° para el
  // mapa plano y para saber qué país se toca.
  const wraps = [];
  for (const r of rings) {
    let jumps = false;
    for (let i = 1; i < r.length; i++) if (Math.abs(r[i][0] - r[i - 1][0]) > 180) { jumps = true; break; }
    if (!jumps) continue;
    for (let i = 1; i < r.length; i++) {
      while (r[i][0] - r[i - 1][0] > 180) r[i] = [r[i][0] - 360, r[i][1]];
      while (r[i][0] - r[i - 1][0] < -180) r[i] = [r[i][0] + 360, r[i][1]];
    }
    const shift = r.some(([x]) => x > 180) ? -360 : 360;
    wraps.push(r.map(([x, y]) => [x + shift, y]));
  }
  // Recuadro y centro (del trozo más grande: Francia → la metrópoli, EE. UU. → los 48 estados)
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  let [cx, cy] = interiorPoint(biggest);
  if (cx > 180) cx -= 360; else if (cx < -180) cx += 360;
  if (wraps.length) { x0 = -180; x1 = 180; }
  const f = 10 ** DECIMALS, q = (v) => Math.round(v * f) / f;
  return {
    b: [x0, y0, x1, y1].map(q),
    c: [q(cx), q(cy)],
    // recuadro del trozo principal (para el zoom: Francia sin la Guayana)
    m: (() => { let a = 180, b = 90, c = -180, d = -90; for (const [x, y] of biggest) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d].map(q); })(),
    t: total < tinyArea ? 1 : 0,
    p: rings.map((r) => r.flatMap(([x, y]) => [q(x), q(y)])),
    ...(wraps.length ? { w: wraps.map((r) => r.flatMap(([x, y]) => [q(x), q(y)])) } : {}),
  };
}

const out = {};
for (const [code, polys] of groups) {
  const v = shape(polys, ring, TINY_AREA);
  if (v) out[code] = v;
}

// ---------- Comunidades autónomas de España (es-atlas, datos del IGN, CC BY 4.0) ----------
const spainFile = new URL('source/spain.json', root);
const SPAIN = JSON.parse(await readFile(spainFile, 'utf8').catch(() => '[]'));
if (SPAIN.length) {
  const es = await (await fetch('https://cdn.jsdelivr.net/npm/es-atlas@0.6.0/es/autonomous_regions.json')).json();
  const [ex, ey] = es.transform.scale, [etx, ety] = es.transform.translate;
  const esArcs = es.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * ex + etx, y * ey + ety]; }); });
  const esSimple = esArcs.map((a) => simplifyArc(a, 0.01));
  const esRing = (indexes) => {
    const r = [];
    for (const i of indexes) { const a = i < 0 ? [...esSimple[~i]].reverse() : esSimple[i]; r.push(...(r.length ? a.slice(1) : a)); }
    return r;
  };
  const byIne = Object.fromEntries(SPAIN.map((x) => [x.ine, x.code]));
  for (const g of es.objects.autonomous_regions.geometries) {
    const code = byIne[g.id];
    if (!code) continue;
    const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
    const v = shape(polys, esRing, 0.02); // Ceuta y Melilla: además, un punto
    if (v) out[code] = { ...v, r: 1 }; // r = capa de regiones (encima de España)
  }
}

// Países que no tienen contorno en el mapa: solo punto
const missing = [];
for (const c of COUNTRIES) {
  if (out[c.code] || c.ccaa) continue;
  const ll = latlng[c.code];
  if (!ll) { missing.push(c.code); continue; }
  out[c.code] = { b: [ll[1], ll[0], ll[1], ll[0]], c: [ll[1], ll[0]], t: 1, p: [] };
}
const json = JSON.stringify(out);
await writeFile(new URL('data/world.json', root), json);
const tiny = Object.entries(out).filter(([, v]) => v.t).map(([k]) => k);
const pts = Object.values(out).reduce((n, v) => n + v.p.reduce((m, r) => m + r.length / 2, 0), 0);
console.log(`puntos: ${pts} · países: ${Object.keys(out).length}/${COUNTRIES.length} · ${(json.length / 1024).toFixed(0)} KB · diminutos: ${tiny.length} (${tiny.join(' ')})`);
if (missing.length) console.log('SIN DATOS:', missing.join(' '));
