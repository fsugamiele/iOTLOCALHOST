<template>
  <!-- spec_documentacion_fichas_f2c C1 — Modelos de una ficha (nivel 2 de Qa12). Lectura para todos;
       alta / edición / borrado solo superadmin. Nunca muestra IDs internos (regla de UI). -->
  <div class="em">
    <p class="text-muted em-intro">
      Cada modelo es un equipo concreto de este tipo (como figura en la placa). Su documentación del fabricante
      se carga en la pestaña Manuales.
    </p>

    <p v-if="loading" class="text-muted">Cargando…</p>
    <template v-else-if="!form">
      <div v-for="m in modelos" :key="m.modelId" class="em-item">
        <div class="em-item__t">
          <b>{{ [m.manufacturer, m.model].filter(Boolean).join(' ') }}</b>
          <span class="em-chips">
            <span class="badge" :class="BADGE[(m.docStatus || {}).status] || 'badge-default'">
              Documentación {{ (m.docStatus || {}).status || '—' }}
            </span>
            <span class="badge badge-default">{{ m.devices != null ? m.devices : '…' }} equipo(s)</span>
            <span v-if="(m.controllerProfiles || []).length" class="badge badge-info">
              Controladoras: {{ m.controllerProfiles.map(nombrePerfil).join(', ') }}
            </span>
          </span>
          <span v-if="faltan(m).length" class="em-small">Falta: {{ faltan(m).join(', ') }}</span>
          <span v-if="opcionales(m).length" class="em-small text-muted">Opcional: {{ opcionales(m).join(', ') }}</span>
          <span class="em-small text-muted">
            <template v-if="m.createdByName">Creado por {{ m.createdByName }} · {{ fecha(m.createdAt) }}</template>
            <template v-if="m.updatedByName"> · Modificado por {{ m.updatedByName }} · {{ fecha(m.updatedAt) }}</template>
          </span>
        </div>
        <div class="em-btns">
          <base-button type="info" size="sm" @click="abrir(m)">{{ isSuperadmin ? 'Ver / editar' : 'Ver' }}</base-button>
          <base-button v-if="isSuperadmin" type="danger" size="sm" @click="borrar(m)" :disabled="borrando">Borrar</base-button>
        </div>
      </div>
      <p v-if="!modelos.length" class="text-muted">Esta ficha todavía no tiene modelos: sus equipos quedan con documentación pendiente.</p>
      <p v-if="error" class="text-danger em-small">{{ error }}</p>
      <base-button v-if="isSuperadmin" type="primary" size="sm" @click="nuevo">+ Nuevo modelo</base-button>
    </template>

    <model-form v-else :sheet="sheet" :is-superadmin="isSuperadmin" :model="form.model" @saved="guardado" @cancel="cerrar" />
  </div>
</template>

<script>
import { MessageBox } from 'element-ui';
import ModelForm from './ModelForm.vue';

const BADGE = { pendiente: 'badge-danger', incompleta: 'badge-warning', completa: 'badge-success' };
// Faltantes de docStatus en palabras de operador (spec F2c §3 C1). Las claves son textualmente las que
// devuelve app/api/services/docStatus.js:20-26 (missing y optionalMissing).
const FALTA = { 'especificaciones': 'hoja de datos', 'manual de controladora': 'manual de la controladora',
  'controladora del modelo': 'elegir las controladoras que admite', 'partes': 'manual de partes', 'modelo3d': 'modelo 3D' };

