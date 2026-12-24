'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const RAMAS = ['dos Santos', 'Souto Becerra', 'Souto Capón', 'Capón Bande'];
const NIVELES = ['Varios documentos', 'Un documento', 'Sin documento'];
const HOY = new Date().getFullYear(), A0 = 1560;
const quieto = matchMedia('(prefers-reduced-motion:reduce)');
const cv = $('c'), ctx = cv.getContext('2d'), escena = $('escena');

// Documentos con imagen (documentos.json) e historias (historias.json): los escribe fuente/datos.py
let IMAGENES = [], HIS = [];
const TEMAS = { casa: 'Casas y tierras', boda: 'Bodas y bautismos', ido: 'Los que se fueron', guerra: 'Soldados', oficio: 'Oficios y pleitos' };

let P = [], ix = {}, F = [], SIT = {}, MAPA = [], N = 0;
let W = 0, H = 0, movil = false, DPR = 1;
let vista = '', foco = 0, sel = -1, sobre = -1, grupo = null, camino = null, anio = HOY, tocando = false;
let C = {};

/* ---------- colores ---------- */
function colores() {
  const cs = document.createElement('i'); document.body.append(cs);
  const lee = v => { cs.style.color = `var(--${v})`; const m = getComputedStyle(cs).color.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
  const base = [0, 1, 2, 3, 4].map(k => lee('c' + k)), bg = lee('bg'), ink = lee('ink');
  const mez = (a, t) => `rgb(${a.map((v, k) => Math.round(v * t + bg[k] * (1 - t)))})`;
  C = { bg: mez(bg, 1), ink: mez(ink, 1), mut: mez(lee('mut'), 1), line: mez(lee('line'), 1), land: mez(lee('land'), 1), coast: mez(lee('coast'), 1), f: base.map(b => mez(b, 1)), s: base.map(b => mez(b, .52)), l: base.map(b => mez(b, .45)), ll: base.map(b => mez(b, .24)) };
  cs.remove(); pide();
}

/* ---------- datos ---------- */
const nombre = i => P[i].n;
const corto = i => { const g = P[i].g.replace(/ \(.*/, ''), r = P[i].n.slice(P[i].g.length).trim().split(' '); return g + ' ' + (/^(dos|da|do|de|dos)$/.test(r[0]) ? r.slice(0, 2).join(' ') : r[0] || ''); };
const muerto = p => p.d && p.d !== '†';
function fechas(p) {
  if (p.b && muerto(p)) return `${p.b} – ${p.d}`;
  if (p.b) return p.b + (p.d ? ' – †' : '');
  if (muerto(p)) return /^(antes|desp)/.test(p.d) ? `murió ${p.d}` : `† ${p.d}`;
  return 'sin fecha';
}
const anios = p => { const b = (p.b || '').match(/\d{4}/), d = (p.d || '').match(/\d{4}/); return b && d ? `${b[0]}–${/^antes/.test(p.d) ? 'antes de ' : /^desp/.test(p.d) ? 'desp. de ' : ''}${d[0]}` : b ? `${b[0]}` : d ? `† ${p.d.replace(/^\d.*\//, '')}` : ''; };
const fin = p => p.z && !p.ze ? p.z : p.z && p.ze === 1 ? Math.max(p.y + 1, Math.min(p.z, p.y + 60)) : p.z ? Math.max(p.z, p.y + 60) : !p.d && p.y >= 1920 ? HOY : Math.min(HOY, p.y + 60);

/* ---------- geometría de cada vista ----------
   Cada persona es un trazo: punto si los dos extremos coinciden, raya en Tiempo, pétalo en Lugares.
   Mundo (se mueve con el zoom) + desplazamiento en píxeles (no crece con el zoom). */
const arr = () => new Float32Array(N);
let M, act, des; // M: destino en el mundo; act: posición en pantalla; des: salida de la animación
const nuevo = () => ({ x1: arr(), y1: arr(), x2: arr(), y2: arr(), a1: arr(), b1: arr(), a2: arr(), b2: arr(), w: arr(), al: arr() });
const cam = {}, camFin = { k: 1, x: 0, y: 0 };
let hijosT = [], prof = [], dmax = 1, ang = [], rad = [], filaT = [], orden = [], anc = new Map(), elip = 1, cx = 0, cy = 0;

function hojas() {
  hijosT = P.map(() => []); prof = P.map(() => 0);
  P.forEach((p, i) => { if (p.T >= 0) { hijosT[p.T].push(i); prof[i] = prof[p.T] + 1; } });
  lazos(); dmax = Math.max(...nivel);
  // padre a un lado, madre al otro, y entre medias hermanos y parejas
  const ord = i => { const pa = (P[i].pa || []), h = hijosT[i], a = h.filter(k => P[k].id === pa[0]), b = h.filter(k => P[k].id === pa[1] && P[k].id !== pa[0]); return [a, h.filter(k => !a.includes(k) && !b.includes(k)), b]; };
  const peso = P.map(() => 1);
  for (let i = N - 1; i >= 0; i--) { let s = 0; for (const k of hijosT[i]) s += peso[k]; peso[i] = Math.max(1, s) ** .93; }
  ang = arr(); rad = arr(); orden = [];
  const pon = (i, a0, a1) => {
    const [a, m, b] = ord(i), t = [...a, ...m, ...b]; let s = t.reduce((v, k) => v + peso[k], 0), x = a0; const med = [];
    for (const k of t) { const w = (a1 - a0) * peso[k] / s; pon(k, x, x + w); med.push(ang[k]); x += w; }
    ang[i] = med.length ? (med[0] + med[med.length - 1]) / 2 : (a0 + a1) / 2;
  };
  pon(0, Math.PI * .5, Math.PI * 2.5);
  const fila = i => { const [a, m, b] = ord(i); a.forEach(fila); m.slice(0, m.length >> 1).forEach(fila); orden.push(i); m.slice(m.length >> 1).forEach(fila); b.forEach(fila); };
  fila(0); filaT = arr(); orden.forEach((i, k) => filaT[i] = k);
}
const punto = (o, i, x, y, w, al = 1) => { o.x1[i] = o.x2[i] = x; o.y1[i] = o.y2[i] = y; o.a1[i] = o.a2[i] = o.b1[i] = o.b2[i] = 0; o.w[i] = w; o.al[i] = al; };
// Familia: qué es cada persona de aquella de la que cuelga (T). 'p' padre o madre, 'h' hijo, 'c' pareja, 'm' hermano, 'f' otro pariente
let LAZO = [], nivel = [];
const PASO = { p: 1, h: 1, c: .42, m: .72, f: 1 };
function lazos() {
  const apes = p => p.n.slice(p.g.length).trim(), tiene = (l, id) => (l || []).includes(id);
  LAZO = P.map(p => { if (p.T < 0) return ''; const t = P[p.T];
    if (tiene(t.pa, p.id)) return 'p'; if (tiene(p.pa, t.id)) return 'h'; if (tiene(t.co, p.id) || tiene(p.co, t.id)) return 'c'; if (tiene(t.he, p.id) || tiene(p.he, t.id)) return 'm';
    return (p.h || []).some(x => /casaron|se casó con/.test(x)) ? 'c' : apes(p) && apes(p) === apes(t) ? 'm' : 'f'; });
  nivel = P.map(() => 0); P.forEach((p, i) => { if (p.T >= 0) nivel[i] = nivel[p.T] + PASO[LAZO[i]]; }); // el padre va siempre antes en la lista
}
const MUJER = /^(M\.ª|Izabel|Isabel|Ángeles|Raquel|Tere|Dolores|Matilde|Domingas|Lianor|Leonor|Lourdes|Clotilde|Esther|Concepción|Conceição|Inés|Maricarmen|Mercedes|Pilar|Luz|Carmen|Consuelo|Rocío)$/, HOMBRE = /^(Baptista|Bautista|Ventura)$/;
function lazo(i) {
  const p = P[i]; if (i === 0) return ''; if (p.m <= 2 && p.r) return p.r[0].toLowerCase() + p.r.slice(1);
  const g = p.g.split(' ')[0], f = MUJER.test(g) || (/a$/.test(g) && !HOMBRE.test(g)), nadie = !/^[A-ZÁÉÍÓÚÑ]/.test(p.n);
  const q = { p: nadie ? 'padre o madre' : f ? 'madre' : 'padre', h: nadie ? 'hijo o hija' : f ? 'hija' : 'hijo', c: 'pareja', m: nadie ? 'hermano o hermana' : f ? 'hermana' : 'hermano', f: 'familia' }[LAZO[i]];
  return `${q} de ${P[p.T].g.replace(/ \(.*/, '')}`;
}
const directo = i => P[i].m !== undefined;
const primario = i => directo(i) && P[i].m <= 2;

const HACER = {
  familia() {
    // círculo por generaciones, estirado hasta llenar la pantalla
    const o = nuevo(), arriba = movil ? 54 : 34, bajo = movil ? 100 : 66, mx = movil ? 16 : 60; let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < N; i++) { const r = (nivel[i] / dmax) ** .74, x = Math.cos(ang[i]) * r, y = Math.sin(ang[i]) * r; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const sx = (W - 2 * mx) / (b - a), sy = (H - arriba - bajo) / (d - c), S = Math.min(sy, sx * 1.6); elip = Math.min(sx, S * 1.45) / S;
    cx = W / 2 - S * elip * (a + b) / 2; cy = arriba + (H - arriba - bajo) / 2 - S * (c + d) / 2;
    for (let i = 0; i < N; i++) {
      const r = S * (nivel[i] / dmax) ** .74; rad[i] = r;
      punto(o, i, cx + Math.cos(ang[i]) * r * elip, cy + Math.sin(ang[i]) * r, (i === 0 ? 13 : directo(i) ? P[i].m <= 2 ? 10 : 5.5 : 3.4) * (movil ? .8 : 1));
    }
    return o;
  },
  arbol() {
    const o = nuevo(), bajo = $('pie').offsetHeight + 78, y0 = Math.max(H * .3, H - bajo), ancho = Math.min(W - (movil ? 24 : 90), 1240), x0 = (W - ancho) / 2;
    anc = new Map([[foco, 0]]); const hi = new Map(), cola = [foco];
    while (cola.length) { const a = cola.shift(); const l = []; for (const q of P[a].pa || []) { const j = ix[q]; if (!anc.has(j)) { anc.set(j, anc.get(a) + 1); l.push(j); cola.push(j); } } hi.set(a, l); }
    const G = Math.max(...anc.values()), hoj = new Map();
    const cu = i => { const s = hi.get(i).reduce((v, k) => v + cu(k), 0) || 1; hoj.set(i, s); return s; }; cu(foco);
    const p1 = Math.min(104, y0 * .2), top = 66, resto = G > 2 ? Math.min(52, (y0 - 2 * p1 - 34 - top) / (G - 2)) : 0;
    const Y = g => g === 0 ? y0 : g <= 2 ? y0 - g * p1 : y0 - 2 * p1 - 18 - (g - 2) * resto;
    const pon = (i, a, b) => {
      const g = anc.get(i), l = hi.get(i); let s = l.reduce((v, k) => v + (g < 2 ? 1 : hoj.get(k) ** .8), 0), x = a; const md = [], hueco = g < 2 ? (b - a) * .025 : 0;
      for (const k of l) { const w = (b - a) * (g < 2 ? 1 : hoj.get(k) ** .8) / s; md.push(pon(k, x + hueco, x + w - hueco)); x += w; }
      const c = g < 3 || !md.length ? (a + b) / 2 : (md[0] + md[md.length - 1]) / 2;
      punto(o, i, c, Y(g), g === 0 ? 12 : g <= 2 ? 9 : 5.5); return c;
    };
    pon(foco, x0, x0 + ancho); if (hi.get(foco).length === 0) o.y1[foco] = o.y2[foco] = y0;
    for (let i = 0; i < N; i++) if (!anc.has(i)) { let a = P[i].T; while (a >= 0 && !anc.has(a)) a = P[a].T; if (a < 0) a = foco; punto(o, i, o.x1[a], o.y1[a], 2, 0); }
    return o;
  },
  tiempo() {
    const o = nuevo(), x0 = 24, x1 = W - (movil ? 128 : 210), t0 = 50, t1 = ejeY() - 26 - BANDA(), e = (x1 - x0) / (HOY - A0);
    for (let i = 0; i < N; i++) {
      const p = P[i], y = t0 + (filaT[i] + .5) * (t1 - t0) / N;
      o.x1[i] = x0 + (p.y - A0) * e; o.x2[i] = x0 + (fin(p) - A0) * e; o.y1[i] = o.y2[i] = y;
      o.w[i] = i === 0 || primario(i) ? 3 : directo(i) ? 1.9 : 1.25; o.al[i] = 1;
    }
    HACER.ejeT = a => x0 + (a - A0) * e; HACER.pieT = t1; return o;
  },
  lugares() {
    const o = nuevo(), b = [merc(-9.75, 43.55), merc(-6.35, 39.35)], s = Math.min((W - 40) / (b[1][0] - b[0][0]), (H - (movil ? 235 : 150)) / (b[1][1] - b[0][1]));
    const dx = W / 2 - s * (b[0][0] + b[1][0]) / 2, dy = 46 + (H - (movil ? 235 : 150)) / 2 - s * (b[0][1] + b[1][1]) / 2;
    HACER.mapa = { s, dx, dy };
    for (let i = 0; i < N; i++) {
      const g = SIT[P[i].l]; if (g) { punto(o, i, dx + s * g.x, dy + s * g.y, 3.6, P[i].y <= anio ? 1 : 0); }
      else { let a = P[i].T; while (a >= 0 && !SIT[P[a].l]) a = P[a].T; const q = SIT[P[Math.max(a, 0)].l]; punto(o, i, dx + s * q.x, dy + s * q.y, 2, 0); }
    }
    return o;
  },
  documentos() {
    const o = nuevo(), an = Math.min(W - (movil ? 32 : 56), 1180), x0 = (W - an) / 2, R = movil ? 22 : 11, g = [0, 1, 2].map(v => orden.filter(i => P[i].v === v)), cols = g.map(l => Math.ceil(l.length / R)), sep = 3;
    const d = Math.min(12, an / (cols.reduce((a, b) => a + b) + sep * 3)); let c = 0; HACER.niv = [];
    g.forEach((l, v) => { HACER.niv.push([x0 + c * d, cols[v] * d, l.length]); l.forEach((i, k) => punto(o, i, x0 + (c + (k / R | 0) + .5) * d, 92 + (k % R + .5) * d, d * .72)); c += cols[v] + sep; });
    HACER.altoD = 92 + R * d; return o;
  }
};
const merc = (lo, la) => [lo * Math.PI / 180, -Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360))];

