const express = require("express");
const router = express.Router();
const { checkAuth } = require("../middlewares/authentication.js");
const { buildReadFilter, buildWriteFilter } = require("../middlewares/scope.js");
const mongoose = require("mongoose");
const axios = require("axios");
const crypto = require("crypto");

import Device from "../models/device.js";
import SaverRule from "../models/emqx_saver_rule.js";
import Template from "../models/template.js";
import AlarmRule from "../models/emqx_alarm_rule.js";
import EmqxAuthRule from "../models/emqx_auth.js";
const EquipmentModel = require("../models/equipment_model.js");   // spec_modelos_documentos_equipo B5

const hashPassword = (pwd) => crypto.createHash("sha256").update(pwd).digest("hex");



//******************
//**** A P I *******
//****************** 

const auth = {
  auth: {
    username: "admin",
    password: process.env.EMQX_DEFAULT_APPLICATION_SECRET
  }
};


// spec_modelos_documentos_equipo B5 (Q1 · P5) — valida modelo y serie contra el deviceType que vino del
// TEMPLATE (DEC-REF-91/92: el modelo nunca es autor del deviceType). Devuelve { err, code, errCode } o
// { set, unset, model }. La serie se recorta; vacía = ausente (no entra al índice parcial).
// El duplicado se busca en TODOS los tenants (la unicidad es global), pero el equipo que choca solo se
// nombra si está en el alcance de lectura del usuario (readFilter, DEC-REF-33).
const SERIAL_TAKEN_MSG = "ese número de serie ya está registrado en otro equipo de ese modelo";
async function resolveIdentity(equipmentModelId, serialNumber, deviceType, selfDId, readFilter) {
  const fail = (code, err, errCode) => ({ err, code, errCode });
  const modelId = equipmentModelId == null || equipmentModelId === '' ? null : String(equipmentModelId);
  const serial = serialNumber == null ? '' : String(serialNumber).trim();
  if (!modelId) {
    if (serial) return fail(400, 'el número de serie exige el modelo del equipo');
    // Q1: ficha con modelos cargados → el modelo es obligatorio (sin deviceType no hay ficha que mirar).
    if (deviceType && await EquipmentModel.countDocuments({ deviceType })) {
      return fail(400, `la ficha ${deviceType} tiene modelos cargados: elegí el modelo del equipo`);
    }
    return { set: {}, unset: { equipmentModelId: 1, serialNumber: 1, identitySource: 1 }, model: null };
  }
  const model = await EquipmentModel.findOne({ modelId }).lean();
  if (!model) return fail(400, `no existe el modelo ${modelId}`);
  if (model.deviceType !== deviceType) return fail(400, `el modelo ${modelId} es de ${model.deviceType} y el equipo es ${deviceType || '(sin tipo)'}`);
  if (serial) {
    const dup = await Device.findOne({ equipmentModelId: modelId, serialNumber: serial, dId: { $ne: selfDId } }).select('dId name').lean();
    if (dup) {
      const visible = await Device.findOne({ ...readFilter, dId: dup.dId }).select('_id').lean();
      return fail(409, visible ? `ese número de serie ya está registrado en el equipo ${dup.name} (${dup.dId})` : SERIAL_TAKEN_MSG, 'SERIAL_TAKEN');
    }
  }
  const set = { equipmentModelId: modelId, identitySource: 'instalador' }, unset = {};
  if (serial) set.serialNumber = serial; else unset.serialNumber = 1;
  return { set, unset, model };
}