export default {
  name: 'EquipmentModels',
  components: { ModelForm },
  props: {
    sheet: { type: Object, required: true },
    sheets: { type: Array, default: () => [] },
    isSuperadmin: { type: Boolean, default: false },
    rev: { type: Number, default: 0 },   // sube cuando la otra pestaña cambia algo
  },
  data() { return { BADGE, loading: true, modelos: [], perfiles: [], form: null, error: '', borrando: false }; },
  watch: { rev() { if (!this.form) this.cargar(); } },
  mounted() { this.cargar(); },
  methods: {
    hdr() { return { headers: { token: this.$store.state.auth.token } }; },
    fecha(t) { return t ? new Date(t).toLocaleDateString('es-AR') : ''; },
    nombrePerfil(pid) { const p = this.perfiles.find((x) => x.profileId === pid); return p ? [p.manufacturer, p.model].filter(Boolean).join(' ') : 'otra controladora'; },
    nombreFicha(dt) { const s = this.sheets.find((x) => x.deviceType === dt); return s ? [s.manufacturer, s.model].filter(Boolean).join(' ') || 'otra ficha' : 'otra ficha'; },
    faltan(m) { return ((m.docStatus || {}).missing || []).map((x) => FALTA[x] || x); },
    opcionales(m) { return ((m.docStatus || {}).optionalMissing || []).map((x) => FALTA[x] || x); },
    async cargar() {
      this.loading = true; this.error = '';
      const dt = encodeURIComponent(this.sheet.deviceType);
      try {
        const [rm, rp] = await Promise.all([
          this.$axios.get(`/equipmentmodels?deviceType=${dt}`, this.hdr()),
          this.$axios.get(`/controllerprofiles?deviceType=${dt}`, this.hdr()),
        ]);
        this.modelos = (rm.data && rm.data.data) || [];
        this.perfiles = (rp.data && rp.data.data) || [];
        for (const m of this.modelos) {   // conteo de equipos por modelo (patrón ControllerProfiles.vue:139-141)
          try { const d = await this.$axios.get(`/equipmentmodels/${encodeURIComponent(m.modelId)}`, this.hdr()); this.$set(m, 'devices', d.data.devices); } catch (e) { /* sin conteo */ }
        }
      } catch (e) { this.modelos = []; this.error = 'No se pudieron cargar los modelos.'; }
      this.loading = false;
    },
    nuevo() { this.error = ''; this.form = { model: null }; },
    abrir(m) { this.error = ''; this.form = { model: m }; },
    cerrar() { this.form = null; },
    guardado() { this.form = null; this.$emit('changed'); this.cargar(); },
    async borrar(m) {
      const nombre = [m.manufacturer, m.model].filter(Boolean).join(' ');
      try { await MessageBox.confirm(`¿Borrar el modelo ${nombre}?`, 'Borrar modelo', { confirmButtonText: 'Borrar', cancelButtonText: 'Cancelar', type: 'warning' }); }
      catch (e) { return; }
      this.borrando = true; this.error = '';
      try {
        await this.$axios.delete(`/equipmentmodels/${encodeURIComponent(m.modelId)}`, this.hdr());
        this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `Modelo ${nombre} borrado.` });
        this.$emit('changed'); this.cargar();
      } catch (e) {
        this.error = this.textoError(e);
        // Revisión de C1 (Franco): además de la línea bajo la lista, tarjeta como el aviso «Modelo borrado».
        this.$notify({ type: 'danger', icon: 'tim-icons icon-alert-circle-exc', message: this.error });
      }
      this.borrando = false;
    },
    // Errores por `code` (spec F2c §3 C1): texto propio con nombres visibles, nunca el error del servidor.
    textoError(e) {
      const d = (e.response && e.response.data) || {};
      if (d.code === 'MODEL_IN_USE') return `Este modelo está asignado a ${d.devices} equipo(s): cambiales el modelo antes de borrarlo.`;
      if (d.code === 'MODEL_COVERED') return `${d.docs} manual(es) cubren este modelo: sacalo de su cobertura antes de borrarlo.`;
      if (d.code === 'MODEL_SHEET_LOCKED') return `Este modelo está asignado a ${d.devices} equipo(s) de ${this.nombreFicha(d.from)}: no se puede pasar a ${this.nombreFicha(d.to)}.`;
      if (e.response && e.response.status === 403) return 'Solo un administrador puede borrar modelos.';
      return 'No se pudo borrar el modelo. Intentá de nuevo.';
    },
  },
};
</script>

<style scoped>
.em { display: flex; flex-direction: column; gap: 10px; }
.em-intro, .em-small { font-size: 12.5px; margin: 0; }
.em-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid rgba(128, 128, 128, .3); border-radius: 10px; }
.em-item__t { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.em-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.em-btns { display: flex; gap: 6px; flex-shrink: 0; }
</style>
