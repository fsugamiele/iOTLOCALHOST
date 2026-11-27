// spec_modelos_documentos_equipo B3b (DEC-REF-152 · Qa3/Qa4/Qa11 · P2/P4 · Q2) — documentos del fabricante.
// Metadatos en 'equipmentdocs'; archivo en GridFS (bucket 'manuals', D5), subido por streaming con
// busboy sin pasar por base64 (P2). Lee cualquier usuario autenticado; escribe solo superadmin (D3).
const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const { Transform } = require("stream");
const busboy = require("busboy");
const mongoose = require("mongoose");
const { checkAuth } = require("../middlewares/authentication.js");
const EquipmentDoc = require("../models/equipment_doc.js");
const EquipmentModel = require("../models/equipment_model.js");
const ControllerProfile = require("../models/controller_profile.js");
import EquipmentSheet from "../models/equipment_sheet.js";
const { autor } = require("../services/autor.js");   // spec_documentacion_fichas_f2c C1a (Dc1)

// Q2 (Franco 2026-11-25): tope configurable en app/.env; 100 MB si no está definida o no es un número > 0.
const DOC_MAX_MB = Number(process.env.DOC_MAX_MB) > 0 ? Number(process.env.DOC_MAX_MB) : 100;
const MAX_DOC_BYTES = DOC_MAX_MB * 1024 * 1024;

const MAGIC = { pdf: '%PDF-', glb: 'glTF', ifc: 'ISO-10303-21' };   // verificación por contenido, no por extensión
const CONTENT_TYPES = { pdf: 'application/pdf', glb: 'model/gltf-binary', ifc: 'application/x-step' };
const TRANSITIONS = { borrador: ['revisado'], revisado: ['publicado', 'borrador'], publicado: ['revisado'] };  // D4
const EDITABLE = ['title', 'docCode', 'edition', 'language', 'origin', 'coversModels', 'coversProfiles'];

const esSuperadmin = (req) => (req.userData.grants || []).some((g) => g.role === 'superadmin');
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'manuals' });
// C1a — `extra` (code, maxMb…) viaja en la respuesta para que la UI arme su texto sin términos internos.
const httpErr = (http, message, extra) => Object.assign(new Error(message), { http, extra });
const VIGENTE = { deletedAt: { $exists: false } };   // C1a — borrado lógico

// spec_documentacion_fichas_f2c Dc8 — qué le falta a la cobertura según el tipo; lo usan validateDoc y el PUT
// (que lo devuelve con code para que la UI arme el texto de operador).
function coverageNeed(type, models, profiles) {
  if (['especificaciones', 'partes', 'modelo3d'].includes(type) && !models.length) return 'models';
  if (['controladora', 'servicio'].includes(type) && !profiles.length) return 'profiles';
  if (type === 'referencia' && !models.length && !profiles.length) return 'any';
  return null;
}
const coverageMsg = (need, type) => ({
  models: `un documento ${type} debe cubrir al menos un modelo (coversModels)`,
  profiles: `un documento ${type} debe cubrir al menos una controladora (coversProfiles)`,
  any: 'un documento referencia debe cubrir al menos un modelo o una controladora' })[need];

// Cobertura por tipo (spec B3b) + existencia de ficha, modelos y perfiles de la MISMA ficha.
async function validateDoc(d) {
  if (!EquipmentDoc.TYPES.includes(d.type)) return `type inválido (${EquipmentDoc.TYPES.join(', ')})`;
  if (!d.deviceType) return 'deviceType es requerido';
  if (!String(d.title || '').trim()) return 'title es requerido';
  for (const k of ['coversModels', 'coversProfiles']) if (d[k] != null && !Array.isArray(d[k])) return `${k} debe ser una lista`;
  const models = [...new Set(d.coversModels || [])], profiles = [...new Set(d.coversProfiles || [])];
  d.coversModels = models; d.coversProfiles = profiles;
  if (d.type === 'modelo3d' ? !['glb', 'ifc'].includes(d.format) : d.format !== 'pdf') {
    return d.type === 'modelo3d' ? 'un modelo3d debe ser glb o ifc' : `un documento ${d.type} debe ser pdf`;
  }
  const need = coverageNeed(d.type, models, profiles);
  if (need) return coverageMsg(need, d.type);
  if (!(await EquipmentSheet.findOne({ deviceType: d.deviceType }).select('_id').lean())) return `no existe la ficha ${d.deviceType}`;
  for (const id of models) {
    const m = await EquipmentModel.findOne({ modelId: id }).select('deviceType').lean();
    if (!m) return `no existe el modelo ${id}`;
    if (m.deviceType !== d.deviceType) return `el modelo ${id} es de ${m.deviceType}, no de ${d.deviceType}`;
  }
  for (const id of profiles) {
    const p = await ControllerProfile.findOne({ profileId: id }).select('deviceType').lean();
    if (!p) return `no existe el perfil ${id}`;
    if (p.deviceType !== d.deviceType) return `el perfil ${id} es de ${p.deviceType}, no de ${d.deviceType}`;
  }
  return null;
}

