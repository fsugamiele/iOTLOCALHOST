// spec_modelos_documentos_equipo B3b (DEC-REF-152 · Qa3/Qa4/Qa11 · P2/P4) — documento del fabricante.
// Metadatos acá; el archivo vive en GridFS, bucket 'manuals' (D5). La cobertura la declara el
// documento (D2). module.exports: lo puede requerir el worker qa sin babel.
const mongoose = require('mongoose');
const { Schema } = mongoose;

const TYPES = ['especificaciones', 'controladora', 'servicio', 'partes', 'modelo3d', 'referencia'];
const STATUS = ['borrador', 'revisado', 'publicado'];

const EquipmentDocSchema = new Schema({
  type:           { type: String, enum: TYPES, required: true },
  deviceType:     { type: String, required: true },        // ficha
  coversModels:   { type: [String], default: [] },         // modelId[]
  coversProfiles: { type: [String], default: [] },         // profileId[] (controladora / servicio, P4)
  title:          { type: String, required: true },
  docCode:        { type: String, default: '' },           // '0961-0218', 'A040D969'
  edition:        { type: String, default: '' },           // 'Issue 6', 'Ed. 1'
  language:       { type: String, default: '' },           // 'es' | 'en' (texto libre corto)
  pages:          { type: Number },                        // PDF: contado en el servidor; 3D: ausente
  format:         { type: String, enum: ['pdf', 'glb', 'ifc'], required: true },  // Qa11
  file: {
    gridId:   { type: Schema.Types.ObjectId, required: true },  // _id en manuals.files
    filename: { type: String, required: true },
    bytes:    { type: Number, required: true },
    sha256:   { type: String, required: true },
  },
  origin:      { type: String, default: '' },              // de dónde salió (© del fabricante, spec madre §3 Área 4)
  status:      { type: String, enum: STATUS, default: 'borrador' },  // Qa3
  uploadedBy:  { type: String },
  reviewedBy:  { type: String }, reviewedAt:  { type: Number },
  publishedBy: { type: String }, publishedAt: { type: Number },
  version:     { type: Number, default: 1 },
  // spec_documentacion_fichas_f2c C1a — autor del alta como snapshot (Dc1), borrado lógico (respuesta 2 del
  // candado) e historial append-only (Dc2). El archivo en GridFS se conserva aunque el documento esté borrado.
  uploadedByName: { type: String },
  deletedAt: { type: Number }, deletedBy: { type: String }, deletedByName: { type: String },
  history: { type: [{ _id: false, at: Number, by: String, byName: String,
    action: { type: String, enum: ['alta', 'edicion', 'estado', 'borrado', 'restaurado'] },
    from: String, to: String, prev: Schema.Types.Mixed }], default: [] },
}, { timestamps: true, collection: 'equipmentdocs' });

EquipmentDocSchema.index({ 'file.sha256': 1 }, { unique: true, name: 'uniq_sha256' });
EquipmentDocSchema.index({ deviceType: 1, type: 1 });
EquipmentDocSchema.index({ coversModels: 1 });
EquipmentDocSchema.index({ coversProfiles: 1 });

module.exports = mongoose.models.EquipmentDoc || mongoose.model('EquipmentDoc', EquipmentDocSchema);
module.exports.TYPES = TYPES;
module.exports.STATUS = STATUS;
