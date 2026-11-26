// spec_documentacion_fichas_f2c C1a (Qc2 · Dc1) — autor de un cambio como snapshot { by, byName }.
// El token solo trae _id y email (users.js:50) y GET /user es solo superadmin: el nombre se resuelve acá
// y se guarda junto al cambio, así quien lee sin ser superadmin ve quién lo hizo.
// CommonJS puro (sin import): user.js es export default → require(...).default (patrón routes/qa.js:31-35).
const User = require("../models/user.js").default;

async function autor(req) {
  const by = String(req.userData._id);
  try {
    const u = await User.findById(by).select('name email').lean();
    return { by, byName: (u && (u.name || u.email)) || 'usuario' };
  } catch (e) { return { by, byName: 'usuario' }; }
}

module.exports = { autor };
