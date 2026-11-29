<template>
  <!-- spec_analisis_f4_f5 F5b — fallas frecuentes (Pareto por código, Qa10) y MTBF (Qa7 + Qf5). -->
  <card class="an-f">
    <h5 class="mb-2">Fallas frecuentes <span v-if="simulado" class="badge badge-warning">datos simulados</span></h5>
    <div v-if="!fallas.items.length" class="text-muted mb-2">Sin fallas en el período.</div>
    <div v-for="f in fallas.items" :key="f.code" class="an-f__fila">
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
    <div class="an-f__mtbf">
      <b>MTBF:</b>
      <template v-if="mtbf.estado === 'ok'"> ≈ {{ num(mtbf.valor) }} h (sobre {{ mtbf.n }} {{ mtbf.n === 1 ? 'parada' : 'paradas' }} en {{ num(mtbf.horas) }} h de motor)</template>
      <template v-else> datos insuficientes ({{ mtbf.n }} de {{ mtbf.minN }})</template>
      <span v-if="simulado" class="badge badge-warning ml-1">datos simulados</span>
    </div>
  </card>
</template>

<script>
import { FALLA_TXT, num } from '@/services/analysisClient.js';

export default {
  name: 'FaultsPareto',
  props: { fallas: { type: Object, required: true }, mtbf: { type: Object, required: true }, simulado: { type: Boolean, default: false } },
  data() { return { FALLA_TXT, abierto: null }; },
  computed: { max() { return Math.max(1, ...this.fallas.items.map((f) => f.veces)); } },
  methods: { num },
};
</script>

<style scoped>
.an-f__fila { margin-bottom: .5rem; }
.an-f__nombre { font-size: 13px; }
.an-f__barra { display: flex; align-items: center; gap: .5rem; }
.an-f__barra > div { height: 8px; background: #FFB74D; border-radius: 4px; min-width: 4px; }
.an-f__barra > div.an-f__barra--parada { background: #F06292; }
.an-f__barra span { font-size: 12px; }
.an-f__causas { font-size: 12px; margin: .25rem 0 0 1rem; }
.an-f__mtbf { margin-top: .75rem; }
</style>
