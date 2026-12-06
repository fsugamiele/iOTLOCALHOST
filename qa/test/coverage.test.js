'use strict';
// spec_simulador_v1_1 V1 — cobertura por sitio del data-health (sin Mongo):  node qa/test/coverage.test.js
const assert = require('assert');
const { coberturaSitio } = require('../checks/dataHealth');
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('  ✓', name); };
const H = 3600000, M = 60000, D0 = Date.UTC(2026, 11, 1), D1 = D0 + 24 * H, SLOT = 5 * M;
const cada = (desde, hasta, paso) => { const a = []; for (let x = desde; x < hasta; x += paso) a.push(x); return a; };

t('lecturas cada minuto todo el día → 100 % y mayor hueco de 1 min', () => {
  const c = coberturaSitio(cada(D0, D1, M), D0, D1, SLOT);
  assert.strictEqual(c.pct, 100); assert.strictEqual(c.mayorHuecoMs, M);
});

t('apagada 12 h en el medio → 50 % y mayor hueco de 12 h', () => {
  const c = coberturaSitio([...cada(D0, D0 + 6 * H, M), ...cada(D0 + 18 * H, D1, M)], D0, D1, SLOT);
  assert.strictEqual(c.pct, 50); assert.strictEqual(c.mayorHuecoMs, 12 * H + M);
});

t('una noche apagada (23:00–09:00, 10 h) → ~58 %: dispara con el mínimo de 80 % (Qz11)', () => {
  const c = coberturaSitio([...cada(D0, D0 + 13 * H, M), ...cada(D0 + 23 * H - 24 * H + 24 * H, D1, M)].filter((x) => x < D0 + 13 * H || x >= D0 + 23 * H), D0, D1, SLOT);
  assert.ok(c.pct < 80, String(c.pct));
});

t('tramos de 5 min: una lectura por tramo alcanza', () => {
  const c = coberturaSitio(cada(D0, D1, SLOT), D0, D1, SLOT);
  assert.strictEqual(c.pct, 100);
});

t('hueco al principio y al final de la ventana', () => {
  const ini = coberturaSitio(cada(D0 + 8 * H, D1, M), D0, D1, SLOT);
  assert.strictEqual(ini.mayorHuecoMs, 8 * H);
  const fin = coberturaSitio(cada(D0, D0 + 16 * H, M), D0, D1, SLOT);
  assert.strictEqual(fin.mayorHuecoMs, 8 * H + M);
});

t('sin lecturas → 0 % y el hueco es la ventana entera; las de fuera de la ventana no cuentan', () => {
  assert.deepStrictEqual(coberturaSitio([], D0, D1, SLOT), { pct: 0, mayorHuecoMs: 24 * H });
  assert.strictEqual(coberturaSitio([D0 - M, D1 + M], D0, D1, SLOT).pct, 0);
});

console.log(`\n${ok} pruebas OK`);
