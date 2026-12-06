// spec_simulador_v1_1 V3c — paso 1) del log del simulador (docker logs -t wanomi-sim, comandos CMD desde 2026-10-16) a corridas por comando (reglas Qw4).
// Se corrió en un node:14 temporal con /s = carpeta de trabajo (sim_cmd.txt, equipos.json) y tools montado en /home/sim/tools.
// V3c — reconstrucción de corridas de ensayo desde el log del simulador (SOLO LECTURA: no carga nada).
// Reglas Qw4: escenario = duración del catálogo + 15 min; set / silencio = hasta el reset del equipo (tope 24 h) + 15 min.
const fs = require('fs');
const { SCENARIOS } = require('/home/sim/tools/device_simulator/lib/sensor-engine.js');
const D = '/s/';
const equipos = JSON.parse(fs.readFileSync(D + 'equipos.json', 'utf8'));
const MARGEN = 15 * 60000, TOPE = 24 * 3600000;
const ROL = { SEC: 'SEC', GEN: 'GEN', ATS: 'ATS', 'cummins-pcc': 'CUMMINS', ELTEK: 'ELTEK' };
const porTag = {};
for (const e of equipos) { const k = `${e.siteId}/${ROL[e.deviceType] || e.deviceType}`; (porTag[k] = porTag[k] || []).push(e); }
const equipo = (tag) => { const l = porTag[tag] || []; return l.length === 1 ? { dId: l[0].dId, nombre: l[0].name } : { dId: null, nombre: `${tag.split('/')[1]} (no identificado: ${l.length} equipos)` }; };

const lineas = fs.readFileSync(D + 'sim_cmd.txt', 'utf8').split('\n').filter(Boolean);
const ev = [];
for (const l of lineas) {
  const m = l.match(/^(\S+) \[([^\]]+)\] CMD (\S+) sensor=(\S+) value=(.*)$/);
  if (!m) continue;
  ev.push({ t: Date.parse(m[1]), tag: m[2], cmd: m[3], sensor: m[4], value: m[5].trim() });
}
// corridas por comando
const corridas = [], abiertas = {};   // tag → [corridas abiertas]
for (const e of ev) {
  const sitio = e.tag.split('/')[0];
  if (e.cmd === 'scenario') {
    const sc = SCENARIOS[e.value];
    corridas.push({ sitio, tag: e.tag, kind: 'scenario', name: e.value, start: e.t, end: e.t + ((sc && sc.duration_ms) || 0) + MARGEN, catalogo: !!sc });
  } else if (['set_sensor', 'mute_sensor', 'stop_publishing'].includes(e.cmd)) {
    const c = { sitio, tag: e.tag, kind: e.cmd === 'set_sensor' ? 'set' : 'trigger', name: e.cmd === 'set_sensor' ? e.sensor : `${e.cmd} ${e.sensor}`, start: e.t, end: null };
    corridas.push(c); (abiertas[e.tag] = abiertas[e.tag] || []).push(c);
  } else if (['reset', 'unmute_sensor', 'resume_publishing'].includes(e.cmd)) {
    for (const c of (abiertas[e.tag] || [])) if (c.end === null) c.end = Math.min(e.t, c.start + TOPE) + MARGEN;
    abiertas[e.tag] = [];
  }
}
const ahora = Date.now();
for (const c of corridas) if (c.end === null) { c.end = Math.min(c.start + TOPE, ahora) + MARGEN; c.sinCierre = true; }

// sesiones: corridas del mismo sitio que se solapan
const sesiones = [];
for (const sitio of [...new Set(corridas.map((c) => c.sitio))]) {
  const cs = corridas.filter((c) => c.sitio === sitio).sort((a, b) => a.start - b.start);
  let s = null;
  for (const c of cs) {
    if (s && c.start <= s.end) { s.end = Math.max(s.end, c.end); s.cs.push(c); }
    else { s = { sitio, start: c.start, end: c.end, cs: [c] }; sesiones.push(s); }
  }
}
sesiones.sort((a, b) => a.start - b.start);
const f = (t) => new Date(t - 3 * 3600000).toISOString().slice(0, 16).replace('T', ' ');   // hora de Argentina
const dur = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
console.log(`comandos leídos ${ev.length} · corridas ${corridas.length} (escenarios ${corridas.filter((c) => c.kind === 'scenario').length}, set ${corridas.filter((c) => c.kind === 'set').length}, silencios ${corridas.filter((c) => c.kind === 'trigger').length}) · sin cierre (tope 24 h) ${corridas.filter((c) => c.sinCierre).length} · escenarios fuera del catálogo ${corridas.filter((c) => c.kind === 'scenario' && !c.catalogo).length}`);
console.log(`sesiones: ${sesiones.length} · tiempo total cubierto ${dur(sesiones.reduce((a, s) => a + s.end - s.start, 0))}\n`);
console.log('| # | Inicio (ARG) | Sitio | Duración | Equipos | Comandos |');
console.log('|---|---|---|---|---|---|');
sesiones.forEach((s, i) => {
  const eq = [...new Set(s.cs.map((c) => equipo(c.tag).nombre))].join(', ');
  const sc = s.cs.filter((c) => c.kind === 'scenario').map((c) => c.name);
  const cnt = {}; sc.forEach((n) => { cnt[n] = (cnt[n] || 0) + 1; });
  const sets = s.cs.filter((c) => c.kind === 'set').length, sil = s.cs.filter((c) => c.kind === 'trigger').length;
  const partes = [...Object.entries(cnt).map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)), sets ? `${sets} set` : '', sil ? `${sil} silencio` : ''].filter(Boolean);
  console.log(`| ${i + 1} | ${f(s.start)} | ${s.sitio} | ${dur(s.end - s.start)}${s.cs.some((c) => c.sinCierre) ? ' (tope 24 h)' : ''} | ${eq} | ${partes.join(' · ')} |`);
});
fs.writeFileSync(D + 'v3c_corridas.json', JSON.stringify(corridas.map((c) => ({ ...c, ...equipo(c.tag) }))));