//GET DEVICES
router.get("/device", checkAuth, async (req, res) => {
  try {
    const userId = req.userData._id;
    const filter = await buildReadFilter(req, 'Device');

    //get devices — sort por _id garantiza orden estable para el fallback
    //determinístico de selección en el frontend (DEC-REF-78 §v.b)
    var devices = await Device.find(filter).sort({ _id: 1 });

    //mongoose array to js array
    devices = JSON.parse(JSON.stringify(devices));

    // Enrichments confían en el gate (DEC-REF-33): filtran por los devices ya
    // autorizados, no por el userId del caller.
    const dIds   = devices.map(d => d.dId);
    const tplIds = [...new Set(devices.map(d => d.templateId))]
      .filter(id => mongoose.Types.ObjectId.isValid(id))
      .map(id => mongoose.Types.ObjectId(id));

    const saverRules = await getSaverRules(dIds);
    const templates  = await getTemplates(tplIds);
    const alarmRules = await getAlarmRules(dIds);
    const rules      = await global.getRules(dIds);

    //saver rules to -> devices
    devices.forEach((device, index) => {
      devices[index].saverRule = saverRules.filter(
        saverRule => saverRule.dId == device.dId
      )[0];
      devices[index].template = templates.filter(
        template => template._id == device.templateId
      )[0];
      devices[index].alarmRules = alarmRules.filter(
        alarmRule => alarmRule.dId == device.dId
      );
      devices[index].rules = rules.filter(
        rule => rule.dId == device.dId
      );
    });

    const toSend = {
      status: "success",
      data: devices
    };

    res.json(toSend);
  } catch (error) {
    console.log("ERROR GETTING DEVICES");
    console.log(error);

    const toSend = {
      status: "error",
      error: error
    };

    return res.status(500).json(toSend);
  }
});

//NEW DEVICE
router.post("/device", checkAuth, async (req, res) => {
  try {
    const userId = req.userData._id;

    var newDevice = req.body.newDevice;

    if (!newDevice || !newDevice.templateId) {
      return res.status(400).json({ status: "error", error: "templateId is required" });
    }

    // S4 (DEC-REF-92, "enchufe de E3"): el alta materializa devices.deviceType
    // desde la ficha referenciada por el template. El body NO es autor del
    // campo (K1 / DEC-REF-91: la ficha es la única autora de la cadena de
    // texto que compara el motor en ruleEngine.js:46).
    delete newDevice.deviceType;
    if (mongoose.Types.ObjectId.isValid(newDevice.templateId)) {
      // DEC-REF-113 (#84) — SIN filtro userId: los templates no están
      // particionados por usuario (idem GET /simulator/devices), y un device
      // puede usar un template de otro owner (p.ej. los WN-* del seed). Con el
      // filtro, deviceType quedaba VACÍO para esos templates → el sim no sabía
      // el rol y saltaba el device (no publicaba). La ficha sigue siendo la
      // única autora del deviceType (viene del template, no del body).
      const deviceTemplate = await Template.findOne({ _id: newDevice.templateId });
      if (deviceTemplate && deviceTemplate.deviceType) {
        newDevice.deviceType = deviceTemplate.deviceType;
      }
      // DEC-REF-97 (#72) — templateName es required en el schema (device.js) pero
      // el endpoint no lo validaba: body sin templateName → ValidationError → 500
      // (medido en #68). Se resuelve desde la template, fuente autoritativa.
      if (!newDevice.templateName && deviceTemplate) {
        newDevice.templateName = deviceTemplate.name;
      }
    }

    // spec_modelos_documentos_equipo B5 — modelo y serie se validan ANTES de createSaverRule:
    // un rechazo no deja regla de guardado huérfana. El body no es autor de identitySource.
    const ident = await resolveIdentity(newDevice.equipmentModelId, newDevice.serialNumber, newDevice.deviceType, null, await buildReadFilter(req, 'Device'));
    if (ident.err) return res.status(ident.code).json({ status: "error", error: ident.err, ...(ident.errCode ? { code: ident.errCode } : {}) });
    delete newDevice.equipmentModelId; delete newDevice.serialNumber; delete newDevice.identitySource;
    Object.assign(newDevice, ident.set);

    const firmwareType = newDevice.firmwareType || "wanomi";

    if (firmwareType === "tasmota") {
      if (!newDevice.tasmotaName) {
        return res.status(400).json({ status: "error", error: "tasmotaName is required for Tasmota devices" });
      }
      newDevice.tasmotaName = newDevice.tasmotaName.trim();
    }

    newDevice.userId = userId;
    newDevice.createdTime = Date.now();
    newDevice.firmwareType = firmwareType;
    newDevice.dId = makeid(8);
    const plainPassword = makeid(12);
    newDevice.password = plainPassword;

    // DEC-REF-98 D-2 (#73): el alta permite nacer con el guardado en BD
    // apagado (`saverRule: false` en el body). Default ON retrocompatible.
    await createSaverRule(userId, newDevice.dId, newDevice.saverRule !== false);
    let device;
    try { device = await Device.create(newDevice); }
    catch (e) {
      // P5 — respaldo del chequeo previo (dos altas simultáneas con la misma serie): se deshace la regla recién creada.
      if (e && e.code === 11000 && e.keyPattern && e.keyPattern.serialNumber) {
        await deleteSaverRule(newDevice.dId);
        return res.status(409).json({ status: "error", error: SERIAL_TAKEN_MSG, code: "SERIAL_TAKEN" });
      }
      throw e;
    }

    if (firmwareType === "tasmota") {
      // Upsert EMQX credentials — handles re-creation with same tasmotaName
      await EmqxAuthRule.findOneAndUpdate(
        { username: newDevice.tasmotaName, type: "tasmota" },
        {
          userId: userId,
          dId: newDevice.dId,
          username: newDevice.tasmotaName,
          password: hashPassword(plainPassword),
          publish: [`tele/${newDevice.tasmotaName}/#`, `stat/${newDevice.tasmotaName}/#`],
          subscribe: [`cmnd/${newDevice.tasmotaName}/#`],
          type: "tasmota",
          time: Date.now(),
          updatedTime: Date.now()
        },
        { upsert: true }
      );

      return res.json({
        status: "success",
        dId: newDevice.dId,
        firmwareType: "tasmota",
        tasmotaName: newDevice.tasmotaName,
        mqttUsername: newDevice.tasmotaName,
        mqttPassword: plainPassword
      });
    }

    return res.json({
      status: "success",
      dId: newDevice.dId,
      password: plainPassword
    });
  } catch (error) {
    console.log("ERROR CREATING NEW DEVICE");
    console.log(error);

    return res.status(500).json({ status: "error", error: error });
  }
});

