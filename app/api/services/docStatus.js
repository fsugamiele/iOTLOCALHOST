// spec_modelos_documentos_equipo B4 (P3, Franco 2026-11-25) — estado de documentación CALCULADO,
// no guardado. Solo cuentan los documentos 'publicado' (Qa3).
//   pendiente  = falta un obligatorio · incompleta = obligatorios OK, falta un optativo · completa
// Obligatorios (P6): especificaciones (+ manual de controladora si la ficha requiresController).
// Manual de controladora (P4): tipo controladora o servicio con coversProfiles ∩ model.controllerProfiles.
// Optativos: partes, modelo3d. 'referencia' no cuenta.
// Hallazgo B1: requiresController ausente = true → se compara !== false (los GET .lean() no aplican defaults).
import EquipmentSheet from "../models/equipment_sheet.js";
const EquipmentModel = require("../models/equipment_model.js");
const EquipmentDoc = require("../models/equipment_doc.js");

const CONTROLLER_TYPES = ['controladora', 'servicio'];
const RANK = { pendiente: 0, incompleta: 1, completa: 2 };

// Puro: estado de un modelo dado su ficha y los documentos PUBLICADOS de esa ficha.
function statusOfModel(m, sheet, docs) {
  const covers = (t) => docs.some(d => d.type === t && (d.coversModels || []).includes(m.modelId));
  const needsCtrl = !sheet || sheet.requiresController !== false;
  const missing = [];
  if (!covers('especificaciones')) missing.push('especificaciones');
  if (needsCtrl) {
    const ctrl = m.controllerProfiles || [];
    const ok = docs.some(d => CONTROLLER_TYPES.includes(d.type) && (d.coversProfiles || []).some(p => ctrl.includes(p)));
    if (!ok) missing.push(ctrl.length ? 'manual de controladora' : 'controladora del modelo');
  }
  const optionalMissing = ['partes', 'modelo3d'].filter(t => !covers(t));
  const status = missing.length ? 'pendiente' : (optionalMissing.length ? 'incompleta' : 'completa');
  return { status, missing, optionalMissing };
}

// → { models: { modelId: {status, missing, optionalMissing} }, sheets: { deviceType: {status, models} } }
// Ficha sin modelos = pendiente (Qa12); con modelos = el peor estado entre ellos.
async function docStatus({ deviceType } = {}) {
  const q = deviceType ? { deviceType } : {};
  const [sheets, models, docs] = await Promise.all([
    EquipmentSheet.find(q).select('deviceType requiresController').lean(),
    EquipmentModel.find(q).lean(),
    // spec_documentacion_fichas_f2c C1a — un documento en la papelera no cuenta (respuesta 2 del candado).
    EquipmentDoc.find({ ...q, status: 'publicado', deletedAt: { $exists: false } }).select('type coversModels coversProfiles').lean(),
  ]);
  const sheetBy = new Map(sheets.map(s => [s.deviceType, s]));
  const out = { models: {}, sheets: {} };
  for (const m of models) out.models[m.modelId] = statusOfModel(m, sheetBy.get(m.deviceType), docs);
  for (const s of sheets) {
    const mine = models.filter(m => m.deviceType === s.deviceType).map(m => out.models[m.modelId].status);
    const worst = mine.length ? mine.reduce((a, b) => (RANK[a] <= RANK[b] ? a : b)) : 'pendiente';
    out.sheets[s.deviceType] = { status: worst, models: mine.length };
  }
  return out;
}

module.exports = { docStatus, statusOfModel };
