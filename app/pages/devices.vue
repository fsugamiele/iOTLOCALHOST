<template>
  <div>
    <!-- FORM ADD DEVICE — DEC-REF-98 D-2 (#73): alta Wanomi 3.0.
         Retirados el wizard Provision y el alta Tasmota (legacy IoTiX —
         la rama backend queda para los equipos en campo). El alta es:
         nombre + template (con su ficha) + sitio + guardar-en-BD. -->
    <div class="row">
      <card>
        <div slot="header">
          <h4 class="card-title">Nuevo dispositivo</h4>
        </div>

        <div class="row">
          <div class="col-6">
            <base-input
              label="Nombre del dispositivo"
              type="text"
              placeholder="Ej: Grupo electrógeno principal"
              v-model="newDevice.name"
            ></base-input>
          </div>

          <!-- spec_modelos_documentos_equipo B6 (P1 · Q1) — el alta elige ficha → modelo; el template sale
               solo del deviceType de la ficha (desplegable solo si hay más de uno). El backend sigue tomando
               el deviceType del template (DEC-REF-91/92). -->
          <div class="col-6">
            <label>Ficha (tipo de equipo)</label>
            <el-select v-model="altaFicha" placeholder="Elegir ficha" class="select-primary" style="width:100%">
              <!-- spec_documentacion_fichas_f2c C3 — etiqueta sin deviceType (regla de UI): ver computed fichasAlta. -->
              <el-option v-for="o in fichasAlta" :key="o.deviceType" class="text-dark" :value="o.deviceType" :label="o.label"></el-option>
            </el-select>
          </div>
        </div>
        <div class="row" v-if="altaFicha">
          <div class="col-6">
            <label>Modelo</label>
            <!-- Q1: ficha con modelos → obligatorio, sin opción vacía. Sin modelos → transitorio hasta F2c («Crear modelo»). -->
            <el-select v-if="altaModels.length" v-model="altaModelo" placeholder="Elegir modelo" class="select-primary" style="width:100%">
              <el-option v-for="m in altaModels" :key="m.modelId" class="text-dark" :value="m.modelId"
                :label="m.model + (m.docStatus ? ' · documentación ' + m.docStatus.status : '')"></el-option>
            </el-select>
            <template v-else>
              <el-select value="" disabled class="select-primary" style="width:100%" placeholder="Sin modelo · documentación pendiente"></el-select>
              <!-- spec_documentacion_fichas_f2c C3 (Qc3 · respuesta 1 del candado): el superadmin crea el modelo desde
                   el alta; el resto sigue como en Q1 de F2b, con el texto para pedirlo. -->
              <base-button v-if="isSuperadmin" type="primary" size="sm" class="mt-2" @click="crearModeloModal = true">+ Crear modelo</base-button>
              <small v-else class="text-muted d-block mt-1">Pedí al administrador que cree el modelo.</small>
            </template>
          </div>
          <div class="col-6">
            <base-input label="N° de serie (opcional)" v-model="altaSerie" :disabled="!altaModelo"
              :placeholder="altaModelo ? 'Como figura en la placa' : 'Elegí un modelo primero'"></base-input>
          </div>
          <div class="col-12" v-if="templatesDeFicha.length > 1">
            <label>Template</label>
            <el-select v-model="selectedIndexTemplate" placeholder="Elegir template" class="select-primary" style="width:100%">
              <el-option v-for="t in templatesDeFicha" :key="t.tpl._id" class="text-dark" :value="t.index" :label="t.tpl.name"></el-option>
            </el-select>
          </div>
          <div class="col-12" v-else-if="!templatesDeFicha.length">
            <small class="text-warning">{{ avisoSinTemplate }}</small>
          </div>
        </div>

        <!-- DEC-REF-110 — dispositivo simulado: nace firmwareType='wanomi-sim'
             y el simulador lo toma en su próximo poll (si su deviceType es un
             rol simulable: SEC/GEN/ATS/cummins-pcc/ELTEK). -->
        <div class="row">
          <div class="col-12" style="display:flex; align-items:center; gap:10px; margin-bottom:6px">
            <base-switch v-model="newDevice.simulated" on-text="Sí" off-text="No"></base-switch>
            <span style="font-size:13px">Dispositivo simulado <small class="text-muted">(recibe datos del simulador)</small></span>
          </div>
        </div>

        <div class="row">
          <div class="col-12">
            <p class="text-muted" style="font-size:12px">
              El sitio se asigna después desde la tabla (ícono <i class="tim-icons icon-pin"></i>).
              El guardado de datos en BD arranca prendido y se controla con el interruptor de la tabla.
            </p>
          </div>
        </div>

        <div class="row pull-right">
          <div class="col-12">
            <base-button @click="createNewDevice()" type="primary" class="mb-3" size="lg" :disabled="creating">
              <i class="fa" :class="creating ? 'fa-spinner fa-spin' : 'fa-plus'" style="margin-right:6px"></i>
              {{ creating ? 'Creando...' : 'Agregar' }}
            </base-button>
          </div>
        </div>
      </card>
    </div>

    <!-- DEVICES TABLE -->
    <div class="row">
      <card>
        <div slot="header">
          <h4 class="card-title">Devices</h4>
        </div>

        <el-table :data="$store.state.devices">
          <el-table-column label="#" min-width="50" align="center">
            <div slot-scope="{ row, $index }">{{ $index + 1 }}</div>
          </el-table-column>

          <el-table-column prop="name" label="Name"></el-table-column>
          <el-table-column prop="dId" label="Device Id"></el-table-column>
          <el-table-column prop="password" label="Password"></el-table-column>
          <el-table-column prop="templateName" label="Template"></el-table-column>
          <el-table-column label="Sitio" width="130">
            <template slot-scope="{ row }">
              <code v-if="row.siteId" style="font-size:11px">{{ row.siteId }}</code>
              <span v-else class="text-muted" style="font-size:12px">—</span>
            </template>
          </el-table-column>
          <!-- Legacy: devices tasmota creados antes de DEC-REF-98 D-2 se
               siguen mostrando como lo que son; ya no se crean nuevos. -->
          <el-table-column label="Type" width="110">
            <template slot-scope="{ row }">
              <span v-if="row.firmwareType === 'tasmota'" style="background:#1d8cf8;color:#fff;border-radius:8px;padding:2px 8px;font-size:11px">Tasmota (legacy)</span>
              <span v-else-if="row.firmwareType === 'wanomi-sim'" style="background:#ff8d72;color:#fff;border-radius:8px;padding:2px 8px;font-size:11px">Simulado</span>
              <span v-else style="background:#00f2c3;color:#1a1a2e;border-radius:8px;padding:2px 8px;font-size:11px">Wanomi</span>
            </template>
          </el-table-column>

          <el-table-column label="Acciones" width="240">
            <div slot-scope="{ row }">
              <el-tooltip content="Guardar datos en BD" style="margin-right:10px">
                <i
                  class="fas fa-database"
                  :class="{
                    'text-success': row.saverRule && row.saverRule.status,
                    'text-dark': !row.saverRule || !row.saverRule.status
                  }"
                ></i>
              </el-tooltip>

              <el-tooltip content="Guardar datos en BD (on/off)">
                <base-switch
                  @click="updateSaverRuleStatus(row.saverRule)"
                  :value="row.saverRule && row.saverRule.status"
                  type="primary"
                  on-text="On"
                  off-text="Off"
                ></base-switch>
              </el-tooltip>

              <el-tooltip :content="row.siteId ? 'Cambiar / quitar sitio' : 'Asociar a sitio'" effect="light" :open-delay="300" placement="top" style="margin-left:10px">
                <base-button
                  type="warning"
                  icon
                  size="sm"
                  class="btn-link"
                  @click="openBindModal(row)"
                >
                  <i class="tim-icons icon-pin"></i>
                </base-button>
              </el-tooltip>

              <!-- DEC-REF-115 (#85) — override de autonomía por equipo
                   instalado (el tanque es de la instalación, no del modelo). -->
              <el-tooltip content="Autonomía — tanque/consumo de ESTE equipo" effect="light" :open-delay="300" placement="top">
                <base-button
                  type="info"
                  icon
                  size="sm"
                  class="btn-link"
                  @click="openAutonomyModal(row)"
                >
                  <i class="fas fa-gas-pump"></i>
                </base-button>
              </el-tooltip>

              <!-- spec_cascada_ficha C3 — parámetros de la INSTALACIÓN (Vn batería, P_nom) -->
              <el-tooltip content="Parámetros de instalación — tensión de batería, potencia" effect="light" :open-delay="300" placement="top">
                <base-button
                  :type="row.refParams && Object.keys(row.refParams).length ? 'success' : 'info'"
                  icon
                  size="sm"
                  class="btn-link"
                  @click="openRefModal(row)"
                >
                  <i class="fas fa-sliders-h"></i>
                </base-button>
              </el-tooltip>

              <el-tooltip content="Delete" effect="light" :open-delay="300" placement="top">
                <base-button
                  type="danger"
                  icon
                  size="sm"
                  class="btn-link"
                  @click="deleteDevice(row)"
                >
                  <i class="tim-icons icon-simple-remove"></i>
                </base-button>
              </el-tooltip>
            </div>
          </el-table-column>
        </el-table>
      </card>
    </div>

    <!-- CREDENCIALES DEL DEVICE CREADO (DEC-REF-98 D-2): reemplazo honesto
         del wizard — dId + password se muestran UNA vez; la provisión
         física del equipo es manual (fuera de la plataforma). -->
    <el-dialog
      title="Dispositivo creado — credenciales"
      :visible.sync="credentialsModal"
      width="520px"
      :close-on-click-modal="false"
    >
      <p class="text-muted mb-3">
        Guardá estas credenciales — la contraseña no se vuelve a mostrar.
        Se configuran en el equipo junto con la red WiFi.
      </p>

      <div class="provision-field">
        <label>Device ID</label>
        <div class="provision-value">
          <code>{{ createdCredentials.dId }}</code>
          <base-button type="info" size="sm" @click="copyToClipboard(createdCredentials.dId)">
            <i class="fas fa-copy"></i>
          </base-button>
        </div>
      </div>

      <div class="provision-field">
        <label>Device Password</label>
        <div class="provision-value">
          <code>{{ createdCredentials.password }}</code>
          <base-button type="info" size="sm" @click="copyToClipboard(createdCredentials.password)">
            <i class="fas fa-copy"></i>
          </base-button>
        </div>
      </div>

      <span slot="footer">
        <base-button type="primary" @click="credentialsModal = false">Listo</base-button>
      </span>
    </el-dialog>

    <!-- DEC-REF-115 (#85) — OVERRIDE DE AUTONOMÍA por equipo instalado:
         tanque/consumo de ESTE device (pisa parcial a la ficha). -->
    <el-dialog
      :title="autonomyDevice ? 'Autonomía de ' + autonomyDevice.name + ' (' + autonomyDevice.dId + ')' : ''"
      :visible.sync="autonomyModal"
      width="480px"
      append-to-body
    >
      <div v-if="autonomyDevice">
        <p class="text-muted" style="font-size:12px">
          La plataforma calcula <code>autonomy_hours</code> con los parámetros de la ficha del equipo.
          Acá se ajustan <b>solo para este equipo instalado</b> (p.ej. si su tanque difiere del estándar
          del modelo). Con los campos vacíos, "Heredar ficha" quita el ajuste.
        </p>
        <div class="row">
          <div class="col-6 form-group">
            <label>Capacidad del tanque (L)</label>
            <base-input v-model="autonomyForm.tankCapacity" placeholder="ej. 250" type="number" />
          </div>
          <div class="col-6 form-group">
            <label>Consumo (L/h)</label>
            <base-input v-model="autonomyForm.consumptionLph" placeholder="ej. 3.46" type="number" />
          </div>
        </div>
      </div>
      <span slot="footer">
        <base-button type="secondary" @click="autonomyModal = false">Cancelar</base-button>
        <base-button
          v-if="autonomyDevice && autonomyDevice.autonomy"
          type="danger"
          @click="saveAutonomy(null)"
          :disabled="autonomyLoading"
        >
          Heredar ficha
        </base-button>
        <base-button
          type="primary"
          @click="saveAutonomy({ tankCapacity: Number(autonomyForm.tankCapacity), consumptionLph: Number(autonomyForm.consumptionLph) })"
          :disabled="!(Number(autonomyForm.tankCapacity) > 0) || !(Number(autonomyForm.consumptionLph) > 0) || autonomyLoading"
        >
          <i class="fa" :class="autonomyLoading ? 'fa-spinner fa-spin' : 'fa-check'" style="margin-right:6px"></i>Guardar
        </base-button>
      </span>
    </el-dialog>

    <!-- spec_cascada_ficha C3 — PARÁMETROS DE INSTALACIÓN del equipo (device.refParams).
         Los usan los umbrales relativos de la ficha (batería 12/24 V) y las reglas por
         referencia (p.ej. carga > 90 % de la potencia nominal). Vacío = valor de la ficha. -->
    <!-- spec_documentacion_fichas_f2c C3 — «Crear modelo» dentro del alta (reusa ModelForm.vue de C1). -->
    <el-dialog title="Crear modelo" :visible.sync="crearModeloModal" width="640px" append-to-body>
      <model-form v-if="crearModeloModal && fichaAlta" :key="altaFicha" :sheet="fichaAlta" :is-superadmin="isSuperadmin"
        :model="null" @saved="modeloCreado" @cancel="crearModeloModal = false" />
    </el-dialog>

    <el-dialog
      :title="refDevice ? 'Parámetros de instalación de ' + refDevice.name + ' (' + refDevice.dId + ')' : ''"
      :visible.sync="refModal"
      width="480px"
      append-to-body
    >
      <div v-if="refDevice">
        <p class="text-muted" style="font-size:12px">
          Datos de <b>este equipo instalado</b>. Las alarmas se ajustan solas: por ejemplo, con batería de
          24 V los umbrales de la ficha (definidos para 12 V) se escalan ×2. Campo vacío = se usa el valor
          por defecto de la ficha.
        </p>
        <!-- spec_modelos_documentos_equipo B6 — modelo y serie del equipo instalado (PUT /device/identity). -->
        <div class="row">
          <div class="col-6 form-group">
            <label>Modelo</label>
            <select v-model="refForm.equipmentModelId" class="form-control">
              <option v-if="!refModelos.length" value="">Sin modelo · documentación pendiente</option>
              <option v-for="m in refModelos" :key="m.modelId" :value="m.modelId">{{ m.model }}</option>
            </select>
            <small v-if="avisoControladora" class="text-warning">{{ avisoControladora }}</small>
          </div>
          <div class="col-6 form-group">
            <label>N° de serie</label>
            <base-input v-model="refForm.serialNumber" :disabled="!refForm.equipmentModelId" placeholder="opcional" />
          </div>
        </div>
        <div class="row">
          <div class="col-6 form-group">
            <label>Tensión nominal de batería de arranque</label>
            <select v-model="refForm.battery_nominal_v" class="form-control">
              <option value="">Por defecto (12 V)</option>
              <option :value="12">12 V</option>
              <option :value="24">24 V</option>
            </select>
          </div>
          <div class="col-6 form-group">
            <label>Potencia nominal del grupo (kW)</label>
            <base-input v-model="refForm.rated_kw" placeholder="ej. 20" type="number" />
          </div>
        </div>
        <!-- spec L1 — tecnología del banco de baterías (planta DC): elige el juego de umbrales de la ficha. -->
        <div class="form-group">
          <label>Baterías de la planta</label>
          <select v-model="refForm.batteryTech" class="form-control">
            <option value="">Sin dato (umbrales de plomo-ácido de la ficha)</option>
            <option value="vrla">Plomo-ácido (VRLA)</option>
            <option value="lifepo4">Litio (LiFePO4)</option>
          </select>
          <small class="text-muted">Con litio se usan los valores de la ficha para litio donde los haya (estándar Claro: aviso 50 V, crítica 46,5 V).</small>
        </div>
        <!-- spec_perfiles_controladora (Qp6) — modelo de controladora y umbrales propios del equipo. -->
        <div class="form-group">
          <label>Controladora</label>
          <select v-model="refForm.profileId" class="form-control" @change="cargarPerfil(refForm.profileId)">
            <option value="">Sin perfil (umbrales genéricos de la ficha)</option>
            <option v-for="p in perfilesDelModelo" :key="p.profileId" :value="p.profileId">{{ p.manufacturer }} {{ p.model }}</option>
          </select>
          <small v-if="!perfiles.length" class="text-muted">No hay perfiles cargados para este tipo de equipo.</small>
        </div>
        <template v-if="perfil">
          <p class="text-muted" style="font-size:12px;margin-bottom:6px">
            Umbrales del fabricante para este modelo. Si la controladora de <b>este</b> equipo está configurada distinta
            (menú de la controladora), cargá el valor y manda ese.
          </p>
          <div v-for="l in refForm.limites" :key="l.k" class="row" style="align-items:center;margin-bottom:6px">
            <div class="col-7" style="font-size:13px">{{ l.etiqueta }} · fabricante {{ l.fabricante }} {{ l.unit }}</div>
            <div class="col-5"><base-input v-model="l.propio" :placeholder="'propio (' + l.unit + ')'" type="number" /></div>
          </div>
          <div v-if="perfil.install && perfil.install.length" style="font-size:12px">
            <b>Requisitos de instalación</b>
            <ul style="padding-left:18px;margin:4px 0 0"><li v-for="(x, i) in perfil.install" :key="i">{{ x }}</li></ul>
          </div>
        </template>
      </div>
      <span slot="footer">
        <base-button type="secondary" @click="refModal = false">Cancelar</base-button>
        <base-button type="primary" @click="saveRefParams()" :disabled="refLoading || !refFormValid">
          <i class="fa" :class="refLoading ? 'fa-spinner fa-spin' : 'fa-check'" style="margin-right:6px"></i>Guardar
        </base-button>
      </span>
    </el-dialog>

    <!-- BIND DEVICE ↔ SITE MODAL (DEC-REF-97) -->    <el-dialog
      :title="bindDevice ? 'Sitio de ' + bindDevice.name + ' (' + bindDevice.dId + ')' : ''"
      :visible.sync="bindModal"
      width="480px"
      append-to-body
    >
      <div v-if="bindDevice">
        <p v-if="bindDevice.siteId" class="text-muted" style="font-size:12px">
          Actualmente asociado a <code style="font-size:11px">{{ bindDevice.siteId }}</code>.
          Elegir otro sitio lo reasigna; "Quitar del sitio" lo deja sin sitio.
        </p>
        <label class="control-label">Sitio</label>
        <el-select
          v-model="bindSiteCode"
          class="select-primary"
          placeholder="Elegir sitio"
          style="width:100%"
          filterable
        >
          <el-option
            v-for="s in sites"
            :key="s.siteCode"
            :value="s.siteCode"
            :label="(s.nombre || s.siteCode) + ' (' + s.siteCode + ')'"
          />
        </el-select>
      </div>
      <span slot="footer">
        <base-button type="secondary" @click="bindModal = false">Cancelar</base-button>
        <base-button
          v-if="bindDevice && bindDevice.siteId"
          type="danger"
          @click="unbindSite"
          :disabled="bindLoading"
        >
          Quitar del sitio
        </base-button>
        <base-button
          type="primary"
          @click="bindSite"
          :disabled="!bindSiteCode || bindSiteCode === (bindDevice && bindDevice.siteId) || bindLoading"
        >
          <i class="fa" :class="bindLoading ? 'fa-spinner fa-spin' : 'fa-link'" style="margin-right:6px"></i>
          Asociar
        </base-button>
      </span>
    </el-dialog>

  </div>
</template>


<script>
import { Table, TableColumn } from "element-ui";
import { Select, Option } from "element-ui";
import { Dialog, MessageBox } from "element-ui";
import ModelForm from "@/components/fichas/ModelForm.vue";   // spec_documentacion_fichas_f2c C3

export default {
  middleware: "authenticated",
  components: {
    [Table.name]: Table,
    [TableColumn.name]: TableColumn,
    [Option.name]: Option,
    [Select.name]: Select,
    [Dialog.name]: Dialog,
    ModelForm,
  },
  data() {
    return {
      templates: [],
      selectedIndexTemplate: null,
      // spec_modelos_documentos_equipo B6 — alta ficha → modelo → template
      sheets: [], altaFicha: "", altaModels: [], altaModelo: "", altaSerie: "",
      crearModeloModal: false,   // spec_documentacion_fichas_f2c C3
      creating: false,
      newDevice: {
        name: "",
        templateId: "",
        templateName: "",
        simulated: false   // DEC-REF-110 — marca firmwareType='wanomi-sim' (lo toma el simulador)
      },
      // Credenciales post-alta (DEC-REF-98 D-2)
      credentialsModal: false,
      createdCredentials: { dId: "", password: "" },

      // DEC-REF-97 — bind device ↔ site
      sites: [],
      bindModal: false,
      bindDevice: null,
      bindSiteCode: "",
      bindLoading: false,

      // DEC-REF-115 (#85) — override de autonomía por equipo instalado
      autonomyModal: false,
      autonomyDevice: null,
      autonomyForm: { tankCapacity: "", consumptionLph: "" },
      autonomyLoading: false,
      // spec_cascada_ficha C3 — parámetros de instalación
      refModal: false,
      refDevice: null,
      refForm: { battery_nominal_v: "", rated_kw: "", profileId: "", limites: [], equipmentModelId: "", serialNumber: "" },
      refModelos: [],
      perfiles: [],
      perfil: null,
      refLoading: false
    };
  },
  mounted() {
    this.getTemplates();
    this.getSheets();
    this.getSites();
  },
  // keep-alive (layouts/default.vue): al VOLVER a esta pestaña no corre mounted();
  // se recargan los datos para no mostrar valores viejos (ej. ficha editada en otra).
  // El primer activated() viene pegado al mount → se saltea con _kaSeen.
  activated() {
    if (!this._kaSeen) { this._kaSeen = true; return; }
    this.$store.dispatch("getDevices");
    this.getTemplates();
    this.getSheets();
    this.getSites();
  },
  computed: {
    // C3 — mismo cálculo que pages/fichas.vue:519-522 (devices.vue no lo tenía).
    isSuperadmin() {
      const grants = (this.$store.state.auth && this.$store.state.auth.userData && this.$store.state.auth.userData.grants) || [];
      return grants.some((g) => g.role === "superadmin");
    },
    // C3 — la ficha elegida en el alta (ModelForm necesita fabricante y si lleva controladora).
    fichaAlta() { return this.sheets.find((s) => s.deviceType === this.altaFicha) || null; },
    // C3 (Franco) — etiqueta de la ficha en el alta: fabricante + modelo, nunca el deviceType; vacío → «Ficha sin
    // nombre». Si dos coinciden se agrega la categoría (la de la tabla de /fichas); si aun así coinciden, « (1)», « (2)».
    fichasAlta() {
      const CAT = { energia: "Energía y red", grupo: "Grupo y combustible", seguridad: "Seguridad física", infraestructura: "Infraestructura" };
      const base = (s) => [s.manufacturer, s.model].filter(Boolean).join(" ") || "Ficha sin nombre";
      const contar = (arr) => arr.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
      let opts = this.sheets.map((s) => ({ deviceType: s.deviceType, label: base(s), cat: CAT[s.domain] || "sin categoría" }));
      const n1 = contar(opts.map((o) => o.label));
      opts = opts.map((o) => (n1.get(o.label) > 1 ? { ...o, label: `${o.label} · ${o.cat}` } : o));
      const n2 = contar(opts.map((o) => o.label)), visto = new Map();
      return opts.map((o) => {
        if (n2.get(o.label) < 2) return o;
        const i = (visto.get(o.label) || 0) + 1; visto.set(o.label, i);
        return { ...o, label: `${o.label} (${i})` };
      });
    },
    // spec_cascada_ficha C3 — rated_kw vacío o > 0 (batería viene de un select).
    refFormValid() {
      const k = this.refForm.rated_kw;
      return k === "" || k === null || Number(k) > 0;
    },
    // C3 (Franco) — aviso de ficha sin template, sin el deviceType (regla de UI); el texto depende del rol.
    avisoSinTemplate() {
      return this.isSuperadmin
        ? "Esta ficha todavía no tiene un template: creá uno en Templates."
        : "Esta ficha todavía no está lista para dar de alta equipos: pedí al administrador que cree su template.";
    },
    // B6 — templates del deviceType de la ficha elegida, con su índice en `templates` (lo usa createNewDevice).
    templatesDeFicha() {
      return this.templates.map((tpl, index) => ({ tpl, index })).filter((x) => x.tpl.deviceType === this.altaFicha);
    },
    // B6 — con modelo elegido y lista no vacía, solo las controladoras que el modelo admite (D1).
    perfilesDelModelo() {
      const m = this.refModelos.find((x) => x.modelId === this.refForm.equipmentModelId);
      const ok = m && (m.controllerProfiles || []).length ? m.controllerProfiles : null;
      return ok ? this.perfiles.filter((p) => ok.includes(p.profileId)) : this.perfiles;
    },
    // B6 — modelo elegido en el modal y aviso si no admite la controladora que el equipo tiene hoy.
    modeloElegido() {
      return this.refModelos.find((x) => x.modelId === this.refForm.equipmentModelId) || null;
    },
    avisoControladora() {
      const actual = this.refDevice && this.refDevice.profileId;
      const m = this.modeloElegido;
      if (!actual || !m || !(m.controllerProfiles || []).length || m.controllerProfiles.includes(actual)) return "";
      return `La controladora actual (${this.nombrePerfil(actual)}) no corresponde a este modelo: al guardar se te va a pedir quitarla.`;
    },
  },
  watch: {
    // B6 — al cambiar de ficha: modelos de esa ficha, limpiar modelo/serie y elegir el template si hay uno solo.
    async altaFicha(dt) {
      this.altaModelo = ""; this.altaSerie = ""; this.altaModels = []; this.selectedIndexTemplate = null;
      if (!dt) return;
      this.altaModels = await this.getModelos(dt);
      if (this.templatesDeFicha.length === 1) this.selectedIndexTemplate = this.templatesDeFicha[0].index;
    },
    altaModelo(v) { if (!v) this.altaSerie = ""; },
  },
  methods: {

    // ── spec_modelos_documentos_equipo B6 — fichas y modelos para el alta y el modal ──
    async getSheets() {
      try {
        const r = await this.$axios.get("/equipmentsheet", { headers: { token: this.$store.state.auth.token } });
        this.sheets = (r.data && r.data.data) || [];
      } catch (e) { console.log("[Devices] getSheets error:", e); }
    },
    // B6 — nombre visible de una controladora (nunca el profileId): sale de la lista ya cargada en el modal.
    nombrePerfil(pid) {
      const p = this.perfiles.find((x) => x.profileId === pid);
      return p ? [p.manufacturer, p.model].filter(Boolean).join(" ") : "otra controladora";
    },
    // C3 — el modelo recién creado queda elegido. Desde ahora la ficha tiene modelos: el modelo es obligatorio (Q1).
    async modeloCreado(m) {
      this.crearModeloModal = false;
      this.altaModels = await this.getModelos(this.altaFicha);
      this.altaModelo = m.modelId;
    },
    async getModelos(deviceType) {
      try {
        const r = await this.$axios.get(`/equipmentmodels?deviceType=${encodeURIComponent(deviceType || "")}`, { headers: { token: this.$store.state.auth.token } });
        return (r.data && r.data.data) || [];
      } catch (e) { return []; }
    },

    // ── Bind device ↔ site (DEC-REF-97) ───────────────────────────

    async getSites() {
      // Los sitios son dato de referencia para el selector; si falla, el
      // resto de la página sigue operando.
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        const res = await this.$axios.get("/site", axiosHeaders);
        if (res.data.status == "success") {
          this.sites = res.data.data;
        }
      } catch (error) {
        console.log("[Devices] getSites error:", error);
      }
    },

    openBindModal(device) {
      this.bindDevice = device;
      this.bindSiteCode = device.siteId || "";
      this.bindModal = true;
    },

    // ── DEC-REF-115 (#85) — override de autonomía por equipo instalado ──
    openAutonomyModal(device) {
      this.autonomyDevice = device;
      const a = device.autonomy || {};
      this.autonomyForm = {
        tankCapacity:   a.tankCapacity != null ? a.tankCapacity : "",
        consumptionLph: a.consumptionLph != null ? a.consumptionLph : "",
      };
      this.autonomyModal = true;
    },

    // ── spec_cascada_ficha C3 — parámetros de instalación (device.refParams) ──
    openRefModal(device) {
      this.refDevice = device;
      const r = device.refParams || {};
      this.refForm = {
        battery_nominal_v: r.battery_nominal_v != null ? r.battery_nominal_v : "",
        rated_kw: r.rated_kw != null ? r.rated_kw : "",
        profileId: device.profileId || "",
        batteryTech: device.batteryTech || "",
        limites: [],
        equipmentModelId: device.equipmentModelId || "",
        serialNumber: device.serialNumber || "",
      };
      this.perfiles = []; this.perfil = null; this.refModelos = [];
      this.refModal = true;
      this.cargarPerfiles(device);
      this.getModelos(device.deviceType).then((ms) => { this.refModelos = ms; });
    },

    // spec_perfiles_controladora (Qp6) — perfiles del tipo del equipo y límites del elegido.
    async cargarPerfiles(device) {
      const h = { headers: { token: this.$store.state.auth.token } };
      try {
        const r = await this.$axios.get(`/controllerprofiles?deviceType=${encodeURIComponent(device.deviceType || "")}`, h);
        this.perfiles = (r.data && r.data.data) || [];
      } catch (e) { this.perfiles = []; }
      if (this.refForm.profileId) this.cargarPerfil(this.refForm.profileId);
    },
    async cargarPerfil(pid) {
      this.perfil = null; this.refForm.limites = [];
      if (!pid) return;
      try {
        const r = await this.$axios.get(`/controllerprofiles/${encodeURIComponent(pid)}`, { headers: { token: this.$store.state.auth.token } });
        const p = (r.data && r.data.data) || null;
        this.perfil = p;
        const own = (this.refDevice && this.refDevice.limitOverrides) || [];
        const KIND = { warning: "aviso", trip: "parada" };
        this.refForm.limites = ((p && p.limits) || []).map((l) => {
          const o = own.find((x) => x.variable === l.variable && x.kind === l.kind);
          return { k: `${l.variable}|${l.kind}|${l.op}`, variable: l.variable, kind: l.kind, op: l.op, unit: l.unit || "",
            etiqueta: `${l.variable} (${KIND[l.kind] || l.kind})`, fabricante: l.value, propio: o ? o.value : "" };
        });
      } catch (e) { this.perfil = null; }
    },

    async saveRefParams() {
      if (this.refLoading || !this.refDevice) return;
      this.refLoading = true;
      const dId = this.refDevice.dId;
      // Vacío → null (borra el parámetro: vuelve al valor de la ficha).
      const refParams = {};
      for (const k of ["battery_nominal_v", "rated_kw"]) {
        const v = this.refForm[k];
        refParams[k] = v === "" || v === null || v === undefined ? null : Number(v);
      }
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        // B6 — modelo/serie primero (PUT /device/identity); si la controladora asignada no es del modelo
        // nuevo (409 PROFILE_MISMATCH) se pide confirmación y se reintenta con clearProfile.
        const identCambio = (this.refForm.equipmentModelId || "") !== (this.refDevice.equipmentModelId || "")
          || (this.refForm.serialNumber || "").trim() !== (this.refDevice.serialNumber || "");
        if (identCambio) {
          const body = { dId, equipmentModelId: this.refForm.equipmentModelId || null, serialNumber: (this.refForm.serialNumber || "").trim() || null };
          try { await this.$axios.put("/device/identity", body, axiosHeaders); }
          catch (err) {
            const d = err.response && err.response.data;
            if (!(d && d.code === "PROFILE_MISMATCH")) throw err;
            // Texto armado en la UI con nombres visibles (no el error del servidor: trae IDs y términos internos).
            const m = this.modeloElegido;
            const quitada = this.refDevice.profileId;
            const admite = ((m && m.controllerProfiles) || []).map((pid) => this.nombrePerfil(pid)).join(", ");
            const texto = `La controladora asignada (${this.nombrePerfil(quitada)}) no corresponde al modelo ${m ? m.model : ""}, que admite ${admite}. ` +
              "Si seguís, se quita la controladora del equipo junto con sus umbrales propios.";
            try {
              await MessageBox.confirm(texto, "La controladora no corresponde al modelo",
                { confirmButtonText: "Quitar controladora y guardar", cancelButtonText: "Cancelar", type: "warning" });
            } catch (e) { return; }
            await this.$axios.put("/device/identity", { ...body, clearProfile: true }, axiosHeaders);
            // Si en el modal ya se eligió una controladora admitida, se conserva (se asigna abajo con /device/profile).
            if (this.refForm.profileId === quitada) { this.refForm.profileId = ""; this.refForm.limites = []; }
            this.refDevice = { ...this.refDevice, profileId: undefined, limitOverrides: undefined };
          }
        }
        const res = await this.$axios.put("/device/refparams", { dId, refParams, batteryTech: this.refForm.batteryTech || null }, axiosHeaders);
        if (res.data.status == "success") {
          // spec_perfiles_controladora — controladora + umbrales propios del equipo.
          const limitOverrides = this.refForm.limites.filter((l) => l.propio !== "" && l.propio !== null && l.propio !== undefined)
            .map((l) => ({ variable: l.variable, kind: l.kind, op: l.op, value: Number(l.propio), source: "cargado por el instalador (configuración de la controladora del equipo)" }));
          const cambioPerfil = (this.refForm.profileId || "") !== (this.refDevice.profileId || "");
          const tenia = (this.refDevice.limitOverrides || []).length;
          if (cambioPerfil || limitOverrides.length || tenia) {
            await this.$axios.put("/device/profile", { dId, profileId: this.refForm.profileId || null, limitOverrides: limitOverrides.length ? limitOverrides : null }, axiosHeaders);
          }
          // B6 — aviso con el nombre del equipo (no el dId) y, si cambió la identidad o la controladora,
          // el resumen en términos visibles: «GE: … — modelo C38D5 · serie 345 · sin controladora».
          const ctrl = this.refForm.profileId ? "controladora " + this.nombrePerfil(this.refForm.profileId) : "sin controladora";
          let resumen = "";
          if (identCambio) {
            const m = this.modeloElegido;
            const serie = (this.refForm.serialNumber || "").trim();
            resumen = ` — ${m ? "modelo " + m.model : "sin modelo"} · ${serie ? "serie " + serie : "sin serie"} · ${ctrl}`;
          } else if (cambioPerfil) {
            resumen = ` — ${ctrl}`;
          }
          this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: `${this.refDevice.name}: parámetros de instalación guardados${resumen}` });
          this.refModal = false;
          this.devicesChanged();
        }
      } catch (e) {
        const msg = (e.response && e.response.data && e.response.data.error) || "Error al guardar los parámetros";
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: String(msg) });
      } finally {
        this.refLoading = false;
      }
    },

    async saveAutonomy(autonomy) {
      // autonomy = { tankCapacity, consumptionLph } o null (heredar ficha).
      if (this.autonomyLoading || !this.autonomyDevice) return;
      this.autonomyLoading = true;
      const dId = this.autonomyDevice.dId;
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        const res = await this.$axios.put("/device/autonomy", { dId, autonomy }, axiosHeaders);
        if (res.data.status == "success") {
          this.$notify({
            type: "success", icon: "tim-icons icon-check-2",
            message: autonomy === null
              ? `${dId}: autonomía heredada de la ficha`
              : `${dId}: autonomía actualizada (tanque ${autonomy.tankCapacity} L · ${autonomy.consumptionLph} L/h)`,
          });
          this.autonomyModal = false;
          this.devicesChanged();
        }
      } catch (e) {
        const msg = (e.response && e.response.data && e.response.data.error) || "Error al guardar la autonomía";
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: String(msg) });
      } finally {
        this.autonomyLoading = false;
      }
    },

    async bindSite() {
      if (this.bindLoading || !this.bindDevice || !this.bindSiteCode) return;
      const dId = this.bindDevice.dId;
      const prevSite = this.bindDevice.siteId;

      // Reasignación: el backend rechaza bind sobre sitio ajeno (409),
      // así que se desvincula primero del sitio previo (con confirm).
      if (prevSite && prevSite !== this.bindSiteCode) {
        try {
          await MessageBox.confirm(
            `El dispositivo está asociado a ${prevSite}. ¿Reasignarlo a ${this.bindSiteCode}?`,
            "Reasignar sitio",
            { confirmButtonText: "Reasignar", cancelButtonText: "Cancelar", type: "warning" }
          );
        } catch {
          return;
        }
      }

      this.bindLoading = true;
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        if (prevSite && prevSite !== this.bindSiteCode) {
          await this.$axios.delete("/site/devices", {
            ...axiosHeaders,
            params: { siteCode: prevSite, dId },
          });
        }
        const res = await this.$axios.post("/site/devices", { siteCode: this.bindSiteCode, dId }, axiosHeaders);
        if (res.data.status == "success") {
          this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: `${dId} asociado a ${this.bindSiteCode}` });
          this.bindModal = false;
          this.devicesChanged();
        }
      } catch (e) {
        const msg = (e.response && e.response.data && e.response.data.error) || "Error al asociar el dispositivo";
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: String(msg) });
      } finally {
        this.bindLoading = false;
      }
    },

    async unbindSite() {
      if (this.bindLoading || !this.bindDevice || !this.bindDevice.siteId) return;
      const dId = this.bindDevice.dId;
      const siteCode = this.bindDevice.siteId;
      this.bindLoading = true;
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        const res = await this.$axios.delete("/site/devices", {
          ...axiosHeaders,
          params: { siteCode, dId },
        });
        if (res.data.status == "success") {
          this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: `${dId} desvinculado de ${siteCode}` });
          this.bindModal = false;
          this.devicesChanged();
        }
      } catch (e) {
        const msg = (e.response && e.response.data && e.response.data.error) || "Error al desvincular el dispositivo";
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: String(msg) });
      } finally {
        this.bindLoading = false;
      }
    },

    // Franco 2026-11-18 — tras crear, borrar, asociar o editar un equipo: recarga
    // el store y avisa a las páginas abiertas (Sitio, Simulador) para que lo
    // muestren sin refrescar.
    devicesChanged() {
      return this.$store.dispatch("getDevices").finally(() => this.$nuxt.$emit("wanomi:devices-changed"));
    },

    copyToClipboard(text) {
      navigator.clipboard.writeText(text).then(() => {
        this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: "Copiado" });
      });
    },

    // ── Device CRUD ───────────────────────────────────────────────

    updateSaverRuleStatus(rule) {
      if (!rule) return;
      var ruleCopy = JSON.parse(JSON.stringify(rule));
      ruleCopy.status = !ruleCopy.status;

      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };

      this.$axios.put("/saver-rule", { rule: ruleCopy }, axiosHeaders)
        .then(res => {
          if (res.data.status == "success") {
            this.devicesChanged();
            this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: "Guardado en BD actualizado" });
          }
        })
        .catch(e => {
          console.log(e);
          this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: "Error actualizando el guardado en BD" });
        });
    },

    async createNewDevice() {
      if (this.creating) return;
      if (!this.newDevice.name) {
        this.$notify({ type: "warning", icon: "tim-icons icon-alert-circle-exc", message: "Falta el nombre del dispositivo" });
        return;
      }
      // B6 — ficha → modelo (Q1) → template.
      if (!this.altaFicha) { this.$notify({ type: "warning", icon: "tim-icons icon-alert-circle-exc", message: "Elegí la ficha del equipo" }); return; }
      if (!this.templatesDeFicha.length) { this.$notify({ type: "warning", icon: "tim-icons icon-alert-circle-exc", message: this.avisoSinTemplate }); return; }
      if (this.selectedIndexTemplate == null) { this.$notify({ type: "warning", icon: "tim-icons icon-alert-circle-exc", message: "Elegí el template" }); return; }
      if (this.altaModels.length && !this.altaModelo) { this.$notify({ type: "warning", icon: "tim-icons icon-alert-circle-exc", message: "Elegí el modelo del equipo" }); return; }

      this.newDevice.templateId = this.templates[this.selectedIndexTemplate]._id;
      this.newDevice.templateName = this.templates[this.selectedIndexTemplate].name;

      this.creating = true;
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };

      try {
        // DEC-REF-100 D-5 — alta = nombre + template. saverRule no viaja:
        // el backend lo crea ON por default y se togglea desde la tabla.
        const res = await this.$axios.post("/device", { newDevice: {
          name: this.newDevice.name,
          templateId: this.newDevice.templateId,
          templateName: this.newDevice.templateName,
          // DEC-REF-110 — 'wanomi-sim' hace que el simulador lo tome; si no, device real.
          firmwareType: this.newDevice.simulated ? "wanomi-sim" : "wanomi",
          ...(this.altaModelo ? { equipmentModelId: this.altaModelo } : {}),
          ...(this.altaModelo && this.altaSerie.trim() ? { serialNumber: this.altaSerie.trim() } : {}),
        } }, axiosHeaders);

        if (res.data.status != "success") return;

        const dId = res.data.dId;

        // DEC-REF-78: selección del device recién creado por preferencia
        // de sesión (localStorage), no por estado en Mongo.
        const userId = this.$store.state.auth
          && this.$store.state.auth.userData
          && this.$store.state.auth.userData._id;
        if (userId && dId) {
          localStorage.setItem('lastSelectedDId:' + userId, dId);
        }

        this.createdCredentials = { dId, password: res.data.password };
        this.credentialsModal = true;

        this.devicesChanged();
        this.newDevice.name = "";
        this.newDevice.simulated = false;
        this.selectedIndexTemplate = null;
        this.altaFicha = ""; this.altaSerie = "";
      } catch (e) {
        console.log(e);
        // B6 — mostrar el motivo del backend (400 Q1/5.1/5.5, 409 SERIAL_TAKEN).
        const msg = (e.response && e.response.data && e.response.data.error) || "Error al crear el dispositivo";
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: String(msg) });
      } finally {
        this.creating = false;
      }
    },

    async getTemplates() {
      const axiosHeaders = { headers: { token: this.$store.state.auth.token } };
      try {
        const res = await this.$axios.get("/template", axiosHeaders);
        if (res.data.status == "success") {
          this.templates = res.data.data;
        }
      } catch (error) {
        this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: "Error obteniendo templates" });
        console.log(error);
      }
    },

    deleteDevice(device) {
      const axiosHeaders = {
        headers: { token: this.$store.state.auth.token },
        params: { dId: device.dId }
      };
      this.$axios.delete("/device", axiosHeaders)
        .then(res => {
          if (res.data.status == "success") {
            this.$notify({ type: "success", icon: "tim-icons icon-check-2", message: device.name + " eliminado" });
            this.devicesChanged();
          }
        })
        .catch(e => {
          console.log(e);
          this.$notify({ type: "danger", icon: "tim-icons icon-alert-circle-exc", message: "Error eliminando " + device.name });
        });
    }
  }
};
</script>

<style scoped>
.provision-field {
  margin-bottom: 12px;
}
.provision-field label {
  display: block;
  font-size: 0.8em;
  text-transform: uppercase;
  color: #9a9a9a;
  margin-bottom: 4px;
}
.provision-field code {
  font-size: 1em;
  padding: 4px 8px;
  border-radius: 4px;
  background: rgba(255,255,255,0.08);
}
.provision-value {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