//DELETE DEVICE
router.delete("/device", checkAuth, async (req, res) => {
  try {
    const userId = req.userData._id;
    const dId = req.query.dId;

    // Write-gate (DEC-REF-46/54, cierra BACKLOG-TENANT-3).
    const writeFilter = await buildWriteFilter(req, 'Device');
    const existing = await Device.findOne({ ...writeFilter, dId });
    if (!existing) {
      return res.status(404).json({ status: "error", error: "device not found" });
    }

    //deleting saver rule.
    await deleteSaverRule(dId);

    //deleting all posible alarm rules
    await deleteAllAlarmRules(userId, dId);

    //deleting all rules
    await global.deleteAllRules(userId, dId);

    //deleting all posible mqtt device credentials
    await deleteMqttDeviceCredentials(dId);

    //deleting device
    const result = await Device.deleteOne({ ...writeFilter, dId });

    // El bloque de "re-seleccionar tras borrado" se retiró en DEC-REF-78:
    // la selección es preferencia de sesión del usuario (localStorage),
    // no estado persistente del device. Si el dId borrado era el activo,
    // el frontend cae al fallback determinístico al próximo mount.

    const toSend = {
      status: "success",
      data: result
    };

    return res.json(toSend);
  } catch (error) {
    console.log("ERROR DELETING DEVICE");
    console.log(error);

    const toSend = {
      status: "error",
      error: error
    };

    return res.status(500).json(toSend);
  }
});

// PUT /device (selector) retirado en DEC-REF-78: la selección de device
// es preferencia de sesión del usuario (localStorage), no estado del
// device. El único cliente era dashboard-admin.vue.