// Pasa el archivo tal cual hacia GridFS: verifica los primeros bytes contra el formato declarado
// y calcula sha256 y tamaño en el camino (un solo recorrido, sin buffer en memoria).
function inspector(format) {
  const want = MAGIC[format], hash = crypto.createHash('sha256');
  let head = Buffer.alloc(0), checked = false;
  const t = new Transform({
    transform(chunk, enc, cb) {
      if (!checked) {
        head = Buffer.concat([head, chunk]);
        if (head.length >= want.length) {
          checked = true;
          if (head.toString('latin1', 0, want.length) !== want) return cb(httpErr(400, `el contenido no es un archivo ${format}`, { code: 'DOC_BAD_FORMAT' }));
        }
      }
      hash.update(chunk); t.bytes += chunk.length; cb(null, chunk);
    },
    flush(cb) {
      if (!checked) return cb(httpErr(400, `el contenido no es un archivo ${format}`, { code: 'DOC_BAD_FORMAT' }));
      t.sha256 = hash.digest('hex'); cb();
    },
  });
  t.bytes = 0;
  return t;
}

// Recibe el multipart: campo `meta` (JSON) ANTES que `file`. Lo escrito en GridFS se borra ante cualquier error.
function receive(req, gfs) {
  return new Promise((resolve, reject) => {
    let meta = null, done = false, fileSeen = false;
    const fail = (err) => { if (!done) { done = true; reject(err); } };
    let bb;
    try { bb = busboy({ headers: req.headers, limits: { files: 1, fields: 1, fileSize: MAX_DOC_BYTES } }); }
    catch (e) { return reject(httpErr(400, 'se espera multipart/form-data con los campos meta y file')); }
    bb.on('field', (name, val) => {
      if (name !== 'meta') return;
      try { meta = JSON.parse(val); } catch (e) { meta = { __bad: true }; }
    });
    bb.on('file', (name, stream, info) => {
      fileSeen = true;
      const drop = (err) => { stream.resume(); fail(err); };
      if (name !== 'file') return drop(httpErr(400, 'el archivo va en el campo file'));
      if (!meta || meta.__bad) return drop(httpErr(400, 'mandá meta (JSON válido) antes que file'));
      if (!MAGIC[meta.format]) return drop(httpErr(400, 'format debe ser pdf, glb o ifc'));
      validateDoc(meta).then((err) => {
        if (err) return drop(httpErr(400, err));
        const filename = info.filename || `documento.${meta.format}`;
        const insp = inspector(meta.format);
        const up = gfs.openUploadStream(filename, { contentType: CONTENT_TYPES[meta.format], metadata: { deviceType: meta.deviceType, type: meta.type } });
        const abort = (e) => { stream.unpipe(insp); stream.resume(); up.abort(() => fail(e)); };  // abort borra los chunks ya escritos
        stream.on('limit', () => abort(httpErr(413, `el archivo supera ${DOC_MAX_MB} MB (DOC_MAX_MB)`, { code: 'DOC_TOO_LARGE', maxMb: DOC_MAX_MB })));
        insp.on('error', (e) => abort(e.http ? e : httpErr(400, e.message)));
        up.on('error', fail);
        up.on('finish', () => {
          if (done) return;
          done = true;
          resolve({ meta, file: { gridId: up.id, filename, bytes: insp.bytes, sha256: insp.sha256 } });
        });
        stream.pipe(insp).pipe(up);
      }).catch(drop);
    });
    bb.on('close', () => { if (!fileSeen) fail(httpErr(400, 'falta el campo file')); });
    bb.on('error', (e) => fail(httpErr(400, e.message)));
    req.pipe(bb);
  });
}

