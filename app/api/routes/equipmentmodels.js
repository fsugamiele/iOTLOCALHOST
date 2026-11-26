// spec_modelos_documentos_equipo B2 (DEC-REF-152 · Qa12) — API de modelos de equipo (Ficha → Modelo →
// Controladora). Catálogo global como fichas y perfiles: lee cualquier usuario autenticado, escribe
// solo superadmin (D3). Los modelos no afectan al edge: no hay reload. B4 suma el estado de documentación.
const express = require("express");
const router = express.Router();
const { checkAuth } = require("../middlewares/authentication.js");
const EquipmentModel = require("../models/equipment_model.js");
const ControllerProfile = require("../models/controller_profile.js");
const EquipmentDoc = require("../models/equipment_doc.js");   // spec_modelos_documentos_equipo B3b
const { docStatus } = require("../services/docStatus.js");   // spec_modelos_documentos_equipo B4 (P3)
const { autor } = require("../services/autor.js");            // spec_documentacion_fichas_f2c C1a (Dc1)
import Device from "../models/device.js";
import EquipmentSheet from "../models/equipment_sheet.js";

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;   // mismo formato que profileId (controllerprofiles.js:11)
const esSuperadmin = (req) => (req.userData.grants || []).some((g) => g.role === 'superadmin');

// GET /equipmentmodels[?deviceType=]
router.get("/equipmentmodels", checkAuth, async (req, res) => {
  try {
    const q = req.query.deviceType ? { deviceType: String(req.query.deviceType) } : {};
    const data = await EquipmentModel.find(q).sort({ deviceType: 1, model: 1 }).lean();
    const st = await docStatus(q);   // B4: una sola consulta por request, no una por modelo
    return res.json({ status: "success", data: data.map(m => ({ ...m, docStatus: st.models[m.modelId] })) });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

// GET /docstatus[?deviceType=] — spec B4: estado de documentación de fichas y modelos (lo usan F2c y el alta, B6).
router.get("/docstatus", checkAuth, async (req, res) => {
  try {
    const q = req.query.deviceType ? { deviceType: String(req.query.deviceType) } : {};
    return res.json({ status: "success", data: await docStatus(q) });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

router.get("/equipmentmodels/:modelId", checkAuth, async (req, res) => {
  try {
    const data = await EquipmentModel.findOne({ modelId: req.params.modelId }).lean();
    if (!data) return res.status(404).json({ status: "error", error: "modelo no encontrado" });
    const devices = await Device.countDocuments({ equipmentModelId: data.modelId });
    return res.json({ status: "success", data, devices });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

// PUT /equipmentmodels/:modelId — crea o reemplaza. Body: { model: {...} }
router.put("/equipmentmodels/:modelId", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const modelId = req.params.modelId;
    const m = (req.body && req.body.model) || null;
    if (!ID_RE.test(modelId)) return res.status(400).json({ status: "error", error: "modelId inválido (minúsculas, números y guiones)" });
    if (!m || !m.deviceType || !String(m.model || '').trim()) return res.status(400).json({ status: "error", error: "model.deviceType y model.model son requeridos" });
    const sheet = await EquipmentSheet.findOne({ deviceType: m.deviceType }).lean();
    if (!sheet) return res.status(400).json({ status: "error", error: `no existe la ficha ${m.deviceType}` });
    if (m.controllerProfiles != null && !Array.isArray(m.controllerProfiles)) return res.status(400).json({ status: "error", error: "controllerProfiles debe ser una lista" });
    const profiles = [...new Set(m.controllerProfiles || [])];
    // P6 + hallazgo B1: requiresController ausente = true → solo un false explícito cierra la lista.
    if (sheet.requiresController === false && profiles.length) {
      return res.status(400).json({ status: "error", error: `la ficha ${m.deviceType} no lleva controladora: controllerProfiles debe ir vacío` });
    }
    for (const pid of profiles) {
      const p = await ControllerProfile.findOne({ profileId: pid }).select('deviceType').lean();
      if (!p) return res.status(400).json({ status: "error", error: `no existe el perfil ${pid}` });
      if (p.deviceType !== m.deviceType) return res.status(400).json({ status: "error", error: `el perfil ${pid} es de ${p.deviceType}, no de ${m.deviceType}` });
    }
    const prev = await EquipmentModel.findOne({ modelId }).select('deviceType createdAt createdBy createdByName').lean();
    if (prev && prev.deviceType !== m.deviceType) {
      const n = await Device.countDocuments({ equipmentModelId: modelId });
      if (n) return res.status(409).json({ status: "error", code: "MODEL_SHEET_LOCKED", devices: n, from: prev.deviceType, to: m.deviceType,
        error: `el modelo está asignado a ${n} equipo(s) de ${prev.deviceType}: no se puede pasar a ${m.deviceType}` });
    }
    const doc = { ...m, modelId, controllerProfiles: profiles };
    delete doc._id; delete doc.createdAt; delete doc.updatedAt; delete doc.__v;
    delete doc.createdBy; delete doc.createdByName; delete doc.updatedBy; delete doc.updatedByName;   // el body no es autor
    // findOneAndReplace pierde createdAt al reemplazar: se conserva el del modelo previo (Franco 2026-11-25).
    if (prev && prev.createdAt) doc.createdAt = prev.createdAt;
    // C1a (Qc2) — autor: el de alta se conserva al editar (un modelo previo a C1a queda sin autor de alta).
    const a = await autor(req);
    if (prev) { if (prev.createdBy) { doc.createdBy = prev.createdBy; doc.createdByName = prev.createdByName; } }
    else { doc.createdBy = a.by; doc.createdByName = a.byName; }
    doc.updatedBy = a.by; doc.updatedByName = a.byName;
    const saved = await EquipmentModel.findOneAndReplace({ modelId }, doc, { upsert: true, new: true, runValidators: true });
    return res.json({ status: "success", data: saved });
  } catch (e) { return res.status(400).json({ status: "error", error: e.message }); }
});

router.delete("/equipmentmodels/:modelId", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const n = await Device.countDocuments({ equipmentModelId: req.params.modelId });
    if (n) return res.status(409).json({ status: "error", code: "MODEL_IN_USE", devices: n, error: `el modelo está asignado a ${n} equipo(s): quitalo de los equipos primero` });
    // Dc4 (alternativa firmada): los documentos en la papelera NO cuentan; al restaurarlos se revalida su cobertura.
    const d = await EquipmentDoc.countDocuments({ coversModels: req.params.modelId, deletedAt: { $exists: false } });
    if (d) return res.status(409).json({ status: "error", code: "MODEL_COVERED", docs: d, error: `${d} documento(s) cubren este modelo: quitalo de su cobertura primero` });
    await EquipmentModel.deleteOne({ modelId: req.params.modelId });
    return res.json({ status: "success" });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

module.exports = router;
