<template>
  <!-- spec_analisis_f4_f5 F5b — una medición: serie del período, banda habitual, líneas de fabricante / Wanomi,
       superaciones y deriva. -->
  <card class="an-var">
    <h5 class="an-var__t">{{ v.label }}<span v-if="v.unit" class="text-muted"> ({{ v.unit }})</span></h5>
    <div v-if="cargando" class="an-var__state">Cargando…</div>
    <div v-else-if="!serie.length" class="an-var__state">Sin lecturas en este período.</div>
    <div v-else style="height: 300px">
      <client-only><highchart style="height: 100%" :options="opciones" /></client-only>
    </div>
    <p class="an-small text-muted mb-2">
      <template v-if="v.banda">Sombreado: banda habitual (30 días, en marcha, {{ num(v.banda.p5) }} a {{ num(v.banda.p95) }} {{ v.unit }}). </template>
      Líneas: continua = fabricante · de trazos = Wanomi · punteada = umbral propio del equipo.
    </p>
    <p v-if="v.deriva" class="mb-2" :class="{ 'text-warning': v.deriva.estado !== 'dentro' }">{{ v.deriva.texto }}</p>
    <p v-else-if="v.banda" class="mb-2 text-muted">Sin marcha en los últimos 7 días.</p>
    <table v-if="v.limites.length" class="table table-sm an-var__tab">
      <thead><tr><th>Límite</th><th>Veces</th><th>Tiempo</th><th>Última</th><th>Extremo</th></tr></thead>
      <tbody>
        <tr v-for="(l, i) in v.limites" :key="i">
          <td :title="l.source ? 'Fuente: ' + l.source : ''">{{ limiteTxt(l) }}</td>
          <template v-if="l.superaciones">
            <td>{{ l.superaciones.veces }}</td>
            <td>{{ minutosTxt(l.superaciones.minutos) }}</td>
            <td>{{ fechaTxt(l.superaciones.ultima) }}</td>
            <td>{{ l.superaciones.extremo == null ? '—' : num(l.superaciones.extremo) + (v.unit ? ' ' + v.unit : '') }}</td>
          </template>
          <td v-else colspan="4" class="text-muted">No se evalúa (sin variable de marcha)</td>
        </tr>
      </tbody>
    </table>
    <p v-if="descartadas" class="an-small text-muted mb-0">Sin contar {{ descartadas }} lecturas de arranque y parada.</p>
  </card>
</template>

<script>
import { fetchHistory } from '@/services/historyClient.js';
import { buildMultiChart } from '@/utils/multiSeriesChart';
import { PERIODOS, KIND_TXT, OP_TXT, ORIGEN_TXT, num, minutosTxt, fechaTxt } from '@/services/analysisClient.js';

const COLOR = { warning: '#FFB74D', trip: '#F06292' };
const TRAZO = { fabricante: 'Solid', wanomi: 'ShortDash', equipo: 'Dot' };

export default {
  name: 'VariablePanel',
  props: { v: { type: Object, required: true }, dId: { type: String, required: true }, period: { type: String, required: true } },
  data() { return { serie: [], cargando: true }; },
  computed: {
    descartadas() { return Math.max(0, ...this.v.limites.map((l) => (l.superaciones && l.superaciones.descartadas) || 0)); },
    opciones() {
      const isLight = typeof document !== 'undefined' && document.body.classList.contains('white-content');
      const vars = [{ variable: this.v.variable, label: this.v.label, unit: this.v.unit }];
      const o = buildMultiChart([{ name: this.v.label, variable: this.v.variable, unit: this.v.unit, data: this.serie }], vars, { isLight, colorBy: 'variable' });
      const y = o.yAxis[0];
      if (this.v.banda) {
        y.plotBands = [{ from: this.v.banda.p5, to: this.v.banda.p95, color: 'rgba(77, 182, 172, 0.15)',
          label: { text: 'Banda habitual', style: { color: '#4DB6AC', fontSize: '10px' } } }];
      }
      y.plotLines = this.v.limites.map((l) => ({ value: l.value, width: 1.5, color: COLOR[l.kind] || '#999', dashStyle: TRAZO[l.origen] || 'Solid', zIndex: 3,
        label: { text: this.limiteTxt(l, true), style: { color: COLOR[l.kind] || '#999', fontSize: '10px' } } }));
      // Que las líneas y la banda entren en el eje aunque la serie no llegue a tocarlas.
      const ext = [...this.v.limites.map((l) => l.value), ...(this.v.banda ? [this.v.banda.p5, this.v.banda.p95] : [])];
      if (ext.length) { y.softMin = Math.min(...ext); y.softMax = Math.max(...ext); }
      o.legend = { enabled: false };
      return o;
    },
  },
  async mounted() {
    const p = PERIODOS.find((x) => x.v === this.period) || PERIODOS[2];
    try {
      const d = await fetchHistory({ axios: this.$axios, token: this.$store.state.auth.token, dId: this.dId, variable: this.v.variable, chartTimeAgo: p.min, maxPoints: 1500 });
      this.serie = (d || []).filter((x) => typeof x.value === 'number').map((x) => [x.time, x.value]);
    } catch (e) { this.serie = []; }
    this.cargando = false;
  },
  methods: {
    num, minutosTxt, fechaTxt,
    limiteTxt(l, corto) {
      const u = this.v.unit ? ' ' + this.v.unit : '';
      const base = `${ORIGEN_TXT[l.origen] || 'Límite'} · ${KIND_TXT[l.kind] || l.kind}`;
      const cond = corto ? `${{ lt: '<', lte: '≤', gt: '>', gte: '≥' }[l.op] || ''} ${num(l.value)}${u}` : `${OP_TXT[l.op] || ''} ${num(l.value)}${u}`;
      return `${base} · ${cond}${l.when === 'running' ? ' · solo en marcha' : ''}`;
    },
  },
};
</script>

<style scoped>
.an-var__t { margin-bottom: .5rem; }
.an-var__state { display: flex; align-items: center; justify-content: center; height: 120px; color: #999; }
.an-var__tab { font-size: 12px; }
.an-small { font-size: 12px; }
</style>
