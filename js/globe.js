// Globo terráqueo y mapa plano dibujados con Canvas 2D, sin librerías.
//  · Globo: proyección ortográfica (se gira con el dedo).
//  · Mapa: proyección equirrectangular (se desplaza con el dedo).
// Ambos admiten zoom (pellizco, rueda o botones), tocar un país y "volar" hasta él.

const D = Math.PI / 180;
let worldPromise = null;

/** Carga (una sola vez) los contornos de data/world.json y los prepara para dibujar rápido. */
export function loadWorld() {
  if (!worldPromise) {
    worldPromise = fetch('data/world.json').then((r) => r.json()).then((raw) => {
      const list = Object.entries(raw).map(([code, v]) => ({
        code,
        bbox: v.b, // [lon0, lat0, lon1, lat1] en grados
        main: v.m || v.b, // recuadro del territorio principal
        center: v.c, // [lon, lat]
        tiny: !!v.t,
        region: !!v.r, // comunidades de España: capa que va encima de los países
        // Copias desplazadas de los contornos que cruzan los 180° (solo para el mapa plano y el toque)
        wrapRings: (v.w || []).map((flat) => ({ n: flat.length / 2, deg: flat })),
        rings: v.p.map((flat) => {
          const n = flat.length / 2;
          const lon = new Float32Array(n), lat = new Float32Array(n), cosLat = new Float32Array(n), sinLat = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            lon[i] = flat[2 * i] * D; lat[i] = flat[2 * i + 1] * D;
            cosLat[i] = Math.cos(lat[i]); sinLat[i] = Math.sin(lat[i]);
          }
          return { n, lon, lat, cosLat, sinLat, deg: flat };
        }),
        // Radio angular aproximado (para saltarse los países de la cara oculta)
        radius: Math.hypot(v.b[2] - v.b[0], v.b[3] - v.b[1]) / 2 * D,
      }));
      return { list, byCode: Object.fromEntries(list.map((c) => [c.code, c])) };
    });
  }
  return worldPromise;
}

