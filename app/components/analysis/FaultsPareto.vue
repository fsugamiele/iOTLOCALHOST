<template>
  <!-- spec_analisis_f4_f5 F5b — fallas frecuentes (Pareto por código, Qa10) y MTBF (Qa7 + Qf5). -->
  <card class="an-f">
    <h5 class="mb-2">Fallas frecuentes <span v-if="simulado" class="badge badge-warning">datos simulados</span></h5>
    <div v-if="!reales.length" class="text-muted mb-2">Sin fallas en el período{{ enEnsayo.length ? ' fuera de ensayo' : '' }}.</div>
    <div v-for="f in reales" :key="f.code" class="an-f__fila">
      <a href="#" class="an-f__nombre" @click.prevent="abierto = abierto === f.code ? null : f.code">
        <b>{{ f.code }}</b> · {{ f.name || `Código ${f.code} (sin descripción en el perfil)` }}
        <span v-if="f.type" class="text-muted"> · {{ FALLA_TXT[f.type] || f.type }}</span>
      </a>
      <div class="an-f__barra"><div :style="{ width: (100 * f.veces / max) + '%' }" :class="{ 'an-f__barra--parada': f.type === 'shutdown' }"></div><span>×{{ f.veces }}</span></div>
      <ul v-if="abierto === f.code && f.causes && f.causes.length" class="an-f__causas">
        <li v-for="(c, i) in f.causes" :key="i">{{ c }}</li>
      </ul>
      <small v-else-if="abierto === f.code" class="text-muted">El fabricante no lista causas para este código.</small>
    </div>
    <!-- spec_simulador_v1_1 V3 (Qv3) — fallas dentro de una corrida de ensayo: aparte, en gris, y fuera del MTBF. -->
    <template v-if="enEnsayo.length">
      <h6 class="text-muted mt-3 mb-1">En ensayo ({{ fallas.totalEnsayo }})</h6>
      <div v-for="f in enEnsayo" :key="'e' + f.code" class="an-f__fila">
        <span class="an-f__nombre text-muted"><b>{{ f.code }}</b> · {{ f.name || `Código ${f.code} (sin descripción en el perfil)` }}<span v-if="f.type"> · {{ FALLA_TXT[f.type] || f.type }}</span></span>
        <div class="an-f__barra"><div class="an-f__barra--ensayo" :style="{ width: (100 * f.ensayo / maxEnsayo) + '%' }"></div><span>×{{ f.ensayo }}</span></div>
      </div>
    </template>
    <div class="an-f__mtbf">
      <b>MTBF:</b>
      <template v-if="mtbf.estado === 'ok'"> ≈ {{ num(mtbf.valor) }} h (sobre {{ mtbf.n }} {{ mtbf.n === 1 ? 'parada' : 'paradas' }} fuera de ensayo en {{ num(mtbf.horas) }} h de motor)</template>
      <template v-else> datos insuficientes ({{ mtbf.n }} de {{ mtbf.minN }})</template>
      <span v-if="simulado" class="badge badge-warning ml-1">datos simulados</span>
    </div>
    <small v-if="avisoRegistro" class="text-muted d-block mt-1">{{ avisoRegistro }}</small>
  </card>
</template>

<script>
import { FALLA_TXT, num } from '@/services/analysisClient.js';

export default {
  name: 'FaultsPareto',
  props: { fallas: { type: Object, required: true }, mtbf: { type: Object, required: true }, simulado: { type: Boolean, default: false } },
  data() { return { FALLA_TXT, abierto: null }; },
  computed: {
    reales() { return this.fallas.items.filter((f) => f.veces > 0); },
    enEnsayo() { return this.fallas.items.filter((f) => f.ensayo > 0); },   // V3
    max() { return Math.max(1, ...this.reales.map((f) => f.veces)); },
    maxEnsayo() { return Math.max(1, ...this.enEnsayo.map((f) => f.ensayo)); },
    // V3 — antes de que existiera el registro, las fallas de prueba cuentan como reales: se avisa.
    avisoRegistro() {
      const e = this.fallas.ensayos || {};
      if (e.registradosDesde && e.registradosDesde <= e.desde) return '';
      const f = e.registradosDesde ? new Date(e.registradosDesde).toLocaleDateString('es-AR') : null;
      return f ? `Los ensayos se registran desde el ${f}: antes de esa fecha, las fallas de prueba cuentan como reales.`
        : 'Los ensayos todavía no se registraban en este período: las fallas de prueba cuentan como reales.';
    },
  },
  methods: { num },
};
</script>

<style scoped>
.an-f__fila { margin-bottom: .5rem; }
.an-f__nombre { font-size: 13px; }
.an-f__barra { display: flex; align-items: center; gap: .5rem; }
.an-f__barra > div { height: 8px; background: #FFB74D; border-radius: 4px; min-width: 4px; }
.an-f__barra > div.an-f__barra--parada { background: #F06292; }
.an-f__barra > div.an-f__barra--ensayo { background: #9e9e9e; }
.an-f__barra span { font-size: 12px; }
.an-f__causas { font-size: 12px; margin: .25rem 0 0 1rem; }
.an-f__mtbf { margin-top: .75rem; }
</style>
