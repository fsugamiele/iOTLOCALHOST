// spec_analisis_f4_f5 F4a (DEC-REF-152 · Qa5/Qa6/Qa7 · Qf2–Qf6 · Qg4) — cálculos del análisis de equipo.
// Funciones PURAS: sin Mongo ni reloj. Entran series ya leídas ({ t: ms, v: number } en orden de tiempo) y
// la configuración de la ficha/perfil/template; salen números. Las lee analysisData.js (F4b) y las prueba
// analysis.test.js. CommonJS (patrón deviceLimits.js): las puede requerir el worker qa sin babel.
'use strict';

const DIA = 86400000;

// Qg4 — tope de hueco: un valor se sostiene hasta la lectura siguiente, como mucho
// max(2 × frecuencia de envío, latido + frecuencia de envío). Un hueco mayor es «sin dato».
function topeMs(freqS, latidoS) {
  const f = Number(freqS) > 0 ? Number(freqS) : 30, l = Number(latidoS) > 0 ? Number(latidoS) : 300;
  return Math.max(2 * f, l + f) * 1000;
}

// Lecturas → tramos [{ t0, t1, v }]: cada valor vale desde su lectura hasta la siguiente (o hasta el tope,
// o hasta `hasta`). Descarta valores no numéricos.
function tramos(serie, { freqS, latidoS, hasta } = {}) {
  const tope = topeMs(freqS, latidoS), out = [];
  const s = (serie || []).filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));
  for (let i = 0; i < s.length; i++) {
    const fin = i + 1 < s.length ? s[i + 1].t : (Number.isFinite(hasta) ? hasta : s[i].t);
    const t1 = Math.min(fin, s[i].t + tope);
    if (t1 > s[i].t) out.push({ t0: s[i].t, t1, v: s[i].v });
  }
  return out;
}

// Une tramos contiguos/solapados en intervalos [{ t0, t1 }].
function unir(ints) {
  const a = [...ints].sort((x, y) => x.t0 - y.t0), out = [];
  for (const x of a) {
    const u = out[out.length - 1];
    if (u && x.t0 <= u.t1) u.t1 = Math.max(u.t1, x.t1); else out.push({ t0: x.t0, t1: x.t1 });
  }
  return out;
}

// Qf3 — intervalos en marcha: tramos de la variable de marcha de la ficha con valor > umbral.
function enMarcha(tramosRun, umbral) {
  return unir((tramosRun || []).filter((x) => x.v > Number(umbral)));
}

const dentro = (t, ints) => ints.some((i) => t >= i.t0 && t < i.t1);
// Parte de [t0, t1) que cae dentro de los intervalos.
function recortar(t0, t1, ints) {
  const out = [];
  for (const i of ints) { const a = Math.max(t0, i.t0), b = Math.min(t1, i.t1); if (b > a) out.push({ t0: a, t1: b }); }
  return out;
}

// % del período [desde, hasta) con dato (unión de tramos).
function cobertura(tr, desde, hasta) {
  if (!(hasta > desde)) return 0;
  const con = recortar(desde, hasta, unir(tr || [])).reduce((a, i) => a + (i.t1 - i.t0), 0);
  return Math.round((1000 * con) / (hasta - desde)) / 10;
}

// Percentil con interpolación lineal sobre un arreglo YA ordenado.
function percentil(ord, p) {
  if (!ord.length) return null;
  const i = (ord.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
  return ord[lo] + (ord[hi] - ord[lo]) * (i - lo);
}

// Qa5/Qf2 — banda habitual p5–p95 de las lecturas EN MARCHA ESTABLE (Qi2: sin la ventana de arranque ni la
// lectura de la parada, igual que las superaciones). intervalos = null: sin variable de marcha en la ficha →
// todas, y el llamador lo avisa. Menos de `minN` lecturas → sin banda.
function banda(serie, intervalos, { minN = 30, freqS, margenS } = {}) {
  const num = (serie || []).filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));
  const est = intervalos ? estable(intervalos, num.map((x) => ({ t0: x.t })), { freqS, margenS }) : null;
  const vals = num.filter((x) => !est || dentro(x.t, est.intervalos)).map((x) => x.v).sort((a, b) => a - b);
  const descartadas = est ? est.descartadas : 0;
  if (vals.length < minN) return { n: vals.length, p5: null, p95: null, descartadas };
  return { n: vals.length, p5: percentil(vals, 0.05), p95: percentil(vals, 0.95), descartadas };
}

