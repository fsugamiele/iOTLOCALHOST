<template>
  <div class="content" style="padding: 1rem;">
    <h3>Históricos</h3>
    <!-- spec_analisis_f4_f5 F5b (Qa1 · Qg5 · Qj1) — pestañas «Gráfico» (F5a) y «Análisis». -->
    <el-tabs v-model="tab">
    <el-tab-pane label="Gráfico" name="grafico">
    <!-- spec_analisis_f4_f5 F5a (Qa1 · Qf7) — uno o más equipos, de cualquier sitio, y hasta 4 series en total. -->
    <p class="text-muted">Elegí uno o más equipos (de cualquier sitio), hasta {{ maxVars }} series y el rango.</p>

    <div class="row" style="margin-bottom: 1rem;">
      <div class="col-md-3">
        <label>Sitio</label>
        <el-select v-model="selectedSiteCode" placeholder="Elegir sitio"
                   class="select-primary" style="width:100%"
                   :loading="loadingSites">
          <el-option v-for="s in sites"
                     :key="s.siteCode"
                     :label="s.nombre || s.siteCode"
                     :value="s.siteCode" />
        </el-select>
      </div>

      <div class="col-md-3">
        <label>Equipos</label>
        <!-- F5a — cambiar de sitio no borra lo elegido; las opciones son los del sitio + los ya elegidos de otros sitios. -->
        <el-select v-model="selectedDIds" multiple collapse-tags placeholder="Elegir uno o más equipos"
                   class="select-primary" style="width:100%"
                   :disabled="!selectedSiteCode && !selectedDIds.length">
          <el-option v-for="d in devicesOpciones"
                     :key="d.dId"
                     :label="nombreEquipo(d)"
                     :value="d.dId" />
        </el-select>
      </div>

      <div class="col-md-3">
        <label>Series</label>
        <!-- Franco 2026-11-17 — varias variables juntas; cada unidad va con su propio eje.
             F5a (Qf7) — agrupadas por equipo; el tope es de series en total, no por equipo. -->
        <el-select v-model="selectedSeries" multiple :multiple-limit="maxVars" collapse-tags
                   placeholder="Elegir hasta 4 series"
                   class="select-primary" style="width:100%"
                   :disabled="!selectedDevices.length">
          <el-option-group v-for="d in selectedDevices" :key="d.dId" :label="nombreEquipo(d)">
            <el-option v-for="w in numericas(d)"
                       :key="d.dId + '|' + w.variable"
                       :label="w.unit ? (w.variableFullName + ' (' + w.unit + ')') : w.variableFullName"
                       :value="d.dId + '|' + w.variable" />
          </el-option-group>
        </el-select>
      </div>

      <div class="col-md-3">
        <label>Rango</label>
        <el-select v-model="chartTimeAgo" class="select-primary" style="width:100%">
          <el-option v-for="r in rangePresets"
                     :key="r.minutes"
                     :label="r.label"
                     :value="r.minutes" />
        </el-select>
      </div>
    </div>

    <card>
      <HistoryChart
        :series="chartSeries"
        :vars="selectedSeriesObjs"
        :color-by="selectedDIds.length > 1 ? 'series' : 'variable'"
        :loading="loadingHistory"
        :error="error"
      />
    </card>
    </el-tab-pane>
    <!-- lazy: Análisis no consulta nada hasta que se abre la pestaña. -->
    <el-tab-pane label="Análisis" name="analisis" lazy>
      <analysis-tab :sites="sites" @grafico="irAGrafico" />
    </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script>
// 31.4c — Vista de históricos con selectores encadenados.
// Une historyClient (31.4a) + HistoryChart (31.4b). NO reimplementa permisos:
// /site y /device ya vienen filtrados por grants (DEC-REF-33/34).

import HistoryChart from '@/components/HistoryChart.vue';
import { fetchHistory } from '@/services/historyClient.js';
import { Select, Option, OptionGroup, Tabs, TabPane } from 'element-ui';   // Tabs: mismo import que DocumentacionFicha.vue
import AnalysisTab from '@/components/analysis/AnalysisTab.vue';   // F5b
import { MAX_VARIABLES } from '@/utils/multiSeriesChart';
const HIST_MAX_POINTS = 1500;   // puntos por variable: alcanza para el ancho de cualquier pantalla