/** Punto dentro de polígono (regla par-impar sobre todos los anillos del país). */
function inside(country, lon, lat) {
  const [x0, y0, x1, y1] = country.bbox;
  if (lon < x0 || lon > x1 || lat < y0 || lat > y1) return false;
  let hit = false;
  for (const r of country.wrapRings.length ? [...country.rings, ...country.wrapRings] : country.rings) {
    const p = r.deg;
    for (let i = 0, j = r.n - 1; i < r.n; j = i++) {
      const xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Crea el globo/mapa en un <canvas>.
 * opts: world, mode ('globe'|'map'), colorOf(code) → color o null, onTap(code|null, info),
 *       calm (sin inercia ni vuelos animados), view {lon, lat, zoom}
 */
export function createGlobe(canvas, opts) {
  const { world } = opts;
  const ctx = canvas.getContext('2d');
  const state = {
    mode: opts.mode || 'globe',
    lon: opts.view?.lon ?? 10, lat: opts.view?.lat ?? 20, zoom: opts.view?.zoom ?? 1,
    w: 300, h: 300, dpr: 1,
  };
  let colorOf = opts.colorOf || (() => null);
  let showRegions = !!opts.regions;
  const live = (c) => showRegions || !c.region;
  const pins = []; // { code, img }
  let pulse = null; // { code, t0 }
  let anim = null; // vuelo en curso
  let velocity = null; // inercia
  let raf = 0;

  // ---------- Proyección ----------
  const radius = () => (Math.min(state.w, state.h) / 2) * 0.92 * state.zoom;
  const mapScale = () => (state.w / 360) * state.zoom;

  function clampView() {
    state.zoom = Math.min(state.mode === 'globe' ? 9 : 12, Math.max(1, state.zoom));
    if (state.mode === 'globe') {
      state.lat = Math.max(-80, Math.min(80, state.lat));
      state.lon = wrap(state.lon);
    } else {
      const s = mapScale();
      const halfW = state.w / 2 / s, halfH = state.h / 2 / s;
      state.lon = Math.max(-180 + halfW, Math.min(180 - halfW, state.lon));
      state.lat = halfH >= 90 ? 0 : Math.max(-90 + halfH, Math.min(90 - halfH, state.lat));
    }
  }

  /** De longitud/latitud (grados) a píxeles CSS. visible=false si queda en la cara oculta. */
  function project(lonDeg, latDeg) {
    const cx = state.w / 2, cy = state.h / 2;
    if (state.mode === 'map') {
      const s = mapScale();
      return { x: cx + (lonDeg - state.lon) * s, y: cy - (latDeg - state.lat) * s, visible: true };
    }
    const R = radius(), l0 = state.lon * D, p0 = state.lat * D, lon = lonDeg * D, lat = latDeg * D;
    const cl = Math.cos(lat), dl = lon - l0;
    const cosc = Math.sin(p0) * Math.sin(lat) + Math.cos(p0) * cl * Math.cos(dl);
    return { x: cx + R * cl * Math.sin(dl), y: cy - R * (Math.cos(p0) * Math.sin(lat) - Math.sin(p0) * cl * Math.cos(dl)), visible: cosc >= 0 };
  }

  /** De píxeles CSS a longitud/latitud, o null si cae fuera del globo. */
  function invert(x, y) {
    const cx = state.w / 2, cy = state.h / 2;
    if (state.mode === 'map') {
      const s = mapScale();
      const lon = state.lon + (x - cx) / s, lat = state.lat - (y - cy) / s;
      return Math.abs(lat) > 90 || Math.abs(lon) > 180 ? null : { lon, lat };
    }
    const R = radius(), px = x - cx, py = cy - y, rho = Math.hypot(px, py);
    if (rho > R) return null;
    if (rho < 1e-9) return { lon: state.lon, lat: state.lat };
    const c = Math.asin(rho / R), p0 = state.lat * D;
    const lat = Math.asin(Math.cos(c) * Math.sin(p0) + (py * Math.sin(c) * Math.cos(p0)) / rho);
    const lon = state.lon * D + Math.atan2(px * Math.sin(c), rho * Math.cos(p0) * Math.cos(c) - py * Math.sin(p0) * Math.sin(c));
    return { lon: wrap(lon / D), lat: lat / D };
  }

  // ---------- Dibujo ----------
  function tracePath(country) {
    const cx = state.w / 2, cy = state.h / 2;
    if (state.mode === 'map') {
      const s = mapScale();
      for (const r of country.wrapRings.length ? [...country.rings, ...country.wrapRings] : country.rings) {
        const p = r.deg;
        ctx.moveTo(cx + (p[0] - state.lon) * s, cy - (p[1] - state.lat) * s);
        for (let i = 1; i < r.n; i++) ctx.lineTo(cx + (p[2 * i] - state.lon) * s, cy - (p[2 * i + 1] - state.lat) * s);
        ctx.closePath();
      }
      return;
    }
    const R = radius(), l0 = state.lon * D, p0 = state.lat * D, sp0 = Math.sin(p0), cp0 = Math.cos(p0);
    // Ángulo más corto entre dos direcciones
    const turn = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
    for (const r of country.rings) {
      // Un contorno que queda entero en la cara oculta no se dibuja (si no, uno en las antípodas,
      // como Nueva Zelanda vista desde España, daría la vuelta al borde y taparía todo).
      let anyFront = false;
      for (let i = 0; i < r.n; i++) {
        if (sp0 * r.sinLat[i] + cp0 * r.cosLat[i] * Math.cos(r.lon[i] - l0) >= 0) { anyFront = true; break; }
      }
      if (!anyFront) continue;
      let prevBack = false, prevAng = 0, firstBack = false, firstAng = 0;
      for (let i = 0; i < r.n; i++) {
        const dl = r.lon[i] - l0, cdl = Math.cos(dl), cl = r.cosLat[i], sl = r.sinLat[i];
        let x = R * cl * Math.sin(dl), y = R * (cp0 * sl - sp0 * cl * cdl);
        const back = sp0 * sl + cp0 * cl * cdl < 0;
        if (back) {
          // Cara oculta: el punto se pega al horizonte y, entre dos puntos ocultos, se sigue
          // la curva del borde del globo (una línea recta cruzaría la parte visible).
          const k = R / (Math.hypot(x, y) || 1); x *= k; y *= k;
          const ang = Math.atan2(-y, x);
          if (i === 0) { ctx.moveTo(cx + x, cy - y); firstBack = true; firstAng = ang; }
          else if (prevBack) { const d = turn(prevAng, ang); ctx.arc(cx, cy, R, prevAng, prevAng + d, d < 0); }
          else ctx.lineTo(cx + x, cy - y);
          prevAng = ang;
        } else if (i === 0) ctx.moveTo(cx + x, cy - y);
        else ctx.lineTo(cx + x, cy - y);
        prevBack = back;
      }
      if (prevBack && firstBack) { const d = turn(prevAng, firstAng); ctx.arc(cx, cy, R, prevAng, prevAng + d, d < 0); }
      ctx.closePath();
    }
  }

  function maybeVisible(country) {
    if (state.mode === 'map') {
      const s = mapScale(), [x0, y0, x1, y1] = country.bbox;
      const a = project(x0, y1), b = project(x1, y0);
      return b.x >= 0 && a.x <= state.w && b.y >= 0 && a.y <= state.h;
    }
    const [lon, lat] = country.center;
    const p0 = state.lat * D, la = lat * D;
    const cosc = Math.sin(p0) * Math.sin(la) + Math.cos(p0) * Math.cos(la) * Math.cos((lon - state.lon) * D);
    return Math.acos(Math.max(-1, Math.min(1, cosc))) - country.radius < Math.PI / 2 + 0.05;
  }

  function draw(now = performance.now()) {
    const { w, h, dpr } = state;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    // Océano
    if (state.mode === 'globe') {
      const R = radius();
      const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      g.addColorStop(0, '#d9f0f6'); g.addColorStop(0.7, '#a9d6e5'); g.addColorStop(1, '#86bfd3');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.clip();
    } else {
      ctx.fillStyle = '#bfe1ec'; ctx.fillRect(0, 0, w, h);
    }
    // Paralelos y meridianos suaves
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lon = -180; lon < 180; lon += 30) graticule(lon, null);
    for (let lat = -60; lat <= 60; lat += 30) graticule(null, lat);
    ctx.stroke();
    // Países
    const pulseOn = pulse && Math.sin((now - pulse.t0) / 220) > 0;
    ctx.lineJoin = 'round';
    for (const c of world.list) {
      if (!c.rings.length || !live(c) || !maybeVisible(c)) continue;
      let fill = colorOf(c.code) || '#f3ecd8';
      if (pulse && pulse.code === c.code && pulseOn) fill = '#f2b84b';
      ctx.beginPath(); tracePath(c);
      ctx.fillStyle = fill; ctx.fill('evenodd');
      ctx.strokeStyle = '#a99d84'; ctx.lineWidth = state.zoom > 3 ? 0.9 : 0.6; ctx.stroke();
    }
    // Países diminutos: un punto que se pueda tocar
    for (const c of world.list) {
      if (!c.tiny || !live(c)) continue;
      const p = project(c.center[0], c.center[1]);
      if (!p.visible || p.x < -10 || p.y < -10 || p.x > w + 10 || p.y > h + 10) continue;
      let fill = colorOf(c.code) || '#ffffff';
      if (pulse && pulse.code === c.code && pulseOn) fill = '#f2b84b';
      const r = pulse && pulse.code === c.code ? 8 : 4.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = '#6f6656'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (state.mode === 'globe') {
      ctx.restore();
      const R = radius();
      // Borde y brillo para dar volumen
      const shade = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.2, cx, cy, R);
      shade.addColorStop(0, 'rgba(255,255,255,.18)'); shade.addColorStop(0.75, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(20,50,70,.22)');
      ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(30,70,90,.35)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Banderitas clavadas
    for (const pin of pins) {
      const c = world.byCode[pin.code];
      if (!c) continue;
      const p = project(c.center[0], c.center[1]);
      if (!p.visible) continue;
      const fw = 34, fh = 25.5, pole = 26;
      ctx.strokeStyle = '#23313e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - pole - fh); ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, 2 * Math.PI); ctx.fillStyle = '#23313e'; ctx.fill();
      if (pin.img.complete && pin.img.naturalWidth) {
        ctx.fillStyle = '#fff'; ctx.fillRect(p.x + 1, p.y - pole - fh - 1, fw + 2, fh + 2);
        ctx.drawImage(pin.img, p.x + 2, p.y - pole - fh, fw, fh);
      }
    }
  }

  function graticule(lonFix, latFix) {
    let first = true;
    for (let t = -90; t <= 90; t += 3) {
      const lon = lonFix ?? (t * 2), lat = latFix ?? t;
      if (lonFix != null && Math.abs(lat) > 80) continue;
      const p = project(lon, lat);
      if (!p.visible) { first = true; continue; }
      if (first) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      first = false;
    }
  }

  // ---------- Bucle de animación (solo mientras hace falta) ----------
  function tick(now) {
    raf = 0;
    let again = false;
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.dur), e = ease(t);
      state.lon = anim.lon0 + anim.dLon * e;
      state.lat = anim.lat0 + (anim.lat1 - anim.lat0) * e;
      state.zoom = anim.z0 + (anim.z1 - anim.z0) * e;
      clampView();
      if (t < 1) again = true; else { const done = anim.done; anim = null; done?.(); }
    } else if (velocity) {
      state.lon += velocity.lon; state.lat += velocity.lat;
      velocity.lon *= 0.92; velocity.lat *= 0.92;
      clampView();
      if (Math.abs(velocity.lon) + Math.abs(velocity.lat) > 0.02) again = true; else velocity = null;
    }
    if (pulse) again = true;
    draw(now);
    if (again) raf = requestAnimationFrame(tick);
  }
  const redraw = () => { if (!raf) raf = requestAnimationFrame(tick); };

  // ---------- Gestos ----------
  const pointers = new Map();
  let gesture = null;
  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    pointers.set(e.pointerId, local(e));
    anim = null; velocity = null;
    gesture = { start: local(e), t0: performance.now(), moved: false, last: local(e), lastT: performance.now(), v: { lon: 0, lat: 0 } };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: state.zoom };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2 && gesture.pinch) {
      const [a, b] = [...pointers.values()];
      state.zoom = gesture.pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / (gesture.pinch.d || 1));
      gesture.moved = true; clampView(); redraw();
      return;
    }
    if (Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 8) gesture.moved = true;
    if (!gesture.moved) return;
    const dx = p.x - gesture.last.x, dy = p.y - gesture.last.y;
    const k = state.mode === 'globe' ? (1 / radius()) / D : 1 / mapScale();
    const dLon = -dx * k, dLat = dy * k;
    state.lon += dLon; state.lat += dLat;
    const dt = Math.max(1, performance.now() - gesture.lastT);
    gesture.v = { lon: (dLon / dt) * 16, lat: (dLat / dt) * 16 };
    gesture.last = p; gesture.lastT = performance.now();
    clampView(); redraw();
  });
  const end = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (pointers.size) { gesture.pinch = null; gesture.last = [...pointers.values()][0]; return; }
    const g = gesture; gesture = null;
    if (!g.moved && performance.now() - g.t0 < 600) {
      const p = local(e);
      opts.onTap?.(pick(p.x, p.y), p);
    } else if (!opts.calm && performance.now() - g.lastT < 80) {
      velocity = g.v; redraw();
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.zoom *= e.deltaY < 0 ? 1.15 : 1 / 1.15;
    clampView(); redraw();
  }, { passive: false });

  // ---------- Buscar el país en un punto ----------
  /** País en el punto (px CSS dentro del canvas), con tolerancia para países pequeños. */
  function pick(x, y) {
    const ll = invert(x, y);
    // 1) País (polígono) bajo el dedo
    let land = null;
    // De arriba abajo: primero la capa de regiones (va al final de la lista y se dibuja encima)
    if (ll) for (let k = world.list.length - 1; k >= 0; k--) { const c = world.list[k]; if (c.rings.length && live(c) && inside(c, ll.lon, ll.lat)) { land = c; break; } }
    // 2) Puntos de países diminutos. Sobre tierra de otro país hay que tocar cerca del punto;
    //    en el mar (donde están las islas) el margen es generoso.
    // Sobre un país grande, el punto solo gana si se toca justo encima (si no, Italia «se convierte» en San Marino).
    const reach = land && !land.tiny ? 7 : 26;
    let best = null, bestD = reach;
    for (const c of world.list) {
      if (!c.tiny || !live(c)) continue;
      const p = project(c.center[0], c.center[1]);
      if (!p.visible) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = c.code; }
    }
    if (best) return best;
    if (land) return land.code;
    if (!ll) return null;
    // 3) Países que en pantalla se ven muy pequeños: el centro más cercano a menos de 18 px
    bestD = 18;
    for (const c of world.list) {
      if (!live(c)) continue;
      const a = project(c.bbox[0], c.bbox[1]), b = project(c.bbox[2], c.bbox[3]);
      if (Math.hypot(a.x - b.x, a.y - b.y) > 24) continue;
      const p = project(c.center[0], c.center[1]);
      if (!p.visible) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = c.code; }
    }
    return best;
  }

  // ---------- API ----------
  const api = {
    get state() { return { ...state }; },
    setSize(w, h) {
      state.w = w; state.h = h; state.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(w * state.dpr); canvas.height = Math.round(h * state.dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      clampView(); draw();
    },
    setMode(mode) { state.mode = mode; clampView(); redraw(); },
    setView({ lon, lat, zoom }) { anim = null; Object.assign(state, { lon, lat, zoom }); clampView(); redraw(); },
    zoomBy(f) { api.flyTo(null, { zoom: state.zoom * f, dur: 250 }); },
    setColors(fn) { colorOf = fn; redraw(); },
    setRegions(on) { showRegions = !!on; redraw(); },
    /** Vuela hasta un país (código), hasta una vista {lon, lat} o, con null, solo cambia el zoom. */
    flyTo(code, { zoom, dur = 750 } = {}) {
      return new Promise((resolve) => {
        const c = typeof code === 'string' ? world.byCode[code] : null;
        const target = c ? { lon: c.center[0], lat: c.center[1] }
          : code && typeof code === 'object' ? { lon: code.lon, lat: code.lat }
            : { lon: state.lon, lat: state.lat };
        const z1 = zoom ?? state.zoom;
        if (opts.calm || dur === 0) { Object.assign(state, target, { zoom: z1 }); clampView(); redraw(); resolve(); return; }
        anim = { t0: performance.now(), dur, lon0: state.lon, dLon: state.mode === 'globe' ? wrap(target.lon - state.lon) : target.lon - state.lon,
          lat0: state.lat, lat1: target.lat, z0: state.zoom, z1, done: resolve };
        velocity = null; redraw();
      });
    },
    /** Zoom adecuado para ver un país entero. */
    zoomFor(code) {
      const c = world.byCode[code];
      if (!c) return 2;
      const [x0, y0, x1, y1] = c.main;
      const span = Math.max(6, Math.min(x1 - x0, 200), (y1 - y0) * 1.4);
      return state.mode === 'globe' ? Math.max(1, Math.min(6, 70 / span)) : Math.max(1, Math.min(10, 160 / span));
    },
    pulse(code) { pulse = code ? { code, t0: performance.now() } : null; redraw(); },
    addPin(code, src) { const img = new Image(); img.onload = redraw; img.src = src; pins.push({ code, img }); redraw(); },
    clearPins() { pins.length = 0; redraw(); },
    pick,
    /** Para soltar algo arrastrado: país bajo un punto de la pantalla (clientX/clientY). */
    pickClient(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return undefined;
      return pick(x, y);
    },
    /** Distancia en px CSS desde un punto del canvas hasta el centro visible de un país (Infinity si no se ve). */
    distanceTo(code, x, y) {
      const c = world.byCode[code];
      if (!c) return Infinity;
      const p = project(c.center[0], c.center[1]);
      return p.visible ? Math.hypot(p.x - x, p.y - y) : Infinity;
    },
    project,
    redraw,
    destroy() { if (raf) cancelAnimationFrame(raf); raf = 0; anim = null; velocity = null; pulse = null; },
  };
  /** Pruebas: países cuyo dibujo cubre un punto (px CSS). Debe coincidir con pick() salvo en los bordes. */
  api.drawnAt = (x, y) => {
    const hits = [];
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    for (const c of world.list) {
      if (!c.rings.length || !live(c) || !maybeVisible(c)) continue;
      ctx.beginPath(); tracePath(c);
      if (ctx.isPointInPath(x * state.dpr, y * state.dpr, 'evenodd')) hits.push(c.code);
    }
    return hits;
  };
  canvas.globe = api; // acceso para pruebas desde la consola
  return api;
}

/** Vista inicial según la zona elegida en el inicio. */
export function viewForRegion(regionId, mode) {
  const V = {
    world: [10, 20, 1, 1], espana: [-6.5, 35.8, 4, 8], europa: [15, 52, 3.4, 4.2], america: [-80, 8, 1.3, 1.6], asia: [90, 28, 1.6, 2],
    africa: [18, 2, 1.8, 2.4], oceania: [150, -18, 1.9, 2.4], es: [-45, 12, 1.15, 1.4], eu: [14, 50, 3.6, 4.4],
  }[regionId] || [10, 20, 1, 1];
  return { lon: V[0], lat: V[1], zoom: mode === 'globe' ? V[2] : V[3] };
}
