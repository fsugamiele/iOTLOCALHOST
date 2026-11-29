<template>
  <!-- spec_analisis_f4_f5 F5b — pestaña Análisis del Histórico (DEC-REF-152 · Qa1/Qa5/Qa6/Qa7). -->
  <div>
    <div class="row" style="margin-bottom: 1rem;">
      <div class="col-md-3">
        <label>Sitio</label>
        <el-select v-model="siteCode" placeholder="Elegir sitio" class="select-primary" style="width:100%">
          <el-option v-for="s in sites" :key="s.siteCode" :label="s.nombre || s.siteCode" :value="s.siteCode" />
        </el-select>
      </div>
      <div class="col-md-3">
        <label>Equipo</label>
        <el-select v-model="dId" placeholder="Elegir equipo" class="select-primary" style="width:100%" :disabled="!siteCode">
          <el-option v-for="d in equipos" :key="d.dId" :label="d.name" :value="d.dId" />
        </el-select>
      </div>
      <div class="col-md-3">
        <label>Período</label>
        <el-select v-model="period" class="select-primary" style="width:100%">
          <el-option v-for="p in PERIODOS" :key="p.v" :label="p.txt" :value="p.v" />
        </el-select>
      </div>
      <div class="col-md-3 d-flex align-items-end">
        <base-button type="info" size="sm" :disabled="!dId" @click="irAGrafico">Análisis gráfico</base-button>
      </div>
    </div>

    <div v-if="!dId" class="an-state">Elegí un equipo.</div>
    <div v-else-if="loading && !r" class="an-state"><i class="tim-icons icon-refresh-01 an-spin"></i> Calculando el análisis…</div>
    <div v-else-if="error" class="an-state text-danger">{{ error }}</div>
    <div v-else-if="fuera" class="an-state">Este equipo no está disponible para tu usuario.</div>
    <div v-else-if="r && !(r.periodo.cobertura > 0)" class="an-state">Sin datos en este período.</div>
    <template v-else-if="r">
      <analysis-header :r="r" />
      <p v-if="!r.marcha.variable" class="text-warning an-small">La ficha no tiene variable de marcha: no se calculan la banda habitual ni los límites «solo en marcha».</p>
      <variable-panel v-for="v in conBanda" :key="v.variable + period" :v="v" :d-id="dId" :period="period" />
      <div v-if="sinBanda.length" class="an-otras">
        <a href="#" @click.prevent="otras = !otras">{{ otras ? '▾' : '▸' }} Otras mediciones con límites ({{ sinBanda.length }})</a>
        <!-- Qk2 — plegadas: sus paneles no piden la serie hasta que se despliegan (v-if). -->
        <template v-if="otras">
          <variable-panel v-for="v in sinBanda" :key="v.variable + period" :v="v" :d-id="dId" :period="period" />
        </template>
      </div>
      <faults-pareto :fallas="r.fallas" :mtbf="r.mtbf" :simulado="r.equipo.simulado" />
    </template>
  </div>
</template>

<script>
import { Select, Option } from 'element-ui';
import { fetchAnalysis, PERIODOS } from '@/services/analysisClient.js';
import AnalysisHeader from './AnalysisHeader.vue';
import VariablePanel from './VariablePanel.vue';
import FaultsPareto from './FaultsPareto.vue';
import { MAX_VARIABLES } from '@/utils/multiSeriesChart';

export default {
  name: 'AnalysisTab',
  components: { [Select.name]: Select, [Option.name]: Option, AnalysisHeader, VariablePanel, FaultsPareto },
  props: { sites: { type: Array, default: () => [] } },
  data() {
    return { PERIODOS, siteCode: null, dId: null, period: '30d', r: null, loading: false, error: '', fuera: false, otras: false };   // Qk1 — 30 días
  },
  computed: {
    equipos() { return (this.$store.state.devices || []).filter((d) => d.siteId === this.siteCode); },
    conBanda() { return this.r ? this.r.variables.filter((v) => v.banda) : []; },
    sinBanda() { return this.r ? this.r.variables.filter((v) => !v.banda) : []; },
  },
  watch: {
    siteCode() { this.dId = null; },
    dId() { this.otras = false; this.cargar(); },
    period() { this.cargar(); },
  },
  methods: {
    async cargar() {
      this.r = null; this.error = ''; this.fuera = false;
      if (!this.dId) return;
      const pedido = this._pedido = (this._pedido || 0) + 1;   // un pedido viejo no pisa uno nuevo
      this.loading = true;
      try {
        const data = await fetchAnalysis({ axios: this.$axios, token: this.$store.state.auth.token, dId: this.dId, period: this.period });
        if (pedido !== this._pedido) return;
        if (!data) this.fuera = true; else this.r = data;
      } catch (e) {
        if (pedido !== this._pedido) return;
        this.error = 'No se pudo calcular el análisis. Intentá de nuevo.';
        this.$notify({ type: 'danger', icon: 'tim-icons icon-alert-circle-exc', message: this.error });
      } finally {
        if (pedido === this._pedido) this.loading = false;
      }
    },
    // Qg5 + Qk3 — al Gráfico con este equipo y, si hay, sus variables con banda (hasta 4).
    irAGrafico() {
      const variables = this.conBanda.map((v) => v.variable).slice(0, MAX_VARIABLES);
      this.$emit('grafico', { dId: this.dId, variables });
    },
  },
};
</script>

<style scoped>
.an-state { display: flex; align-items: center; justify-content: center; min-height: 160px; color: #999; gap: .5rem; }
.an-small { font-size: 12px; }
.an-otras { margin: 1rem 0; }
.an-spin { animation: an-spin 1s linear infinite; }
@keyframes an-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
</style>
