// spec_analisis_f4_f5 F4b (DEC-REF-152 · Qa6) — GET /api/analysis?dId&period=24h|7d|30d. Se calcula al abrir y
// se guarda 1 h por equipo, período y huella. Permisos: mismo gate que el histórico (DEC-REF-34); para el
// superadmin resolveScopedDIds devuelve todos los equipos (scope.js:52,206).
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { checkAuth } = require('../middlewares/authentication.js');
const { resolveScopedDIds } = require('../middlewares/scope.js');
const AD = require('../services/analysisData.js');
const AnalysisCache = require('../models/analysis_cache.js');

const CACHE_MS = 3600000;   // Qa6

router.get('/analysis', checkAuth, async (req, res) => {
  try {
    const dId = String(req.query.dId || ''), period = String(req.query.period || '30d');
    if (!AD.PERIODOS[period]) return res.status(400).json({ status: 'error', code: 'BAD_PERIOD', error: 'period debe ser 24h, 7d o 30d' });
    const allowed = await resolveScopedDIds(req);
    if (!allowed.includes(dId)) return res.json({ status: 'success', data: null });   // fuera de alcance: invisible
    const db = mongoose.connection.db;
    const ctx = await AD.contexto(db, dId);
    if (!ctx) return res.json({ status: 'success', data: null });
    const huella = AD.huella(ctx, period), ahora = Date.now();
    const hit = await AnalysisCache.findOne({ dId, period, huella, expiresAt: { $gt: new Date(ahora) } }).lean();
    if (hit) return res.json({ status: 'success', data: { ...hit.result, cache: 'hit', computedAt: hit.computedAt.getTime() } });
    const t0 = Date.now();
    const result = await AD.calcular(db, ctx, period, ahora);
    const ms = Date.now() - t0;
    // Dos aperturas a la vez: las dos calculan y gana el último guardado (caso raro 9).
    await AnalysisCache.findOneAndUpdate({ dId, period, huella },
      { $set: { result, computedAt: new Date(ahora), expiresAt: new Date(ahora + CACHE_MS), ms } }, { upsert: true });
    return res.json({ status: 'success', data: { ...result, cache: 'miss', computedAt: ahora, ms } });
  } catch (e) {
    console.error('[analysis]', e.message);
    return res.status(500).json({ status: 'error', error: 'no se pudo calcular el análisis' });
  }
});

module.exports = router;