const CMP = { lt: (v, x) => v < x, lte: (v, x) => v <= x, gt: (v, x) => v > x, gte: (v, x) => v >= x };

// Qh1 — transitorios de arranque y parada: dentro de cada intervalo en marcha se descarta una ventana de
// `margenS` segundos desde el arranque (en tiempo, no en lecturas; default max(frecuencia de envío, 15 s)) y la
// lectura de la parada (la última del intervalo). Devuelve los intervalos estables y cuántas lecturas se descartaron.
function estable(intervalos, tr, { freqS, margenS } = {}) {
  const margen = (Number(margenS) >= 0 && margenS !== undefined && margenS !== null ? Number(margenS) : Math.max(Number(freqS) > 0 ? Number(freqS) : 30, 15)) * 1000;
  const out = []; let descartadas = 0;
  for (const i of intervalos || []) {
    const lect = (tr || []).filter((x) => x.t0 >= i.t0 && x.t0 < i.t1);
    if (!lect.length) { out.push({ t0: i.t0 + margen, t1: i.t1 }); continue; }
    const parada = lect[lect.length - 1].t0;
    descartadas += lect.filter((x) => x.t0 < i.t0 + margen || x.t0 === parada).length;
    if (parada > i.t0 + margen) out.push({ t0: i.t0 + margen, t1: parada });
  }
  return { intervalos: out.filter((x) => x.t1 > x.t0), descartadas };
}

// Superaciones de UN límite ({ op, value, when }). Qf4: when 'running' → solo cuenta la parte en marcha
// ESTABLE (Qh1: sin la ventana de arranque ni la lectura de la parada); sin intervalos de marcha, un límite
// 'running' no se evalúa → null. Una superación nueva empieza cuando la violación no viene pegada a la
// anterior (hueco sin dato, valor dentro del límite o grupo parado).
function superaciones(tr, limite, intervalos, { freqS, margenS } = {}) {
  const cmp = CMP[limite && limite.op];
  if (!cmp || !Number.isFinite(Number(limite.value))) return null;
  const enMarchaSolo = limite.when === 'running';
  if (enMarchaSolo && !intervalos) return null;
  const est = enMarchaSolo ? estable(intervalos, tr, { freqS, margenS }) : { intervalos: null, descartadas: 0 };
  const x = Number(limite.value);
  let veces = 0, ms = 0, ultima = null, extremo = null, finPrev = null;
  for (const s of tr || []) {
    if (!cmp(s.v, x)) { finPrev = null; continue; }
    const partes = enMarchaSolo ? recortar(s.t0, s.t1, est.intervalos) : [{ t0: s.t0, t1: s.t1 }];
    for (const p of partes) {
      if (finPrev === null || p.t0 !== finPrev) { veces++; ultima = p.t0; }   // última = inicio de la última superación
      ms += p.t1 - p.t0; finPrev = p.t1;
      extremo = extremo === null ? s.v : (limite.op.startsWith('l') ? Math.min(extremo, s.v) : Math.max(extremo, s.v));
    }
    if (!partes.length) finPrev = null;
  }
  return { veces, minutos: Math.round(ms / 60000), ultima, extremo, descartadas: est.descartadas };
}

