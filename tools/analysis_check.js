// spec_analisis_f4_f5 F4b — criterio de cierre de F4 (propuesta §5): los números del análisis contra consultas
// DIRECTAS a Mongo, con un cálculo independiente (aggregate + bucles propios; no usa analysis.js).
// spec_simulador_v1_1 V1b: las consultas usan [desde, ahora), igual que el análisis.
// Solo lectura. Corre dentro del contenedor node (usa su .env y su mongoose):
//   docker exec -i -w /home/node/app node node - < tools/analysis_check.js            (CR00061-CUMMINS)
//   CHECK_DID=<dId> docker exec -i -e CHECK_DID -w /home/node/app node node - < tools/analysis_check.js
//   CHECK_WHEN=oil_pressure,coolant_temp,rpm …  → marca when 'running' en esos límites SOLO EN MEMORIA (antes de F4q3)
'use strict';
require('dotenv').config();
const mongoose = require('mongoose');
const AD = require('/home/node/app/api/services/analysisData.js');
const DID = process.env.CHECK_DID || 'Z5tKK1rN', TOL = 0.005;   // 0,5 %
let fallas = 0;
const comparar = (que, api, mongo) => {
  const ok = api === mongo || (typeof api === 'number' && typeof mongo === 'number' && Math.abs(api - mongo) <= TOL * Math.max(Math.abs(mongo), 1e-9));
  if (!ok) fallas++;
  console.log(`  ${ok ? '✓' : '✗'} ${que.padEnd(44)} análisis ${fmt(api)} · Mongo ${fmt(mongo)}`);
};
const fmt = (x) => (typeof x === 'number' ? (Number.isInteger(x) ? String(x) : x.toFixed(3)) : JSON.stringify(x));

