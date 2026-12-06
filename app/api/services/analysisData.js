// spec_analisis_f4_f5 F4b (DEC-REF-152 · Qa6) — lecturas y contexto del análisis de un equipo, y el cálculo
// completo con las funciones puras de analysis.js (F4a). Sin Express ni caché (eso vive en routes/analysis.js).
// CommonJS y colecciones directas (patrón deviceLimits.loadDeviceContexts): lo puede requerir un script suelto.
'use strict';
const crypto = require('crypto');
const A = require('./analysis.js');

const DIA = 86400000;
const PERIODOS = { '24h': DIA, '7d': 7 * DIA, '30d': 30 * DIA };   // Qf8
const BANDA_MS = 30 * DIA;                                            // Qf2: la banda, siempre sobre 30 días
const DERIVA_MS = 7 * DIA;
// Sube cuando cambia el cálculo: invalida la caché aunque no cambie nada del equipo.
const ALG_VERSION = 3;   // spec_simulador_v1_1 V1b: la lectura se corta en `hasta` (una lectura en vuelo podía mover un valor)
// Qi1 (firmada) — sin configuración propia hoy: default por nombre; la ficha puede cambiarlos con
// `analysis.faultVariable` / `analysis.hoursVariable`. Hallazgo DEC-PROC-3 (spec F4/F5 §9; alarms.js:1257 ya usa 'fault_code').
const FAULT_VAR = 'fault_code', HOURS_VAR = 'run_hours';

// spec_simulador_v1_1 V3 (Qw4 · Qz4) — filtro de corridas de ensayo que tocan el período: del mismo equipo o de su
// sitio, y que no terminaron antes de `desde` (abiertas incluidas). $and de dos $or (no dos $or en el mismo objeto).
function filtroCorridas(dId, siteId, desde, hasta) {
  return { $and: [
    { $or: [{ dId }, ...(siteId ? [{ siteId }] : [])] },
    { $or: [{ end: null }, { end: { $gt: new Date(desde) } }] },
    { start: { $lt: new Date(hasta) } },
  ] };
}
const TOPE_SET_MS = 24 * 3600000;   // un set sin release se da por terminado a las 24 h (Qw4)

// Límites separados por origen (el análisis dibuja las dos líneas; deviceLimits.js las colapsa).
function limitesDe(variable, sheetVar, profile, device) {
  const out = [];
  for (const l of (sheetVar && sheetVar.limits) || []) {
    if (typeof l.value !== 'number' || typeof l.when === 'object') continue;   // when objeto: condición propia (Qg2)
    out.push({ origen: 'wanomi', kind: l.kind, op: l.op, value: l.value, when: l.when || null, source: l.source || '' });
  }
  for (const l of (profile && profile.limits) || []) {
    if (l.variable === variable) out.push({ origen: 'fabricante', kind: l.kind, op: l.op, value: l.value, when: l.when || null, source: l.source || '' });
  }
  for (const l of (device && device.limitOverrides) || []) {
    if (l.variable === variable) out.push({ origen: 'equipo', kind: l.kind, op: l.op, value: Number(l.value), when: l.when || null, source: l.source || 'umbral propio del equipo' });
  }
  return out;
}

// Contexto del equipo: equipo, ficha, modelo, perfil, template y sitio.
async function contexto(db, dId) {
  const device = await db.collection('devices').findOne({ dId });
  if (!device) return null;
  const [sheet, model, profile, template, site] = await Promise.all([
    db.collection('equipmentsheets').findOne({ deviceType: device.deviceType }),
    device.equipmentModelId ? db.collection('equipmentmodels').findOne({ modelId: device.equipmentModelId }) : null,
    device.profileId ? db.collection('controllerprofiles').findOne({ profileId: device.profileId }) : null,
    device.templateId ? db.collection('templates').findOne({ _id: toId(device.templateId) }) : null,
    device.siteId ? db.collection('sites').findOne({ siteCode: device.siteId }, { projection: { siteCode: 1, nombre: 1, name: 1 } }) : null,
  ]);
  return { device, sheet, model, profile, template, site };
}
function toId(x) { try { return new (require('mongoose').Types.ObjectId)(String(x)); } catch (e) { return x; } }

// Huella de todo lo que cambia el resultado (caso raro 8): si algo cambia, la caché no coincide.
function huella(ctx, period) {
  const { device, sheet, model, profile, template } = ctx;
  const base = {
    v: ALG_VERSION, period,
    model: device.equipmentModelId || null, profileId: device.profileId || null, overrides: device.limitOverrides || [],
    sheetVars: ((sheet && sheet.variables) || []).map((v) => ({ n: v.name, l: v.limits || [] })),
    autonomy: (sheet && sheet.autonomy) || null, analysis: (sheet && sheet.analysis) || null,
    pLimits: (profile && profile.limits) || [], pFaults: (profile && profile.faultCodes) || [],
    freqs: ((template && template.widgets) || []).map((w) => [w.variable, w.variableSendFreq]), latido: template && template.heartbeatSec,
    modelName: model ? [model.manufacturer, model.model] : null,
  };
  return crypto.createHash('sha1').update(JSON.stringify(base)).digest('hex');
}

// spec_simulador_v1_1 V1b — consulta de lectura en [desde, hasta). Sin tope superior se colaban lecturas llegadas después
// de `ahora` y dos cálculos seguidos podían diferir.
function consultaLectura(dId, variable, desde, hasta) { return { dId, variable, time: { $gte: desde, $lt: hasta } }; }

async function leer(db, dId, variable, desde, hasta) {
  const r = await db.collection('data').find(consultaLectura(dId, variable, desde, hasta), { projection: { _id: 0, time: 1, value: 1 } }).sort({ time: 1 }).toArray();
  return r.map((x) => ({ t: x.time, v: x.value }));
}

