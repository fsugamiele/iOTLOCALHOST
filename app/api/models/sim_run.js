// spec_simulador_v1_1 V3 (Qv3 · Qw4) — corrida de ensayo: un comando del simulador lanzado por la API. Las fallas que
// caen adentro (en cualquier equipo del sitio, Qz4) no cuentan para el MTBF (Qv3). El ejercicio semanal automático NO
// se registra acá (Qw5). CommonJS (patrón analysis_cache.js).
const mongoose = require('mongoose');

const SimRunSchema = new mongoose.Schema({
  dId:         { type: String, required: true },
  siteId:      { type: String, default: null },
  kind:        { type: String, enum: ['trigger', 'set', 'scenario', 'script'], required: true },
  name:        { type: String, default: '' },     // escenario, variable fijada o nombre del guion
  by:          { type: String },                   // services/autor.js (C1a)
  byName:      { type: String },
  start:       { type: Date, required: true },
  end:         { type: Date, default: null },      // null = abierta (un set sin release; tope de 24 h al leer)
  scriptRunId: { type: String, default: null },    // corridas de un mismo guion
}, { timestamps: false });

SimRunSchema.index({ siteId: 1, start: -1 });
SimRunSchema.index({ dId: 1, start: -1 });
SimRunSchema.index({ start: 1 }, { expireAfterSeconds: 400 * 86400 });   // 400 días

module.exports = mongoose.models.SimRun || mongoose.model('SimRun', SimRunSchema, 'simruns');
