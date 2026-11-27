<template>
  <!-- spec_documentacion_fichas_f2c C2 — Manuales del fabricante de una ficha. Lectura, descarga e historial
       para todos; subir, editar, cambiar estado, borrar y restaurar solo superadmin (Qc2). Sin IDs ni términos
       internos en pantalla: los errores se arman por `code` (regla de UI de B6). -->
  <div class="ed">
    <p class="text-muted ed-small">
      Documentación del fabricante de este tipo de equipo. Solo los manuales <b>publicados</b> cuentan para el
      estado de documentación de cada modelo.
    </p>

    <!-- ── Barra ── -->
    <div class="ed-bar">
      <base-button v-if="isSuperadmin && !form" type="primary" size="sm" @click="abrirAlta">+ Subir manual</base-button>
      <label v-if="isSuperadmin && !form" class="ed-switch">
        <input type="checkbox" v-model="verPapelera" @change="cargar"> Mostrar papelera
      </label>
    </div>

    <!-- ── Formulario: subir / editar ── -->
    <div v-if="form" class="ed-form">
      <h5 class="ed-h">{{ form.id ? 'Editar manual' : 'Subir manual' }}</h5>
      <div class="ed-row">
        <div class="ed-fld">
          <label>Tipo</label>
          <!-- Dc8 — al pasar a un tipo que cubre solo modelos, se limpian las controladoras (su bloque desaparece). -->
          <select v-model="form.type" class="form-control" :disabled="!!avisoTipo" @change="if (SOLO_MODELOS.includes(form.type)) form.coversProfiles = []">
            <option v-for="t in tiposForm" :key="t.v" :value="t.v">{{ t.txt }}</option>
          </select>
          <small v-if="avisoTipo && form.id" class="text-muted ed-small">{{ avisoTipo }}</small>
        </div>
        <div v-if="!form.id" class="ed-fld ed-fld--w">
          <label>Archivo</label>
          <div class="ed-file">
            <base-button type="info" size="sm" @click="$refs.archivo.click()">Elegir archivo</base-button>
            <span class="ed-small ed-file__name" :title="form.file ? form.file.name : ''">{{ form.file ? form.file.name + ' · ' + mb(form.file.size) : 'Ningún archivo elegido' }}</span>
            <input ref="archivo" type="file" :accept="form.type === 'modelo3d' ? '.glb,.ifc' : '.pdf,application/pdf'" style="display:none" @change="elegirArchivo">
          </div>
        </div>
      </div>
      <div class="ed-row">
        <div class="ed-fld ed-fld--w"><label>Título</label><input v-model="form.title" class="form-control"></div>
        <div class="ed-fld"><label>Código del documento</label><input v-model="form.docCode" class="form-control" placeholder="ej. 0961-0218"></div>
      </div>
      <div class="ed-row">
        <div class="ed-fld"><label>Edición</label><input v-model="form.edition" class="form-control" placeholder="ej. Issue 6"></div>
        <div class="ed-fld">
          <label>Idioma</label>
          <select v-model="form.language" class="form-control">
            <option value="es">Español</option><option value="en">Inglés</option><option value="otro">Otro</option>
          </select>
        </div>
        <div class="ed-fld ed-fld--w"><label>Origen</label><input v-model="form.origin" class="form-control" placeholder="de dónde salió el documento"></div>
      </div>
      <div v-if="pideModelos" class="ed-blk">
        <label>Modelos que cubre</label>
        <div class="ed-chk">
          <label v-for="m in modelos" :key="m.modelId" class="ed-chk__i"><input type="checkbox" :value="m.modelId" v-model="form.coversModels"> {{ nombreModelo(m.modelId) }}</label>
          <span v-if="!modelos.length" class="text-muted ed-small">Esta ficha todavía no tiene modelos: crealos en la pestaña Modelos.</span>
        </div>
      </div>
      <div v-if="pideControladoras" class="ed-blk">
        <label>Controladoras que cubre</label>
        <div class="ed-chk">
          <label v-for="p in perfiles" :key="p.profileId" class="ed-chk__i"><input type="checkbox" :value="p.profileId" v-model="form.coversProfiles"> {{ nombrePerfil(p.profileId) }}</label>
          <span v-if="!perfiles.length" class="text-muted ed-small">Esta ficha todavía no tiene controladoras cargadas.</span>
        </div>
      </div>
      <div v-if="subiendo" class="ed-prog"><div class="ed-prog__bar" :style="{ width: progreso + '%' }"></div><span class="ed-small">{{ progreso }} %</span></div>
      <p v-if="error" class="text-danger ed-small">{{ error }}</p>
      <div v-if="restaurable" class="ed-small">
        <base-button type="info" size="sm" @click="restaurar(restaurable)">Restaurar «{{ restaurable.title }}»</base-button>
      </div>
      <div class="ed-actions">
        <base-button type="secondary" size="sm" @click="cerrarForm" :disabled="subiendo">Cancelar</base-button>
        <base-button type="primary" size="sm" @click="guardar" :disabled="subiendo">{{ subiendo ? 'Subiendo…' : (form.id ? 'Guardar cambios' : 'Subir') }}</base-button>
      </div>
    </div>

    <!-- ── Lista ── -->
    <template v-else>
      <p v-if="loading" class="text-muted">Cargando…</p>
      <template v-else-if="verPapelera">
        <h5 class="ed-h">Papelera</h5>
        <div v-for="d in docs" :key="d._id" class="ed-item">
          <div class="ed-item__t">
            <b>{{ d.title }}</b>
            <span class="ed-small text-muted">{{ tipoTxt(d.type) }} · borrado por {{ d.deletedByName || 'usuario' }} · {{ fechaHora(d.deletedAt) }}</span>
          </div>
          <div class="ed-btns"><base-button type="info" size="sm" @click="restaurar(d)">Restaurar</base-button></div>
        </div>
        <p v-if="!docs.length" class="text-muted">La papelera está vacía.</p>
      </template>
      <template v-else>
        <template v-for="g in GRUPOS">
          <h5 v-if="porEstado(g.v).length" :key="'h' + g.v" class="ed-h">{{ g.txt }}</h5>
          <div v-for="d in porEstado(g.v)" :key="d._id" class="ed-item">
            <div class="ed-item__t">
              <b>{{ d.title }}</b>
              <span class="ed-chips">
                <span class="badge badge-info">{{ tipoTxt(d.type) }}</span>
                <span v-if="d.docCode" class="badge badge-default">{{ d.docCode }}</span>
                <span v-if="d.edition" class="badge badge-default">{{ d.edition }}</span>
                <span v-if="d.language" class="badge badge-default">{{ IDIOMA[d.language] || d.language }}</span>
                <span v-if="d.pages" class="badge badge-default">{{ d.pages }} págs.</span>
                <span class="badge badge-default">{{ mb(d.file && d.file.bytes) }}</span>
              </span>
              <span class="ed-small">Cubre: {{ cubreTxt(d) }}</span>
              <span class="ed-small text-muted">Subido por {{ d.uploadedByName || 'usuario' }} · {{ fechaHora(d.createdAt) }}<template v-if="ultimo(d)"> · Último cambio: {{ ultimo(d) }}</template></span>
              <span v-if="sinCobertura(d)" class="ed-small text-warning">Este manual no cubre ningún modelo: editá su cobertura.</span>
              <div v-if="abiertoHist === d._id" class="ed-hist">
                <div v-for="(h, i) in (d.history || []).slice().reverse()" :key="i" class="ed-small">{{ fechaHora(h.at) }} · {{ h.byName || 'usuario' }} · {{ histTxt(d, h) }}</div>
              </div>
            </div>
            <div class="ed-btns">
              <base-button type="info" size="sm" @click="descargar(d)" :disabled="bajando === d._id">{{ bajando === d._id ? 'Bajando…' : 'Descargar' }}</base-button>
              <base-button type="secondary" size="sm" @click="abiertoHist = abiertoHist === d._id ? null : d._id">Historial</base-button>
              <template v-if="isSuperadmin">
                <base-button v-for="t in TRANS[d.status]" :key="t.to" :type="t.btn" size="sm" @click="cambiarEstado(d, t.to)">{{ t.txt }}</base-button>
                <base-button type="info" size="sm" @click="abrirEdicion(d)">Editar</base-button>
                <base-button v-if="d.status !== 'publicado'" type="danger" size="sm" @click="borrar(d)">Borrar</base-button>
              </template>
            </div>
          </div>
        </template>
        <p v-if="!docs.length" class="text-muted">{{ isSuperadmin ? 'Esta ficha todavía no tiene manuales cargados.' : 'Esta ficha todavía no tiene manuales publicados.' }}</p>
        <!-- Dc7 — quien no es superadmin no ve los manuales sin publicar: solo que existen. -->
        <p v-if="!isSuperadmin && enRevision" class="text-muted ed-small">Hay manuales en revisión.</p>
      </template>
      <p v-if="error" class="text-danger ed-small">{{ error }}</p>
    </template>
  </div>
