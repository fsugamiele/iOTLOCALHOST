<template>
  <!-- spec_documentacion_fichas_f2c C1 — Documentación de una ficha: pestaña Modelos (C1) y Manuales (C2).
       `rev` sube cada vez que una pestaña cambia algo, y la otra recarga (modelos ↔ estado de documentación). -->
  <el-tabs v-model="tab">
    <el-tab-pane label="Modelos" name="modelos">
      <equipment-models :sheet="sheet" :sheets="sheets" :is-superadmin="isSuperadmin" :rev="rev" @changed="rev++" />
    </el-tab-pane>
    <el-tab-pane label="Manuales" name="manuales">
      <equipment-docs :sheet="sheet" :is-superadmin="isSuperadmin" :rev="rev" @changed="rev++" />
    </el-tab-pane>
  </el-tabs>
</template>

<script>
import { Tabs, TabPane } from 'element-ui';   // mismo import que pages/admin/index.vue:330
import EquipmentModels from './EquipmentModels.vue';
import EquipmentDocs from './EquipmentDocs.vue';   // spec_documentacion_fichas_f2c C2

export default {
  name: 'DocumentacionFicha',
  components: { [Tabs.name]: Tabs, [TabPane.name]: TabPane, EquipmentModels, EquipmentDocs },
  props: {
    sheet: { type: Object, required: true },
    sheets: { type: Array, default: () => [] },   // para nombrar fichas en los errores (nunca el ID)
    isSuperadmin: { type: Boolean, default: false },
  },
  data() { return { tab: 'modelos', rev: 0 }; },
};
</script>