// DEC-REF-115 (#85) — OVERRIDE DE AUTONOMÍA por equipo instalado.
// El tanque es de la instalación, no del modelo: pisa (parcial) al bloque
// autonomy de la ficha. autonomy:null = heredar todo de la ficha.
router.put("/device/autonomy", checkAuth, async (req, res) => {
  try {
    const dId = req.body.dId;
    const autonomy = req.body.autonomy;
    if (!dId) {
      return res.status(400).json({ status: "error", error: "dId es requerido" });
    }

    // Write-gate (DEC-REF-46/54) — espejo del DELETE de arriba.
    const writeFilter = await buildWriteFilter(req, 'Device');
    const existing = await Device.findOne({ ...writeFilter, dId });
    if (!existing) {
      return res.status(404).json({ status: "error", error: "device not found" });
    }

    if (autonomy === null) {
      await Device.updateOne({ ...writeFilter, dId }, { $unset: { autonomy: 1 } });
    } else {
      const t = Number(autonomy && autonomy.tankCapacity);
      const c = Number(autonomy && autonomy.consumptionLph);
      if (!(t > 0) || !(c > 0)) {
        return res.status(400).json({ status: "error", error: "autonomy incompleta: tankCapacity>0 y consumptionLph>0 (o autonomy:null para heredar la ficha)" });
      }
      await Device.updateOne({ ...writeFilter, dId }, { $set: { autonomy: { tankCapacity: t, consumptionLph: c } } });
    }

    // El edge recarga su config de autonomía por el canal SF-3 (payload
    // ignorado, DEC-REF-61.c) — fire-and-forget, espejo de rulepacks.js.
    if (global.mqttClient && global.mqttClient.connected) {
      global.mqttClient.publish('wanomi/edge/all/reload', '{}', { qos: 1 }, (err) => {
        if (err) console.error(`[devices] Reload publish FALLÓ (PUT autonomy ${dId}): ${err.message}`);
      });
    }

    return res.json({ status: "success", dId });
  } catch (error) {
    console.log("ERROR UPDATING DEVICE AUTONOMY");
    console.log(error);
    return res.status(500).json({ status: "error", error: error.message || error });
  }
});

// PUT /device/refparams — spec_cascada_ficha C3. Parámetros de la instalación
// del equipo (merge por clave; valor null borra la clave). Números > 0.
// Body: { dId, refParams: { battery_nominal_v: 24, rated_kw: 20 } }
const REF_PARAM_RE = /^[a-z][a-z0-9_]*$/;
router.put("/device/refparams", checkAuth, async (req, res) => {
  try {
    const { dId, refParams, batteryTech } = req.body || {};
    if (!dId) return res.status(400).json({ status: "error", error: "dId es requerido" });
    // spec L1 — tecnología de batería de la planta DC ('vrla' | 'lifepo4' | null = sin dato).
    if (batteryTech !== undefined && batteryTech !== null && !['vrla', 'lifepo4'].includes(batteryTech)) {
      return res.status(400).json({ status: "error", error: "batteryTech debe ser 'vrla', 'lifepo4' o null" });
    }
    if (!refParams || typeof refParams !== 'object' || Array.isArray(refParams)) {
      return res.status(400).json({ status: "error", error: "refParams debe ser un objeto { nombre: número }" });
    }
    const writeFilter = await buildWriteFilter(req, 'Device');
    const existing = await Device.findOne({ ...writeFilter, dId }).lean();
    if (!existing) return res.status(404).json({ status: "error", error: "device not found" });

    const merged = { ...(existing.refParams || {}) };
    for (const [k, v] of Object.entries(refParams)) {
      if (!REF_PARAM_RE.test(k)) return res.status(400).json({ status: "error", error: `nombre de parámetro inválido '${k}' (snake_case)` });
      if (v === null) { delete merged[k]; continue; }
      const n = Number(v);
      if (!(Number.isFinite(n) && n > 0)) return res.status(400).json({ status: "error", error: `${k} debe ser un número > 0 (o null para borrarlo)` });
      merged[k] = n;
    }
    if (Object.keys(merged).length) await Device.updateOne({ ...writeFilter, dId }, { $set: { refParams: merged } });
    else await Device.updateOne({ ...writeFilter, dId }, { $unset: { refParams: 1 } });
    if (batteryTech !== undefined) {
      if (batteryTech) await Device.updateOne({ ...writeFilter, dId }, { $set: { batteryTech } });
      else await Device.updateOne({ ...writeFilter, dId }, { $unset: { batteryTech: 1 } });
    }

    if (global.mqttClient && global.mqttClient.connected) {
      global.mqttClient.publish('wanomi/edge/all/reload', '{}', { qos: 1 }, (err) => {
        if (err) console.error(`[devices] Reload publish FALLÓ (PUT refparams ${dId}): ${err.message}`);
      });
    }
    return res.json({ status: "success", dId, refParams: merged, batteryTech: batteryTech !== undefined ? (batteryTech || null) : (existing.batteryTech || null) });
  } catch (error) {
    console.log("ERROR UPDATING DEVICE REFPARAMS"); console.log(error);
    return res.status(500).json({ status: "error", error: error.message || error });
  }
});