// Arranques: lecturas consecutivas que pasan de ≤ umbral a > umbral (con hueco en el medio no se sabe si
// hubo arranque: no cuenta).
function arranques(serieRun, umbral, { freqS, latidoS } = {}) {
  const tope = topeMs(freqS, latidoS), u = Number(umbral);
  let n = 0;
  for (let i = 1; i < (serieRun || []).length; i++) {
    const a = serieRun[i - 1], b = serieRun[i];
    if (b.t - a.t <= tope && a.v <= u && b.v > u) n++;
  }
  return n;
}

// Mediana de un arreglo (sin ordenar).
const mediana = (a) => { const o = [...a].sort((x, y) => x - y); return o.length ? percentil(o, 0.5) : null; };

// Deriva: mediana en marcha de los últimos 7 días contra la banda habitual. Fuera de la banda → % respecto del
// borde que cruza y «desde hace N días» (días seguidos, contando hacia atrás desde el último, con mediana
// diaria fuera del mismo lado). Día calendario en la hora local (tzMin, Argentina = -180). Solo marcha estable (Qi2).
function deriva(serie7d, intervalos, b, { label = 'La variable', tzMin = -180, freqS, margenS } = {}) {
  if (!b || b.p5 === null) return null;
  const num = (serie7d || []).filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));
  // Qi2 — misma marcha estable que la banda.
  const est = intervalos ? estable(intervalos, num.map((x) => ({ t0: x.t })), { freqS, margenS }).intervalos : null;
  const vals = num.filter((x) => !est || dentro(x.t, est));
  if (!vals.length) return null;
  const med = mediana(vals.map((x) => x.v));
  const lado = med < b.p5 ? 'debajo' : med > b.p95 ? 'encima' : null;
  if (!lado) return { estado: 'dentro', mediana: med, texto: `${label} trabaja dentro de su banda habitual.` };
  const borde = lado === 'debajo' ? b.p5 : b.p95;
  const pct = borde ? Math.round((100 * Math.abs(med - borde)) / Math.abs(borde)) : null;
  const porDia = new Map();
  for (const x of vals) { const d = Math.floor((x.t + tzMin * 60000) / DIA); if (!porDia.has(d)) porDia.set(d, []); porDia.get(d).push(x.v); }
  const dias = [...porDia.keys()].sort((a, c) => c - a);
  let n = 0;
  for (const d of dias) {
    const m = mediana(porDia.get(d));
    if (lado === 'debajo' ? m < b.p5 : m > b.p95) n++; else break;
  }
  return { estado: lado, mediana: med, pct, dias: n,
    texto: `${label} trabaja ${pct} % por ${lado} de su banda habitual desde hace ${n} ${n === 1 ? 'día' : 'días'}.` };
}

// Fallas frecuentes: activación = la lectura pasa a un código ≠ 0 distinto del anterior. La primera lectura del
// período no cuenta (la falla pudo empezar antes). Diccionario = faultCodes del perfil.
// spec_simulador_v1_1 V3 (Qv3) — `ensayos` = [{ t0, t1 }]: una activación adentro queda «en ensayo» (`ensayo`) y no
// cuenta como falla definida para el MTBF.
function pareto(serieFault, faultCodes, ensayos = []) {
  const enEnsayo = (t) => (ensayos || []).some((e) => t >= e.t0 && t < e.t1);
  const dic = new Map((faultCodes || []).map((f) => [Number(f.code), f]));
  const cuenta = new Map();
  const s = (serieFault || []).filter((x) => Number.isFinite(Number(x.v)));
  for (let i = 1; i < s.length; i++) {
    const c = Number(s[i].v);
    if (c && c !== Number(s[i - 1].v)) {
      const e = cuenta.get(c) || { veces: 0, ensayo: 0, ultima: null };
      if (enEnsayo(s[i].t)) e.ensayo++; else { e.veces++; e.ultima = s[i].t; }
      cuenta.set(c, e);
    }
  }
  const items = [...cuenta.entries()].map(([code, e]) => {
    const f = dic.get(code);
    return { code, veces: e.veces, ensayo: e.ensayo, ultima: e.ultima, name: f ? f.name : null, type: f ? f.type : null, causes: f ? (f.causes || []) : [] };
  }).sort((a, b) => b.veces - a.veces || b.ensayo - a.ensayo || a.code - b.code);
  // Qf5 — falla definida = código de tipo parada, FUERA de ensayo (V3, Qv3).
  const paradas = items.filter((x) => x.type === 'shutdown').reduce((a, x) => a + x.veces, 0);
  const paradasEnsayo = items.filter((x) => x.type === 'shutdown').reduce((a, x) => a + x.ensayo, 0);
  return { items, total: items.reduce((a, x) => a + x.veces, 0), totalEnsayo: items.reduce((a, x) => a + x.ensayo, 0), paradas, paradasEnsayo };
}

