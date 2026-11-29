<template>
  <!-- spec_analisis_f4_f5 F5b — cabecera del análisis. Sin IDs ni nombres técnicos (regla de UI de B6). -->
  <card class="an-head">
    <div class="an-head__top">
      <h4 class="mb-0">{{ r.equipo.nombre }}<span v-if="r.equipo.sitio" class="text-muted"> · {{ r.equipo.sitio }}</span></h4>
      <span v-if="r.equipo.simulado" class="badge badge-warning">Datos simulados</span>
      <small class="text-muted ml-auto">{{ calculado }}</small>
    </div>
    <div class="an-head__grid">
      <div><label>Modelo</label><div>{{ r.equipo.modelo || 'Modelo sin cargar' }}</div></div>
      <div><label>Controladora</label><div>{{ r.equipo.controladora || 'Sin controladora' }}</div></div>
      <div><label>Horas de motor</label><div>{{ horas }}</div></div>
      <div><label>Arranques</label><div>{{ arranques }}</div></div>
      <div><label>Datos</label><div :class="{ 'text-warning': r.periodo.cobertura < 50 }">Con dato el {{ num(r.periodo.cobertura, 0) }} % del período</div></div>
      <div v-if="r.combustible"><label>Combustible</label><div>{{ combustible }}</div>
        <small v-if="r.combustible.bajaCobertura && r.combustible.dias" class="text-warning">Aproximado: pocos datos en el período.</small></div>
    </div>
  </card>
</template>

<script>
import { num } from '@/services/analysisClient.js';

export default {
  name: 'AnalysisHeader',
  props: { r: { type: Object, required: true } },
  computed: {
    horas() {
      const m = this.r.motor;
      if (m.actual == null) return '—';
      return `${num(m.actual, 0)} h (horómetro) · ${num(m.horas)} h en el período`;
    },
    arranques() {
      const n = this.r.motor.arranques;
      if (n == null) return '—';
      return `${n} ${n === 1 ? 'arranque' : 'arranques'} en el período`;
    },
    combustible() {
      const c = this.r.combustible;
      if (!c.dias) return `Sin consumo en el período (${num(c.nivel, 0)} %)`;
      return `Próxima carga en ≈ ${num(c.dias, 0)} ${Math.round(c.dias) === 1 ? 'día' : 'días'} (${num(c.nivel, 0)} %)`;
    },
    calculado() {
      const min = Math.max(0, Math.round((Date.now() - this.r.computedAt) / 60000));
      return min < 1 ? 'Calculado recién' : `Calculado hace ${min} min`;
    },
  },
  methods: { num },
};
</script>

<style scoped>
.an-head__top { display: flex; align-items: center; gap: .75rem; margin-bottom: .75rem; flex-wrap: wrap; }
.an-head__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: .75rem 1.25rem; }
.an-head__grid label { display: block; font-size: 11px; text-transform: uppercase; opacity: .7; margin-bottom: 2px; }
</style>