</template>

<script>
import { MessageBox } from 'element-ui';

const TIPOS = [
  { v: 'especificaciones', txt: 'Hoja de datos' }, { v: 'controladora', txt: 'Manual de la controladora' },
  { v: 'servicio', txt: 'Manual de servicio' }, { v: 'partes', txt: 'Manual de partes' },
  { v: 'modelo3d', txt: 'Modelo 3D' }, { v: 'referencia', txt: 'Referencia' },
];
const GRUPOS = [{ v: 'publicado', txt: 'Publicados' }, { v: 'revisado', txt: 'Revisados' }, { v: 'borrador', txt: 'Borradores' }];
const ESTADO = { borrador: 'borrador', revisado: 'revisado', publicado: 'publicado' };
// Transiciones permitidas (D4 de F2b, equipmentdocs.js:22) con su botón en palabras de operador.
const TRANS = {
  borrador: [{ to: 'revisado', txt: 'Marcar revisado', btn: 'success' }],
  revisado: [{ to: 'publicado', txt: 'Publicar', btn: 'success' }, { to: 'borrador', txt: 'Volver a borrador', btn: 'secondary' }],
  publicado: [{ to: 'revisado', txt: 'Despublicar', btn: 'default' }],
};
const IDIOMA = { es: 'Español', en: 'Inglés', otro: 'Otro idioma' };
const CAMPO = { type: 'tipo', title: 'título', docCode: 'código', edition: 'edición', language: 'idioma', origin: 'origen', coversModels: 'modelos que cubre', coversProfiles: 'controladoras que cubre' };
const SOLO_MODELOS = ['especificaciones', 'partes', 'modelo3d'];

export default {
  name: 'EquipmentDocs',
  props: {
    sheet: { type: Object, required: true },
    isSuperadmin: { type: Boolean, default: false },
    rev: { type: Number, default: 0 },   // sube cuando la pestaña Modelos cambia algo
  },
  data() {
    return { TIPOS, GRUPOS, TRANS, IDIOMA, SOLO_MODELOS, loading: true, docs: [], modelos: [], perfiles: [], verPapelera: false,
      form: null, subiendo: false, progreso: 0, error: '', restaurable: null, abiertoHist: null, bajando: null, enRevision: 0 };
  },
  computed: {
    // Controladora y servicio: los modelos son opcionales (se muestran si la ficha tiene). El resto: siempre.
    pideModelos() { return !!this.form && (!['controladora', 'servicio'].includes(this.form.type) || this.modelos.length > 0); },
    pideControladoras() { return !!this.form && !SOLO_MODELOS.includes(this.form.type); },
    // Dc8 — en edición, el tipo se cambia solo si no está publicado y entre tipos PDF; un Modelo 3D no cambia.
    tiposForm() {
      if (!this.form || !this.form.id) return TIPOS;
      return this.form.origType === 'modelo3d' ? TIPOS.filter((t) => t.v === 'modelo3d') : TIPOS.filter((t) => t.v !== 'modelo3d');
    },
    avisoTipo() {
      if (!this.form || !this.form.id) return '';
      if (this.form.origStatus === 'publicado') return 'Para cambiar el tipo, despublicá el manual primero.';
      if (this.form.origType === 'modelo3d') return 'Un modelo 3D no cambia de tipo.';
      return '';
    },
  },
  watch: { rev() { if (!this.form) this.cargar(); } },
  mounted() { this.cargar(); },
  methods: {
    hdr() { return { headers: { token: this.$store.state.auth.token } }; },
    mb(b) { return b ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : '—'; },
    fechaHora(t) { if (!t) return ''; const d = new Date(t); return d.toLocaleDateString('es-AR') + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); },
    tipoTxt(t) { return (TIPOS.find((x) => x.v === t) || {}).txt || 'Documento'; },
    nombreModelo(id) { const m = this.modelos.find((x) => x.modelId === id); return m ? [m.manufacturer, m.model].filter(Boolean).join(' ') : 'un modelo que ya no existe'; },
    nombrePerfil(id) { const p = this.perfiles.find((x) => x.profileId === id); return p ? [p.manufacturer, p.model].filter(Boolean).join(' ') : 'una controladora que ya no existe'; },
    cubreTxt(d) {
      const n = (d.coversModels || []).map(this.nombreModelo).concat((d.coversProfiles || []).map(this.nombrePerfil));
      return n.length ? n.join(', ') : 'nada';
    },
    // Aviso «no cubre ningún modelo» (Dc4): hoja de datos, partes y modelo 3D sin modelos; referencia solo si
    // no le queda ni modelo ni controladora (ajuste de Franco). Lo usan la lista y restaurar().
    sinCobertura(d) {
      const m = (d.coversModels || []).length, p = (d.coversProfiles || []).length;
      if (SOLO_MODELOS.includes(d.type)) return m === 0;
      if (d.type === 'referencia') return m === 0 && p === 0;
      return false;
    },
    porEstado(s) { return this.docs.filter((d) => d.status === s); },
    valorTxt(k, v) {
      if (k === 'type') return this.tipoTxt(v);   // Dc8 — «tipo: Manual de servicio → Manual de partes»
      if (k === 'coversModels') return (v || []).map(this.nombreModelo).join(', ') || 'ninguno';
      if (k === 'coversProfiles') return (v || []).map(this.nombrePerfil).join(', ') || 'ninguna';
      if (k === 'language') return IDIOMA[v] || v || 'sin dato';
      return v === '' || v == null ? 'vacío' : String(v);
    },
    // Historial en palabras de operador. Para una edición: «campo: antes → después», donde «después» es el valor
    // que tenía hasta la siguiente edición de ese campo (o el actual).
    histTxt(d, h) {
      if (h.action === 'alta') return 'subió el manual';
      if (h.action === 'estado') return `lo pasó de ${ESTADO[h.from] || h.from} a ${ESTADO[h.to] || h.to}`;
      if (h.action === 'borrado') return 'lo mandó a la papelera';
      if (h.action === 'restaurado') {
        const q = h.prev ? (h.prev.coversModels || []).length + (h.prev.coversProfiles || []).length : 0;
        return q ? `lo restauró (se quitaron de la cobertura ${q} modelo(s) o controladora(s) que ya no existen)` : 'lo restauró';
      }
      if (h.action === 'edicion') {
        const hist = d.history || [], i = hist.indexOf(h);
        return 'editó ' + Object.keys(h.prev || {}).map((k) => {
          const sig = hist.slice(i + 1).find((x) => x.action === 'edicion' && x.prev && k in x.prev);
          return `${CAMPO[k] || 'un dato'}: ${this.valorTxt(k, h.prev[k])} → ${this.valorTxt(k, sig ? sig.prev[k] : d[k])}`;
        }).join(' · ');
      }
      return 'cambió el manual';
    },
    ultimo(d) {
      const h = (d.history || []).slice(-1)[0];
      return h && h.action !== 'alta' ? `${this.histTxt(d, h)} (${h.byName || 'usuario'}, ${this.fechaHora(h.at)})` : '';
    },
    async cargar() {
      this.loading = true; this.error = '';
      const dt = encodeURIComponent(this.sheet.deviceType);
      try {
        const [rd, rm, rp] = await Promise.all([
          this.$axios.get(`/equipmentdocs?deviceType=${dt}${this.verPapelera ? '&deleted=1' : ''}`, this.hdr()),
          this.$axios.get(`/equipmentmodels?deviceType=${dt}`, this.hdr()),
          this.$axios.get(`/controllerprofiles?deviceType=${dt}`, this.hdr()),
        ]);
        this.docs = (rd.data && rd.data.data) || [];
        this.enRevision = (rd.data && rd.data.unpublished) || 0;   // Dc7: solo llega > 0 a quien no es superadmin
        this.modelos = (rm.data && rm.data.data) || [];
        this.perfiles = (rp.data && rp.data.data) || [];
      } catch (e) { this.docs = []; this.avisarError('No se pudieron cargar los manuales.'); }
      this.loading = false;
    },
    // Errores: línea en el formulario o la lista + tarjeta roja (mismo criterio que C1).
    avisarError(msg) { this.error = msg; this.$notify({ type: 'danger', icon: 'tim-icons icon-alert-circle-exc', message: msg }); },
    textoError(e, fallback) {
      const d = (e.response && e.response.data) || {};
      if (d.code === 'DOC_DUPLICATE') return `Ese archivo ya está cargado como «${d.title}».`;
      if (d.code === 'DOC_DELETED') return d.title ? `Ese archivo está en la papelera como «${d.title}».` : 'El manual está en la papelera: restauralo primero.';
      if (d.code === 'DOC_TOO_LARGE') return `El archivo supera el máximo permitido (${d.maxMb} MB).`;
      if (d.code === 'DOC_BAD_FORMAT') return `El archivo no es un ${this.form && this.form.type === 'modelo3d' ? 'modelo 3D' : 'PDF'} válido.`;
      if (d.code === 'DOC_PUBLISHED') return 'El manual está publicado: despublicalo antes de borrarlo.';
      if (d.code === 'DOC_BAD_TRANSITION') return 'Ese cambio de estado no está permitido.';
      if (d.code === 'DOC_NOT_DELETED') return 'El manual no está en la papelera.';
      if (d.code === 'DOC_TYPE_PUBLISHED') return 'El manual está publicado: despublicalo antes de cambiarle el tipo.';
      if (d.code === 'DOC_TYPE_FORMAT') return 'Un modelo 3D no puede pasar a otro tipo, ni otro tipo a modelo 3D.';
      if (d.code === 'DOC_BAD_COVERAGE') return { models: 'Para ese tipo, elegí al menos un modelo que cubra este manual.',
        profiles: 'Para ese tipo, elegí al menos una controladora que cubra este manual.',
        any: 'Para ese tipo, elegí al menos un modelo o una controladora.' }[d.need] || fallback;
      if (e.response && e.response.status === 403) return 'Solo un administrador puede hacer este cambio.';
      return fallback;
    },
    vacio() { return { id: null, origType: null, origStatus: null, type: 'especificaciones', file: null, title: '', docCode: '', edition: '', language: 'es', origin: '', coversModels: [], coversProfiles: [] }; },
    abrirAlta() { this.error = ''; this.restaurable = null; this.form = this.vacio(); },
    abrirEdicion(d) {
      this.error = ''; this.restaurable = null;
      this.form = { id: d._id, origType: d.type, origStatus: d.status, type: d.type, file: null, title: d.title, docCode: d.docCode || '', edition: d.edition || '', language: d.language || 'es',
        origin: d.origin || '', coversModels: [...(d.coversModels || [])], coversProfiles: [...(d.coversProfiles || [])] };
    },
    cerrarForm() { this.form = null; this.error = ''; this.restaurable = null; },
    elegirArchivo(ev) {
      const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
      if (!f) return;
      this.form.file = f;
      if (!this.form.title) this.form.title = f.name.replace(/\.[^.]+$/, '');
    },
    // Mismas reglas de cobertura que el servidor (validateDoc, equipmentdocs.js).
    validar() {
      const f = this.form;
      if (!f.id && !f.file) return 'Elegí el archivo.';
      if (!f.title.trim()) return 'Falta el título.';
      if (!f.id) {
        const ext = (f.file.name.split('.').pop() || '').toLowerCase();
        if (f.type === 'modelo3d' ? !['glb', 'ifc'].includes(ext) : ext !== 'pdf') return f.type === 'modelo3d' ? 'El modelo 3D tiene que ser un archivo .glb o .ifc.' : 'El archivo tiene que ser un PDF.';
      }
      if (SOLO_MODELOS.includes(f.type) && !f.coversModels.length) return 'Elegí al menos un modelo que cubra este manual.';
      if (['controladora', 'servicio'].includes(f.type) && !f.coversProfiles.length) return 'Elegí al menos una controladora que cubra este manual.';
      if (f.type === 'referencia' && !f.coversModels.length && !f.coversProfiles.length) return 'Elegí al menos un modelo o una controladora.';
      return '';
    },
    async guardar() {
      this.error = ''; this.restaurable = null;
      const err = this.validar(); if (err) { this.avisarError(err); return; }
      const f = this.form;
      // Solo se mandan las listas que corresponden al tipo (hoja de datos, partes y 3D no cubren controladoras).
      const datos = { title: f.title.trim(), docCode: f.docCode.trim(), edition: f.edition.trim(), language: f.language, origin: f.origin.trim(),
        coversModels: f.coversModels, coversProfiles: SOLO_MODELOS.includes(f.type) ? [] : f.coversProfiles };
      this.subiendo = true; this.progreso = 0;
      try {
        if (f.id) {
          const r = await this.$axios.put(`/equipmentdocs/${f.id}`, { doc: f.type !== f.origType ? { ...datos, type: f.type } : datos }, this.hdr());
          this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: r.data.unchanged ? 'No había cambios para guardar.' : `Manual «${datos.title}» actualizado.` });
        } else {
          const ext = f.file.name.split('.').pop().toLowerCase();
          const fd = new FormData();
          fd.append('meta', JSON.stringify({ ...datos, type: f.type, deviceType: this.sheet.deviceType, format: f.type === 'modelo3d' ? ext : 'pdf' }));   // meta ANTES que file (B3b)
          fd.append('file', f.file);
          await this.$axios.post('/equipmentdocs', fd, { ...this.hdr(), onUploadProgress: (p) => { if (p.total) this.progreso = Math.round((p.loaded / p.total) * 100); } });
          this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `Manual «${datos.title}» subido como borrador.` });
        }
        this.form = null; this.$emit('changed'); this.cargar();
      } catch (e) {
        const d = (e.response && e.response.data) || {};
        if (d.code === 'DOC_DELETED' && d.existingId) this.restaurable = { _id: d.existingId, title: d.title };
        this.avisarError(this.textoError(e, f.id ? 'No se pudo guardar el manual. Intentá de nuevo.' : 'No se pudo subir el manual. Revisá los datos e intentá de nuevo.'));
      }
      this.subiendo = false;
    },
    async cambiarEstado(d, to) {
      this.error = '';
      try {
        await this.$axios.put(`/equipmentdocs/${d._id}/status`, { status: to }, this.hdr());
        this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `«${d.title}» pasó a ${ESTADO[to]}.` });
        this.$emit('changed'); this.cargar();
      } catch (e) { this.avisarError(this.textoError(e, 'No se pudo cambiar el estado. Intentá de nuevo.')); }
    },
    async borrar(d) {
      try { await MessageBox.confirm(`«${d.title}» va a la papelera. Un administrador puede restaurarlo después.`, 'Borrar manual', { confirmButtonText: 'Borrar', cancelButtonText: 'Cancelar', type: 'warning' }); }
      catch (e) { return; }
      this.error = '';
      try {
        await this.$axios.delete(`/equipmentdocs/${d._id}`, this.hdr());
        this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `«${d.title}» está en la papelera.` });
        this.$emit('changed'); this.cargar();
      } catch (e) { this.avisarError(this.textoError(e, 'No se pudo borrar el manual. Intentá de nuevo.')); }
    },
    async restaurar(d) {
      this.error = '';
      try {
        const r = await this.$axios.put(`/equipmentdocs/${d._id}/restore`, {}, this.hdr());
        const q = (r.data.removed.models || []).length + (r.data.removed.profiles || []).length;
        this.$notify({ type: 'success', icon: 'tim-icons icon-check-2', message: `«${d.title}» restaurado${q ? `; se quitaron de su cobertura ${q} modelo(s) o controladora(s) que ya no existen` : ''}.` });
        if (this.sinCobertura(r.data.data)) {
          this.$notify({ type: 'warning', icon: 'tim-icons icon-alert-circle-exc', message: 'Este manual no cubre ningún modelo: editá su cobertura.' });
        }
        this.form = null; this.restaurable = null; this.verPapelera = false; this.$emit('changed'); this.cargar();
      } catch (e) { this.avisarError(this.textoError(e, 'No se pudo restaurar el manual. Intentá de nuevo.')); }
    },
    // Descarga con el header `token` (checkAuth): axios + blob, patrón AlarmTrendChart.vue:402-414.
    async descargar(d) {
      this.bajando = d._id;
      try {
        const r = await this.$axios.get(`/equipmentdocs/${d._id}/file`, { ...this.hdr(), responseType: 'blob' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(r.data);
        a.download = (d.file && d.file.filename) || `${d.title}.${d.format}`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } catch (e) { this.avisarError('No se pudo descargar el manual.'); }
      this.bajando = null;
    },
  },
};
</script>