/* ---------- flores del mapa: cada pétalo es una persona ---------- */
let flores = [], ofx, ofy, dfx, dfy, kFlor = 0;
function preparaFlores() {
  const por = {}; P.forEach((p, i) => { if (SIT[p.l]) (por[p.l] ??= []).push(i); });
  flores = [];
  for (const l in por) { const v = por[l].sort((a, b) => (P[a].c ?? 4) - (P[b].c ?? 4) || P[a].y - P[b].y); for (let k = 0; k < v.length; k += 7) flores.push({ l, g: SIT[l], v: v.slice(k, k + 7), k: k / 7 }); }
  ofx = new Float32Array(flores.length); ofy = ofx.slice(); dfx = ofx.slice(); dfy = ofx.slice();
}
const pet = k => Math.min(11, 5.2 * k ** .22);
function reparteFlores(k) {
  kFlor = k; const n = flores.length, { s, dx, dy } = HACER.mapa, r = pet(k), px = new Float32Array(n), py = px.slice(), bx = px.slice(), by = px.slice(), rr = px.slice();
  flores.forEach((f, j) => { bx[j] = (dx + s * f.g.x) * k; by[j] = (dy + s * f.g.y) * k; const t = f.k * 2.4 + j, q = r * 1.7 * Math.sqrt(f.k + .2); px[j] = bx[j] + q * Math.cos(t); py[j] = by[j] + q * Math.sin(t); rr[j] = r * (.42 + .13 * f.v.length); });
  for (let it = 0; it < 90; it++) {
    for (let a = 0; a < n; a++) { px[a] += (bx[a] - px[a]) * .025; py[a] += (by[a] - py[a]) * .025; }
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const x = px[b] - px[a], y = py[b] - py[a], m = rr[a] + rr[b] + 1.6; if (x > m || x < -m || y > m || y < -m) continue;
      const q = Math.sqrt(x * x + y * y) || .01; if (q < m) { const e = (m - q) / 2 / q; px[a] -= x * e; py[a] -= y * e; px[b] += x * e; py[b] += y * e; }
    }
  }
  for (let j = 0; j < n; j++) { dfx[j] = px[j] - bx[j]; dfy[j] = py[j] - by[j]; }
}
function petalos(o, k) {
  const r = pet(k);
  flores.forEach((f, j) => { const n = f.v.length; f.v.forEach((i, q) => {
    const a = j * 1.7 + q * 2 * Math.PI / Math.max(n, 3), c = Math.cos(a), s = Math.sin(a), d = n === 1 ? 0 : r * .3;
    o.a1[i] = ofx[j] + c * d; o.b1[i] = ofy[j] + s * d; o.a2[i] = ofx[j] + c * r * .86; o.b2[i] = ofy[j] + s * r * .86; o.w[i] = r * .4;
    o.al[i] += ((P[i].y <= anio ? 1 : 0) - o.al[i]) * (quieto.matches ? 1 : .22);
  }); });
}

