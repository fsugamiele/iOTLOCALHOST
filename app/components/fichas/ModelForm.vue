<template>
  <!-- spec_documentacion_fichas_f2c C1 — formulario de un modelo (alta / edición / solo lectura). Se reusa en
       el alta de equipos (C3). El ID técnico se genera solo y nunca se muestra (Dc5). -->
  <div class="mf">
    <div class="mf-row">
      <div class="mf-fld"><label>Fabricante</label><base-input v-model="f.manufacturer" :disabled="!isSuperadmin" /></div>
      <div class="mf-fld mf-fld--w"><label>Modelo (como figura en la placa)</label><base-input v-model="f.model" :disabled="!isSuperadmin" placeholder="ej. C33D5" /></div>
    </div>
    <div class="mf-blk">
      <label>Cómo lo informa la controladora (opcional)</label>
      <base-input v-model="f.aliasesTxt" :disabled="!isSuperadmin" placeholder="separados por coma" />
    </div>
    <div v-if="requiereControladora" class="mf-blk">
      <label>Controladoras que admite</label>
      <div class="mf-chk">
        <label v-for="p in perfiles" :key="p.profileId" class="mf-chk__i">
          <input type="checkbox" :value="p.profileId" v-model="f.controllerProfiles" :disabled="!isSuperadmin">
          {{ [p.manufacturer, p.model].filter(Boolean).join(' ') }}
        </label>
        <span v-if="!perfiles.length" class="text-muted mf-small">Esta ficha todavía no tiene controladoras cargadas.</span>
      </div>
    </div>
    <p v-else class="text-muted mf-small">Este tipo de equipo no lleva controladora.</p>
    <div class="mf-blk"><label>Notas</label><textarea v-model="f.notes" class="form-control" rows="2" :disabled="!isSuperadmin"></textarea></div>
    <p v-if="error" class="text-danger mf-small">{{ error }}</p>
    <div class="mf-actions">
      <base-button type="secondary" size="sm" @click="$emit('cancel')">{{ isSuperadmin ? 'Cancelar' : 'Volver' }}</base-button>
      <base-button v-if="isSuperadmin" type="primary" size="sm" @click="guardar" :disabled="guardando">{{ guardando ? 'Guardando…' : 'Guardar modelo' }}</base-button>
    </div>
  </div>
</template>

<script>
// Dc5 — ID técnico desde fabricante + modelo: sin acentos, minúsculas, guiones (ID_RE de equipmentmodels.js:12).
// «Cummins» + «C33D5» → cummins-c33d5 (lo usan C4 y SIM_MODEL_CUMMINS del simulador).
function slug(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'modelo';
}

export default {
  name: 'ModelForm',
  props: {
    sheet: { type: Object, required: true },
    isSuperadmin: { type: Boolean, default: false },
    model: { type: Object, default: null },   // null = nuevo
  },
  data() {
    const m = this.model || {};
    return {
      perfiles: [], guardando: false, error: '',
      f: { manufacturer: m.manufacturer || this.sheet.manufacturer || '', model: m.model || '', aliasesTxt: (m.aliases || []).join(', '),
        controllerProfiles: [...(m.controllerProfiles || [])], notes: m.notes || '' },
    };
  },
  computed: {
    // Hallazgo B1: requiresController ausente = true (se compara !== false).
    requiereControladora() { return this.sheet.requiresController !== false; },
  },
  async mounted() {
    try {
      const r = await this.$axios.get(`/controllerprofiles?deviceType=${encodeURIComponent(this.sheet.deviceType)}`, this.hdr());
      this.perfiles = (r.data && r.data.data) || [];
    } catch (e) { this.perfiles = []; }
  },
  methods: {
    hdr() { return { headers: { token: this.$store.state.auth.token } }; },
    // Dc5 — si el ID generado ya existe (en cualquier ficha), se le agrega un sufijo: -2, -3…
    async generarId() {
      const base = slug(`${this.f.manufacturer}-${this.f.model}`);
      for (let i = 1; i <= 50; i++) {
        const id = i === 1 ? base : `${base}-${i}`;
        try { await this.$axios.get(`/equipmentmodels/${encodeURIComponent(id)}`, this.hdr()); }
        catch (e) { if (e.response && e.response.status === 404) return id; throw e; }
      }
      throw new Error('sin ID libre');
    },
    async guardar() {
      this.error = '';
      if (!this.f.model.trim()) { this.error = 'Falta el modelo (como figura en la placa).'; return; }
      this.guardando = true;
      try {
        const modelId = this.model ? this.model.modelId : await this.generarId();
        const body = {
          deviceType: this.sheet.deviceType, manufacturer: this.f.manufacturer.trim(), model: this.f.model.trim(),
          aliases: this.f.aliasesTxt.split(',').map((x) => x.trim()).filter(Boolean),
          controllerProfiles: this.requiereControladora ? this.f.controllerProfiles : [],
          notes: this.f.notes,
        };
        const r = await this.$axios.put(`/equipmentmodels/${encodeURIComponent(modelId)}`, { model: body }, this.hdr());
        this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `Modelo ${[body.manufacturer, body.model].filter(Boolean).join(' ')} guardado.` });
        this.$emit('saved', r.data.data);
      } catch (e) {
        const st = e.response && e.response.status;
        this.error = st === 403 ? 'Solo un administrador puede crear o editar modelos.' : 'No se pudo guardar el modelo. Revisá los datos e intentá de nuevo.';
        // Revisión de C1 (Franco): el error también como tarjeta, mismo estilo que el aviso de guardado.
        this.$notify({ type: 'danger', icon: 'tim-icons icon-alert-circle-exc', message: this.error });
      }
      this.guardando = false;
    },
  },
};
</script>

<style scoped>
/* Revisión de C1: .mf es una columna flex → un `flex: 1 1 200px` en sus hijos directos los estiraba a 200px
   de ALTO (huecos antes de «Controladoras» y de «Notas»). El flex queda solo en los campos de una fila
   (.mf-row > .mf-fld); los bloques de la columna (.mf-blk) no llevan flex. */
.mf { display: flex; flex-direction: column; gap: 8px; }
.mf-row { display: flex; flex-wrap: wrap; gap: 10px; }
.mf-fld { flex: 1 1 200px; min-width: 0; }
.mf-blk { min-width: 0; }
.mf label { margin-bottom: 4px; }
.mf /deep/ .form-group { margin-bottom: 0; }   /* el .form-group de base-input suma su propio margen inferior */
.mf-fld--w { flex: 2 1 260px; }
.mf-chk { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 13px; }
.mf-chk__i { display: inline-flex; align-items: center; gap: 5px; margin: 0; }
.mf-small { font-size: 12.5px; margin: 0; }
.mf-actions { display: flex; gap: 8px; justify-content: flex-end; }
</style>
