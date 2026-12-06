// spec_simulador_v1_1 V3c (Qz5 · Qz8–Qz10) — corridas de ensayo pasadas reconstruidas del log del simulador y cargadas
// en simruns con byName «reconstruido del log» (2026-12-06, producción: 42 sesiones).
// Uso (desde la raíz del repo; el contenedor node no monta tools/, por eso se arma por stdin):
//   { echo -n "const DOCS = "; cat tools/simruns_reconstruidas/sesiones.json; echo ";"; cat tools/simruns_reconstruidas/cargar.js; } \
//     | docker exec -i -e MODO=contar -w /home/node/app node node -          # MODO = contar | cargar | borrar
// REVERSIÓN: MODO=borrar (borra las 42 por byName y vacía la caché del análisis). O, en Mongo:
//   db.simruns.deleteMany({ byName: "reconstruido del log" }); db.analysiscaches.deleteMany({})
require('dotenv').config();
const mongoose = require('mongoose');
const BY = 'reconstruido del log';
(async () => {
  const uri = `mongodb://${process.env.MONGO_USERNAME}:${encodeURIComponent(process.env.MONGO_PASSWORD)}@${process.env.MONGO_HOST}:${process.env.MONGO_PORT}/${process.env.MONGO_DATABASE}?authSource=admin`;
  await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  const runs = mongoose.connection.db.collection('simruns'), modo = process.env.MODO;
  const n0 = await runs.countDocuments({ byName: BY });
  if (modo === 'contar') { console.log(`simruns «${BY}»: ${n0} · total simruns: ${await runs.countDocuments()}`); process.exit(0); }
  if (modo === 'borrar') { const r = await runs.deleteMany({ byName: BY }); console.log(`borrados ${r.deletedCount}`); await mongoose.connection.db.collection('analysiscaches').deleteMany({}); console.log('caché del análisis vaciada'); process.exit(0); }
  if (modo !== 'cargar') { console.log('MODO = cargar | contar | borrar'); process.exit(1); }
  if (n0) { console.log(`YA HAY ${n0} documentos «${BY}»: no se carga nada (borrar primero)`); process.exit(1); }
  const docs = DOCS.map((d) => ({ ...d, start: new Date(d.start.$date), end: new Date(d.end.$date) }));
  if (docs.some((d) => d.byName !== BY || !d.siteId || !(d.end > d.start))) { console.log('documentos inválidos: no se carga nada'); process.exit(1); }
  const r = await runs.insertMany(docs);
  // El análisis guarda 1 h en caché: se vacía para que lo recalcule con los ensayos.
  await mongoose.connection.db.collection('analysiscaches').deleteMany({});
  console.log(`cargados ${r.insertedCount} · simruns «${BY}» ahora: ${await runs.countDocuments({ byName: BY })} · caché del análisis vaciada`);
  process.exit(0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });
