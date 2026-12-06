'use strict';
// spec_analisis_f4_f5 F4a — pruebas de los cálculos del análisis (sin Mongo):  node app/api/services/analysis.test.js
const assert = require('assert');
const A = require('./analysis.js');
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('  ✓', name); };
const M = 60000, H = 3600000, D = 86400000, T0 = Date.UTC(2026, 10, 1, 3);   // 00:00 hora Argentina
const serie = (vals, pasoMs = M, t0 = T0) => vals.map((v, i) => ({ t: t0 + i * pasoMs, v }));
const cerca = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

t('tope de hueco = max(2 × frecuencia, latido + frecuencia) (Qg4)', () => {
  assert.strictEqual(A.topeMs(60, 300), 360000);
  assert.strictEqual(A.topeMs(300, 60), 600000);
  assert.strictEqual(A.topeMs(), 330000);   // defaults: 30 s y latido 300 s
});

t('tramos: el valor se sostiene hasta la siguiente lectura; un hueco mayor al tope queda sin dato', () => {
  const s = [{ t: 0, v: 1 }, { t: 60000, v: 2 }, { t: 60000 + 2 * H, v: 3 }];
  const tr = A.tramos(s, { freqS: 60, latidoS: 300, hasta: 60000 + 2 * H + 30000 });
  assert.deepStrictEqual(tr.map((x) => [x.t0, x.t1, x.v]), [[0, 60000, 1], [60000, 60000 + 360000, 2], [60000 + 2 * H, 60000 + 2 * H + 30000, 3]]);
});

t('tramos: descarta valores no numéricos', () => {
  assert.strictEqual(A.tramos([{ t: 0, v: 'x' }, { t: 1000, v: null }, { t: 2000, v: 5 }], { hasta: 3000 }).length, 1);
});

t('cobertura: % del período con dato', () => {
  const tr = [{ t0: 0, t1: 25 * M, v: 1 }, { t0: 50 * M, t1: 75 * M, v: 1 }];
  assert.strictEqual(A.cobertura(tr, 0, 100 * M), 50);
  assert.strictEqual(A.cobertura([], 0, 100 * M), 0);
});

t('en marcha: une tramos con rpm > umbral (Qf3)', () => {
  const run = A.tramos(serie([0, 1500, 1500, 0, 750, 0]), { freqS: 60, hasta: T0 + 6 * M });
  assert.deepStrictEqual(A.enMarcha(run, 300).map((i) => [(i.t0 - T0) / M, (i.t1 - T0) / M]), [[1, 3], [4, 5]]);
});

t('percentil con interpolación lineal', () => {
  const o = [10, 20, 30, 40, 50];
  assert.strictEqual(A.percentil(o, 0), 10); assert.strictEqual(A.percentil(o, 0.5), 30); cerca(A.percentil(o, 0.95), 48);
  assert.strictEqual(A.percentil([], 0.5), null);
});

t('banda: solo lecturas en marcha estable (Qi2); menos de 30 → sin banda', () => {
  const vals = Array.from({ length: 100 }, (_, i) => i);
  const s = serie(vals), ints = [{ t0: T0 + 50 * M, t1: T0 + 100 * M }];
  // freq 60 → margen 60 s: se descartan la lectura de 50 min (arranque) y la de 99 min (parada) → quedan 51..98
  const b = A.banda(s, ints, { freqS: 60 });
  assert.strictEqual(b.n, 48); assert.strictEqual(b.descartadas, 2); cerca(b.p5, 53.35); cerca(b.p95, 95.65);
  assert.strictEqual(A.banda(s, [{ t0: T0, t1: T0 + 10 * M }], { freqS: 60 }).p5, null);
  const sin = A.banda(s, null);   // sin variable de marcha en la ficha: todas, sin descartar
  assert.strictEqual(sin.n, 100); assert.strictEqual(sin.descartadas, 0);
});

t('banda (Qi2): un transitorio de arranque en 0 no baja el p5', () => {
  // 40 lecturas en marcha: la primera (arranque) y la última (parada) en 0, el resto en 250
  const v = [0, ...Array(38).fill(250), 0];
  const b = A.banda(serie(v), [{ t0: T0, t1: T0 + 40 * M }], { freqS: 60 });
  assert.strictEqual(b.p5, 250); assert.strictEqual(b.descartadas, 2);
});

