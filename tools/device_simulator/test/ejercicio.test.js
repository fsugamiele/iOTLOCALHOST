'use strict';
// spec_simulador_v1_1 V4 — cuándo toca el ejercicio semanal (sin reloj real):
//   node tools/device_simulator/test/ejercicio.test.js
const assert = require('assert');
const E = require('../lib/ejercicio.js');
const { SCENARIOS } = require('../lib/sensor-engine.js');
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('  ✓', name); };
const TZ = 'America/Argentina/Buenos_Aires', CFG = { dia: 2, hora: '10:00', tz: TZ };   // martes 10:00 (Qw1)
const U = (iso) => new Date(iso);   // Argentina = UTC−3: martes 2026-12-08 10:00 local = 13:00 UTC

t('martes 10:00 en Argentina (13:00 UTC) → toca', () => {
  assert.strictEqual(E.toca(U('2026-12-08T13:00:00Z'), CFG, null), '2026-12-08');
  assert.strictEqual(E.toca(U('2026-12-08T13:00:45Z'), CFG, null), '2026-12-08');   // cualquier segundo del minuto
});

t('martes 10:01, martes 09:59 y lunes 10:00 → no toca', () => {
  assert.strictEqual(E.toca(U('2026-12-08T13:01:00Z'), CFG, null), null);
  assert.strictEqual(E.toca(U('2026-12-08T12:59:00Z'), CFG, null), null);
  assert.strictEqual(E.toca(U('2026-12-07T13:00:00Z'), CFG, null), null);
});

t('el mismo minuto, ya disparado ese día → no repite; el martes siguiente vuelve a tocar', () => {
  assert.strictEqual(E.toca(U('2026-12-08T13:00:30Z'), CFG, '2026-12-08'), null);
  assert.strictEqual(E.toca(U('2026-12-15T13:00:00Z'), CFG, '2026-12-08'), '2026-12-15');
});

t('sin recuperación (Qw2): un reinicio a las 10:05 del martes no dispara', () => {
  for (let m = 5; m <= 59; m++) assert.strictEqual(E.toca(U(`2026-12-08T13:${String(m).padStart(2, '0')}:00Z`), CFG, null), null);
});

t('zona horaria: martes 23:30 en Argentina es miércoles 02:30 UTC y se lee como martes', () => {
  assert.deepStrictEqual(E.local(U('2026-12-09T02:30:00Z'), TZ), { dia: 2, hhmm: '23:30', fecha: '2026-12-08' });
  assert.strictEqual(E.toca(U('2026-12-09T02:30:00Z'), { dia: 2, hora: '23:30', tz: TZ }, null), '2026-12-08');
});

t('medianoche se lee 00:00', () => {
  assert.strictEqual(E.local(U('2026-12-08T03:00:00Z'), TZ).hhmm, '00:00');
});

t('sitios (Qz7): lista de configuración; vacía = ninguno', () => {
  assert.deepStrictEqual(E.sitiosDe('CR00061'), ['CR00061']);
  assert.deepStrictEqual(E.sitiosDe(' CR00061 , CR00015 '), ['CR00061', 'CR00015']);
  assert.deepStrictEqual(E.sitiosDe(''), []);
  assert.deepStrictEqual(E.sitiosDe(undefined), []);
});

t('weekly_exercise dura 10 min (Qw1) y para a los 590 s', () => {
  const w = SCENARIOS.weekly_exercise;
  assert.strictEqual(w.duration_ms, 600000);
  assert.strictEqual(w.steps[w.steps.length - 1].at, 590000);
  assert.strictEqual(w.steps[w.steps.length - 1].set.gen_status, 'STOPPED');
});

console.log(`\n${ok} pruebas OK`);