<style scoped>
/* Sin flex-basis en los hijos de la columna (lección de C1: estiraba los bloques a lo alto). */
.ed { display: flex; flex-direction: column; gap: 8px; }
.ed-small { font-size: 12.5px; margin: 0; }
.ed-bar { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.ed-switch { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 13px; }
.ed-h { margin: 8px 0 0; font-size: 14px; font-weight: 700; }
.ed-form { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid rgba(128, 128, 128, .3); border-radius: 10px; }
.ed-row { display: flex; flex-wrap: wrap; gap: 10px; }
.ed-fld { flex: 1 1 160px; min-width: 0; }
.ed-fld--w { flex: 2 1 240px; }
.ed-blk { min-width: 0; }
.ed-form label { margin-bottom: 4px; }
.ed-file { display: flex; align-items: center; gap: 10px; min-width: 0; }
.ed-file /deep/ .btn { white-space: nowrap; flex-shrink: 0; }   /* «Elegir archivo» no se parte (revisión de C2) */
.ed-file__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ed-chk { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 13px; }
.ed-chk__i { display: inline-flex; align-items: center; gap: 5px; margin: 0; }
.ed-prog { display: flex; align-items: center; gap: 8px; }
.ed-prog__bar { height: 6px; border-radius: 3px; background: #1d8cf8; transition: width .2s; }
.ed-item { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 10px 12px; border: 1px solid rgba(128, 128, 128, .3); border-radius: 10px; }
.ed-item__t { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.ed-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ed-btns { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-width: 45%; }
.ed-hist { margin-top: 4px; padding: 6px 8px; border-left: 2px solid rgba(128, 128, 128, .4); display: flex; flex-direction: column; gap: 2px; }
.ed-actions { display: flex; gap: 8px; justify-content: flex-end; }
</style>