// Cálculo completo. `ahora` entra de afuera (puro respecto del reloj, para la verificación).
async function calcular(db, ctx, period, ahora) {
  const { device, sheet, model, profile, template, site } = ctx;
  const hasta = ahora, desde = hasta - PERIODOS[period], desdeBanda = hasta - BANDA_MS;
  const widgets = (template && template.widgets) || [];
  const freq = (v) => { const w = widgets.find((x) => x.variable === v); return w && Number(w.variableSendFreq) > 0 ? Number(w.variableSendFreq) : 30; };
  const latidoS = template && Number(template.heartbeatSec) > 0 ? Number(template.heartbeatSec) : 300;
  const auto = (sheet && sheet.autonomy) || {}, cfg = (sheet && sheet.analysis) || {};
  const runVar = auto.runningVariable || null, runUmbral = Number(auto.runningThreshold) || 0;
  const faultVar = cfg.faultVariable || FAULT_VAR, hoursVar = cfg.hoursVariable || HOURS_VAR, fuelVar = auto.fuelVariable || null;
  const sheetVars = (sheet && sheet.variables) || [];

  // Variables analizadas = las que tienen al menos un límite en la ficha, el perfil o el equipo (DEC-PROC-3: sin lista fija).
  const conLimite = sheetVars.map((v) => v.name).filter((n) => limitesDe(n, sheetVars.find((v) => v.name === n), profile, device).length);
  const nombres = [...new Set([...conLimite, runVar, faultVar, hoursVar, fuelVar].filter(Boolean))];
  const series = new Map(await Promise.all(nombres.map(async (n) => [n, await leer(db, device.dId, n, desdeBanda, hasta)])));
  const enPeriodo = (n) => (series.get(n) || []).filter((x) => x.t >= desde);

  // Marcha (Qf3): intervalos sobre 30 días (la banda los necesita) y arranques del período.
  const run30 = runVar ? series.get(runVar) : null;
  const marcha = run30 ? A.enMarcha(A.tramos(run30, { freqS: freq(runVar), latidoS, hasta }), runUmbral) : null;
  const runPer = runVar ? enPeriodo(runVar) : [];
  const refCob = runVar || conLimite[0];
  const cobertura = refCob ? A.cobertura(A.tramos(enPeriodo(refCob), { freqS: freq(refCob), latidoS, hasta }), desde, hasta) : 0;

  const variables = conLimite.map((n) => {
    const sv = sheetVars.find((v) => v.name === n) || {};
    const s30 = series.get(n) || [], sPer = s30.filter((x) => x.t >= desde);
    const tr = A.tramos(sPer, { freqS: freq(n), latidoS, hasta });
    const lims0 = limitesDe(n, sv, profile, device);
    const lims = lims0.map((l) => ({ ...l, superaciones: A.superaciones(tr, l, marcha, { freqS: freq(n) }) }));
    const label = sv.label || sv.fullName || n;
    // Qi4 — banda (y deriva) solo para variables de funcionamiento: al menos un límite 'running'.
    const conBanda = !!marcha && lims0.some((l) => l.when === 'running');
    const b = conBanda ? A.banda(s30, marcha, { freqS: freq(n) }) : null;
    return {
      variable: n, label, unit: sv.unit || '', lecturas: sPer.length,
      banda: b ? { ...b, dias: 30 } : null,
      limites: lims,
      deriva: b ? A.deriva(s30.filter((x) => x.t >= hasta - DERIVA_MS), marcha, b, { label, freqS: freq(n) }) : null,
    };
  });

  // V3 — ensayos del período (equipo o sitio, Qz4) y desde cuándo se registran.
  const corridas = await db.collection('simruns').find(filtroCorridas(device.dId, device.siteId, desde, hasta)).toArray();
  const ensayos = corridas.map((c) => ({ t0: +c.start, t1: c.end ? +c.end : Math.min(+c.start + TOPE_SET_MS, hasta) }));
  const primera = await db.collection('simruns').find({}).sort({ start: 1 }).limit(1).next();
  const fallas = A.pareto(enPeriodo(faultVar), profile && profile.faultCodes, ensayos);
  fallas.ensayos = { n: ensayos.length, registradosDesde: primera ? +primera.start : null, desde };
  const horas = A.horasMotor(enPeriodo(hoursVar));
  const combustible = fuelVar ? A.proximaCarga(enPeriodo(fuelVar), { freqS: freq(fuelVar), latidoS, desde, hasta }) : null;

  return {
    equipo: {
      nombre: device.name, sitio: site ? (site.nombre || site.name || site.siteCode) : device.siteId || null,
      modelo: model ? [model.manufacturer, model.model].filter(Boolean).join(' ') : null,
      controladora: profile ? [profile.manufacturer, profile.model].filter(Boolean).join(' ') : null,
      simulado: device.firmwareType === 'wanomi-sim',   // Qf5
    },
    periodo: { period, desde, hasta, cobertura },
    marcha: { variable: runVar, umbral: runVar ? runUmbral : null, horas: marcha ? Math.round(10 * A.recortar(desde, hasta, marcha).reduce((a, i) => a + i.t1 - i.t0, 0) / 3600000) / 10 : null },
    motor: { horas: Math.round(10 * horas.horas) / 10, actual: horas.actual, caidasHorometro: horas.caidas, arranques: runVar ? A.arranques(runPer, runUmbral, { freqS: freq(runVar), latidoS }) : null },
    variables,
    fallas,
    mtbf: A.mtbf(fallas.paradas, horas.horas),   // Qa7
    combustible,
  };
}

module.exports = { PERIODOS, ALG_VERSION, contexto, huella, calcular, limitesDe, filtroCorridas, consultaLectura };