// PUT /device/identity — spec_modelos_documentos_equipo B5. Modelo y serie del equipo instalado.
// Body: { dId, equipmentModelId: string|null, serialNumber?: string|null, clearProfile?: true }
// serialNumber AUSENTE = se conserva la serie actual (y se revalida contra el modelo nuevo); null o ""
// la quitan. equipmentModelId null quita modelo y serie (400 si la ficha tiene modelos, Q1/5.6d).
// Si la controladora asignada no está entre las del modelo → 409 PROFILE_MISMATCH, salvo clearProfile
// (quita perfil + umbrales propios y recarga el edge). Sin cambio de perfil no hay reload: el edge no
// lee modelo ni serie.
router.put("/device/identity", checkAuth, async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.dId) return res.status(400).json({ status: "error", error: "dId es requerido" });
    if (!('equipmentModelId' in body)) return res.status(400).json({ status: "error", error: "equipmentModelId es requerido (string o null)" });
    const writeFilter = await buildWriteFilter(req, 'Device');
    const dev = await Device.findOne({ ...writeFilter, dId: body.dId }).lean();
    if (!dev) return res.status(404).json({ status: "error", error: "device not found" });
    const quitaModelo = body.equipmentModelId == null || body.equipmentModelId === '';
    const serial = 'serialNumber' in body ? body.serialNumber : (quitaModelo ? null : dev.serialNumber);
    const r = await resolveIdentity(body.equipmentModelId, serial, dev.deviceType, dev.dId, await buildReadFilter(req, 'Device'));
    if (r.err) return res.status(r.code).json({ status: "error", error: r.err, ...(r.errCode ? { code: r.errCode } : {}) });
    const $set = { ...r.set }, $unset = { ...r.unset };
    let reload = false;
    const ctrl = (r.model && r.model.controllerProfiles) || [];
    if (dev.profileId && ctrl.length && !ctrl.includes(dev.profileId)) {
      if (body.clearProfile !== true) {
        return res.status(409).json({ status: "error", code: "PROFILE_MISMATCH",
          error: `la controladora asignada (${dev.profileId}) no es de este modelo (admite ${ctrl.join(', ')}): reenviá con clearProfile:true para quitarla junto con sus umbrales propios` });
      }
      $unset.profileId = 1; $unset.limitOverrides = 1; reload = true;
    }
    const upd = {}; if (Object.keys($set).length) upd.$set = $set; if (Object.keys($unset).length) upd.$unset = $unset;
    try { await Device.updateOne({ ...writeFilter, dId: dev.dId }, upd); }
    catch (e) {
      if (e && e.code === 11000) return res.status(409).json({ status: "error", error: SERIAL_TAKEN_MSG, code: "SERIAL_TAKEN" });
      throw e;
    }
    if (reload && global.mqttClient && global.mqttClient.connected) {
      global.mqttClient.publish('wanomi/edge/all/reload', '{}', { qos: 1 }, (err) => {
        if (err) console.error(`[devices] Reload publish FALLÓ (PUT identity ${dev.dId}): ${err.message}`);
      });
    }
    const data = await Device.findOne({ dId: dev.dId }).select('dId deviceType equipmentModelId serialNumber identitySource profileId limitOverrides').lean();
    return res.json({ status: "success", data });
  } catch (error) {
    console.log("ERROR UPDATING DEVICE IDENTITY"); console.log(error);
    return res.status(500).json({ status: "error", error: error.message || error });
  }
});

//SAVER-RULE STATUS UPDATER
router.put("/saver-rule", checkAuth, async (req, res) => {
  try {
    const rule = req.body.rule;

    console.log(rule);

    await updateSaverRuleStatus(rule.emqxRuleId, rule.status);

    const toSend = {
      status: "success"
    };

    res.json(toSend);
  } catch (error) {
    console.log(error);
  }
});



//**********************
//**** FUNCTIONS *******
//********************** 

async function getAlarmRules(dIds) {
  try {
    const rules = await AlarmRule.find({ dId: { $in: dIds } });
    return rules;
  } catch (error) {
    return "error";
  }
}