// Horas de motor del período: suma de incrementos del horómetro. Si cae desde cerca del tope a cerca de 0 es
// desborde (PCC: 6553,5 h) y se suma el tramo; otra caída se ignora y se informa.
function horasMotor(serieRh, { tope = 6553.5 } = {}) {
  const s = (serieRh || []).filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));
  let horas = 0, caidas = 0;
  for (let i = 1; i < s.length; i++) {
    const d = s[i].v - s[i - 1].v;
    if (d >= 0) horas += d;
    else if (s[i - 1].v > 0.9 * tope && s[i].v < 0.1 * tope) horas += (tope - s[i - 1].v) + s[i].v;
    else caidas++;
  }
  return { horas, actual: s.length ? s[s.length - 1].v : null, caidas };
}

// Qa7 — MTBF sobre horas de motor, solo con ≥ minN fallas definidas.
function mtbf(paradas, horas, { minN = 5 } = {}) {
  if (paradas >= minN && horas > 0) return { estado: 'ok', valor: horas / paradas, n: paradas, horas };
  return { estado: 'insuficiente', n: paradas, minN, horas };
}

// Próxima carga (Qh2): consumo diario medio del nivel (%) sobre el TIEMPO CON DATO (suma de tramos). Solo
// cuentan las bajas entre lecturas consecutivas sin hueco (dentro del tope) y mayores que `minPaso`; las subidas
// (recargas) no. Días = nivel actual / consumo diario. Cobertura < `coberturaMin` % del período → bajaCobertura.
function proximaCarga(serieFuel, { freqS, latidoS, desde, hasta, minPaso = 0, coberturaMin = 50 } = {}) {
  const s = (serieFuel || []).filter((x) => typeof x.v === 'number' && Number.isFinite(x.v));
  if (s.length < 2) return null;
  const tope = topeMs(freqS, latidoS), tr = tramos(s, { freqS, latidoS, hasta });
  let baja = 0;
  for (let i = 1; i < s.length; i++) { const d = s[i - 1].v - s[i].v; if (s[i].t - s[i - 1].t <= tope && d > minPaso) baja += d; }
  const conDatoMs = tr.reduce((a, x) => a + (x.t1 - x.t0), 0), nivel = s[s.length - 1].v;
  const d0 = Number.isFinite(desde) ? desde : s[0].t, d1 = Number.isFinite(hasta) ? hasta : s[s.length - 1].t;
  const cob = cobertura(tr, d0, d1), bajaCobertura = cob < coberturaMin;
  if (!(conDatoMs > 0) || !(baja > 0)) return { nivel, consumoDiario: 0, dias: null, cobertura: cob, bajaCobertura };
  const consumoDiario = baja / (conDatoMs / DIA);
  return { nivel, consumoDiario, dias: nivel / consumoDiario, cobertura: cob, bajaCobertura };
}

module.exports = { topeMs, tramos, unir, enMarcha, recortar, cobertura, percentil, banda, superaciones,
  arranques, mediana, deriva, pareto, horasMotor, mtbf, proximaCarga, estable };
