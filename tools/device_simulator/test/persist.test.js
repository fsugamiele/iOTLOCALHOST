'use strict';
// spec_simulador_v1_1 V2 — variables acumulativas persistidas (sin MQTT ni base):
//   node tools/device_simulator/test/persist.test.js
const assert = require('assert');
const { SimulatedDevice } = require('../lib/device.js');
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('  ✓', name); };
const log = console.log; const callado = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };

const VARS = ['run_hours', 'fuel_level', 'oil_pressure', 'rpm'].map((variable) => ({ variable, variableSendFreq: 60 }));
const nuevo = (extra = {}) => callado(() => new SimulatedDevice({
  dId: 'zzTest01', role: 'CUMMINS', siteCode: 'CR00061', mqttUsername: 'x', mqttPassword: 'x', userId: 'u',
  variables: VARS, sharedState: {}, heartbeatSec: 300, ...extra,
}));
const reset = (d) => callado(() => {
  d.startPublishing = () => {};   // sin timers ni MQTT en la prueba
  d.applyCommand({ command: 'reset' });
});

t('sin persistencia: valores de siempre (field_data de CR00061 y estado genérico)', () => {
  const d = nuevo();
  assert.strictEqual(d._state.run_hours, 2969.1);
  assert.strictEqual(d._state.fuel_level, 75);
});

t('con persistencia y último valor guardado: arranca desde ahí', () => {
  const d = nuevo({ persist: ['run_hours', 'fuel_level'], last: { run_hours: 2984.2, fuel_level: 41.5 } });
  assert.strictEqual(d._state.run_hours, 2984.2);
  assert.strictEqual(d._state.fuel_level, 41.5);
});

t('con persistencia pero sin historia: siembra de field_data (primera vez)', () => {
  const d = nuevo({ persist: ['run_hours', 'fuel_level'], last: {} });
  assert.strictEqual(d._state.run_hours, 2969.1);
  assert.strictEqual(d._state.fuel_level, 75);
});

t('una variable en `last` que no está en la lista no se aplica', () => {
  const d = nuevo({ persist: ['run_hours'], last: { run_hours: 3000, fuel_level: 10, oil_pressure: 5 } });
  assert.strictEqual(d._state.run_hours, 3000);
  assert.strictEqual(d._state.fuel_level, 75);
  assert.notStrictEqual(d._state.oil_pressure, 5);
});

t('un `last` no numérico se ignora', () => {
  const d = nuevo({ persist: ['run_hours', 'fuel_level'], last: { run_hours: 'x', fuel_level: null } });
  assert.strictEqual(d._state.run_hours, 2969.1);
  assert.strictEqual(d._state.fuel_level, 75);
});

t('una variable persistida que el rol no tiene no se agrega al estado', () => {
  const d = nuevo({ persist: ['vib_rms'], last: { vib_rms: 3 } });
  assert.ok(!('vib_rms' in d._state));
});

t('reset (Qz1): conserva el horómetro y el tanque; el resto vuelve al inicial', () => {
  const d = nuevo({ persist: ['run_hours', 'fuel_level'], last: { run_hours: 2984.2, fuel_level: 41.5 } });
  d._state.run_hours = 2990; d._state.fuel_level = 30; d._state.oil_pressure = 999;
  reset(d);
  assert.strictEqual(d._state.run_hours, 2990);
  assert.strictEqual(d._state.fuel_level, 30);
  assert.notStrictEqual(d._state.oil_pressure, 999);
});

t('reset sin persistencia: todo vuelve al inicial (como antes)', () => {
  const d = nuevo();
  d._state.run_hours = 2990; d._state.fuel_level = 30;
  reset(d);
  assert.strictEqual(d._state.run_hours, 2969.1);
  assert.strictEqual(d._state.fuel_level, 75);
});

console.log(`\n${ok} pruebas OK`);