// Helper selectDevice() retirado en DEC-REF-78. Filtraba por userId
// del caller y dejaba superadmin sin poder marcar devices ajenos.

/*
 SAVER RULES FUNCTIONS
*/

//get templates
async function getTemplates(tplIds) {
  try {
    const templates = await Template.find({ _id: { $in: tplIds } });
    return templates;
  } catch (error) {
    return false;
  }
}

//get saver rules
async function getSaverRules(dIds) {
  try {
    const rules = await SaverRule.find({ dId: { $in: dIds } });
    return rules;
  } catch (error) {
    return false;
  }
}

//create saver rule
async function createSaverRule(userId, dId, status) {
  if (!global.saverResource) {
    console.error("[createSaverRule] ERROR: saver resource not ready for dId=" + dId + " — rule NOT created");
    return false;
  }
  try {
    const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules";

    const topic = userId + "/" + dId + "/+/sdata";

    const rawsql =
      'SELECT topic, payload FROM "' + topic + '" WHERE payload.save = 1';

    var newRule = {
      rawsql: rawsql,
      actions: [
        {
          name: "data_to_webserver",
          params: {
            $resource: global.saverResource.id,
            payload_tmpl:
              '{"userId":"' +
              userId +
              '","payload":${payload},"topic":"${topic}"}'
          }
        }
      ],
      description: "SAVER-RULE",
      enabled: status
    };

    //save rule in emqx - grabamos la regla en emqx
    const res = await axios.post(url, newRule, auth);


    if (res.status === 200 && res.data.data) {
      await SaverRule.create({
        userId: userId,
        dId: dId,
        emqxRuleId: res.data.data.id,
        status: status
      });

      return true;
    } else {
      return false;
    }
  } catch (error) {
    console.log("Error creating saver rule");
    console.log(error);
    return false;
  }
}

//update saver rule
async function updateSaverRuleStatus(emqxRuleId, status) {
  try {
    const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + emqxRuleId;

    const newRule = {
      enabled: status
    };

    const res = await axios.put(url, newRule, auth);

    if (res.status === 200) {
      await SaverRule.updateOne({ emqxRuleId: emqxRuleId }, { status: status });
      console.log("Saver Rule Status Updated...".green);
      return true;
    } else {
      return false;
    }
  } catch (error) {
    return false;
  }
}

//delete saver rule
async function deleteSaverRule(dId) {
  try {
    const mongoRule = await SaverRule.findOne({ dId: dId });

    const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + mongoRule.emqxRuleId;

    const emqxRule = await axios.delete(url, auth);

    const deleted = await SaverRule.deleteOne({ dId: dId });

    return true;
  } catch (error) {
    console.log("Error deleting saver rule");
    console.log(error);
    return false;
  }
}

//delete ALL alarm Rules...
async function deleteAllAlarmRules(userId, dId) {
  try {
    const rules = await AlarmRule.find({ userId: userId, dId: dId });

    if (rules.length > 0) {
      asyncForEach(rules, async rule => {
        const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + rule.emqxRuleId;
        const res = await axios.delete(url, auth);
      });

      await AlarmRule.deleteMany({ userId: userId, dId: dId });
    }

    return true;
  } catch (error) {
    console.log(error);
    return "error";
  }
}

// We can solve this by creating our own asyncForEach() method:
// thanks to Sebastien Chopin - Nuxt Creator :)
// https://codeburst.io/javascript-async-await-with-foreach-b6ba62bbf404
async function asyncForEach(array, callback) {
  for (let index = 0; index < array.length; index++) {
    await callback(array[index], index, array);
  }
}

//delete ALL emqx device auth rules (wanomi + tasmota)
async function deleteMqttDeviceCredentials(dId) {
  try {
    await EmqxAuthRule.deleteMany({ dId: dId });
    return true;
  } catch (error) {
    console.log(error);
    return false;
  }
}

function makeid(length) {

  try {
    var result = "";
    var characters =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
      result += characters.charAt(Math.floor(Math.random() * charactersLength));
    }
    return result;
  } catch (error) {
    console.log(error);
  }

}

module.exports = router;

/*
userId/dId/temperature -> 
{
  value: 21,
  save: 1
}
*/