t('superaciones: veces, minutos, última y extremo (límite «siempre»)', () => {
  const tr = A.tramos(serie([250, 190, 180, 250, 150, 250]), { freqS: 60, hasta: T0 + 6 * M });
  const r = A.superaciones(tr, { op: 'lt', value: 200 }, null);
  assert.deepStrictEqual(r, { veces: 2, minutos: 3, ultima: T0 + 4 * M, extremo: 150, descartadas: 0 });
});

t('superaciones: when running solo cuenta la parte en marcha estable (Qf4 + Qh1)', () => {
  // aceite cada 60 s; en marcha de 2 a 8 min. Margen = max(60, 15) = 60 s → se descartan la lectura de 2 min
  // (arranque, aceite 0) y la de 7 min (parada, aceite 0). Quedan 3..7: aceite 150 entre 4 y 6.
  const tr = A.tramos(serie([0, 0, 0, 250, 150, 150, 250, 0, 0]), { freqS: 60, hasta: T0 + 9 * M });
  const ints = [{ t0: T0 + 2 * M, t1: T0 + 8 * M }];
  const r = A.superaciones(tr, { op: 'lt', value: 200, when: 'running' }, ints, { freqS: 60 });
  assert.deepStrictEqual(r, { veces: 1, minutos: 2, ultima: T0 + 4 * M, extremo: 150, descartadas: 2 });
  assert.strictEqual(A.superaciones(tr, { op: 'lt', value: 200 }, ints).minutos, 7);   // sin when: también parado (0–3, 4–6, 7–9 min)
  assert.strictEqual(A.superaciones(tr, { op: 'lt', value: 200, when: 'running' }, null), null);   // sin variable de marcha
});