export default {
  name: 'History',
  middleware: 'authenticated',
  components: {
    HistoryChart,
    [Option.name]: Option,
    [Select.name]: Select,
    [OptionGroup.name]: OptionGroup,
    [Tabs.name]: Tabs,
    [TabPane.name]: TabPane,
    AnalysisTab,
  },
  data() {
    return {
      sites: [],
      selectedSiteCode: null,
      tab:              'grafico',   // F5b — se abre como hoy
      selectedDIds:     [],          // F5a — equipos elegidos, de cualquier sitio
      selectedSeries:   [],          // F5a — claves `dId|variable`, en el orden elegido
      maxVars:          MAX_VARIABLES,   // Qf7 — tope de 4 SERIES en total (no por equipo)
      chartTimeAgo:     60,          // default: última hora
      samplesBy:        {},          // `dId|variable` → muestras
      loadingSites:     false,
      loadingHistory:   false,
      error:            null,
      rangePresets: [
        { label: 'Última hora', minutes: 60 },
        { label: '24 horas',    minutes: 1440 },
        { label: '7 días',      minutes: 10080 },
        { label: '30 días',     minutes: 43200 },   // decisión producto #32
      ],
    };
  },
  computed: {
    selectedSite() {
      return this.sites.find(s => s.siteCode === this.selectedSiteCode) || null;
    },
    devicesForSite() {
      // device.siteId guarda el siteCode (string) — recon 28.x.3 / 31.x.
      return (this.$store.state.devices || [])
        .filter(d => d.siteId === this.selectedSiteCode);
    },
    allDevices() { return this.$store.state.devices || []; },
    // F5a — opciones del desplegable: los del sitio elegido y los ya elegidos de otros sitios (para que no
    // pierdan su etiqueta al cambiar de sitio).
    devicesOpciones() {
      const ids = new Set(this.devicesForSite.map(d => d.dId));
      return [...this.devicesForSite, ...this.allDevices.filter(d => this.selectedDIds.includes(d.dId) && !ids.has(d.dId))];
    },
    selectedDevices() {
      return this.selectedDIds.map(id => this.allDevices.find(d => d.dId === id)).filter(Boolean);
    },
    // Una entrada por serie; `variable` = la clave `dId|variable` (multiSeriesChart agrupa los ejes por unidad con ella).
    selectedSeriesObjs() {
      const varios = this.selectedDIds.length > 1;
      return this.selectedSeries.map(k => {
        const [dId, v] = k.split('|');
        const d = this.selectedDevices.find(x => x.dId === dId);
        const w = d && this.numericas(d).find(x => x.variable === v);
        if (!w) return null;
        const lab = w.variableFullName || w.variable;
        return { variable: k, label: varios ? `${this.nombreEquipo(d)} · ${lab}` : lab, unit: w.unit || '' };
      }).filter(Boolean);
    },
    chartSeries() {
      return this.selectedSeriesObjs
        .filter(v => Array.isArray(this.samplesBy[v.variable]))
        .map(v => ({ name: v.unit ? `${v.label} (${v.unit})` : v.label, variable: v.variable, unit: v.unit,
          data: this.samplesBy[v.variable].filter(x => typeof x.value === 'number').map(x => [x.time, x.value]) }));
    },
  },
  watch: {
    // F5a (Qf7) — cambiar de sitio NO borra lo elegido: así se combinan equipos de sitios distintos.
    // Sacar un equipo saca sus series.
    selectedDIds(ids) {
      this.selectedSeries = this.selectedSeries.filter(k => ids.includes(k.split('|')[0]));
      this.error = null;
    },
    selectedSeries() {
      this.fetchHistory(false);   // solo trae las que faltan
    },
    // Qg5 — llegada desde «Análisis gráfico» (F5b) con /history?dId=…: se aplica UNA vez, cuando el equipo
    // aparece en el store (puede llegar después del mounted).
    allDevices() { this.aplicarDIdDeLaUrl(); },
    chartTimeAgo() {
      this.fetchHistory(true);    // otro rango: se vuelven a traer todas
    },
  },
  async mounted() {
    this.loadingSites = true;
    try {
      // sites y devices son independientes → en paralelo, pero esperamos a AMBOS
      // antes de habilitar la UI, para que devicesForSite nunca compute sobre un
      // store vacío si el usuario elige site rápido (anti dropdown-vacío-fantasma).
      const [sitesRes] = await Promise.all([
        this.$axios.get('/site', { headers: { token: this.$store.state.auth.token } }),
        this.$store.dispatch('getDevices'),
      ]);
      this.sites = (sitesRes.data && sitesRes.data.data) || [];
      this.aplicarDIdDeLaUrl();
    } catch (e) {
      this.error = e.message || 'Error cargando datos iniciales';
    } finally {
      this.loadingSites = false;
    }
  },
  methods: {
    numericas(d) {
      return ((d.template && d.template.widgets) || []).filter(w => w.variableType === 'int' || w.variableType === 'float');
    },
    // Nombre visible. Si dos equipos elegidos se llaman igual, se agrega el sitio (nunca el dId).
    nombreEquipo(d) {
      const rep = this.selectedDevices.filter(x => x.name === d.name).length > 1;
      if (!rep) return d.name;
      const s = this.sites.find(x => x.siteCode === d.siteId);
      return `${d.name} (${(s && s.nombre) || d.siteId || 'sin sitio'})`;
    },
    // Qg5 + Qk3 — «Análisis gráfico»: pasa a Gráfico REEMPLAZANDO la selección, con ese equipo y sus variables
    // con banda (hasta 4; el evento ya las trae recortadas). Sin variables con banda, llega sin series.
    irAGrafico({ dId, variables }) {
      const d = this.allDevices.find(x => x.dId === dId);
      if (!d) return;
      this.selectedSiteCode = d.siteId || null;
      this.selectedDIds = [d.dId];
      this.selectedSeries = (variables || []).slice(0, this.maxVars).map(v => `${d.dId}|${v}`);
      this.tab = 'grafico';
    },
    aplicarDIdDeLaUrl() {
      if (this._dIdAplicado) return;
      const q = this.$route.query && this.$route.query.dId;
      if (!q) { this._dIdAplicado = true; return; }
      const d = this.allDevices.find(x => x.dId === q);
      if (!d) return;   // todavía no cargó el store (o no está en el alcance): se reintenta en el watch
      this._dIdAplicado = true;
      this.selectedSiteCode = d.siteId || null;
      this.selectedDIds = [d.dId];
    },
    // Trae las variables elegidas en paralelo. todo=false: solo las que todavía no están cargadas.
    async fetchHistory(todo) {
      // F5a — solo series de equipos elegidos (coherencia anti-timing), por clave `dId|variable`.
      const keys = this.selectedSeriesObjs.map(x => x.variable), rango = this.chartTimeAgo;
      const base = todo ? {} : { ...this.samplesBy };
      Object.keys(base).forEach(k => { if (!keys.includes(k)) delete base[k]; });
      const faltan = keys.filter(k => !base[k]);
      if (!faltan.length) { this.samplesBy = base; return; }
      const pedido = this._pedido = (this._pedido || 0) + 1;
      this.loadingHistory = true;
      this.error = null;
      try {
        const res = await Promise.all(faltan.map(k => fetchHistory({
          axios: this.$axios, token: this.$store.state.auth.token, dId: k.split('|')[0], variable: k.split('|')[1], chartTimeAgo: rango,
          maxPoints: HIST_MAX_POINTS,   // 7 y 30 días: el servidor agrupa (antes mandaba todo crudo y se tildaba)
        })));
        if (pedido !== this._pedido) return;   // llegó tarde: ya hay un pedido más nuevo
        faltan.forEach((v, i) => { base[v] = res[i] || []; });
        this.samplesBy = base;
      } catch (e) {
        if (pedido !== this._pedido) return;
        this.error = e.message || 'Error cargando históricos';
      } finally {
        if (pedido === this._pedido) this.loadingHistory = false;
      }
    },
  },
};
</script>
