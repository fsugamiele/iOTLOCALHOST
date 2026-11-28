// spec_analisis_f4_f5 F4b (Qa6) — caché del análisis: 1 h por equipo, período y huella. CommonJS (patrón rule_pack.js).
const mongoose = require('mongoose');

const AnalysisCacheSchema = new mongoose.Schema({
  dId:        { type: String, required: true },
  period:     { type: String, required: true },     // '24h' | '7d' | '30d' (Qf8)
  huella:     { type: String, required: true },     // sha1 de todo lo que cambia el resultado (caso raro 8)
  result:     { type: mongoose.Schema.Types.Mixed },
  computedAt: { type: Date, required: true },
  expiresAt:  { type: Date, required: true },
  ms:         { type: Number },                     // cuánto tardó el cálculo
}, { minimize: false });

AnalysisCacheSchema.index({ dId: 1, period: 1, huella: 1 }, { unique: true });
// TTL: Mongo borra con hasta ~60 s de demora → la ruta además filtra expiresAt > ahora.
AnalysisCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.AnalysisCache || mongoose.model('AnalysisCache', AnalysisCacheSchema, 'analysiscaches');
