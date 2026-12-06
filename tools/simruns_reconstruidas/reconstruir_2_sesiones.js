// spec_simulador_v1_1 V3c — paso 2) de las corridas a 42 sesiones, una por solape en el mismo sitio (Qz10).
// Se corrió en un node:14 temporal con /s = carpeta de trabajo (sim_cmd.txt, equipos.json) y tools montado en /home/sim/tools.
// V3c (Qz8–Qz10) — de las corridas reconstruidas a 42 documentos SimRun, uno por sesión. SOLO arma el JSON.
const fs = require('fs');
const c = JSON.parse(fs.readFileSync('/s/v3c_corridas.json', 'utf8'));
const sesiones = [];
for (const sitio of [...new Set(c.map((x) => x.sitio))]) {
  const cs = c.filter((x) => x.sitio === sitio).sort((a, b) => a.start - b.start);
  let s = null;
  for (const x of cs) {
    if (s && x.start <= s.end) { s.end = Math.max(s.end, x.end); s.cs.push(x); }
    else { s = { sitio, start: x.start, end: x.end, cs: [x] }; sesiones.push(s); }
  }
}
sesiones.sort((a, b) => a.start - b.start);
const docs = sesiones.map((s) => {
  const sc = s.cs.filter((x) => x.kind === 'scenario'), sets = s.cs.filter((x) => x.kind === 'set'), sil = s.cs.filter((x) => x.kind === 'trigger');
  // kind = comando principal: escenario si hubo alguno; si no, set; si solo silencios, trigger.
  const kind = sc.length ? 'scenario' : sets.length ? 'set' : 'trigger';
  const cnt = {}; sc.forEach((x) => { cnt[x.name] = (cnt[x.name] || 0) + 1; });
  const name = [...Object.entries(cnt).map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)), sets.length ? `${sets.length} set` : '', sil.length ? `${sil.length} silencio` : ''].filter(Boolean).join(' · ');
  // dId: el equipo si toda la sesión es de uno solo identificado; si no, «(no identificado)» (Qz9). El análisis marca por sitio.
  const ids = [...new Set(s.cs.map((x) => x.dId || '(no identificado)'))];
  return { dId: ids.length === 1 ? ids[0] : '(no identificado)', siteId: s.sitio, kind, name: name.slice(0, 500), by: null, byName: 'reconstruido del log',
    start: { $date: new Date(s.start).toISOString() }, end: { $date: new Date(s.end).toISOString() }, scriptRunId: null };
});
fs.writeFileSync('/s/v3c_docs.json', JSON.stringify(docs));
const k = {}; docs.forEach((d) => { k[d.kind] = (k[d.kind] || 0) + 1; });
console.log(`sesiones ${docs.length} · por kind ${JSON.stringify(k)} · con dId identificado ${docs.filter((d) => d.dId !== '(no identificado)').length} · «(no identificado)» ${docs.filter((d) => d.dId === '(no identificado)').length}`);
console.log('ejemplo:', JSON.stringify(docs[13]).slice(0, 300));