t('estable (Qh1): la ventana es en tiempo, no en lecturas; default max(frecuencia, 15 s)', () => {
  // lecturas cada 10 s; marcha de 0 a 100 s; margen default con freq 10 → 15 s: se descartan 0 y 10 s (arranque) y 90 s (parada)
  const tr = A.tramos(serie([1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 10000), { freqS: 10, hasta: T0 + 100000 });
  const e = A.estable([{ t0: T0, t1: T0 + 100000 }], tr, { freqS: 10 });
  assert.deepStrictEqual(e, { intervalos: [{ t0: T0 + 15000, t1: T0 + 90000 }], descartadas: 3 });
  const e2 = A.estable([{ t0: T0, t1: T0 + 100000 }], tr, { freqS: 10, margenS: 45 });
  assert.deepStrictEqual(e2, { intervalos: [{ t0: T0 + 45000, t1: T0 + 90000 }], descartadas: 6 });
  assert.deepStrictEqual(A.estable([{ t0: T0, t1: T0 + 20000 }], tr, { freqS: 10 }).intervalos, []);   // marcha más corta que el margen
});

t('superaciones: un hueco sin dato parte la superación en dos', () => {
  const s = [{ t: T0, v: 90 }, { t: T0 + M, v: 90 }, { t: T0 + 3 * H, v: 90 }];
  const r = A.superaciones(A.tramos(s, { freqS: 60, hasta: T0 + 3 * H + M }), { op: 'lt', value: 100 }, null);
  assert.strictEqual(r.veces, 2);
});

t('superaciones: op o valor inválido → null', () => {
  assert.strictEqual(A.superaciones([], { op: 'eq', value: 1 }, null), null);
  assert.strictEqual(A.superaciones([], { op: 'lt', value: 'x' }, null), null);
});

t('arranques: pasos de ≤ umbral a > umbral; con hueco en el medio no cuenta', () => {
  const s = [...serie([0, 750, 1500, 0, 0, 1500]), { t: T0 + 3 * H, v: 0 }, { t: T0 + 5 * H, v: 1500 }];
  assert.strictEqual(A.arranques(s, 300, { freqS: 30, latidoS: 300 }), 2);
});

t('deriva: dentro de la banda', () => {
  const r = A.deriva(serie([250, 260, 270]), null, { p5: 240, p95: 325 }, { label: 'La presión de aceite' });
  assert.strictEqual(r.estado, 'dentro'); assert.strictEqual(r.texto, 'La presión de aceite trabaja dentro de su banda habitual.');
});

t('deriva: por debajo, % respecto del borde y días seguidos', () => {
  // 4 días: el primero dentro (250), los 3 últimos por debajo (211)
  const s = [...serie([250, 250], M, T0), ...serie([211, 211], M, T0 + D), ...serie([211, 211], M, T0 + 2 * D), ...serie([211, 211], M, T0 + 3 * D)];
  const r = A.deriva(s, null, { p5: 240, p95: 325 }, { label: 'La presión de aceite' });
  assert.strictEqual(r.estado, 'debajo'); assert.strictEqual(r.pct, 12); assert.strictEqual(r.dias, 3);
  assert.strictEqual(r.texto, 'La presión de aceite trabaja 12 % por debajo de su banda habitual desde hace 3 días.');
});

t('deriva: sin banda o sin lecturas → null', () => {
  assert.strictEqual(A.deriva(serie([1]), null, { p5: null, p95: null }), null);
  assert.strictEqual(A.deriva([], null, { p5: 1, p95: 2 }), null);
});

t('deriva (Qi2): los transitorios de arranque y parada no cuentan', () => {
  // en marcha de 1 a 5 min; lecturas 0 (arranque, 1 min), 260, 260, 0 (parada, 4 min). Sin Qi2 la mediana
  // daría 130 («debajo»); con Qi2 quedan solo los 260 → dentro de la banda.
  const s = serie([0, 0, 260, 260, 0, 0]);
  const r = A.deriva(s, [{ t0: T0 + M, t1: T0 + 5 * M }], { p5: 240, p95: 325 }, { label: 'La presión de aceite', freqS: 60 });
  assert.strictEqual(r.estado, 'dentro'); assert.strictEqual(r.mediana, 260);
});

t('pareto: activaciones, orden por veces y código (empates), nombres y paradas (Qf5)', () => {
  const dic = [{ code: 415, name: 'Presión de aceite baja', type: 'shutdown', causes: ['a'] },
    { code: 141, name: 'Sensor de aceite bajo', type: 'warning' }, { code: 1992, name: 'Sobrevelocidad', type: 'shutdown' }];
  const s = serie([415, 0, 415, 415, 0, 141, 1992, 0, 141, 0, 9999]);
  const p = A.pareto(s, dic);
  assert.deepStrictEqual(p.items.map((x) => [x.code, x.veces]), [[141, 2], [415, 1], [1992, 1], [9999, 1]]);
  assert.strictEqual(p.items.find((x) => x.code === 9999).name, null);   // fuera del diccionario
  assert.strictEqual(p.total, 5); assert.strictEqual(p.paradas, 2);   // la 1.ª lectura (415) no cuenta
});

t('pareto: un cambio directo entre códigos cuenta como activación nueva', () => {
  assert.strictEqual(A.pareto(serie([0, 415, 1992]), []).total, 2);
});

t('horas de motor: suma incrementos; desborde del horómetro; caídas ignoradas', () => {
  assert.deepStrictEqual(A.horasMotor(serie([100, 101, 102.5])), { horas: 2.5, actual: 102.5, caidas: 0 });
  const w = A.horasMotor(serie([6553.0, 6553.5, 0.5, 1.0]));
  cerca(w.horas, 1.5); assert.strictEqual(w.caidas, 0);
  assert.strictEqual(A.horasMotor(serie([100, 50, 51])).caidas, 1);
});

t('MTBF: n = 4 → insuficiente; n = 5 → horas / n (Qa7)', () => {
  assert.deepStrictEqual(A.mtbf(4, 100), { estado: 'insuficiente', n: 4, minN: 5, horas: 100 });
  assert.deepStrictEqual(A.mtbf(5, 100), { estado: 'ok', valor: 20, n: 5, horas: 100 });
  assert.strictEqual(A.mtbf(5, 0).estado, 'insuficiente');
});

t('próxima carga (Qh2): sobre el tiempo con dato, descuenta recargas y bajas a través de huecos', () => {
  // lecturas cada hora (freq 3600 s → tope 7200 s): 80 → 79 → 78, recarga a 95, 94; después un hueco de 2 días y 90.
  const s = [{ t: T0, v: 80 }, { t: T0 + H, v: 79 }, { t: T0 + 2 * H, v: 78 }, { t: T0 + 3 * H, v: 95 }, { t: T0 + 4 * H, v: 94 }, { t: T0 + 2 * D, v: 90 }];
  const r = A.proximaCarga(s, { freqS: 3600, latidoS: 300, desde: T0, hasta: T0 + 2 * D + H });
  // bajas válidas: 1 + 1 + 1 = 3 % (la de 94 → 90 cruza el hueco y no cuenta); con dato: 4 h + 2 h (94 sostenido) + 1 h (90) = 7 h
  cerca(r.consumoDiario, 3 / (7 / 24)); cerca(r.dias, 90 / (3 / (7 / 24)));
  assert.strictEqual(r.bajaCobertura, true); cerca(r.cobertura, 14.3, 0.05);
});

t('próxima carga (Qh2): cobertura ≥ 50 % sin marca; sin consumo; una sola lectura', () => {
  const s = serie([60, 59, 58, 57], H);
  const r = A.proximaCarga(s, { freqS: 3600, desde: T0, hasta: T0 + 4 * H });
  assert.strictEqual(r.bajaCobertura, false); assert.strictEqual(r.cobertura, 100); cerca(r.consumoDiario, 3 / (4 / 24));
  assert.strictEqual(A.proximaCarga(serie([50, 50], H), { freqS: 3600 }).dias, null);
  assert.strictEqual(A.proximaCarga(serie([50])), null);
});

t('pareto (V3): una activación dentro de un ensayo cuenta en `ensayo`, no en `veces`', () => {
  const dic = [{ code: 415, name: 'Aceite', type: 'shutdown' }, { code: 141, name: 'Sensor', type: 'warning' }];
  const s = serie([0, 415, 0, 415, 0, 141]);                 // activaciones a los 1, 3 y 5 min
  const p = A.pareto(s, dic, [{ t0: T0 + 2 * M, t1: T0 + 4 * M }]);   // ensayo de 2 a 4 min: la 415 de los 3 min
  const x = p.items.find((i) => i.code === 415);
  assert.strictEqual(x.veces, 1); assert.strictEqual(x.ensayo, 1);
  assert.strictEqual(p.total, 2); assert.strictEqual(p.totalEnsayo, 1);
});

t('pareto (V3): una parada en ensayo no suma a `paradas` y el MTBF pasa a insuficiente', () => {
  const dic = [{ code: 415, name: 'Aceite', type: 'shutdown' }];
  const s = serie([0, 415, 0, 415, 0, 415, 0, 415, 0, 415]);   // 5 paradas
  assert.strictEqual(A.mtbf(A.pareto(s, dic).paradas, 100).estado, 'ok');
  const p = A.pareto(s, dic, [{ t0: T0, t1: T0 + 4 * M }]);   // las de los 1 y 3 min, en ensayo
  assert.strictEqual(p.paradas, 3); assert.strictEqual(p.paradasEnsayo, 2);
  assert.strictEqual(A.mtbf(p.paradas, 100).estado, 'insuficiente');
});

t('pareto (V3): sin ensayos el resultado es el de siempre', () => {
  const dic = [{ code: 415, name: 'Aceite', type: 'shutdown' }];
  const s = serie([0, 415, 0, 415]);
  const a = A.pareto(s, dic), b = A.pareto(s, dic, []);
  assert.deepStrictEqual(a, b); assert.strictEqual(a.items[0].ensayo, 0); assert.strictEqual(a.totalEnsayo, 0);
});

t('filtro de corridas (V3, ajuste 1): $and de dos $or, sin dos $or en el mismo objeto', () => {
  const AD = require('./analysisData.js');
  const f = AD.filtroCorridas('dIdA', 'CR00061', 1000, 2000);
  assert.deepStrictEqual(Object.keys(f), ['$and']);
  assert.deepStrictEqual(f.$and[0], { $or: [{ dId: 'dIdA' }, { siteId: 'CR00061' }] });
  assert.deepStrictEqual(f.$and[1], { $or: [{ end: null }, { end: { $gt: new Date(1000) } }] });
  assert.deepStrictEqual(f.$and[2], { start: { $lt: new Date(2000) } });
  assert.deepStrictEqual(AD.filtroCorridas('dIdA', null, 1000, 2000).$and[0], { $or: [{ dId: 'dIdA' }] });   // sin sitio: solo el equipo
});

t('lectura (V1b): [desde, hasta), con tope superior', () => {
  const AD = require('./analysisData.js');
  assert.deepStrictEqual(AD.consultaLectura('d', 'v', 1000, 2000), { dId: 'd', variable: 'v', time: { $gte: 1000, $lt: 2000 } });
});

console.log(`\n${ok} pruebas OK`);