(async () => {
  const uri = `mongodb://${process.env.MONGO_USERNAME}:${encodeURIComponent(process.env.MONGO_PASSWORD)}@${process.env.MONGO_HOST}:${process.env.MONGO_PORT}/${process.env.MONGO_DATABASE}?authSource=admin`;
  await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  const db = mongoose.connection.db, data = db.collection('data');
  const ctx = await AD.contexto(db, DID);
  if (!ctx) { console.log('equipo inexistente'); process.exit(1); }
  // Sin escribir nada: simula F4q3 en memoria para ejercitar la banda (Qi4) antes de cargar los when.
  const sim = String(process.env.CHECK_WHEN || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (sim.length) {
    for (const v of (ctx.sheet.variables || [])) if (sim.includes(v.name)) for (const l of (v.limits || [])) if (typeof l.when !== 'object') l.when = 'running';
    for (const l of ((ctx.profile && ctx.profile.limits) || [])) if (sim.includes(l.variable)) l.when = 'running';
    console.log('when running simulado en memoria para:', sim.join(', '));
  }
  const faultCodes = (ctx.profile && ctx.profile.faultCodes) || [];
  const tipo = new Map(faultCodes.map((f) => [Number(f.code), f.type]));
  const ahora = Date.now();
  for (const period of Object.keys(AD.PERIODOS)) {
    const r = await AD.calcular(db, ctx, period, ahora), desde = ahora - AD.PERIODOS[period];
    console.log(`\n== ${ctx.device.name} · ${period}`);
    // 1 · lecturas por variable
    for (const v of r.variables) comparar(`lecturas ${v.variable}`, v.lecturas, await data.countDocuments({ dId: DID, variable: v.variable, time: { $gte: desde, $lt: ahora } }));
    // 2 · fallas: valores ordenados por tiempo desde Mongo; activación = cambio a ≠ 0 (la 1.ª lectura no cuenta)
    const [fc] = await data.aggregate([{ $match: { dId: DID, variable: 'fault_code', time: { $gte: desde, $lt: ahora } } }, { $sort: { time: 1 } }, { $group: { _id: null, v: { $push: '$value' } } }]).toArray();
    let act = 0, par = 0; const vs = fc ? fc.v.map(Number) : [];
    for (let i = 1; i < vs.length; i++) if (vs[i] && vs[i] !== vs[i - 1]) { act++; if (tipo.get(vs[i]) === 'shutdown') par++; }
    // V3: el análisis separa las fallas «en ensayo»; Mongo no sabe de ensayos → se compara reales + en ensayo.
    comparar('activaciones de fallas (reales + en ensayo)', r.fallas.total + (r.fallas.totalEnsayo || 0), act);
    comparar('paradas (reales + en ensayo)', r.fallas.paradas + (r.fallas.paradasEnsayo || 0), par);
    // 3 · horas de motor: suma de incrementos del horómetro
    const [rh] = await data.aggregate([{ $match: { dId: DID, variable: 'run_hours', time: { $gte: desde, $lt: ahora } } }, { $sort: { time: 1 } }, { $group: { _id: null, v: { $push: '$value' } } }]).toArray();
    let horas = 0; const hv = rh ? rh.v : [];
    for (let i = 1; i < hv.length; i++) if (hv[i] >= hv[i - 1]) horas += hv[i] - hv[i - 1];
    comparar('horas de motor (Σ incrementos)', r.motor.horas, Math.round(10 * horas) / 10);
    // 4 · banda (solo en 30d: es siempre de 30 días). Marcha = rpm > umbral, sostenida hasta la lectura siguiente
    //     dentro del tope; Qi2: sin `max(freq, 15 s)` desde cada arranque ni la última lectura de cada intervalo.
    if (period === '30d' && r.marcha.variable) {
      const W = (ctx.template && ctx.template.widgets) || [], lat = Number(ctx.template && ctx.template.heartbeatSec) || 300;
      const fr = (v) => { const w = W.find((x) => x.variable === v); return w && Number(w.variableSendFreq) > 0 ? Number(w.variableSendFreq) : 30; };
      const tope = (v) => Math.max(2 * fr(v), lat + fr(v)) * 1000;
      const run = await data.find({ dId: DID, variable: r.marcha.variable, time: { $gte: desde, $lt: ahora } }, { projection: { _id: 0, time: 1, value: 1 } }).sort({ time: 1 }).toArray();
      const ints = []; let cur = null;
      run.forEach((x, k) => {
        const fin = Math.min(k + 1 < run.length ? run[k + 1].time : ahora, x.time + tope(r.marcha.variable));
        if (x.value > r.marcha.umbral) { if (cur && cur.t1 === x.time) cur.t1 = fin; else { cur = { t0: x.time, t1: fin }; ints.push(cur); } }
        else cur = null;
        if (cur && fin < (k + 1 < run.length ? run[k + 1].time : ahora)) cur = null;   // hueco: corta el intervalo
      });
      for (const v of r.variables.filter((x) => x.banda && x.banda.p5 !== null)) {
        const s = await data.find({ dId: DID, variable: v.variable, time: { $gte: desde, $lt: ahora } }, { projection: { _id: 0, time: 1, value: 1 } }).sort({ time: 1 }).toArray();
        const margen = Math.max(fr(v.variable), 15) * 1000, vals = [];
        for (const I of ints) {
          const en = s.filter((x) => x.time >= I.t0 && x.time < I.t1 && typeof x.value === 'number');
          en.slice(0, -1).forEach((x) => { if (x.time >= I.t0 + margen) vals.push(x.value); });
        }
        vals.sort((a, c) => a - c);
        const p = (q) => { const i = (vals.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return vals[lo] + (vals[hi] - vals[lo]) * (i - lo); };
        comparar(`banda n ${v.variable}`, v.banda.n, vals.length);
        comparar(`banda p5 ${v.variable}`, v.banda.p5, p(0.05));
        comparar(`banda p95 ${v.variable}`, v.banda.p95, p(0.95));
      }
    }
  }
  console.log(fallas ? `\n${fallas} DIFERENCIA(S) > 0,5 %` : '\nTODO COINCIDE (≤ 0,5 %)');
  process.exit(fallas ? 1 : 0);
})();