/* ---------- bucle ---------- */
let t0 = 0, dura = 0, pend = false, vieja = '', vuelo = null, visLab = [];
const pide = () => { if (!pend) { pend = true; requestAnimationFrame(cuadro); } };
const suave = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
// en Tiempo el zoom solo separa las filas: las vidas enteras siguen a la vista
function pantalla(o, k, x, y, i, s) { const kx = vista === 'tiempo' ? 1 : k; if (kx !== k) x = 0; s[0] = o.x1[i] * kx + x + o.a1[i]; s[1] = o.y1[i] * k + y + o.b1[i]; s[2] = o.x2[i] * kx + x + o.a2[i]; s[3] = o.y2[i] * k + y + o.b2[i]; }
function camara() { return cam[vista] ??= { k: 1, x: 0, y: 0 }; }
function cuadro(t) {
  pend = false; if (!N || !vista) return;
  const c = camara(); let sigue = false;
  if (vuelo) { const q = Math.min(1, (t - vuelo.t) / vuelo.d), e = suave(q), k = vuelo.a.k * (vuelo.b.k / vuelo.a.k) ** e, f = Math.abs(vuelo.b.k - vuelo.a.k) < 1e-6 ? e : (k - vuelo.a.k) / (vuelo.b.k - vuelo.a.k);
    // el punto del mundo en el centro va en línea recta
    const wa = [(W / 2 - vuelo.a.x) / vuelo.a.k, (H / 2 - vuelo.a.y) / vuelo.a.k], wb = [(W / 2 - vuelo.b.x) / vuelo.b.k, (H / 2 - vuelo.b.y) / vuelo.b.k], g = f * vuelo.b.k / k;
    c.k = k; c.x = W / 2 - (wa[0] + (wb[0] - wa[0]) * g) * k; c.y = H / 2 - (wa[1] + (wb[1] - wa[1]) * g) * k; if (q >= 1) { Object.assign(c, vuelo.b); vuelo = null; } sigue = true; }
  if (vista === 'lugares') {
    if (Math.abs(Math.log(c.k / kFlor)) > .1) reparteFlores(c.k);
    let m = 0; for (let j = 0; j < flores.length; j++) { const a = dfx[j] - ofx[j], b = dfy[j] - ofy[j]; m = Math.max(m, Math.abs(a), Math.abs(b)); ofx[j] += a * .2; ofy[j] += b * .2; }
    if (m > .3) sigue = true; petalos(M, c.k); if (reproduce || t - tAnio < 700) sigue = true;
  }
  const tt = dura ? Math.min(1, (t - t0) / dura) : 1, s = [0, 0, 0, 0], g = vista === 'lugares' || vista === 'documentos' ? 1 : Math.min(2.6, c.k ** .45);
  for (let i = 0; i < N; i++) {
    pantalla(M, c.k, c.x, c.y, i, s);
    let w = M.w[i] * g, al = M.al[i];
    if (tt < 1) { const e = suave(Math.max(0, Math.min(1, tt * 1.35 - .35 * (i % 97) / 97)));
      for (let q = 0; q < 4; q++) s[q] = des[q][i] + (s[q] - des[q][i]) * e; w = des[4][i] + (w - des[4][i]) * e; al = des[5][i] + (al - des[5][i]) * e; }
    act[0][i] = s[0]; act[1][i] = s[1]; act[2][i] = s[2]; act[3][i] = s[3]; act[4][i] = w; act[5][i] = al;
  }
  if (tt < 1) sigue = true; else dura = 0;
  dibuja(tt, c); if (sigue) pide();
}
const color = i => i === 0 ? C.ink : C.f[P[i].c ?? 4];
const vivo = i => marca ? marca.has(i) : !grupo || grupo.has(i) || i === 0;
function enlaces(v, al, c) {
  if (al <= .01 || v === 'lugares' || v === 'documentos') return;
  const [x1, y1, , , , a] = act, cam_ = c;
  const X = act[0], Y = act[1];
  const zx = X[0], zy = Y[0];
  const dibujo = i => {
    const p = v === 'arbol' ? padreArbol.get(i) : P[i].T; if (p === undefined || p < 0) return;
    const ax = X[p], ay = Y[p], bx = X[i], by = Y[i];
    if ((ax < -50 && bx < -50) || (ax > W + 50 && bx > W + 50) || (ay < -50 && by < -50) || (ay > H + 50 && by > H + 50)) return;
    if (v === 'familia') {
      const rm = (rad[p] + rad[i]) / 2 * cam_.k; ctx.moveTo(ax, ay);
      if (p === 0) ctx.lineTo(bx, by); else ctx.bezierCurveTo(zx + Math.cos(ang[p]) * rm * elip, zy + Math.sin(ang[p]) * rm, zx + Math.cos(ang[i]) * rm * elip, zy + Math.sin(ang[i]) * rm, bx, by);
    } else if (v === 'arbol') {
      const g = anc.get(p), ey = by + (g === 0 || g === 1 ? altoRot[i] || 46 : 0), m = (ay + ey) / 2; ctx.moveTo(ax, ay); if (ey >= ay) return; ctx.bezierCurveTo(ax, m, bx, m, bx, ey);
    } else { ctx.moveTo(ax, ay); ctx.lineTo(ax, by); }
  };
  const capas = new Map();
  for (let i = 1; i < N; i++) {
    if (v === 'tiempo' ? !(directo(i) && P[i].T >= 0) : v === 'arbol' ? !anc.has(i) : 0) continue;
    const h = camino && camino.has(i), on = grupo ? grupo.has(i) || lineas.has(i) : true;
    const clave = `${P[i].c ?? 4}|${h ? 1 : 0}|${on ? 1 : 0}|${directo(i) ? 1 : 0}|${v === 'familia' ? LAZO[i] : ''}`; let l = capas.get(clave); if (!l) capas.set(clave, l = []); l.push(i);
  }
  for (const [k, l] of [...capas].sort((a, b) => +a[0].split('|')[1] - +b[0].split('|')[1])) {
    const lz = k.split('|')[4], [co, h, on, di] = k.split('|').map(Number); ctx.beginPath(); l.forEach(dibujo);
    ctx.globalAlpha = al * (on ? 1 : .25); ctx.strokeStyle = h ? C.ink : di || v !== 'familia' ? C.l[co] : C.ll[co]; ctx.lineWidth = h ? 1.8 : di ? 1.1 : .8;
    if (lz === 'c') { ctx.lineWidth = Math.min(5, 1.8 * cam_.k ** .5); if (!h) ctx.strokeStyle = C.l[co]; } else if (lz === 'm') { ctx.setLineDash([2, 3.5]); if (!h) ctx.strokeStyle = C.l[co]; }
    ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}
const altoRot = {}; let padreArbol = new Map(), lineas = new Set();
function dibuja(tt, c) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); ctx.lineCap = 'round';
  const am = vista === 'lugares' ? Math.min(1, tt * 2) : vieja === 'lugares' && tt < 1 ? 1 - Math.min(1, tt * 2) : 0;
  if (am > 0 && HACER.mapa) mapa(am, vista === 'lugares' ? c : cam.lugares);
  if (vista === 'tiempo') eje(tt, c);
  if (tt < .5 && vieja) enlaces(vieja, 1 - tt * 2, c);
  enlaces(vista, tt < 1 ? Math.max(0, tt * 2 - 1) : 1, c);
  const [X1, Y1, X2, Y2, L, A] = act, ult = [];
  for (let i = N - 1; i >= 0; i--) {
    let a = A[i]; if (a < .02) continue; if (!vivo(i)) a *= .13;
    if (X2[i] < -20 || X1[i] > W + 20 || Y1[i] < -20 || Y1[i] > H + 20) continue;
    if (primario(i) || i === sel || i === sobre) { ult.push(i); continue; }
    traza(i, a);
  }
  for (const i of ult) traza(i, vivo(i) || i === sel ? A[i] : A[i] * .13, i === sobre || i === sel);
  ctx.globalAlpha = 1;
  if (am > 0 && vista === 'lugares') viajes(am, c);
  if (tt > .6 || !dura) rotulos((tt - .6) / .4, c);
  if (vista === 'tiempo') ejeAnios(tt);
}
function traza(i, a, r) {
  const [X1, Y1, X2, Y2, L] = act; ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(X1[i], Y1[i]); ctx.lineTo(X2[i], Y2[i] + .001);
  if (r) { ctx.strokeStyle = C.ink; ctx.lineWidth = L[i] + 5; ctx.stroke(); ctx.strokeStyle = C.bg; ctx.lineWidth = L[i] + 2.4; ctx.stroke(); }
  ctx.strokeStyle = color(i); ctx.lineWidth = L[i]; ctx.stroke();
}
const pasoAnios = () => { const px = HACER.ejeT(1700) - HACER.ejeT(1600); return [100, 50, 25].filter(q => px * q / 100 > 40).pop() || 100; };
function eje(tt, c) {
  ctx.globalAlpha = Math.min(1, tt * 1.5); ctx.font = '12px "Instrument Sans",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 1;
  const paso = pasoAnios(), y = ejeY();
  for (let a = 1550; a <= HOY; a += paso) { const x = HACER.ejeT(a); if (x < 14 || x > W - 14) continue; ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - 14); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
function ejeAnios(tt) {
  const y = ejeY(); ctx.globalAlpha = Math.min(1, tt * 1.5); ctx.fillStyle = C.bg; ctx.fillRect(0, y - 20 - BANDA(), W, H); if (his >= 0) { const x = HACER.ejeT(HIS[his].a), [X1, Y1, X2] = act; ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x, y - 14); ctx.stroke(); if (tt === 1) for (const i of marca) if (X1[i] <= x + 1 && X2[i] >= x - 1 && Y1[i] < y - 20 - BANDA()) { ctx.beginPath(); ctx.arc(x, Y1[i], 4.5, 0, 7); ctx.fillStyle = color(i); ctx.fill(); ctx.strokeStyle = C.bg; ctx.lineWidth = 1.5; ctx.stroke(); } ctx.fillStyle = C.ink; ctx.font = '600 13px "Instrument Sans",sans-serif'; ctx.textAlign = 'center'; ctx.fillText(HIS[his].a, x, 28); } ctx.font = '12px "Instrument Sans",sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.mut;
  const paso = pasoAnios(); for (let a = 1550; a <= HOY; a += paso) { const x = HACER.ejeT(a); if (x > 14 && x < W - 14) ctx.fillText(a, x, y + 3); }
  ctx.globalAlpha = 1;
}
function mapa(al, c) {
  const { s, dx, dy } = HACER.mapa, k = s * c.k; ctx.save(); ctx.globalAlpha = al; ctx.setTransform(DPR * k, 0, 0, DPR * k, DPR * (dx * c.k + c.x), DPR * (dy * c.k + c.y));
  ctx.fillStyle = C.land; ctx.strokeStyle = C.coast; ctx.lineWidth = 1 / k; ctx.fill(MAPA.p); ctx.stroke(MAPA.p);
  if (c.k > 1.5) { ctx.globalAlpha = al * Math.min(1, (c.k - 1.5)); ctx.lineWidth = .8 / k; ctx.stroke(MAPA.m); }
  ctx.restore();
}
function viajes(al, c) {
  const { s, dx, dy } = HACER.mapa, q = (x, y) => [(dx + s * x) * c.k + c.x, (dy + s * y) * c.k + c.y], vis = new Map();
  ctx.setLineDash([1, 4]); ctx.lineWidth = 1.3;
  P.forEach((p, i) => { if (!p.w || !vivo(i) || p.y > anio) return; const o = act, d = q(...merc(p.w[1], p.w[2])); if (!grupo && (d[0] < 0 || d[0] > W || d[1] < 40 || d[1] > H)) return;
    const x = o[0][i], y = o[1][i], mx = (x + d[0]) / 2, my = Math.min(y, d[1]) - Math.abs(x - d[0]) * .16; ctx.globalAlpha = al * (ciudad && ciudad !== p.w[0] ? .2 : .85); ctx.strokeStyle = C.f[p.c ?? 4]; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, d[0], d[1]); ctx.stroke(); vis.set(p.w[0], d); });
  ctx.setLineDash([]); ctx.font = '500 12px "Instrument Sans",sans-serif'; ctx.textAlign = 'center';
  destinos = []; ciudades = []; for (const [n, d] of vis) { const pulsa = { n, x: d[0], y: d[1] }; ciudades.push(pulsa); ctx.globalAlpha = al; ctx.fillStyle = C.bg; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(d[0], d[1], 3.5, 0, 7); ctx.fill(); ctx.stroke(); const w = ancho(n), y = [d[1] - 9, d[1] + 17].find(y => !destinos.some(b => d[0] - w / 2 < b[0] + b[2] && d[0] + w / 2 > b[0] && y - 12 < b[1] + b[3] && y + 3 > b[1])); if (y === undefined) continue; texto(n, d[0], y, C.ink); pulsa.r = [d[0] - w / 2 - 3, y - 13, w + 6, 19]; destinos.push([d[0] - w / 2 - 3, y - 12, w + 6, 16], [d[0] - 6, d[1] - 6, 12, 12]); }
  ctx.globalAlpha = 1;
}
let destinos = [], ciudades = [], ciudad = '';
const ZONAS = [['O Corgo', /Corgo\)|^O Corgo|Marei|Santalla|Corgo$|Chamoso/, 0], ['Becerreá', /Becerreá|As Nogais/, 1], ['Covão do Lobo y Vagos', /Lobo|Vagos/, 0], ['Mamarrosa', /Mamarrosa/, 1], ['Marinha Grande', /Marinha/, 0]];
const mide = new Map();
function ancho(t) { const k = ctx.font + t; let v = mide.get(k); if (v === undefined) mide.set(k, v = ctx.measureText(t).width); return v; }
function texto(t, x, y, co) { ctx.strokeStyle = C.bg; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y); ctx.fillStyle = co; ctx.fillText(t, x, y); }
function rotulos(al, c) {
  const caja = [], libre = (x, y, w, h) => { for (const b of caja) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false; caja.push([x, y, w, h]); return true; };
  visLab = []; al = Math.max(0, Math.min(1, al)); if (!dura) al = 1; const [X1, Y1, X2, Y2, L, A] = act, fu = '"Instrument Sans",sans-serif';
  ctx.globalAlpha = al;
  if (vista === 'documentos') {
    ctx.textAlign = 'left'; HACER.niv.forEach(([x, w, n], v) => { const xs = x * c.k + c.x; ctx.font = `600 ${movil ? 15 : 21}px ${fu}`; texto(n.toLocaleString('es-ES', { useGrouping: 'always' }), xs, 62, C.ink); ctx.font = `${movil ? 11.5 : 13}px ${fu}`; texto(movil ? ['Varios', 'Uno', 'Ninguno'][v] : ['con varios documentos', 'con un documento', 'sin documento'][v], xs, 80, C.mut); }); ctx.globalAlpha = 1; return;
  }
  if (vista === 'lugares') {
    if (reproduce || anio < HOY) return void (ctx.globalAlpha = 1);
    const { s, dx, dy } = HACER.mapa; ctx.font = `${c.k < 3.5 ? 600 : 500} ${c.k < 3.5 ? 13 : 12}px ${fu}`; caja.push(...destinos);
    if (c.k < 3.5) { // de lejos, solo las comarcas, al lado de sus flores
      if (c.k < .35) return void (ctx.globalAlpha = 1);
      for (const [t, re, der] of ZONAS) { let a = 1e9, b = -1e9, y = 0, n = 0; flores.forEach((f, j) => { if (!re.test(f.l) || !f.v.some(vivo)) return; const x = (dx + s * f.g.x) * c.k + c.x + ofx[j]; a = Math.min(a, x); b = Math.max(b, x); y += (dy + s * f.g.y) * c.k + c.y + ofy[j]; n++; }); if (!n) continue; ctx.textAlign = der ? 'left' : 'right'; const w = ancho(t), x = der ? Math.min(b + 14, W - w - 6) : Math.max(a - 14, w + 6); if (libre(der ? x : x - w, y / n - 10, w, 16)) texto(t, x, y / n + 4, C.ink); }
      ctx.globalAlpha = 1; return;
    }
    ctx.textAlign = 'center';
    const cu = {}; flores.forEach((f, j) => { const n = f.v.filter(vivo).length; if (!n) return; const q = cu[f.l.replace(/ \(.*/, '') + (f.g.x * 900 | 0)] ??= { l: f.l, n: 0, y: -1e9, g: f.g }; q.n += n; q.y = Math.max(q.y, (dy + s * f.g.y) * c.k + c.y + ofy[j]); });
    for (const q of Object.values(cu).sort((a, b) => b.n - a.n)) { const t = q.l.replace(/ \(.*/, ''), x = (dx + s * q.g.x) * c.k + c.x, y = q.y + pet(c.k) + 13, w = ancho(t); if (x < -60 || x > W + 60 || y < 0 || y > H) continue; if (libre(x - w / 2 - 3, y - 11, w + 6, 15)) texto(t, x, y, C.ink); if (caja.length > (c.k > 3 ? 60 : movil ? 7 : 12)) break; }
    ctx.globalAlpha = 1; return;
  }
  const cand = P.map((_, i) => i).filter(i => A[i] > .5 && (vivo(i) || i === sel) && X2[i] > -40 && X1[i] < W + 10 && Y1[i] > 30 && Y1[i] < H - (vista === 'tiempo' ? H - ejeY() + 22 + BANDA() : vista === 'familia' ? movil ? 108 : 66 : 20));
  const mucho = vista === 'tiempo' ? (H / N) * c.k > 3.2 : c.k > 1.7, pocos = (grupo || marca) && cand.length < 70;
  cand.sort((a, b) => (b === sel) - (a === sel) || (vista === 'arbol' ? anc.get(a) - anc.get(b) : (P[a].m ?? 50 + prof[a]) - (P[b].m ?? 50 + prof[b])));
  for (const i of cand) {
    const pri = vista === 'arbol' ? anc.get(i) <= 2 : primario(i); if (!pri && !mucho && !pocos && i !== sel) { if (vista === 'arbol' ? anc.size > 40 || anc.get(i) > 4 : true) continue; }
    if (caja.length > 170) break;
    if (vista === 'arbol' && pri) {
      const g = anc.get(i); if (g === 0) continue; const tam = g === 1 ? (movil ? 16 : 21) : (movil ? 12.5 : 16), mw = (Math.min(W, 1240) / 2 ** g) * .92; ctx.font = `500 ${tam}px ${fu}`; ctx.textAlign = 'center';
      const pal = nombre(i).split(' '), ln = ['']; for (const w of pal) { const t = (ln[ln.length - 1] + ' ' + w).trim(); if (ancho(t) > mw && ln[ln.length - 1]) ln.push(w); else ln[ln.length - 1] = t; }
      let y = Y1[i] + tam + 8; const y00 = y - tam; let mx = 0; ctx.fillStyle = C.bg;
      for (const t of ln.slice(0, 3)) { texto(t, X1[i], y, C.ink); mx = Math.max(mx, ancho(t)); y += tam * 1.12; } ctx.font = `12.5px ${fu}`; const an = anios(P[i]); if (an) texto(an, X1[i], y + 1, C.mut);
      altoRot[i] = y + 9 - Y1[i];
      visLab.push([X1[i] - mx / 2 - 4, y00, mx + 8, y + 6 - y00, i]); caja.push([X1[i] - mx / 2 - 4, y00, mx + 8, y + 6 - y00]); continue;
    }
    ctx.font = `${pri || i === sel ? 600 : 500} ${pri ? 13 : 12}px ${fu}`;
    const t = (pri && !movil && vista !== 'tiempo') ? nombre(i) : corto(i), w = ancho(t), g = L[i] / 2 + 6; let izq = vista === 'familia' && X1[i] < X1[0] - 4;
    const la = vista === 'familia' && (mucho || pocos || i === sel || (pri && !movil)) ? lazo(i) : ''; let wl = w; if (la) { const f0 = ctx.font; ctx.font = `11.5px ${fu}`; wl = Math.max(w, ancho(la)); ctx.font = f0; }
    let x = vista === 'tiempo' ? X2[i] + g : izq ? X1[i] - g - w : X1[i] + g, y = Y1[i] + 4; if (vista === 'familia' && i === 0) { x = X1[0] - w / 2; y = Y1[0] + 23; }
    if ((vista === 'tiempo' || pri) && x + w > W - 4 && X1[i] < W) x = W - w - 6; if (pri && x < 5 && X1[i] > 0) x = 5;
    if ((vista === 'tiempo' && y > H - (movil ? 98 : 78)) || !libre(izq ? x + w - wl - 2 : x - 2, y - 12, wl + 4, la ? 27 : 15)) { if (!pri) { const xo = izq ? X1[i] + g : X1[i] - g - w; if (!la || !libre(izq ? xo - 2 : xo + w - wl - 2, y - 12, wl + 4, 27)) continue; x = xo; izq = !izq; } else { let ok = false; for (const e of [16, -16, 32, -32]) if ((vista !== 'tiempo' || y + e < H - (movil ? 98 : 78)) && libre(x - 2, y - 12 + e, w + 4, la ? 27 : 15)) { y += e; ok = true; break; } if (!ok) continue; } }
    ctx.textAlign = 'left'; texto(t, x, y, pri || i === sel || la ? C.ink : C.mut); if (la) { ctx.font = `11.5px ${fu}`; texto(la, izq ? x + w - ancho(la) : x, y + 13, C.mut); } visLab.push([x - 3, y - 13, w + 6, la ? 31 : 18, i]);
  }
  ctx.globalAlpha = 1;
}

/* ---------- cambio de vista ---------- */
function rehaz(anima) {
  M = HACER[vista](); if (vista === 'arbol') { padreArbol = new Map(); for (const a of anc.keys()) for (const q of P[a].pa || []) if (anc.get(ix[q]) === anc.get(a) + 1 && !padreArbol.has(ix[q])) padreArbol.set(ix[q], a); }
  if (vista === 'lugares') { kFlor = 0; reparteFlores(camara().k); ofx.set(dfx); ofy.set(dfy); petalos(M, camara().k); for (let i = 0; i < N; i++) M.al[i] = SIT[P[i].l] && P[i].y <= anio ? 1 : 0; }
  if (vista === 'tiempo') pintaHitos();
  if (anima && !quieto.matches) { des = act.map(a => a.slice()); t0 = performance.now(); dura = 1250; } else dura = 0;
  pide();
}
const PISTA = {
  familia: () => '<span class="clave"><i class="kc"></i>pareja</span> <span class="clave"><i class="km"></i>hermanos</span> <span class="clave"><i class="kp"></i>padres e hijos</span><br>Los puntos grandes son antepasados directos de Xurxo. Acércate y pone quién es quién.',
  arbol: () => 'Pulsa un nombre o un punto para subir a esa persona.',
  tiempo: () => 'Cada raya es una vida y cada punto de abajo, una historia. Pulsa uno para leerla.',
  lugares: () => `Cada pétalo es una persona. Faltan ${P.filter(p => !SIT[p.l]).length} sin lugar conocido. Pulsa una ciudad para ver quién fue.`, documentos: () => ''
};
function ve(v, sinHash) {
  if (!HACER[v] || v.length < 5) v = 'familia'; if (v === vista) return; const primera = !vista; vieja = vista; vista = v; document.body.dataset.v = v; paraAnios(); anio = HOY; vuelo = null; cam[v] = { k: 1, x: 0, y: 0 };
  document.querySelectorAll('#vistas a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('pie').hidden = v !== 'arbol'; $('docs').hidden = v !== 'documentos'; $('play').hidden = v !== 'lugares'; $('zonas').hidden = v !== 'lugares'; $('hitos').hidden = $('bHist').hidden = v !== 'tiempo'; if (v !== 'tiempo' && (abierto === 'historia' || abierto === 'indice')) panel(''); $('abajo').hidden = v === 'documentos'; $('zoom').hidden = v === 'documentos';
  $('pista').innerHTML = PISTA[v](); $('tip').hidden = true; sobre = -1;
  if (v === 'arbol') pintaPie(); mide_(); rehaz(!primera); if (v === 'documentos') pintaDocs(); if (v === 'lugares') { $('anio').value = HOY; textoAnio(); }
  if (!sinHash && location.hash !== '#' + v) location.hash = v;
}
function mide_() {
  const r = escena.getBoundingClientRect(); W = r.width; H = r.height; movil = innerWidth <= 820; DPR = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
function vuela(b, d = 900) { if (quieto.matches) { Object.assign(camara(), b); pide(); return; } vuelo = { a: { ...camara() }, b, t: performance.now(), d }; pide(); }
function acerca(f, x = W / 2, y = H / 2, anima) {
  const c = vuelo ? { ...vuelo.b } : camara(), min = vista === 'lugares' ? .02 : .7, max = vista === 'lugares' ? 90 : vista === 'tiempo' ? 32 : 24, k = Math.max(min, Math.min(max, c.k * f)), q = k / c.k, b = { k, x: x - (x - c.x) * q, y: y - (y - c.y) * q };
  if (anima) vuela(b, 420); else { vuelo = null; Object.assign(camara(), b); pide(); }
}
function encuadra(l) { // lista de [lon,lat]
  const { s, dx, dy } = HACER.mapa, q = l.map(p => { const m = merc(...p); return [dx + s * m[0], dy + s * m[1]]; }), xs = q.map(p => p[0]), ys = q.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), e = Math.min(...ys), f = Math.max(...ys), al = H - (movil ? 235 : 170);
  const k = Math.max(.02, Math.min(60, Math.min((W - 90) / Math.max(b - a, .01), al / Math.max(f - e, .01)))); vuela({ k, x: W / 2 - k * (a + b) / 2, y: 52 + al / 2 - k * (e + f) / 2 }, 1300);
}

/* ---------- árbol: texto de la persona ---------- */
const boton = (id) => `<button data-p="${esc(id)}">${esc(P[ix[id]].n)}</button>`;
function lista(t, l, max) { if (!l || !l.length) return ''; return `<p class="fam">${t}: ${l.slice(0, max).map(boton).join(', ')}${l.length > max ? ` y ${l.length - max} más` : ''}</p>`; }
function pintaPie() {
  const p = P[foco], h = (p.h || [])[0], m = movil ? 2 : 5;
  $('pie').innerHTML = `<h1>${esc(p.n)}</h1><p>${esc([p.r, fechas(p), p.l].filter(Boolean).join(', '))}</p>${h && !movil ? `<p class="hist1">${esc(h)}</p>` : ''}${lista('Hermanos', p.he, m)}${lista('Pareja', p.co, 3)}${lista('Hijos', p.hi, m)}<div class="ac"><button class="enl" data-f="${esc(p.id)}">Vida y documentos</button>${foco ? '<button class="enl" data-p="xur">Volver a Xurxo</button>' : ''}</div>`;
}
function sube(i) { foco = i; sel = -1; camino = null; if (vista !== 'arbol') { ve('arbol'); return; } pintaPie(); cam.arbol = { k: 1, x: 0, y: 0 }; vieja = 'arbol'; rehaz(true); }

/* ---------- panel ---------- */
let abierto = '';
function panel(t, html) {
  const ya = !$('panel').hidden, leia = his >= 0; abierto = t; his = -1; marca = null; document.body.classList.toggle('leyendo', t === 'historia'); $('bHist').setAttribute('aria-expanded', t === 'indice' || t === 'historia'); ciudad = ''; $('panel').hidden = !t; document.body.classList.toggle('con', !!t); $('bGrupos').setAttribute('aria-expanded', t === 'grupos'); $('bBuscar').setAttribute('aria-expanded', t === 'buscar');
  if (t) { $('pc').innerHTML = html; $('pc').scrollTop = 0; } else { sel = -1; camino = null; }
  if (ya !== !!t && !movil) { mide_(); rehaz(true); } else { if (leia && vista === 'tiempo') pintaHitos(); pide(); }
}
function ficha(i, centra) {
  const p = P[i], im = IMAGENES.filter(q => q.p.includes(p.id)), fila = (t, l) => l && l.length ? `<h3>${t}</h3>` + l.map(k => { const q = P[ix[k]]; return `<button class="fila" data-f="${esc(k)}"><i style="background:var(--c${q.c ?? 4})"></i><span class="t">${esc(q.n)}</span><span class="n">${esc(anios(q))}</span></button>`; }).join('') : '';
  const papel = l => { const q = im.find(q => q.ac && (q.ac[p.id] || '').includes(l)); return q ? ` <button class="enl ver" data-im="${q.k}">Ver la partida</button>` : ''; };
  const nac = p.b ? `<dt>Nació</dt><dd>${esc(p.b)}${papel('n')}</dd>` : `<dt>Nació</dt><dd>Sin fecha</dd>`, mu = p.d ? `<dt>Murió</dt><dd>${p.d === '†' ? 'Fecha desconocida' : esc(p.d) + (p.e ? `, ${esc(p.e)}` : '') + papel('m')}</dd>` : '';
  const vida = HIS.map((h, k) => k).filter(k => HIS[k].p.includes(p.id)); sel = i; camino = new Set(); for (let a = i; a > 0; a = P[a].T) camino.add(a);
  panel('ficha', `<h2>${esc(p.n)}</h2>${p.r ? `<p class="m">${esc(p.r)}</p>` : i ? '' : '<p class="m">Aquí empieza el árbol</p>'}<div class="ac"><button class="enl" data-a="${esc(p.id)}">Ver su árbol</button>${SIT[p.l] ? `<button class="enl" data-g="${esc(p.id)}">Ver en el mapa</button>` : ''}</div>
  <dl>${nac}${mu}${p.l ? `<dt>Lugar</dt><dd>${esc(p.l)}</dd>` : ''}${p.w ? `<dt>Viaje</dt><dd><button class="enl" data-ci="${esc(p.w[0])}">${esc(p.w[0])}</button> <span class="m">(${esc(p.w[3])})</span></dd>` : ''}<dt>Documentos</dt><dd>${NIVELES[p.v]}</dd></dl>
  ${(p.h || []).map(t => `<p>${esc(t)}</p>`).join('')}
  ${vida.length ? `<h3>Historias</h3>${vida.map(filaH).join('')}` : ''}${im.length ? '<h3>Sus papeles</h3>' : ''}
  ${im.map(q => `<button class="mini" data-im="${q.k}"><img src="img/${q.k}-p.jpg" alt="" loading="lazy"><span>${esc(q.t)}, ${esc(q.s.slice(0, 4))}</span></button>`).join('')}
  ${fila('Padres', p.pa)}${fila('Pareja', p.co)}${fila('Hijos', p.hi)}${fila('Hermanos', p.he)}${p.f ? `<h3>Fuentes</h3><ul class="fue">${p.f.map(k => `<li>${esc(F[k][0])}</li>`).join('')}</ul>` : ''}`);
  if (centra && vista === 'familia' && !directo(i)) { const c = camara(), k = Math.max(c.k, 2.6); vuela({ k, x: W / 2 - M.x1[i] * k, y: (movil ? H * .25 : H / 2) - M.y1[i] * k }); }
}
let GR = [];
function preparaGrupos() {
  const si = f => new Set(P.map((_, i) => i).filter(i => f(P[i], i))), en = r => p => r.test(p.l || ''), ape = r => p => r.test(' ' + p.n + ' ');
  GR = [['Líneas', [['Antepasados directos', 'Padres, abuelos y todos hacia atrás', si(p => p.m > 0)], ...RAMAS.map((r, k) => ['Rama ' + r, ['Marinha Grande, Friol y Lugo', 'Becerreá y Horta', 'Marei, Quinte y Santalla', 'Lago, Marei y Manán'][k], si(p => p.c === k)])]],
  ['Los que se fueron', [['A América', 'Cuba, Brasil, Colombia, Argentina y Nueva York', si(p => p.w && p.w[1] < -30)], ['Por España y Europa', 'Francia, Barcelona, Madrid, Bizkaia y Galicia', si(p => p.w && p.w[1] > -30)]]],
  ['De dónde eran', [['Covão do Lobo', 'Vagos, Portugal', si(en(/Covão do Lobo/))], ['Chancequias y Vagos', 'Portugal', si(en(/Vagos/))], ['Pilado y Marinha Grande', 'Portugal', si(en(/Marinha Grande/))], ['Mamarrosa y Bustos', 'Portugal', si(en(/Mamarrosa/))], ['Santalla do Alto', 'O Corgo', si(en(/Santalla/))], ['Quinte', 'O Corgo', si(en(/Quinte/))], ['Marei, Lago y Abragán', 'O Corgo', si(en(/Marei|Abragán/))], ['Montaña de Becerreá', 'Morcelle, Ousón, Cormes', si(en(/Becerreá/))]]],
  ['Cuándo nacieron', [[1500, 'Siglo XVI'], [1600, 'Siglo XVII'], [1700, 'Siglo XVIII'], [1800, 'Siglo XIX'], [1900, 'Siglo XX'], [2000, 'Siglo XXI']].map(([a, t]) => { const s = si(p => p.y >= a && p.y < a + 100), e = [...s].filter(i => P[i].ye).length; return [t, `${(s.size - e).toLocaleString('es-ES')} con fecha`, s]; })],
  ['Apellidos', [['dos Santos', ape(/ dos Santos /)], ['Souto', ape(/ Souto /)], ['Capón', ape(/ Capón /)], ['Becerra', ape(/ Becerra /)], ['Bande', ape(/ Bande /)], ['Vila', ape(/ Vila /)]].map(([t, f]) => [t, '', si(f)])],
  ['Documentos', NIVELES.map((t, k) => [t, ['', '', 'Viene de la familia o de otros árboles'][k], si(p => p.v === k)])]];
}
let gNom = '';
function pintaGrupos() {
  panel('grupos', `<h2>Grupos</h2><p>Elige uno para ver solo a esas personas, y sus líneas hasta Xurxo, en todas las vistas.</p><button class="fila" data-gr="" aria-pressed="${!grupo}"><span class="t">Todos</span><span class="n">${N.toLocaleString('es-ES', { useGrouping: 'always' })}</span></button>` + GR.map(([t, l], a) => `<h3>${t}</h3>` + l.map(([n, s, q], b) => q.size ? `<button class="fila" data-gr="${a},${b}" aria-pressed="${grupo === q}"><span class="t">${n}${s ? `<small>${s}</small>` : ''}</span><span class="n">${q.size}</span></button>` : '').join('')).join(''));
}
function filtra(s, n) {
  grupo = s; gNom = n; lineas = new Set(); if (s) for (const i of s) for (let a = i; a > 0 && !lineas.has(a); a = P[a].T) lineas.add(a);
  $('filtro').hidden = !s; if (s) $('filtro').innerHTML = `<span>${esc(n)}: ${s.size}</span><button aria-label="Quitar el filtro">×</button>`;
  document.querySelectorAll('#leyenda button').forEach((b, k) => b.setAttribute('aria-pressed', !s || s === GR[0][1][k + 1][2]));
  document.querySelectorAll('#pc [data-gr]').forEach(b => { const [a, c] = b.dataset.gr.split(','); b.setAttribute('aria-pressed', c ? GR[a][1][c][2] === s : !s); });
  if (vista === 'lugares' && s) { const l = []; for (const i of s) { const g = SIT[P[i].l]; if (g) l.push(g.ll); if (P[i].w) l.push([P[i].w[1], P[i].w[2]]); } if (l.length) encuadra(l); }
  if (vista === 'documentos') pintaDocs(); pide();
}
function pintaBuscar() {
  panel('buscar', '<h2>Buscar</h2><input id="q" type="search" placeholder="Nombre, apellido o lugar" autocomplete="off" aria-label="Buscar por nombre, apellido o lugar"><div id="res" aria-live="polite"></div>');
  const q = $('q'), r = () => {
    const t = plano(q.value).split(/\s+/).filter(Boolean); if (!t.length) { $('res').innerHTML = `<p class="m">Hay ${N.toLocaleString('es-ES', { useGrouping: 'always' })} personas. Prueba con «Capón», «Marei» o «1898».</p>`; return; }
    const l = P.map((_, i) => i).filter(i => t.every(w => P[i].bus.includes(w))).sort((a, b) => (P[a].m ?? 99) - (P[b].m ?? 99) || P[b].y - P[a].y);
    $('res').innerHTML = `<p class="m">${l.length ? l.length + (l.length === 1 ? ' persona' : ' personas') : 'Nadie con esas palabras. Prueba solo con el apellido o la aldea.'}</p>` + l.slice(0, 80).map(i => `<button class="fila" data-f="${esc(P[i].id)}" data-c="1"><i style="background:var(--c${P[i].c ?? 4})"></i><span class="t">${esc(P[i].n)}<small>${esc([fechas(P[i]), P[i].l].filter(Boolean).join(', '))}</small></span></button>`).join('') + (l.length > 80 ? '<p class="m">Se muestran 80. Añade otra palabra para acotar.</p>' : '');
  }; q.addEventListener('input', r); r(); q.focus();
}

/* ---------- documentos ---------- */
let gente = [];
function pintaDocs() {
  const cat = {}; F.forEach(([, c], k) => { if (!gente[k].length || (grupo && !gente[k].some(i => grupo.has(i)))) return; (cat[c] ??= []).push(k); });
  const im = IMAGENES.filter(q => !q.g && (!grupo || q.p.some(k => grupo.has(ix[k])))), mar = grupo ? [] : IMAGENES.filter(q => q.g), gal = l => `<div class="gal">${l.map(q => `<button data-im="${q.k}"><img src="img/${q.k}-p.jpg" alt="" loading="lazy"><b>${esc(q.t)}<span>${esc(q.s)}</span></b></button>`).join('')}</div>`, n = Object.values(cat).reduce((a, l) => a + l.length, 0);
  $('docs').innerHTML = `<div class="niv" style="height:${HACER.altoD + 26}px"></div><div class="hoja">${im.length ? `<h2>Papeles con su nombre</h2><p class="m">Pulsa uno para verlo grande, con lo que dice y de dónde sale.</p>${gal(im)}` : ''}${mar.length ? `<h2 class="s">Marei, 1971 a 1973</h2><p class="m">Fotos de la revista del Teleclub.</p>${gal(mar).replace('gal', 'gal fotos')}` : ''}<h2 class="s">${n} fuentes, por tipo</h2><p class="m">Cada una dice a quién nombra.</p><div>${Object.entries(cat).sort((a, b) => b[1].length - a[1].length).map(([c, l]) => `<details data-cat="${esc(c)}"><summary>${esc(c)}<span>${l.length}</span></summary><div></div></details>`).join('')}</div></div>`;
  $('docs').querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { const z = d.lastElementChild; if (d.open && !z.innerHTML) z.innerHTML = cat[d.dataset.cat].map(k => `<div class="fu"><span>${esc(F[k][0])}</span><span>${gente[k].slice(0, 12).map(i => `<button data-f="${esc(P[i].id)}">${esc(P[i].n)}</button>`).join(' ')}${gente[k].length > 12 ? ` y ${gente[k].length - 12} más` : ''}</span></div>`).join(''); }));
}
let visto = [], entera = false;
function visor(k) {
  const q = IMAGENES.find(q => q.k === k), l = visto.includes(k) ? visto : (visto = IMAGENES.filter(z => !!z.g === !!q.g).map(z => z.k)), n = l.indexOf(k), parr = t => t.split('\n').map(x => `<p>${esc(x)}</p>`).join('');
  entera = false; $('vImg').className = ''; $('vImg').src = `img/${k}.jpg`; $('vImg').alt = q.t; $('vImg').parentNode.scrollTop = 0;
  $('vTxt').innerHTML = `<h2>${esc(q.t)}</h2><p class="m">${esc(q.s)}</p><p>${esc(q.x)}</p>${q.e ? '<p><button class="enl" id="vEnt">Ver la página entera</button></p>' : ''}
  ${q.tc ? `<h3>En castellano</h3>${parr(q.tc)}` : ''}${q.tr ? `<h3>${{ pt: 'Lo que dice, en portugués', gl: 'Lo que dice', es: 'Lo que dice' }[q.le]}</h3><blockquote lang="${q.le}">${parr(q.tr)}</blockquote>` : ''}
  ${q.p.length ? `<h3>Quién sale</h3>${q.p.map(i => `<button class="fila" data-f="${esc(i)}"><i style="background:var(--c${P[ix[i]].c ?? 4})"></i><span class="t">${esc(P[ix[i]].n)}</span><span class="n">${esc(anios(P[ix[i]]))}</span></button>`).join('')}` : ''}
  <h3>De dónde sale</h3><p class="m">${esc(q.o)}</p>
  ${l.length > 1 ? `<div class="pasa"><button data-im="${l[(n + l.length - 1) % l.length]}" data-paso="1">Anterior</button><span>${n + 1} de ${l.length}</span><button data-im="${l[(n + 1) % l.length]}" data-paso="1">Siguiente</button></div>` : ''}`;
  if (q.e) $('vEnt').onclick = e => { entera = !entera; $('vImg').className = ''; $('vImg').src = `img/${k}${entera ? '-e' : ''}.jpg`; e.target.textContent = entera ? 'Ver solo esta partida' : 'Ver la página entera'; };
  $('vTxt').scrollTop = 0; if (!$('visor').open) $('visor').showModal();
}

/* ---------- historias: puntos bajo el eje de Tiempo y panel para leerlas ---------- */
let his = -1, tema = '', marca = null;
const ejeY = () => H - (movil ? document.body.classList.contains('leyendo') ? 26 : 82 : 62), BANDA = () => movil ? 42 : 66;
const deTema = () => HIS.map((_, k) => k).filter(k => !tema || HIS[k].c === tema);
const filaH = k => `<button class="fila" data-h="${k}"><span class="an">${HIS[k].a}</span><span class="t">${esc(HIS[k].t)}</span></button>`;
function pintaHitos() {
  const z = $('hitos'), d = movil ? 9 : 11, R = Math.floor(BANDA() / (d + 2)), y0 = ejeY() - 16 - d, fil = Array.from({ length: R }, () => -99), l = deTema();
  z.innerHTML = l.map(k => { const x = HACER.ejeT(HIS[k].a); let f = fil.findIndex(v => x - v >= d + 1.5); if (f < 0) f = fil.indexOf(Math.min(...fil)); fil[f] = x;
    return `<button data-h="${k}" aria-label="${HIS[k].a}: ${esc(HIS[k].t)}" ${k === his ? 'aria-current="true"' : ''} style="left:${x.toFixed(1)}px;top:${y0 - f * (d + 2)}px;width:${d}px;height:${d}px;background:var(--c${P[ix[HIS[k].p[0]]].c ?? 4})"></button>`; }).join('');
}
function leeHistoria(k) {
  if (vista !== 'tiempo') { if (abierto) panel(''); ve('tiempo'); }
  if (tema && HIS[k].c !== tema) tema = ''; if (grupo) filtra(null);
  const h = HIS[k], l = deTema(), n = l.indexOf(k), ims = (h.im || []).map(z => IMAGENES.find(q => q.k === z)), viaja = h.p.find(i => P[ix[i]].w);
  panel('historia', `<div class="cab"><b class="ano">${h.a}</b><span class="m">${TEMAS[h.c]}</span></div><h2>${esc(h.t)}</h2>${ims.length ? `<div class="ims n${Math.min(ims.length, 2)}">${ims.map(q => `<button data-im="${q.k}"><img src="img/${q.k}-p.jpg" alt="${esc(q.t)}"></button>`).join('')}</div>` : ''}<p>${esc(h.x)}</p>${viaja && h.c === 'ido' ? `<p><button class="enl" data-ruta="${esc(viaja)}">Ver el viaje en el mapa</button></p>` : ''}
  <h3>Quién sale</h3>${h.p.map(i => { const q = P[ix[i]]; return `<button class="fila" data-f="${esc(i)}"><i style="background:var(--c${q.c ?? 4})"></i><span class="t">${esc(q.n)}${q.r ? `<small>${esc(q.r)}</small>` : ''}</span><span class="n">${esc(anios(q))}</span></button>`; }).join('')}
  <h3>De dónde sale</h3><ul class="fue">${h.f.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  <div class="pasa"><button data-h="${l[(n + l.length - 1) % l.length]}">Anterior</button><button data-indice="1">${n + 1} de ${l.length}</button><button data-h="${l[(n + 1) % l.length]}">Siguiente</button></div>`);
  his = k; marca = new Set(h.p.map(i => ix[i])); pintaHitos(); pide();
}
function indice() {
  const l = deTema(), s = {}; l.forEach(k => (s[HIS[k].a / 100 | 0] ??= []).push(k));
  panel('indice', `<h2>Historias</h2><p>Lo que cuentan los papeles, por orden.</p><div class="temas">${[['', 'Todas'], ...Object.entries(TEMAS)].map(([t, n]) => `<button data-tema="${t}" aria-pressed="${tema === t}">${n}</button>`).join('')}</div>${Object.entries(s).map(([a, v]) => `<h3>${{ 16: 'Siglo XVII', 17: 'Siglo XVIII', 18: 'Siglo XIX', 19: 'Siglo XX' }[a]}</h3>${v.map(filaH).join('')}`).join('')}`);
  if (vista === 'tiempo') pintaHitos();
}

/* ---------- los años ---------- */
let reproduce = false, tAnio = 0, raf = 0, ANI = [1600, HOY];
function textoAnio() {
  const n = P.filter(p => SIT[p.l] && p.y <= anio).length, on = anio < HOY || reproduce; $('pTit').className = on ? 'num' : ''; $('pTit').textContent = on ? anio : 'Reproducir los años';
  $('pSub').textContent = on ? `${n.toLocaleString('es-ES', { useGrouping: 'always' })} personas` : `de ${ANI[0]} a hoy`;
}
function paraAnios() { reproduce = false; cancelAnimationFrame(raf); $('pIcon').setAttribute('d', 'M8 5v14l11-7z'); $('bPlay').setAttribute('aria-label', 'Reproducir los años'); }
function ponAnio(a) { anio = a; $('anio').value = a; tAnio = performance.now(); textoAnio(); pide(); }
function play() {
  if (reproduce) return void (paraAnios(), textoAnio(), pide()); if (anio >= HOY) ponAnio(ANI[0]); reproduce = true; $('pIcon').setAttribute('d', 'M7 5h4v14H7zM13 5h4v14h-4z'); $('bPlay').setAttribute('aria-label', 'Parar'); let u = performance.now(), v = anio;
  const paso = t => { if (!reproduce) return; v += (t - u) / 1000 * 26; u = t; if (v >= HOY) { ponAnio(HOY); paraAnios(); textoAnio(); return; } ponAnio(Math.floor(v)); raf = requestAnimationFrame(paso); }; raf = requestAnimationFrame(paso);
}
function historial() {
  const a = Math.floor(Math.min(...P.filter(p => SIT[p.l]).map(p => p.y)) / 10) * 10; ANI = [a, HOY]; const i = $('anio'); i.min = a; i.max = HOY; i.value = HOY;
  const b = Array(Math.ceil((HOY - a) / 10) + 1).fill(0); P.forEach(p => { if (SIT[p.l]) b[(p.y - a) / 10 | 0]++; }); const s = b.map((v, k) => (v * 2 + (b[k - 1] || 0) + (b[k + 1] || 0)) / 4), m = Math.max(...s);
  $('hist').setAttribute('viewBox', `0 0 ${HOY - a} 100`); $('hist').innerHTML = `<path d="M0 100${s.map((v, k) => `L${k * 10 + 5} ${(100 - v / m * 96).toFixed(1)}`).join('')}L${HOY - a} 100Z"/>`;
  $('ejes').innerHTML = [1600, 1700, 1800, 1900, 2000].map(y => `<span style="left:${(y - a) / (HOY - a) * 100}%">${y}</span>`).join('');
}

/* ---------- ratón y dedos ---------- */
const dedos = new Map(); let ini = null;
function cerca(x, y, r) {
  for (const l of visLab) if (x > l[0] && x < l[0] + l[2] && y > l[1] && y < l[1] + l[3]) return l[4];
  let b = -1, d = r; const [X1, Y1, X2, Y2, L, A] = act;
  for (let i = 0; i < N; i++) { if (A[i] < .4 || !vivo(i)) continue; const vx = X2[i] - X1[i], vy = Y2[i] - Y1[i], q = vx * vx + vy * vy, t = q ? Math.max(0, Math.min(1, ((x - X1[i]) * vx + (y - Y1[i]) * vy) / q)) : 0, e = Math.hypot(x - X1[i] - vx * t, y - Y1[i] - vy * t) - L[i] / 2 - (directo(i) ? 1.5 : 0); if (e < d) { d = e; b = i; } }
  return b;
}
// destino de emigración que hay bajo el puntero: primero el punto más cercano, después el nombre
function queCiudad(x, y, r) {
  if (vista !== 'lugares') return ''; let b = '', d = r;
  for (const c of ciudades) { const e = Math.hypot(x - c.x, y - c.y); if (e < d) { d = e; b = c.n; } }
  if (d < 8) return b; const t = ciudades.find(({ r: q }) => q && x > q[0] && x < q[0] + q[2] && y > q[1] && y < q[1] + q[3]); return t ? t.n : b;
}
const viajeros = n => P.map((_, i) => i).filter(i => P[i].w && P[i].w[0] === n).sort((a, b) => P[a].y - P[b].y);
function pintaCiudad(n) {
  const l = viajeros(n), nota = p => [p.l && `Desde ${p.l}`, p.w[3] !== n && p.w[3][0].toUpperCase() + p.w[3].slice(1)].filter(Boolean).join('. ');
  panel('ciudad', `<h2>Quién fue a ${esc(n)}</h2>` + l.map(i => { const p = P[i]; return `<button class="fila" data-f="${esc(p.id)}"><i style="background:var(--c${p.c ?? 4})"></i><span class="t">${esc(p.n)}<small>${esc(nota(p))}</small></span><span class="n">${esc(anios(p))}</span></button>`; }).join(''));
  ciudad = n; pide();
}
const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function consejo(i, x, y) {
  const t = $('tip'); if (i < 0) { t.hidden = true; return; } const p = P[i]; t.innerHTML = `<b>${esc(p.n)}</b>${vista === 'familia' && lazo(i) ? esc(lazo(i)) + '<br>' : ''}${esc([fechas(p), p.l].filter(Boolean).join(', '))}`; ponConsejo(x, y);
}
function ponConsejo(x, y) {
  const t = $('tip'); t.hidden = false;
  t.style.left = Math.max(6, Math.min(W - t.offsetWidth - 6, x + 14)) + 'px'; t.style.top = (y + 20 + t.offsetHeight > H ? y - t.offsetHeight - 12 : y + 18) + 'px';
}
function eventos() {
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); dedos.set(e.pointerId, pos(e)); ini = { p: pos(e), m: 0, c: { ...camara() } }; vuelo = null; });
  cv.addEventListener('pointermove', e => {
    const p = pos(e);
    if (!dedos.has(e.pointerId)) { const n = queCiudad(...p, 9); if (n) { if (sobre >= 0) { sobre = -1; pide(); } cv.classList.add('sobre'); const t = $('tip'), q = viajeros(n).length; t.innerHTML = `<b>${esc(n)}</b>${q === 1 ? '1 persona' : `${q} personas`}`; ponConsejo(...p); return; } if (sobre < 0) cv.classList.remove('sobre'); const i = cerca(p[0], p[1], 9); if (i !== sobre) { sobre = i; cv.classList.toggle('sobre', i >= 0); pide(); } consejo(i, ...p); return; }
    if (vista === 'documentos') return; const a = dedos.get(e.pointerId), c = camara();
    if (dedos.size === 2) { const o = [...dedos].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(p[0] - o[0], p[1] - o[1]); acerca(d1 / Math.max(d0, 1), (p[0] + o[0]) / 2, (p[1] + o[1]) / 2); ini.m = 99; }
    else { ini.m = Math.max(ini.m, Math.hypot(p[0] - ini.p[0], p[1] - ini.p[1])); if (ini.m > 5) { c.x += p[0] - a[0]; c.y += p[1] - a[1]; cv.classList.add('mueve'); consejo(-1); pide(); } }
    dedos.set(e.pointerId, p);
  });
  // al tocar el lienzo se abre el panel justo debajo del dedo: el clic que manda después el móvil no debe pulsar lo que haya ahí
  let toque = -1e9; document.addEventListener('click', e => { if (performance.now() - toque < 400 && e.target !== cv) { e.stopPropagation(); e.preventDefault(); } toque = -1e9; }, true);
  const suelta = e => { if (e.type === 'pointerup' && e.pointerType === 'touch') toque = performance.now(); const p = pos(e), un = dedos.size === 1; dedos.delete(e.pointerId); cv.classList.remove('mueve'); if (e.type === 'pointerup' && un && ini && ini.m <= 5) { const n = queCiudad(...p, e.pointerType === 'touch' ? 20 : 9); if (n) { consejo(-1); pintaCiudad(n); return; } const i = cerca(p[0], p[1], e.pointerType === 'touch' ? 20 : 9); consejo(-1); if (i >= 0) vista === 'arbol' ? sube(i) : ficha(i); else if (abierto === 'ficha' || abierto === 'ciudad' || abierto === 'historia') panel(''); } };
  cv.addEventListener('pointerup', suelta); cv.addEventListener('pointercancel', suelta); cv.addEventListener('pointerleave', () => { if (sobre >= 0) { sobre = -1; pide(); } consejo(-1); });
  cv.addEventListener('wheel', e => { if (vista === 'documentos') { $('docs').scrollTop += e.deltaY; return; } e.preventDefault(); consejo(-1); acerca(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? .01 : .0022)), ...pos(e)); }, { passive: false });
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.h !== undefined) leeHistoria(+d.h); else if (d.indice) indice(); else if (d.tema !== undefined) { tema = d.tema; indice(); } else if (d.ruta) { const p = P[ix[d.ruta]]; ve('lugares'); setTimeout(() => { encuadra([SIT[p.l] ? SIT[p.l].ll : [-7.43, 42.94], [p.w[1], p.w[2]]]); pintaCiudad(p.w[0]); }, quieto.matches ? 0 : 900); } else if (d.p) sube(ix[d.p]); else if (d.f) { if ($('visor').open) $('visor').close(); ficha(ix[d.f], !!d.c); } else if (d.a) { const i = ix[d.a]; panel(''); sube(i); } else if (d.im) { if (!d.paso) { const z = b.closest('.gal,.ims,#pc'); visto = z ? [...new Set([...z.querySelectorAll('[data-im]')].map(q => q.dataset.im))] : []; } visor(d.im); } else if (d.ci) pintaCiudad(d.ci);
    else if (d.g) { const i = ix[d.g]; if (grupo && !grupo.has(i)) filtra(null); ve('lugares'); if (movil) { const s = i; panel(''); sel = s; } const g = SIT[P[i].l].ll; setTimeout(() => encuadra([[g[0] - .09, g[1] - .05], [g[0] + .09, g[1] + .05]]), quieto.matches ? 0 : 900); }
    else if (d.gr !== undefined) { const [a, c] = d.gr.split(','); if (c) { const q = GR[a][1][c]; filtra(q[2], q[0]); } else filtra(null); if (movil) panel(''); }
    else if (d.z !== undefined) +d.z ? acerca(+d.z, W / 2, H / 2, true) : vuela({ k: 1, x: 0, y: 0 });
    else if (d.zn) { const z = { ini: 0, gal: [[-7.62, 42.77], [-7.05, 43.06]], por: [[-9.0, 39.7], [-8.4, 40.58]], ame: [[-84, 45], [8, -36]] }[d.zn]; z ? encuadra(z) : vuela({ k: 1, x: 0, y: 0 }, 1300); }
  });
  $('filtro').addEventListener('click', e => { if (e.target.closest('button')) filtra(null); });
  $('cerrar').onclick = () => panel(''); $('bHist').onclick = () => abierto === 'indice' ? panel('') : indice(); $('hitos').addEventListener('pointerover', e => { const k = e.target.dataset.h; if (k === undefined || e.pointerType === 'touch') return; const r = e.target.getBoundingClientRect(), m = escena.getBoundingClientRect(); $('tip').innerHTML = `<b>${HIS[k].a}</b>${esc(HIS[k].t)}`; ponConsejo(r.left - m.left, r.top - m.top); }); $('hitos').addEventListener('pointerout', () => consejo(-1)); $('bGrupos').onclick = () => abierto === 'grupos' ? panel('') : pintaGrupos(); $('bBuscar').onclick = () => abierto === 'buscar' ? panel('') : pintaBuscar();
  $('titulo').onclick = () => { panel(''); filtra(null); foco = 0; if (vista === 'familia') vuela({ k: 1, x: 0, y: 0 }); else ve('familia'); };
  $('vCerrar').onclick = () => $('visor').close(); $('visor').addEventListener('click', e => { if (e.target === $('visor')) $('visor').close(); }); $('vImg').onclick = e => e.target.classList.toggle('g');
  $('bPlay').onclick = play; $('anio').oninput = e => { paraAnios(); ponAnio(+e.target.value); };
  addEventListener('hashchange', () => ve(location.hash.slice(1) || 'familia', true));
  addEventListener('keydown', e => { if (e.key === 'Escape' && abierto && !$('visor').open) panel(''); if (/^Arrow(Left|Right)$/.test(e.key) && !/INPUT/.test(e.target.tagName)) { const z = $('visor').open ? $('vTxt') : abierto === 'historia' ? $('pc') : null, q = z && z.querySelectorAll('.pasa button'); if (q && q.length) { e.preventDefault(); q[e.key === 'ArrowLeft' ? 0 : q.length - 1].click(); } } });
  const ro = new ResizeObserver(() => { const r = escena.getBoundingClientRect(); if (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1) return; mide_(); if (vista) { rehaz(false); if (vista === 'documentos') pintaDocs(); } }); ro.observe(escena);
  const mo = new MutationObserver(colores); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', colores);
}