// Páginas de un PDF ya guardado (mismo import y opciones que services/sheetExtractor.js:15, :98-102).
// Si falla, el documento queda sin `pages` (caso 3.5): no aborta la carga.
async function countPages(gfs, gridId) {
  const chunks = [];
  await new Promise((res, rej) => gfs.openDownloadStream(gridId).on('data', (c) => chunks.push(c)).on('error', rej).on('end', res));
  const pdfjs = require('pdfjs-dist/legacy/build/pdf.js');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.concat(chunks)), isEvalSupported: false, verbosity: 0 }).promise;
  const n = doc.numPages;
  await doc.destroy();
  return n;
}

const findDoc = (id) => (mongoose.Types.ObjectId.isValid(id) ? EquipmentDoc.findById(id) : null);

// GET /equipmentdocs[?deviceType=&modelId=&profileId=&status=]
router.get("/equipmentdocs", checkAuth, async (req, res) => {
  try {
    // C1a — vigentes por defecto; la papelera (?deleted=1) solo para superadmin (Dc3).
    const papelera = req.query.deleted === '1';
    if (papelera && !esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const q = papelera ? { deletedAt: { $exists: true } } : { ...VIGENTE };
    if (req.query.deviceType) q.deviceType = String(req.query.deviceType);
    if (req.query.modelId) q.coversModels = String(req.query.modelId);
    if (req.query.profileId) q.coversProfiles = String(req.query.profileId);
    if (req.query.status) q.status = String(req.query.status);
    // Dc7 (firma de Franco, Qa3) — quien no es superadmin ve SOLO manuales publicados; de los demás recibe
    // únicamente cuántos hay (`unpublished`), para mostrar «Hay manuales en revisión.» sin listarlos.
    let unpublished = 0;
    if (!esSuperadmin(req)) {
      unpublished = await EquipmentDoc.countDocuments({ ...q, status: { $ne: 'publicado' } });
      q.status = 'publicado';
    }
    const data = await EquipmentDoc.find(q).sort({ deviceType: 1, type: 1, title: 1 }).lean();
    return res.json({ status: "success", data, unpublished });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

// GET /equipmentdocs/:id/file — el archivo, por streaming desde GridFS.
router.get("/equipmentdocs/:id/file", checkAuth, async (req, res) => {
  try {
    const doc = await findDoc(req.params.id);
    if (!doc || doc.deletedAt) return res.status(404).json({ status: "error", error: "documento no encontrado" });   // Dc6
    if (doc.status !== 'publicado' && !esSuperadmin(req)) return res.status(404).json({ status: "error", error: "documento no encontrado" });   // Dc7
    res.set({
      'Content-Type': CONTENT_TYPES[doc.format],
      'Content-Length': String(doc.file.bytes),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(doc.file.filename)}`,
    });
    bucket().openDownloadStream(doc.file.gridId)
      .on('error', (e) => { console.error(`[equipmentdocs] lectura GridFS ${doc.file.gridId}: ${e.message}`); res.destroy(); })
      .pipe(res);
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

// POST /equipmentdocs — multipart: meta (JSON) y después file.
router.post("/equipmentdocs", checkAuth, async (req, res) => {
  if (!esSuperadmin(req)) { req.resume(); return res.status(403).json({ status: "error", error: "forbidden: superadmin only" }); }
  const gfs = bucket();
  let got;
  try { got = await receive(req, gfs); }
  catch (e) { req.unpipe(); req.resume(); return res.status(e.http || 500).json({ status: "error", error: e.message, ...(e.extra || {}) }); }
  const { meta, file } = got;
  const a = await autor(req);
  let doc;
  try {
    const body = {};
    for (const k of ['type', 'deviceType', 'format', ...EDITABLE]) if (k in meta) body[k] = meta[k];
    doc = await EquipmentDoc.create({ ...body, file, uploadedBy: a.by, uploadedByName: a.byName, status: 'borrador',
      history: [{ at: Date.now(), by: a.by, byName: a.byName, action: 'alta', to: 'borrador' }] });
  } catch (e) {
    // El archivo recién subido se borra de GridFS ante cualquier rechazo (incluido el contenido repetido).
    await gfs.delete(file.gridId).catch((d) => console.error(`[equipmentdocs] huérfano en GridFS ${file.gridId}: ${d.message}`));
    if (e.code === 11000) {
      // C1a (respuesta 2) — distingue un documento vigente de uno en la papelera, para ofrecer restaurarlo.
      const prev = await EquipmentDoc.findOne({ 'file.sha256': file.sha256 }).select('_id title deletedAt').lean();
      const enPapelera = !!(prev && prev.deletedAt);
      return res.status(409).json({ status: "error", code: enPapelera ? "DOC_DELETED" : "DOC_DUPLICATE",
        error: enPapelera ? `ese archivo está en la papelera: «${prev.title}»` : `ese archivo ya está cargado: «${prev && prev.title}»`,
        existingId: prev && prev._id, title: prev && prev.title });
    }
    return res.status(400).json({ status: "error", error: e.message });
  }
  if (doc.format === 'pdf') {
    try { doc.pages = await countPages(gfs, file.gridId); await EquipmentDoc.updateOne({ _id: doc._id }, { $set: { pages: doc.pages } }); }
    catch (e) { console.warn(`[equipmentdocs] no se pudieron contar las páginas de ${doc._id}: ${e.message}`); }
  }
  return res.json({ status: "success", data: doc });
});

// PUT /equipmentdocs/:id — metadatos. Inmutables: type, format, deviceType, file. Publicado → version + 1 (D4).
router.put("/equipmentdocs/:id", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const upd = (req.body && req.body.doc) || null;
    if (!upd) return res.status(400).json({ status: "error", error: "doc es requerido" });
    const doc = await findDoc(req.params.id);
    if (!doc) return res.status(404).json({ status: "error", error: "documento no encontrado" });
    if (doc.deletedAt) return res.status(409).json({ status: "error", code: "DOC_DELETED", error: "el documento está en la papelera: restauralo antes de editarlo" });
    for (const k of ['format', 'deviceType', 'file']) {
      if (k in upd && JSON.stringify(upd[k]) !== JSON.stringify(doc.toObject()[k])) return res.status(400).json({ status: "error", error: `${k} no se puede cambiar: cargá otro documento` });
    }
    // Dc8 — el tipo cambia solo si no está publicado y dentro del mismo formato (PDF entre sí; modelo3d no cambia).
    const nuevoTipo = 'type' in upd && upd.type !== doc.type ? upd.type : null;
    if (nuevoTipo) {
      if (!EquipmentDoc.TYPES.includes(nuevoTipo)) return res.status(400).json({ status: "error", error: `type inválido (${EquipmentDoc.TYPES.join(', ')})` });
      if (doc.status === 'publicado') return res.status(409).json({ status: "error", code: "DOC_TYPE_PUBLISHED", error: "el documento está publicado: despublicalo antes de cambiarle el tipo" });
      if (doc.type === 'modelo3d' || nuevoTipo === 'modelo3d') return res.status(400).json({ status: "error", code: "DOC_TYPE_FORMAT", error: "un modelo3d no cambia de tipo y un PDF no pasa a modelo3d" });
    }
    const merged = { ...doc.toObject() };
    for (const k of EDITABLE) if (k in upd) merged[k] = upd[k];
    if (nuevoTipo) merged.type = nuevoTipo;
    const err = await validateDoc(merged);
    if (err) {
      const need = Array.isArray(merged.coversModels) && Array.isArray(merged.coversProfiles) ? coverageNeed(merged.type, merged.coversModels, merged.coversProfiles) : null;
      const cov = need && err === coverageMsg(need, merged.type);
      return res.status(400).json({ status: "error", error: err, ...(cov ? { code: "DOC_BAD_COVERAGE", need } : {}) });
    }
    // C1a (Dc2) — entrada 'edicion' con el valor anterior SOLO de los campos que cambiaron; sin cambios, no hay entrada.
    const antes = doc.toObject(), prevVals = {};
    for (const k of EDITABLE) if (JSON.stringify(antes[k]) !== JSON.stringify(merged[k])) prevVals[k] = antes[k];
    if (nuevoTipo) prevVals.type = antes.type;            // Dc8 — historial: entrada 'edicion' con prev.type
    if (!Object.keys(prevVals).length) return res.json({ status: "success", data: doc, unchanged: true });
    for (const k of Object.keys(prevVals)) doc[k] = merged[k];
    if (doc.status === 'publicado') doc.version = (Number(doc.version) || 1) + 1;
    const a = await autor(req);
    doc.history.push({ at: Date.now(), by: a.by, byName: a.byName, action: 'edicion', prev: prevVals });
    await doc.save();
    return res.json({ status: "success", data: doc });
  } catch (e) { return res.status(400).json({ status: "error", error: e.message }); }
});

// PUT /equipmentdocs/:id/status — transiciones de D4.
router.put("/equipmentdocs/:id/status", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const to = req.body && req.body.status;
    const doc = await findDoc(req.params.id);
    if (!doc) return res.status(404).json({ status: "error", error: "documento no encontrado" });
    if (doc.deletedAt) return res.status(409).json({ status: "error", code: "DOC_DELETED", error: "el documento está en la papelera" });
    if (!(TRANSITIONS[doc.status] || []).includes(to)) {
      return res.status(409).json({ status: "error", code: "DOC_BAD_TRANSITION", error: `no se puede pasar de ${doc.status} a ${to} (permitido: ${(TRANSITIONS[doc.status] || []).join(', ')})` });
    }
    const a = await autor(req), who = a.by, now = Date.now();
    if (to === 'revisado' && doc.status === 'borrador') { doc.reviewedBy = who; doc.reviewedAt = now; }
    if (to === 'publicado') { doc.publishedBy = who; doc.publishedAt = now; }
    // C1a (Dc2) — entrada 'estado' en TODAS las transiciones (incluidos rechazo y despublicar).
    doc.history.push({ at: now, by: a.by, byName: a.byName, action: 'estado', from: doc.status, to });
    doc.status = to;
    await doc.save();
    return res.json({ status: "success", data: doc });
  } catch (e) { return res.status(400).json({ status: "error", error: e.message }); }
});

// DELETE /equipmentdocs/:id — no se borra un publicado (D4). Borrado LÓGICO (C1a, respuesta 2 del candado):
// el documento y su archivo en GridFS se conservan; queda en la papelera y no cuenta para el estado.
router.delete("/equipmentdocs/:id", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const doc = await findDoc(req.params.id);
    if (!doc) return res.status(404).json({ status: "error", error: "documento no encontrado" });
    if (doc.deletedAt) return res.status(409).json({ status: "error", code: "DOC_DELETED", error: "el documento ya está en la papelera" });
    if (doc.status === 'publicado') return res.status(409).json({ status: "error", code: "DOC_PUBLISHED", error: "está publicado: despublicalo (pasalo a revisado) antes de borrarlo" });
    const a = await autor(req), now = Date.now();
    doc.deletedAt = now; doc.deletedBy = a.by; doc.deletedByName = a.byName;
    doc.history.push({ at: now, by: a.by, byName: a.byName, action: 'borrado', from: doc.status });
    await doc.save();
    return res.json({ status: "success" });
  } catch (e) { return res.status(500).json({ status: "error", error: e.message }); }
});

// PUT /equipmentdocs/:id/restore — C1a (respuesta 2 · Dc4). Solo superadmin. Revalida la cobertura: quita los
// modelos y controladoras que ya no existen o ya no son de la ficha del documento y lo deja en el historial.
// No rechaza aunque la cobertura quede vacía: responde noModels y la UI pide editarla.
router.put("/equipmentdocs/:id/restore", checkAuth, async (req, res) => {
  try {
    if (!esSuperadmin(req)) return res.status(403).json({ status: "error", error: "forbidden: superadmin only" });
    const doc = await findDoc(req.params.id);
    if (!doc) return res.status(404).json({ status: "error", error: "documento no encontrado" });
    if (!doc.deletedAt) return res.status(409).json({ status: "error", code: "DOC_NOT_DELETED", error: "el documento no está en la papelera" });
    const okM = new Set((await EquipmentModel.find({ modelId: { $in: doc.coversModels }, deviceType: doc.deviceType }).select('modelId').lean()).map((x) => x.modelId));
    const okP = new Set((await ControllerProfile.find({ profileId: { $in: doc.coversProfiles }, deviceType: doc.deviceType }).select('profileId').lean()).map((x) => x.profileId));
    const removed = { models: doc.coversModels.filter((x) => !okM.has(x)), profiles: doc.coversProfiles.filter((x) => !okP.has(x)) };
    doc.coversModels = doc.coversModels.filter((x) => okM.has(x));
    doc.coversProfiles = doc.coversProfiles.filter((x) => okP.has(x));
    doc.deletedAt = undefined; doc.deletedBy = undefined; doc.deletedByName = undefined;
    const a = await autor(req);
    doc.history.push({ at: Date.now(), by: a.by, byName: a.byName, action: 'restaurado', to: doc.status,
      ...(removed.models.length || removed.profiles.length ? { prev: { coversModels: removed.models, coversProfiles: removed.profiles } } : {}) });
    await doc.save();
    return res.json({ status: "success", data: doc, removed, noModels: doc.coversModels.length === 0 });
  } catch (e) { return res.status(400).json({ status: "error", error: e.message }); }
});

module.exports = router;
