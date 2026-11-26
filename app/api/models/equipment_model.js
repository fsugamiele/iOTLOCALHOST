// spec_modelos_documentos_equipo B2 (DEC-REF-152 · Qa12) — MODELO exacto de un equipo (nivel 2):
// Ficha (deviceType) → Modelo (C33D5) → Controladora (perfil). La documentación NO se guarda acá:
// cada documento declara qué modelos cubre (D2) y el estado se calcula (docStatus, P3).
// module.exports (patrón controller_profile.js:6): lo puede requerir el worker qa sin babel.
const mongoose = require('mongoose');
const { Schema } = mongoose;

const EquipmentModelSchema = new Schema({
  modelId:      { type: String, required: true, unique: true },   // 'cummins-c33d5' (minúsculas, números, guiones)
  deviceType:   { type: String, required: true, index: true },    // ficha (DEC-REF-91)
  manufacturer: { type: String, default: '' },
  model:        { type: String, required: true },                 // como figura en la placa: 'C33D5'
  aliases:      { type: [String], default: [] },                  // lo que devuelve la controladora (Modbus 43033–43048, Qa9)
  controllerProfiles: { type: [String], default: [] },            // profileId admitidos (D1)
  notes:        { type: String, default: '' },
  // spec_documentacion_fichas_f2c C1a (Qc2 · Dc1) — autor como snapshot (id + nombre al momento del cambio).
  createdBy: { type: String }, createdByName: { type: String },
  updatedBy: { type: String }, updatedByName: { type: String },
}, { timestamps: true, collection: 'equipmentmodels' });

module.exports = mongoose.models.EquipmentModel || mongoose.model('EquipmentModel', EquipmentModelSchema);