/* ---------- arranque ---------- */
async function trae(f, a, b) { const r = await fetch(f); if (!r.ok) throw Error(f); const j = await r.json(); $('prog').value += b; return j; }
(async () => {
  let per, fu, lu, ma, dc, hs;
  try { [per, fu, lu, ma, dc, hs] = await Promise.all([trae('personas.json', 0, 45), trae('fuentes.json', 0, 10), trae('lugares.json', 0, 5), trae('mapa.json', 0, 30), trae('documentos.json', 0, 5), trae('historias.json', 0, 5)]); }
  catch (e) { $('cargando').innerHTML = '<p>No se han podido cargar los datos. Vuelve a abrir la página.</p>'; return; }
  P = per; F = fu; IMAGENES = dc; HIS = hs; N = P.length; P.forEach((p, i) => ix[p.id] = i);
  P.forEach(p => { p.T = p.t === undefined ? -1 : ix[p.t]; p.bus = plano(`${p.n} ${p.l || ''} ${p.b || ''} ${p.d || ''}`); });
  for (const [l, x, y, a] of lu) { const m = merc(x, y); SIT[l] = { x: m[0], y: m[1], ll: [x, y], a }; }
  gente = F.map(() => []); P.forEach((p, i) => (p.f || []).forEach(k => gente[k].push(i)));
  MAPA = { p: new Path2D(), m: new Path2D() };
  for (const z of ma) for (const r of z.r) { const q = MAPA[z.k]; for (let i = 0; i < r.length; i += 2) { const m = merc(r[i], Math.max(-80, Math.min(83, r[i + 1]))); i ? q.lineTo(m[0], m[1]) : q.moveTo(m[0], m[1]); } q.closePath(); }
  hojas(); preparaFlores(); preparaGrupos(); historial(); act = Array.from({ length: 6 }, arr); mide_(); colores();
  $('leyenda').innerHTML = RAMAS.map((r, k) => `<button aria-pressed="true"><i style="background:var(--c${k})"></i>${r}</button>`).join('');
  $('leyenda').querySelectorAll('button').forEach((b, k) => b.onclick = () => { const s = GR[0][1][k + 1]; grupo === s[2] ? filtra(null) : filtra(s[2], s[0]); });
  $('zonas').innerHTML = [['ini', 'Todo'], ['gal', 'Galicia'], ['por', 'Portugal'], ['ame', 'América']].map(([k, t]) => `<button data-zn="${k}">${t}</button>`).join('');
  $('cargando').remove(); eventos();
  // al abrir, todos salen de Xurxo
  for (let i = 0; i < N; i++) { act[0][i] = act[2][i] = W / 2; act[1][i] = act[3][i] = H / 2; act[4][i] = 1; act[5][i] = 0; }
  ve(location.hash.slice(1) || 'familia', true); rehaz(true);
  if (document.fonts) document.fonts.ready.then(() => { mide.clear(); pide(); });
})();
}
