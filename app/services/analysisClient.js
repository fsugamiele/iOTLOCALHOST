// spec_analisis_f4_f5 F5b — fetch puro del análisis de un equipo (GET /api/analysis). JS plano (DEC-STACK-1),
// mismo estilo que historyClient.js. Fuera de alcance el backend responde data:null (DEC-REF-34) → se devuelve
// null, sin lanzar error. Errores reales (red, 5xx) sí se lanzan.
export async function fetchAnalysis({ axios, token, dId, period }) {
  const res = await axios.get('/analysis', { headers: { token }, params: { dId, period } });
  return res.data.data;
}

// Qf8 — períodos del análisis; `min` = minutos para pedir la serie del gráfico (mismo contrato que el Histórico).
export const PERIODOS = [
  { v: '24h', txt: '24 horas', min: 1440 },
  { v: '7d', txt: '7 días', min: 10080 },
  { v: '30d', txt: '30 días', min: 43200 },
];

// Textos visibles (regla de UI: nada de términos internos).
export const KIND_TXT = { warning: 'aviso', trip: 'crítico' };
export const OP_TXT = { lt: 'menor que', lte: 'menor o igual a', gt: 'mayor que', gte: 'mayor o igual a' };
export const ORIGEN_TXT = { fabricante: 'Fabricante', wanomi: 'Wanomi', equipo: 'Umbral propio del equipo' };
export const FALLA_TXT = { shutdown: 'parada', warning: 'aviso', event: 'evento', configurable: 'configurable' };

export function num(x, dec = 1) {
  return typeof x === 'number' && Number.isFinite(x) ? x.toLocaleString('es-AR', { maximumFractionDigits: dec }) : '—';
}
export function minutosTxt(m) {
  if (!(m > 0)) return '0 min';
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? `${h} h${r ? ' ' + r + ' min' : ''}` : `${r} min`;
}
export function fechaTxt(t) {
  if (!t) return '—';
  const d = new Date(t);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}
