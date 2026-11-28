const express = require("express");
const router = express.Router();
const axios = require("axios");
const mongoose = require("mongoose");
const { checkAuth } = require("../middlewares/authentication.js");
const { buildReadFilter, buildWriteFilter } = require("../middlewares/scope.js");
const colors = require("colors");
const { hasAccumulatorLeaf, instanceKey } = require("../services/combinedRule.js");   // spec_reglas_compuestas
const { mainLimitRef, inheritTexts } = require("../services/limitRef.js");   // spec_textos_alarma_ficha (Qt3)
const { applyDeviceProfile, applyRefParams } = require("../services/deviceLimits.js");

import AlarmRule from "../models/emqx_alarm_rule.js";
import Notification from "../models/notifications.js";
import Site from "../models/site.js";
import Data from "../models/data.js";
import Device from "../models/device.js";
import Template from "../models/template.js";
import User from "../models/user.js";
import { query as historyQuery } from "../services/historyProvider.js";
const RulePack = require("../models/rule_pack.js");

// spec_grafcet_g1b — etapas del GRAFCET de reglas (edge-engine/ruleFsm.js) en palabras.
const FSM_STEP_NAMES = { E1: 'Vigilando', E2: 'Observando', E3: 'Alarma', E4: 'Recuperándose', E5: 'Sin datos', E6: 'Esperando confirmación' };

// ── FASE 2 rediseño Alarmas (consola de triaje NOC) ──────────────────────────
// Endpoints de LECTURA sobre Notification (episodios fire/resolve del edge-engine)
// + telemetría de Data. Autorización: SIEMPRE buildReadFilter(req,'Notification')
// (DEC-REF-33/37 — fail-closed sin grant). El ACK sigue siendo el de sites.js
// (PUT /api/site/:siteCode/alarms/:notificationId/ack) — no se duplica acá.
//
// Solo entran a la consola las notifs con ruleId (motor edge). Las legacy EMQX
// (sin ruleId) no forman episodios fire/resolve y quedan fuera por diseño.

const HOUR_MS = 3600 * 1000;
const DAY_MS  = 24 * HOUR_MS;

const ALARMS_LIMIT_DEFAULT = 100;
const ALARMS_LIMIT_MAX     = 500;
// Cota de grupos (ruleId×dId) que se materializan por request — defensa contra
// scopes enormes; muy por encima de cualquier operación real.
const ALARMS_GROUP_CAP     = 5000;

// Telemetría del detalle: ventana pre-fire, post-resolve y cota de puntos.
const DETAIL_PRE_FIRE_H    = 2;
const DETAIL_POST_RESOLVE_H = 1;
const TELEMETRY_MAX_POINTS = 1000;

// Forecast (regresión lineal pura en Node — réplica honesta de qa.js/forecast,
// la API NO require al edge-engine). Datos reales muy ruidosos (diffVar >>
// señal en CR00061): se suaviza con EMA antes de la regresión y el R² se
// evalúa contra la serie CRUDA. El forecast devuelve `points` siempre que
// haya ≥FORECAST_MIN_N muestras y pendiente no nula; `etaMinutes` solo si
// R²≥FORECAST_MIN_R2 y converge ≤FORECAST_ETA_CAP_H; `quality` lo explicita.
const FORECAST_MODES      = ['direct', 'calibrated', 'fallback', 'M'];
const FORECAST_WINDOW_H   = 2;     // regresión sobre las últimas ~2h
const FORECAST_MIN_N      = 5;
const FORECAST_MIN_R2     = 0.3;
const FORECAST_ETA_CAP_H  = 48;
const FORECAST_HORIZON_H  = 2;     // proyección a +2h
const FORECAST_STEP_MIN   = 5;
const FORECAST_EMA_ALPHA  = 0.3;   // suavizado pre-regresión

// Recurrencia y siblings del detalle.
const RECURRENCE_DAYS  = 30;
const WEEKLY_BUCKETS   = 5;
const SIBLING_MAX      = 4;
const SIBLING_HOURS    = 6;
const SIBLING_BUCKET_MS = 5 * 60 * 1000;
const SIBLING_DISCOVERY_H = 24;

// Bandas sombreadas del hero: episodios previos (30d, excluye el actual).
const EPISODES_MAX     = 15;

const AUTONOMY_VARS = ['autonomy_hours', 'autonomy_liters', 'autonomy_lph', 'autonomy_source'];
const AUTONOMY_MAX_AGE_H = 6;

const SEV_RANK = { critical: 0, warning: 1, info: 2 };



const auth = {
  auth: {
    username: "admin",
    password: process.env.EMQX_DEFAULT_APPLICATION_SECRET
  }
};



//******************
//**** A P I *******
//****************** 

const VALID_CONDITIONS = [">", "<", ">=", "<=", "=", "!="];

//CREATE ALARM-RULE
router.post("/alarm-rule", checkAuth, async (req, res) => {
  try {
    var newRule = req.body.newRule;

    if (!global.alarmResource) {
      return res.status(503).json({ status: "error", error: "EMQX resources not ready yet, please wait a moment and retry" });
    }

    if (!newRule || !newRule.dId || !newRule.variable || !newRule.condition || newRule.value === undefined || !newRule.triggerTime) {
      return res.status(400).json({ status: "error", error: "dId, variable, condition, value and triggerTime are required" });
    }

    if (!VALID_CONDITIONS.includes(newRule.condition)) {
      return res.status(400).json({ status: "error", error: "Invalid condition. Allowed: > < >= <= = !=" });
    }

    if (isNaN(Number(newRule.value))) {
      return res.status(400).json({ status: "error", error: "value must be a number" });
    }

    if (newRule.triggerTime < 1) {
      return res.status(400).json({ status: "error", error: "triggerTime must be at least 1 second" });
    }

    newRule.userId = req.userData._id;

    var r = await createAlarmRule(newRule);

    if (r) {
      const response = {
        status: "success"
      };

      return res.json(response);
    } else {
      const response = {
        status: "error"
      };

      return res.status(500).json(response);
    }
  } catch (error) {
    console.log(error);
  }
});

//UPDATE ALARM-RULE STATUS
router.put("/alarm-rule", checkAuth, async (req, res) => {
  try {
    var rule = req.body.rule;

    var r = await updateAlarmRuleStatus(rule.emqxRuleId, rule.status);

    if (r == true) {
      const response = {
        status: "success"
      };

      return res.json(response);
    } else {
      const response = {
        status: "error"
      };

      return res.json(response);
    }
  } catch (error) {
    console.log(error);
  }
});

//DELETE ALARM-RULE
router.delete("/alarm-rule", checkAuth, async (req, res) => {
  try {
    var emqxRuleId = req.query.emqxRuleId;

    var r = await deleteAlarmRule(emqxRuleId);

    if (r) {
      const response = {
        status: "success"
      };

      return res.json(response);
    } else {
      const response = {
        status: "error"
      };

      return res.json(response);
    }
  } catch (error) {
    console.log(error);
  }
});





// ─────────────────────────────────────────────────────────────────────────────
// GET /api/alarms — consola de triaje multi-sitio (FASE 2).
// Episodios por (ruleId, dId): último evento manda — kind!=resolve → activa
// (ack si ackAt), resolve → resuelta. Query: status (active|resolved|all,
// default active), severity, siteId, limit (default 100, máx 500), before
// (cursor ms epoch sobre el tiempo del último evento del episodio).
// ─────────────────────────────────────────────────────────────────────────────
router.get("/alarms", checkAuth, async (req, res) => {
  try {
    const now = Date.now();

    const status = ['active', 'resolved', 'all'].includes(req.query.status)
      ? req.query.status : 'active';
    const severity = ['info', 'warning', 'critical'].includes(req.query.severity)
      ? req.query.severity : null;
    const siteId = req.query.siteId || null;

    let limit = parseInt(req.query.limit, 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = ALARMS_LIMIT_DEFAULT;
    if (limit > ALARMS_LIMIT_MAX) limit = ALARMS_LIMIT_MAX;

    const beforeRaw = req.query.before;
    const before = beforeRaw !== undefined ? parseInt(beforeRaw, 10) : null;

    const notifFilter = await buildReadFilter(req, 'Notification');
    const extraMatch = {};
    if (severity) extraMatch.severity = severity;
    if (siteId)   extraMatch.siteId = siteId;

    const groups   = await Notification.aggregate(pipelineEpisodios(notifFilter, extraMatch, now));
    const childAgg = await Notification.aggregate(pipelineChildCount(notifFilter));
    const childMap = new Map(childAgg.map(c => [`${c._id.parent}|${c._id.siteId}`, c.count]));

    // siteName: join de lectura contra Site gateado (mismo criterio que dashboard_noc).
    const siteIds = [...new Set(groups.map(g => g.siteId).filter(Boolean))];
    const siteFilter = await buildReadFilter(req, 'Site');
    const sites = siteIds.length
      ? await Site.find({ ...siteFilter, siteCode: { $in: siteIds } }, { siteCode: 1, nombre: 1, _id: 0 }).lean()
      : [];
    const siteNameByCode = new Map(sites.map(s => [s.siteCode, s.nombre]));

    let items = groups.map(g => episodioAItem(g, now, childMap, siteNameByCode));

    if (status === 'active')   items = items.filter(it => it.state !== 'resolved');
    if (status === 'resolved') items = items.filter(it => it.state === 'resolved');
    if (Number.isFinite(before)) items = items.filter(it => it.lastEventTime < before);

    // Orden de triaje: severidad desc (critical>warning>info), luego edad desc.
    items.sort((a, b) =>
      (SEV_RANK[a.severity] ?? 3) - (SEV_RANK[b.severity] ?? 3) || b.ageMs - a.ageMs);

    const page = items.slice(0, limit);
    const nextCursor = page.length === limit ? page[page.length - 1].lastEventTime : null;
    page.forEach(it => delete it.lastEventTime);
    // Propuesta Alarmas (2026-11) — qué pasa · qué hacer · avance de los pasos, sin abrir el detalle.
    try { await enrichItems(page); }
    catch (e) { console.log("ERROR ENRICHING ALARMS LIST", e && (e.stack || e.message)); }
    page.forEach(it => { delete it._leaves; delete it._stepsDone; });

    return res.json({
      status: "success",
      data: { now, count: page.length, items: page, nextCursor }
    });
  } catch (error) {
    console.log("ERROR GETTING ALARMS CONSOLE");
    console.log(error);
    return res.status(500).json({ status: "error", error });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/alarms/summary — KPIs de la banda superior + badge de la campana.
// mttrSec24h: promedio de duración de episodios resueltos en 24h (cada resolve
// se aparea con su fire previo por ruleId+dId; resolve huérfano no promedia).
// Registrada ANTES de /alarms/:id/detail para que "summary" no caiga en :id.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/alarms/summary", checkAuth, async (req, res) => {
  try {
    const now = Date.now();
    const notifFilter = await buildReadFilter(req, 'Notification');

    const groups = await Notification.aggregate(pipelineEpisodios(notifFilter, {}, now));

    const active = { critical: 0, warning: 0, info: 0, total: 0 };
    let unacked = 0;
    let oldestUnackedFiredAt = null;
    for (const g of groups) {
      if (g.lastKind === 'resolve') continue;
      const sev = ['critical', 'warning', 'info'].includes(g.lastSeverity) ? g.lastSeverity : 'info';
      active[sev]++;
      active.total++;
      if (g.ackAt == null) {
        unacked++;
        // Episodio activo ⇒ último evento ES el fire ⇒ lastTime = firedAt.
        if (oldestUnackedFiredAt === null || g.lastTime < oldestUnackedFiredAt) {
          oldestUnackedFiredAt = g.lastTime;
        }
      }
    }

    // MTTR 24h — pares fire→resolve por ruleId+dId con resolve dentro de la ventana.
    const resolves = await Notification.find({
      ...notifFilter, ruleId: { $ne: null }, kind: 'resolve', time: { $gte: now - DAY_MS }
    }).select({ ruleId: 1, dId: 1, time: 1, _id: 0 }).lean();

    let durSumSec = 0, durCount = 0;
    await Promise.all(resolves.map(async r => {
      // $ne:'resolve' cubre 'fire' y docs viejos sin kind (default del schema).
      const fire = await Notification.findOne({
        ...notifFilter, ruleId: r.ruleId, dId: r.dId,
        kind: { $ne: 'resolve' }, time: { $lt: r.time }
      }).sort({ time: -1 }).select({ time: 1, _id: 0 }).lean();
      if (fire) { durSumSec += (r.time - fire.time) / 1000; durCount++; }
    }));
    const mttrSec24h = durCount ? Math.round(durSumSec / durCount) : null;

    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const resolvedToday = await Notification.countDocuments({
      ...notifFilter, ruleId: { $ne: null }, kind: 'resolve', time: { $gte: startOfDay.getTime() }
    });

    return res.json({
      status: "success",
      data: {
        now,
        active,
        unacked,
        oldestUnackedAgeMs: oldestUnackedFiredAt !== null ? now - oldestUnackedFiredAt : null,
        mttrSec24h,
        resolvedToday
      }
    });
  } catch (error) {
    console.log("ERROR GETTING ALARMS SUMMARY");
    console.log(error);
    return res.status(500).json({ status: "error", error });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/alarms/:id/detail — ficha completa de UNA alarma (id = _id de la
// notificación, fire o resolve indistintamente: se resuelve el episodio por
// ruleId+dId). 404 si no existe o está fuera de scope (no revela existencia).
// ─────────────────────────────────────────────────────────────────────────────
router.get("/alarms/:id/detail", checkAuth, async (req, res) => {
  try {
    const now = Date.now();
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ status: "error", error: "Alarm not found" });
    }

    const notifFilter = await buildReadFilter(req, 'Notification');
    const notif = await Notification.findOne({ ...notifFilter, _id: id }).lean();
    if (!notif || !notif.ruleId) {
      return res.status(404).json({ status: "error", error: "Alarm not found" });
    }

    const ruleId = notif.ruleId;
    const dId = notif.dId;
    const kindOf = e => e.kind || 'fire';

    // Historia completa del episodio (pareja ruleId+dId, ascendente).
    const events = await Notification.find({ ...notifFilter, ruleId, dId })
      .sort({ time: 1 }).lean();

    const last = events.length ? events[events.length - 1] : notif;
    const state = kindOf(last) === 'resolve'
      ? 'resolved'
      : (last.ackAt != null ? 'ack' : 'active');

    let firedAt = null, resolvedAt = null;
    if (state === 'resolved') {
      resolvedAt = last.time;
      for (let i = events.length - 1; i >= 0; i--) {
        if (kindOf(events[i]) !== 'resolve' && events[i].time <= resolvedAt) {
          firedAt = events[i].time;
          break;
        }
      }
    } else {
      firedAt = last.time;
    }

    const alarm = {
      ...notif,
      kind: kindOf(notif),
      state,
      firedAt,
      resolvedAt,
      durationSec: (state === 'resolved' && firedAt != null)
        ? Math.round((resolvedAt - firedAt) / 1000)
        : null
    };

    // ── Telemetría de la variable: fireTime−2h → now (activa) o resolvedAt+1h.
    let telemetry = [];
    let telemetryDownsampled = false;
    const variable = notif.variable || null;
    if (variable) {
      const sinceMs = (firedAt != null ? firedAt : notif.time) - DETAIL_PRE_FIRE_H * HOUR_MS;
      const untilMs = (state === 'resolved' && resolvedAt != null)
        ? resolvedAt + DETAIL_POST_RESOLVE_H * HOUR_MS
        : now;
      const docs = await historyQuery({ dId, variable, sinceMs });
      let serie = docs
        .map(d => ({ time: d.time, value: d.value }))
        .filter(p => p.time <= untilMs && typeof p.value === 'number' && Number.isFinite(p.value));
      if (serie.length > TELEMETRY_MAX_POINTS) {
        serie = submuestrear(serie, TELEMETRY_MAX_POINTS);
        telemetryDownsampled = true;
      }
      telemetry = serie;
    }

    // ── threshold de la regla: el del evento consultado; si no, el del evento
    //    más reciente del MISMO episodio/regla que lo declare (los resolve
    //    suelen traer thresholdUsed null y el fire del par sí lo tiene).
    let ruleThreshold = typeof notif.thresholdUsed === 'number' ? notif.thresholdUsed : null;
    if (ruleThreshold == null) {
      for (let i = events.length - 1; i >= 0; i--) {
        if (typeof events[i].thresholdUsed === 'number') { ruleThreshold = events[i].thresholdUsed; break; }
      }
    }

    // ── Forecast: regresión lineal sobre las últimas ~2h, honesta. Solo modos
    //    con serie simple vs umbral. `points` se devuelven con cualquier R²
    //    (quality lo explicita); etaMinutes solo con ajuste ok y convergencia.
    //    El gate de modo usa el FIRE del episodio: si el detalle se abrió por
    //    el evento resolve, su mode ('resolve-by-*') suprimiría el forecast
    //    de una regla que sí proyecta.
    const fireEvent = (firedAt != null)
      ? (events.find(e => kindOf(e) !== 'resolve' && e.time === firedAt) || notif)
      : notif;
    const forecast = await buildForecast(fireEvent, dId, variable, now, ruleThreshold);

    // ── currentValue: última lectura de telemetría (alarm.value es el valor
    //    del EVENTO y en resueltas/cross suele ser null).
    const currentValue = telemetry.length ? telemetry[telemetry.length - 1].value : null;

    // ── threshold efectivo expuesto al front: el de la regla; si no, el del
    //    forecast. null real (cross sin umbral) → el front muestra "—".
    const threshold = ruleThreshold != null
      ? ruleThreshold
      : (forecast && typeof forecast.threshold === 'number' ? forecast.threshold : null);

    // ── Recurrencia 30d sobre la misma pareja ruleId+dId.
    const recurrence = buildRecurrence(events, now, kindOf);

    // ── Episodios previos (30d, excluye el actual) para las bandas del hero.
    const episodes = buildEpisodes(events, now, kindOf, firedAt);

    // ── Siblings: hasta 4 variables más del mismo dId (6h, 1 punto/5min).
    const siblings = await buildSiblings(notifFilter, dId, variable, now);

    // ── Autonomía: últimos valores si hay muestras recientes (<6h).
    const autonomy = await buildAutonomy(dId, now);

    // ── Children: alarmas activas con correlationParent === ruleId, mismo site.
    const children = await buildChildren(notifFilter, ruleId, notif.siteId);

    // ── G1b — cómo cierra la regla y en qué etapa está su GRAFCET ahora.
    const { rule, fsm, ruleRaw, fsmRow } = await buildRuleState(ruleId, dId, notif.siteId);

    // ── spec_detalle_alarma_v2 — qué pasa · por qué · cómo se soluciona · contexto.
    // Si algo de esto falla, el detalle igual responde (el detalle anterior no lo necesita).
    let v2 = null;
    const win = req.query.win === '24h' ? '24h' : null;   // período del gráfico: el episodio (default) o 24 horas
    try { v2 = await buildDetailV2({ notifFilter, notif, fireEvent, events, kindOf, firedAt, resolvedAt, state, now, ruleRaw, fsmRow, win }); }
    catch (e) { console.log("ERROR BUILDING ALARM DETAIL V2", e && (e.stack || e.message)); }

    return res.json({
      status: "success",
      data: {
        now,
        alarm,
        telemetry,
        telemetryDownsampled,
        currentValue,
        threshold,
        forecast,
        recurrence,
        episodes,
        siblings,
        autonomy,
        children,
        rule,
        fsm,
        v2
      }
    });
  } catch (error) {
    console.log("ERROR GETTING ALARM DETAIL");
    console.log(error);
    return res.status(500).json({ status: "error", error });
  }
});

//**********************
//**** FUNCTIONS *******
//********************** 

//CREATE ALARM
async function createAlarmRule(newAlarm) {
  try {
    const url = "http://" + process.env.EMQX_API_HOST + ":8085/api/v4/rules";

    // topicExample = userid/did/temp  //msgExample = {value: 20}
    const topic =
      newAlarm.userId + "/" + newAlarm.dId + "/" + newAlarm.variable + "/sdata";

    const rawsql =
      'SELECT username, topic, payload FROM "' +
      topic +
      '" WHERE payload.value ' +
      newAlarm.condition +
      " " +
      newAlarm.value +
      " AND is_not_null(payload.value)";

    var newRule = {
      rawsql: rawsql,
      actions: [
        {
          name: "data_to_webserver",
          params: {
            $resource: global.alarmResource.id,
            payload_tmpl:
              '{"userId":"' +
              newAlarm.userId +
              '","payload":${payload},"topic":"${topic}"}'
          }
        }
      ],
      description: "ALARM-RULE",
      enabled: newAlarm.status
    };

    //save rule in emqx - grabamos la regla en emqx
    const res = await axios.post(url, newRule, auth);
    var emqxRuleId = res.data.data.id;



    if (res.data.data && res.status === 200) {
      //save rule in mongo -- grabamos regla en mongo
      const mongoRule = await AlarmRule.create({
        userId: newAlarm.userId,
        dId: newAlarm.dId,
        emqxRuleId: emqxRuleId,
        status: newAlarm.status,
        variable: newAlarm.variable,
        variableFullName: newAlarm.variableFullName,
        value: newAlarm.value,
        condition: newAlarm.condition,
        triggerTime: newAlarm.triggerTime,
        createTime: Date.now()
      });

      const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + mongoRule.emqxRuleId;

      const payload_templ =
        '{"userId":"' +
        newAlarm.userId +
        '","dId":"' +
        newAlarm.dId +
        '","deviceName":"' +
        newAlarm.deviceName +
        '","payload":${payload},"topic":"${topic}","emqxRuleId":"' +
        mongoRule.emqxRuleId +
        '","value":' +
        newAlarm.value +
        ',"condition":"' +
        newAlarm.condition +
        '","variable":"' +
        newAlarm.variable +
        '","variableFullName":"' +
        newAlarm.variableFullName +
        '","triggerTime":' +
        newAlarm.triggerTime +
        "}";

      newRule.actions[0].params.payload_tmpl = payload_templ;

      const res = await axios.put(url, newRule, auth);

      console.log("New Alarm Rule Created...".green);

      return true;
    }
  } catch (error) {
    console.log(error);
    return false;
  }
}

//UPDATE ALARM STATUS
async function updateAlarmRuleStatus(emqxRuleId, status) {
  try {
    const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + emqxRuleId;

    const newRule = {
      enabled: status
    };

    const res = await axios.put(url, newRule, auth);

    if (res.status === 200) {
      await AlarmRule.updateOne({ emqxRuleId: emqxRuleId }, { status: status });

      console.log("Saver Rule Status Updated...".green);

      return true;
    }
  } catch (error) {
    console.log(error);
    return false;
  }
}

//DELETE ONLY ONE RULE
async function deleteAlarmRule(emqxRuleId) {
  try {
    const url = "http://"+process.env.EMQX_API_HOST+":8085/api/v4/rules/" + emqxRuleId;

    const emqxRule = await axios.delete(url, auth);

    const deleted = await AlarmRule.deleteOne({ emqxRuleId: emqxRuleId });

    return true;
  } catch (error) {
    console.log(error);
    return false;
  }
}

// ── Helpers FASE 2 (consola de alarmas) ─────────────────────────────────────

// Pipeline de episodios: agrupa Notification por (ruleId, dId) quedándose con
// el ÚLTIMO evento (sort time desc + $first). Mismo criterio que sites.js:195
// y dashboard_noc.js:367. kind ausente → 'fire' (default del schema, docs viejos).
// `since24` acota repeatCount (fires de la pareja en últimas 24h).
function pipelineEpisodios(notifFilter, extraMatch, now) {
  return [
    { $match: { ...notifFilter, ruleId: { $ne: null }, ...extraMatch } },
    { $sort: { time: -1 } },
    { $group: {
        _id: { ruleId: "$ruleId", dId: "$dId" },
        lastTime:          { $first: "$time" },
        lastKind:          { $first: { $ifNull: ["$kind", "fire"] } },
        lastSeverity:      { $first: "$severity" },
        lastValue:         { $first: "$value" },
        lastEventId:       { $first: "$_id" },
        label:             { $first: "$label" },
        reason:            { $first: "$reason" },
        recommendation:    { $first: "$recommendation" },
        mode:              { $first: "$mode" },
        variable:          { $first: "$variable" },
        unit:              { $first: "$unit" },
        thresholdUsed:     { $first: "$thresholdUsed" },
        siteId:            { $first: "$siteId" },
        deviceName:        { $first: "$deviceName" },
        correlationParent: { $first: "$correlationParent" },
        acknowledgedBy:    { $first: "$acknowledgedBy" },
        ackAt:             { $first: "$ackAt" },
        leaves:            { $first: "$leaves" },
        stepsDone:         { $first: "$stepsDone" },
        // Fire que abrió el episodio cuando el último evento es resolve:
        // es el fire más reciente de la pareja (precede al resolve por orden).
        lastFireTime: { $max: { $cond: [
          { $eq: [ { $ifNull: ["$kind", "fire"] }, "fire" ] }, "$time", null ] } },
        fires24h: { $sum: { $cond: [
          { $and: [
            { $eq: [ { $ifNull: ["$kind", "fire"] }, "fire" ] },
            { $gte: [ "$time", now - DAY_MS ] }
          ] }, 1, 0 ] } }
    } },
    { $sort: { lastTime: -1 } },
    { $limit: ALARMS_GROUP_CAP }
  ];
}

// Conteo de hijas activas por (correlationParent, siteId): episodios de la
// cascada (DEC-REF-50) cuyo último evento no es resolve.
function pipelineChildCount(notifFilter) {
  return [
    { $match: { ...notifFilter, ruleId: { $ne: null }, correlationParent: { $ne: null } } },
    { $sort: { time: -1 } },
    { $group: {
        _id: { ruleId: "$ruleId", dId: "$dId" },
        lastKind: { $first: { $ifNull: ["$kind", "fire"] } },
        parent:   { $first: "$correlationParent" },
        siteId:   { $first: "$siteId" }
    } },
    { $match: { lastKind: { $ne: "resolve" } } },
    { $group: { _id: { parent: "$parent", siteId: "$siteId" }, count: { $sum: 1 } } }
  ];
}

// Grupo de agregación → ítem de la consola. state ∈ {active, ack, resolved}.
function episodioAItem(g, now, childMap, siteNameByCode) {
  const state = g.lastKind === 'resolve'
    ? 'resolved'
    : (g.ackAt != null ? 'ack' : 'active');
  const firedAt    = state === 'resolved' ? (g.lastFireTime != null ? g.lastFireTime : null) : g.lastTime;
  const resolvedAt = state === 'resolved' ? g.lastTime : null;
  const anchor     = firedAt != null ? firedAt : g.lastTime;

  return {
    notificationId: g.lastEventId,
    ruleId: g._id.ruleId,
    dId: g._id.dId,
    deviceName: g.deviceName || null,
    siteId: g.siteId || null,
    siteName: siteNameByCode.get(g.siteId) || null,
    severity: g.lastSeverity || 'info',
    label: g.label || null,
    reason: g.reason || null,
    recommendation: g.recommendation || null,
    mode: g.mode || null,
    variable: g.variable || null,
    unit: g.unit || null,
    value: g.lastValue != null ? g.lastValue : null,
    thresholdUsed: g.thresholdUsed != null ? g.thresholdUsed : null,
    correlationParent: g.correlationParent || null,
    state,
    firedAt,
    resolvedAt,
    durationSec: (state === 'resolved' && firedAt != null)
      ? Math.round((resolvedAt - firedAt) / 1000)
      : null,
    ageMs: now - anchor,
    acknowledgedBy: g.acknowledgedBy || null,
    ackAt: g.ackAt != null ? g.ackAt : null,
    repeatCount: g.fires24h,
    childCount: childMap.get(`${g._id.ruleId}|${g.siteId}`) || 0,
    _leaves: Array.isArray(g.leaves) ? g.leaves : null,       // internos: los usa enrichItems y se borran
    _stepsDone: Array.isArray(g.stepsDone) ? g.stepsDone : [],
    lastEventTime: g.lastTime   // interno: cursor/sort; se borra antes de responder
  };
}

// Propuesta Alarmas (2026-11) — completa cada ítem de la lista con lo que el operador lee sin
// abrir el detalle: qué significa y qué hacer (textos de la regla o heredados de la ficha, igual
// que el detalle), cuántos pasos tiene y cuántos se hicieron, el nombre de la medición y el
// valor del límite para reemplazar {umbral}. Solo lectura; si falla, la lista responde igual.
async function enrichItems(items) {
  if (!items.length) return;
  const db = mongoose.connection.db;
  const ruleIds = [...new Set(items.map(i => i.ruleId).filter(Boolean))];
  const packs = await RulePack.find({ 'rules.ruleId': { $in: ruleIds } }, { rules: 1 }).lean();
  const ruleBy = new Map();
  for (const p of packs) for (const r of (p.rules || [])) if (ruleIds.includes(r.ruleId) && !ruleBy.has(r.ruleId)) ruleBy.set(r.ruleId, r);
  const dIds = [...new Set(items.map(i => i.dId).filter(Boolean))];
  const devs = dIds.length ? await Device.find({ dId: { $in: dIds } }, { dId: 1, name: 1, deviceType: 1, _id: 0 }).lean() : [];
  const devBy = new Map(devs.map(d => [d.dId, d]));
  const types = new Set(devs.map(d => d.deviceType).filter(Boolean));
  for (const r of ruleBy.values()) {
    if (r.deviceType) types.add(r.deviceType);
    leafList(r.crossExpr).forEach(l => { if (l.deviceType) types.add(l.deviceType); });
  }
  const sheets = types.size ? await db.collection('equipmentsheets').find({ deviceType: { $in: [...types] } })
    .project({ deviceType: 1, variables: 1 }).toArray() : [];
  const sheetBy = new Map(sheets.map(s => [s.deviceType, s]));
  const meta = (dt, v) => {
    const s = sheetBy.get(dt); const x = s && (s.variables || []).find(z => z.name === v);
    return x ? { label: x.label || null, unit: x.unit || null, type: x.type || null, enumValues: x.enumValues || null } : { label: null, unit: null, type: null, enumValues: null };
  };
  for (const it of items) {
    const r = ruleBy.get(it.ruleId) || null;
    const dt = (devBy.get(it.dId) || {}).deviceType || (r && r.deviceType) || null;
    it.deviceType = dt;
    it.perSite = !!(r && r.type === 'cross' && !(r.scope && r.scope.deviceType));
    // El valor y el límite del aviso solo están en la escala de la medición si la regla compara su valor.
    it.plainValue = !!(r && (r.type === 'D' || r.type === 'C'));
    it.varMeta = meta(dt, it.variable);
    const tx = r ? inheritTexts({ meaning: r.meaning, recommendation: r.recommendation, steps: r.steps, condition: r.condition,
      crossExpr: r.crossExpr, type: r.type, deviceType: r.deviceType, variable: r.variable }, sheetBy) : null;
    it.meaning = (tx && tx.meaning) || '';
    if (tx && tx.recommendation) it.recommendation = tx.recommendation;
    const steps = tx && Array.isArray(tx.steps) ? tx.steps.filter(Boolean) : [];
    it.stepsTotal = steps.length;
    it.stepsDoneCount = (it._stepsDone || []).filter(x => x && Number.isInteger(x.i) && x.i < steps.length).length;
    // {umbral}: el valor del límite del que salen los textos (el de la condición que lo usa al avisar).
    const ref = tx && tx._textos && tx._textos.ref;
    let um = null;
    if (ref && it._leaves) {
      const l = it._leaves.find(x => x && x.variable === ref.variable && (!x.deviceType || x.deviceType === ref.deviceType) && typeof x.threshold === 'number');
      if (l) um = { value: l.threshold, ...meta(l.deviceType || ref.deviceType, l.variable) };
    }
    if (!um && it.plainValue && typeof it.thresholdUsed === 'number' && (!ref || ref.variable === it.variable)) um = { value: it.thresholdUsed, ...it.varMeta };
    it.umbral = um;
  }
}

// Submuestrea una serie a <= max puntos conservando extremos (paso uniforme).
// Réplica del helper de qa.js.
function submuestrear(arr, max) {
  if (arr.length <= max) return arr;
  const paso = (arr.length - 1) / (max - 1);
  const out = [];
  for (let i = 0; i < max; i++) out.push(arr[Math.round(i * paso)]);
  return out;
}

// Bucketiza una serie asc por time a 1 punto por bucket (último del bucket).
function bucketizar(serie, bucketMs) {
  const out = [];
  let curBucket = null;
  for (const p of serie) {
    const b = Math.floor(p.time / bucketMs);
    if (b !== curBucket) { out.push(p); curBucket = b; }
    else out[out.length - 1] = p;
  }
  return out;
}

// Regresión lineal por mínimos cuadrados (x=minutos relativos, y=valor).
// Réplica de qa.js:90. Devuelve slope/min, intercept, r2 y n.
function regresionLineal(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy;
  }
  if (sxx === 0) return { slope: 0, intercept: my, r2: 0, n };
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy === 0 ? 1 : Math.max(0, Math.min(1, (sxy * sxy) / (sxx * syy)));
  return { slope, intercept, r2, n };
}

// Forecast del detalle. null (suprimido) si: modo sin serie simple, sin
// variable, <FORECAST_MIN_N muestras en 2h, o pendiente plana (slope=0 → no
// converge). Con datos suficientes devuelve SIEMPRE la proyección `points`;
// la honestidad va en `quality` (r2 de la recta contra la serie CRUDA) y en
// `etaMinutes`, que solo se publica si quality==='ok' y la pendiente converge
// al umbral dentro de FORECAST_ETA_CAP_H. La serie se suaviza con EMA antes
// de la regresión (datos reales muy ruidosos) pero el R² se mide contra los
// valores crudos — suavizar no infla la confianza reportada.
async function buildForecast(notif, dId, variable, now, thresholdOverride = null) {
  if (!FORECAST_MODES.includes(notif.mode)) return null;
  if (!variable) return null;

  const docs = await historyQuery({ dId, variable, sinceMs: now - FORECAST_WINDOW_H * HOUR_MS });
  const serie = docs
    .map(d => ({ time: d.time, value: d.value }))
    .filter(p => typeof p.value === 'number' && Number.isFinite(p.value));
  if (serie.length < FORECAST_MIN_N) return null;

  const t0 = serie[0].time;
  const xs = serie.map(p => (p.time - t0) / 60000);
  const ysRaw = serie.map(p => p.value);

  // EMA sobre la secuencia (muestreo ~regular en la flota).
  const ys = [];
  let acc = ysRaw[0];
  for (const y of ysRaw) {
    acc = FORECAST_EMA_ALPHA * y + (1 - FORECAST_EMA_ALPHA) * acc;
    ys.push(acc);
  }

  const { slope, intercept, n } = regresionLineal(xs, ys);
  if (slope === 0) return null;

  // R² de la recta ajustada contra la serie CRUDA.
  const my = ysRaw.reduce((a, b) => a + b, 0) / ysRaw.length;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < ysRaw.length; i++) {
    const yhat = intercept + slope * xs[i];
    ssRes += (ysRaw[i] - yhat) * (ysRaw[i] - yhat);
    ssTot += (ysRaw[i] - my) * (ysRaw[i] - my);
  }
  const r2 = ssTot === 0 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / ssTot));
  const quality = r2 >= FORECAST_MIN_R2 ? 'ok' : 'low';

  const tLast = serie[serie.length - 1].time;
  const xLast = (tLast - t0) / 60000;
  const yNow = intercept + slope * xLast;
  const threshold = thresholdOverride != null
    ? thresholdOverride
    : (typeof notif.thresholdUsed === 'number' ? notif.thresholdUsed : null);

  let etaMinutes = null;
  if (threshold != null && quality === 'ok') {
    const apunta = (threshold > yNow && slope > 0) || (threshold < yNow && slope < 0);
    if (apunta) {
      const eta = (threshold - yNow) / slope;   // minutos desde tLast
      if (eta >= 0 && eta <= FORECAST_ETA_CAP_H * 60) {
        etaMinutes = Math.round(eta * 10) / 10;
      }
    }
  }

  // Proyección a +FORECAST_HORIZON_H cada FORECAST_STEP_MIN desde tLast.
  const points = [];
  const steps = Math.round(FORECAST_HORIZON_H * 60 / FORECAST_STEP_MIN);
  for (let i = 1; i <= steps; i++) {
    const dm = i * FORECAST_STEP_MIN;
    points.push({ time: tLast + dm * 60000, value: intercept + slope * (xLast + dm) });
  }

  return {
    slopePerMin: +slope.toFixed(6),
    r2: +r2.toFixed(3),
    n,
    threshold,
    etaMinutes,
    quality,
    points
  };
}

// Episodios previos del mismo ruleId+dId en 30d, para las bandas sombreadas
// del hero. Un episodio = fire + el resolve que le sigue (si existe; abierto
// → resolvedAt null). Se excluye el episodio actual (mismo firedAt) y se
// devuelven como mucho EPISODES_MAX, los más recientes.
function buildEpisodes(events, now, kindOf, currentFiredAt) {
  const since = now - RECURRENCE_DAYS * DAY_MS;
  const out = [];
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (kindOf(e) === 'resolve' || e.time < since) continue;
    const next = events[i + 1];
    out.push({
      firedAt: e.time,
      resolvedAt: (next && kindOf(next) === 'resolve') ? next.time : null
    });
  }
  return out
    .filter(ep => ep.firedAt !== currentFiredAt)
    .slice(-EPISODES_MAX);
}

// Recurrencia 30d de la pareja ruleId+dId. weekly: 5 buckets de 7d, del más
// viejo al más reciente. Con fires30d<3 igual devuelve los números — el
// frontend decide si muestra "basado en N episodios".
function buildRecurrence(events, now, kindOf) {
  const since30 = now - RECURRENCE_DAYS * DAY_MS;
  const ev30 = events.filter(e => e.time >= since30);
  const fires = ev30.filter(e => kindOf(e) !== 'resolve');

  let mtbfHours = null;
  if (fires.length >= 2) {
    let gaps = 0;
    for (let i = 1; i < fires.length; i++) gaps += fires[i].time - fires[i - 1].time;
    mtbfHours = +((gaps / (fires.length - 1)) / HOUR_MS).toFixed(2);
  }

  // Duración media de episodios: cada fire se aparea con el evento siguiente
  // si es resolve (otro fire antes → episodio solapado, se omite del promedio).
  let durSum = 0, durN = 0;
  for (let i = 0; i < ev30.length; i++) {
    if (kindOf(ev30[i]) === 'resolve') continue;
    const next = ev30[i + 1];
    if (next && kindOf(next) === 'resolve') { durSum += next.time - ev30[i].time; durN++; }
  }
  const avgDurationMin = durN ? +(durSum / durN / 60000).toFixed(1) : null;

  const weekly = new Array(WEEKLY_BUCKETS).fill(0);
  const weekStart = now - WEEKLY_BUCKETS * 7 * DAY_MS;
  fires.forEach(f => {
    const idx = Math.floor((f.time - weekStart) / (7 * DAY_MS));
    if (idx >= 0 && idx < WEEKLY_BUCKETS) weekly[idx]++;
  });

  return { fires30d: fires.length, mtbfHours, avgDurationMin, weekly };
}

// Siblings: hasta SIBLING_MAX variables del mismo dId (distinct en 24h,
// excluye la de la alarma y las de autonomía), serie 6h bucketizada a 5min.
// threshold: umbral de la notificación MÁS RECIENTE (cualquier estado, 30d)
// de ese dId+variable — el episodio activo no alcanza: tras un resolve el
// último evento suele traer thresholdUsed null.
// variableFullName/unit: Data no los guarda; se resuelven Device → Template
// (widgets y sources), mismo criterio que dashboard_noc (primer widget que
// declara la variable gana).
async function buildSiblings(notifFilter, dId, alarmVariable, now) {
  const vars = await Data.distinct('variable', { dId, time: { $gte: now - SIBLING_DISCOVERY_H * HOUR_MS } });
  const others = vars
    .filter(v => v && v !== alarmVariable && !AUTONOMY_VARS.includes(v))
    .slice(0, SIBLING_MAX);
  if (!others.length) return [];

  const thAgg = await Notification.aggregate([
    { $match: {
        ...notifFilter,
        dId,
        ruleId: { $ne: null },
        variable: { $in: others },
        thresholdUsed: { $type: 'number' },
        time: { $gte: now - RECURRENCE_DAYS * DAY_MS }
    } },
    { $sort: { time: -1 } },
    { $group: { _id: '$variable', thresholdUsed: { $first: '$thresholdUsed' } } }
  ]);
  const thByVar = {};
  thAgg.forEach(t => { thByVar[t._id] = t.thresholdUsed; });

  const metaByVar = await variableMetaPorDId(dId);

  const siblings = [];
  for (const v of others) {
    const docs = await Data.find(
      { dId, variable: v, time: { $gte: now - SIBLING_HOURS * HOUR_MS } },
      { time: 1, value: 1, _id: 0 }
    ).sort({ time: 1 }).lean();
    const serie = docs
      .filter(d => typeof d.value === 'number' && Number.isFinite(d.value))
      .map(d => ({ time: d.time, value: d.value }));
    const meta = metaByVar[v] || {};
    siblings.push({
      variable: v,
      variableFullName: meta.fullName || null,
      unit: meta.unit || null,
      threshold: thByVar[v] != null ? thByVar[v] : null,
      points: bucketizar(serie, SIBLING_BUCKET_MS)
    });
  }
  return siblings;
}

// Mapa variable → {fullName, unit} del template del equipo (widgets + sources
// multi-fuente). {} si el device no existe o no tiene template.
async function variableMetaPorDId(dId) {
  const out = {};
  const device = await Device.findOne({ dId }, { templateId: 1, _id: 0 }).lean();
  if (!device || !device.templateId) return out;
  const tpl = await Template.findById(device.templateId, { widgets: 1 }).lean();
  if (!tpl) return out;
  const take = (variable, fullName, unit) => {
    if (variable && !out[variable]) {
      out[variable] = { fullName: fullName || null, unit: unit || null };
    }
  };
  for (const w of (tpl.widgets || [])) {
    take(w.variable, w.variableFullName, w.unit);
    for (const s of (w.sources || [])) take(s.variable, s.variableFullName, s.unit);
  }
  return out;
}

// Autonomía (DEC-REF-115): últimos valores de las variables autonomy_* del dId
// si la muestra de autonomy_hours es reciente (<AUTONOMY_MAX_AGE_H). Si no, null
// (el frontend no muestra la tarjeta). autonomy_source viaja como string.
async function buildAutonomy(dId, now) {
  const docs = await Data.find(
    { dId, variable: { $in: AUTONOMY_VARS }, time: { $gte: now - AUTONOMY_MAX_AGE_H * HOUR_MS } },
    { variable: 1, value: 1, time: 1, _id: 0 }
  ).sort({ time: -1 }).lean();

  const lastByVar = {};
  for (const d of docs) {
    if (lastByVar[d.variable] === undefined) lastByVar[d.variable] = d;
  }
  if (!lastByVar.autonomy_hours) return null;

  return {
    hours:  lastByVar.autonomy_hours.value,
    liters: lastByVar.autonomy_liters ? lastByVar.autonomy_liters.value : null,
    lph:    lastByVar.autonomy_lph    ? lastByVar.autonomy_lph.value    : null,
    source: lastByVar.autonomy_source ? lastByVar.autonomy_source.value : null,
    time:   lastByVar.autonomy_hours.time
  };
}

// Children: episodios ACTIVOS con correlationParent === ruleId en el mismo site.
async function buildChildren(notifFilter, ruleId, siteId) {
  if (!siteId) return [];
  const groups = await Notification.aggregate([
    { $match: { ...notifFilter, correlationParent: ruleId, siteId, ruleId: { $ne: null } } },
    { $sort: { time: -1 } },
    { $group: {
        _id: { ruleId: "$ruleId", dId: "$dId" },
        lastKind:     { $first: { $ifNull: ["$kind", "fire"] } },
        lastTime:     { $first: "$time" },
        lastEventId:  { $first: "$_id" },
        severity:     { $first: "$severity" },
        label:        { $first: "$label" },
        variable:     { $first: "$variable" },
        value:        { $first: "$value" },
        unit:         { $first: "$unit" },
        thresholdUsed:{ $first: "$thresholdUsed" }
    } },
    { $match: { lastKind: { $ne: "resolve" } } },
    { $sort: { lastTime: -1 } }
  ]);
  return groups.map(g => ({
    notificationId: g.lastEventId,
    ruleId: g._id.ruleId,
    dId: g._id.dId,
    severity: g.severity || 'info',
    label: g.label || null,
    variable: g.variable || null,
    value: g.value != null ? g.value : null,
    unit: g.unit || null,
    thresholdUsed: g.thresholdUsed != null ? g.thresholdUsed : null,
    firedAt: g.lastTime
  }));
}

// G1b — regla (tipo de cierre) + etapa vigente del GRAFCET de la instancia (colección
// rulefsm que escribe el edge; sin fila = Vigilando sin alarma abierta, reposo).
async function buildRuleState(ruleId, dId, siteId) {
  const pack = await RulePack.findOne({ 'rules.ruleId': ruleId }, { packId: 1, 'rules.$': 1 }).lean();
  const r0 = pack && pack.rules && pack.rules[0];
  const r = r0 ? { ...r0, _packId: pack.packId } : r0;
  const rule = r ? {
    type: r.type, metric: r.metric || null,
    resetBehavior: r.reset_behavior || 'auto',
    canService: (r.type === 'M' && r.metric === 'accumulator') || hasAccumulatorLeaf(r),
  } : null;
  let fsm = null;
  if (siteId) {
    const key = instanceKey(r, ruleId, dId, siteId);   // combinada con ancla = por equipo
    const row = await mongoose.connection.db.collection('rulefsm').findOne({ siteId, key });
    const step = row ? row.step : 'E1';
    fsm = { step, stepName: FSM_STEP_NAMES[step] || step, since: row ? row.since : null,
            alarmOpen: row ? !!row.alarmOpen : false, acked: row ? !!row.acked : false, ackedBy: row ? row.ackedBy || null : null };
    return { rule, fsm, ruleRaw: r || null, fsmRow: row || null };
  }
  return { rule, fsm, ruleRaw: r || null, fsmRow: null };
}

// ═════════ spec_detalle_alarma_v2 ═════════
const V2_PRE_MS = 90 * 60000;          // gráfico: 1 h 30 antes del aviso…
const V2_POST_MS = 30 * 60000;         // …y 30 min después del cierre (o hasta ahora)
const V2_BUCKET_MS = 60000;            // 1 punto por minuto
const V2_MAX_SERIES = 4;
const V2_PLAIN = new Set(['value', 'setpoint']);   // medidas cuyo límite está en la misma escala que la medición
const V2_MAX_POINTS = 600;             // puntos por medición antes de agrandar el paso
const V2_MAX_SPAN_MS = 7 * DAY_MS;     // tope del período del gráfico
const V2_CONTEXT_PRE_MS = HOUR_MS;     // "Cómo empezó": la hora previa al aviso
const V2_REPORTING_MS = 10 * 60000;    // equipo "reporta" si mandó algo en 10 min (frescura del motor)

const leafList = (node, out = []) => {
  if (!node) return out;
  if (Array.isArray(node.children)) node.children.forEach(c => leafList(c, out));
  else if (!Array.isArray(node.sum)) out.push(node);
  return out;
};

// Último valor de cada (dId, variable) pedido.
async function lastValues(pairs) {
  const out = {};
  await Promise.all(pairs.map(async ({ dId, variable }) => {
    const d = await Data.findOne({ dId, variable }, { value: 1, time: 1, _id: 0 }).sort({ time: -1 }).lean();
    out[dId + '|' + variable] = d ? { value: d.value, time: d.time } : null;
  }));
  return out;
}

async function buildDetailV2({ notifFilter, notif, fireEvent, events, kindOf, firedAt, resolvedAt, state, now, ruleRaw, fsmRow, win }) {
  const db = mongoose.connection.db;
  const siteId = notif.siteId || null;
  const fire = fireEvent || notif;
  const fireAt = firedAt != null ? firedAt : notif.time;

  // Regla: solo lo que la pantalla necesita (los textos y cómo cierra).
  const r = ruleRaw || {};
  // spec_textos_alarma_ficha (Qt3) — los textos vacíos se leen del límite principal de la ficha.
  let tx = null;
  if (ruleRaw) {
    const ref = mainLimitRef(ruleRaw);
    if (ref) {
      const sh = await db.collection('equipmentsheets').findOne({ deviceType: ref.deviceType }, { projection: { deviceType: 1, variables: 1 } });
      if (sh) {
        tx = inheritTexts({ meaning: r.meaning, recommendation: r.recommendation, steps: r.steps, condition: ruleRaw.condition, crossExpr: ruleRaw.crossExpr,
          type: ruleRaw.type, deviceType: ruleRaw.deviceType, variable: ruleRaw.variable }, new Map([[sh.deviceType, sh]]));
      }
    }
  }
  const txt = tx || r;
  const rule = ruleRaw ? {
    label: r.label, meaning: txt.meaning || '', steps: Array.isArray(txt.steps) ? txt.steps.filter(Boolean) : [],
    recommendation: txt.recommendation || '', textos: tx ? tx._textos : null, severity: r.severity, type: r.type, metric: r.metric || null,
    deviceType: r.deviceType, variable: r.variable, unit: r.unit || null, condition: r.condition || null,
    crossExpr: r.crossExpr || null, scope: r.scope || null, window: r.window || null, mParams: r.mParams || null,
    mWindow: r.mWindow || null, graceSec: r.graceSec || 0, resolveGraceSec: r.resolveGraceSec || 0,
    resetBehavior: r.reset_behavior || 'auto',
  } : null;

  // Equipos del sitio y fichas (nombres, mediciones, medición principal).
  const site = siteId ? await Site.findOne({ siteCode: siteId }, { siteCode: 1, nombre: 1, devices: 1, _id: 0 }).lean() : null;
  const siteDIds = (site && site.devices) || (notif.dId ? [notif.dId] : []);
  const devs = await Device.find({ dId: { $in: siteDIds } }, { dId: 1, name: 1, deviceType: 1, profileId: 1, limitOverrides: 1, batteryTech: 1, refParams: 1, _id: 0 }).lean();
  const devBy = new Map(devs.map(d => [d.dId, d]));
  const types = [...new Set(devs.map(d => d.deviceType).filter(Boolean))];
  const sheets = types.length ? await db.collection('equipmentsheets').find({ deviceType: { $in: types } })
    .project({ deviceType: 1, manufacturer: 1, model: 1, primaryVariable: 1, variables: 1 }).toArray() : [];
  const sheetBy = new Map(sheets.map(s => [s.deviceType, s]));
  const varMeta = (dt, v) => {
    const s = sheetBy.get(dt); const x = s && (s.variables || []).find(z => z.name === v);
    return x ? { label: x.label || null, unit: x.unit || null, type: x.type || null, enumValues: x.enumValues || null } : { label: null, unit: null, type: null, enumValues: null };
  };

  // Condiciones: la foto del disparo (leaves) o, en una regla simple, su única medición.
  const leaves = Array.isArray(fire.leaves) && fire.leaves.length ? fire.leaves : null;
  const nowLeaves = fsmRow && fsmRow.lastCtx && Array.isArray(fsmRow.lastCtx.leaves) ? fsmRow.lastCtx.leaves : null;
  const pairs = [];
  const addPair = (dId, variable) => { if (dId && variable && !pairs.some(p => p.dId === dId && p.variable === variable)) pairs.push({ dId, variable }); };
  let conditions;
  if (leaves) {
    conditions = leaves.map((l) => {
      const ids = l.dId ? [l.dId] : (Array.isArray(l.devices) ? l.devices.map(x => (typeof x === 'string' ? x : x && x.dId)).filter(Boolean) : []);
      const ids2 = ids.length ? ids : (notif.dId && l.deviceType === (devBy.get(notif.dId) || {}).deviceType ? [notif.dId] : []);
      ids2.slice(0, 3).forEach(id => addPair(id, l.variable));
      const n = nowLeaves && nowLeaves.find(x => x.leafId === l.leafId);
      return { leafId: l.leafId, deviceType: l.deviceType, variable: l.variable, measure: l.measure || 'value', metric: l.metric || null,
        dIds: ids2, atFire: { state: l.state, value: l.value, threshold: l.threshold },
        now: n ? { state: n.state, value: n.value, threshold: n.threshold } : null,
        meta: varMeta(l.deviceType, l.variable) };
    });
  } else if (ruleRaw && ruleRaw.type === 'cross' && ruleRaw.crossExpr) {
    // Franco 2026-10-22 — combinada simple avisada ANTES de que el motor guardara el estado de cada
    // condición: se arman las condiciones desde la regla, cada una con el equipo de su tipo en el
    // sitio (la notificación vieja traía el equipo del último mensaje, a veces otro equipo).
    const walk = (n, out = []) => { if (!n) return out; if (Array.isArray(n.children)) n.children.forEach((c) => walk(c, out)); else if (!Array.isArray(n.sum)) out.push(n); return out; };
    const c = fsmRow && fsmRow.lastCtx;
    conditions = walk(ruleRaw.crossExpr).map((l, i) => {
      const dev = devs.find((d) => d.deviceType === l.deviceType);
      const ids2 = dev ? [dev.dId] : [];
      ids2.forEach((id) => addPair(id, l.variable));
      const n = nowLeaves && nowLeaves.find((x) => x.leafId === (l.leafId || `L${i + 1}`));
      const cond = l.condition || {};
      return { leafId: l.leafId || `L${i + 1}`, deviceType: l.deviceType, variable: l.variable, measure: l.measure || 'value', metric: l.metric || null,
        dIds: ids2, atFire: { state: 'si', value: null, threshold: typeof cond.value === 'number' ? cond.value : null },
        now: n ? { state: n.state, value: n.value, threshold: n.threshold } : (c && fsmRow.lastR != null ? { state: fsmRow.lastR === 'off' ? 'no' : 'si', value: null, threshold: null } : null),
        meta: varMeta(l.deviceType, l.variable) };
    });
  } else {
    const dt = (devBy.get(notif.dId) || {}).deviceType || (rule && rule.deviceType);
    addPair(notif.dId, notif.variable);
    const c = fsmRow && fsmRow.lastCtx;
    conditions = [{ leafId: 'L1', deviceType: dt, variable: notif.variable, measure: rule && rule.type === 'C' ? 'setpoint' : rule && rule.type === 'M' ? 'metric' : 'value',
      metric: rule && rule.metric, dIds: notif.dId ? [notif.dId] : [],
      atFire: { state: 'si', value: fire.value, threshold: fire.thresholdUsed },
      now: c ? { state: fsmRow.lastR === 'off' ? 'no' : fsmRow.lastR == null ? 'sin' : 'si', value: c.value, threshold: c.thresholdUsed } : null,
      meta: varMeta(dt, notif.variable) }];
  }

  // Valores en vivo de las mediciones de la regla.
  const lv = await lastValues(pairs);
  const live = pairs.map(p => {
    const d = devBy.get(p.dId) || {};
    const v = lv[p.dId + '|' + p.variable];
    return { dId: p.dId, deviceName: d.name || p.dId, deviceType: d.deviceType || null, variable: p.variable,
      value: v ? v.value : null, time: v ? v.time : null, ...varMeta(d.deviceType, p.variable) };
  });

  // spec_perfiles_controladora (Qp5) — código de falla con significado: nombre, tipo, condición
  // del fabricante y causas posibles, del perfil de la controladora del equipo.
  let faultCodes = [];
  try {
    const fcs = [];
    for (const c of conditions) {
      if (c.variable !== 'fault_code') continue;
      for (const id of c.dIds) {
        const lvv = live.find(x => x.dId === id && x.variable === 'fault_code');
        const code = Number(c.atFire && c.atFire.value != null ? c.atFire.value : lvv && lvv.value);
        const prof = (devBy.get(id) || {}).profileId;
        if (Number.isFinite(code) && code !== 0 && prof) fcs.push({ dId: id, code, profileId: prof });
      }
    }
    if (fcs.length) {
      const profs = await db.collection('controllerprofiles').find({ profileId: { $in: [...new Set(fcs.map(f => f.profileId))] } }).project({ profileId: 1, model: 1, faultCodes: 1 }).toArray();
      const pBy = new Map(profs.map(p => [p.profileId, p]));
      faultCodes = fcs.map(f => {
        const p = pBy.get(f.profileId); const fc = p && (p.faultCodes || []).find(x => x.code === f.code);
        return { dId: f.dId, deviceName: (devBy.get(f.dId) || {}).name || f.dId, code: f.code, model: p ? p.model : null,
          known: !!fc, name: fc ? fc.name : null, type: fc ? fc.type : null, logic: fc ? fc.logic || null : null, causes: fc ? fc.causes || [] : [] };
      });
    }
  } catch (e) { faultCodes = []; }

  // Series del gráfico (hasta 4 mediciones), 1 punto por minuto.
  const until = state === 'resolved' && resolvedAt != null ? Math.min(now, resolvedAt + V2_POST_MS) : now;
  // Período: el episodio (1 h 30 antes del aviso) o 24 horas; nunca deja el aviso afuera ni pasa de 7 días.
  let from = fireAt - V2_PRE_MS;
  if (win === '24h') from = Math.min(from, until - DAY_MS);
  from = Math.max(from, until - V2_MAX_SPAN_MS);
  // Un punto por minuto mientras entren ~600; en períodos largos el paso crece (minutos enteros).
  const bucketMs = Math.max(V2_BUCKET_MS, Math.ceil((until - from) / V2_MAX_POINTS / 60000) * 60000);
  // Límites de la ficha de cada medición, con la cascada del motor: equipo > perfil > batería > ficha.
  const profIds = [...new Set(devs.map(d => d.profileId).filter(Boolean))];
  const limProfiles = profIds.length ? await db.collection('controllerprofiles').find({ profileId: { $in: profIds } }).project({ profileId: 1, limits: 1, unavailable: 1 }).toArray() : [];
  const limProfBy = new Map(limProfiles.map(p => [p.profileId, p]));
  const fichaLimits = (dev, variable) => {
    if (!dev) return [];
    const sh = sheetBy.get(dev.deviceType);
    const x = sh && (sh.variables || []).find(z => z.name === variable);
    if (!x) return [];
    const st = {};
    try { applyRefParams(st, dev); applyDeviceProfile(st, dev, dev.profileId ? (limProfBy.get(dev.profileId) || null) : null, sh); } catch (e) { /* sin cascada: queda la ficha */ }
    const out = [];
    for (const l of (x.limits || [])) {
      if (!l || !['warning', 'trip'].includes(l.kind) || typeof l.value !== 'number') continue;
      if (l.when && l.when !== 'running') continue;   // condición con forma de objeto: no es una línea fija; 'running' sí (Qg2)
      const dir = l.op === 'lt' || l.op === 'lte' ? 'lt' : 'gt';
      const ov = st._limits && st._limits[`${variable}|${l.kind}|${dir}`];
      let value = l.value;
      if (ov && Number.isFinite(ov.value)) value = ov.value;
      else if (l.relativeTo && l.relativeTo.param && Number(l.relativeTo.base) > 0) {
        // Límite relativo a un parámetro de la instalación (misma cuenta que el motor, typeD.effectiveCondition).
        const base = Number(l.relativeTo.base), par = Number(st[l.relativeTo.param]);
        value = Math.round(l.value * ((par > 0 ? par : base) / base) * 1000) / 1000;
      }
      out.push({ kind: l.kind, op: l.op, value, from: ov ? ov.from : 'ficha' });
    }
    return out;
  };
  const series = [];
  for (const p of pairs.slice(0, V2_MAX_SERIES)) {
    const docs = await Data.find({ dId: p.dId, variable: p.variable, time: { $gte: from, $lte: until } }, { time: 1, value: 1, _id: 0 }).sort({ time: 1 }).lean();
    const pts = docs.filter(d => typeof d.value === 'number' && Number.isFinite(d.value)).map(d => ({ time: d.time, value: d.value }));
    const cond = conditions.find(c => c.variable === p.variable && c.dIds.includes(p.dId));
    const d = devBy.get(p.dId) || {};
    series.push({ dId: p.dId, deviceName: d.name || p.dId, variable: p.variable, ...varMeta(d.deviceType, p.variable),
      // El límite de la regla solo se dibuja si la condición compara el VALOR de la medición.
      // Si mira otra cosa (ritmo, salto, relación con otra medición, tiempo…), su número no está
      // en la escala del gráfico: no va como línea (Franco 2026-11-15).
      measure: cond ? cond.measure : null,
      threshold: cond && V2_PLAIN.has(cond.measure) && typeof cond.atFire.threshold === 'number' ? cond.atFire.threshold : null,
      atFire: cond && V2_PLAIN.has(cond.measure) && typeof cond.atFire.value === 'number' ? cond.atFire.value : null,
      limits: fichaLimits(devBy.get(p.dId), p.variable), points: bucketizar(pts, bucketMs) });
  }

  // Franco 2026-11-15 — cuando la regla mira la RELACIÓN (o la diferencia) entre dos mediciones,
  // el gráfico muestra ese número calculado, que es el que la regla compara con su límite, y va
  // primero. Misma cuenta que el motor (typeM: a / b · |a − b|), punto a punto sobre las lecturas.
  try {
    const hojas = ruleRaw && ruleRaw.type === 'cross' ? leafList(ruleRaw.crossExpr) : [];
    const derivadas = [];
    for (const c of conditions) {
      if (c.measure !== 'metric' || !['ratio', 'divergence'].includes(c.metric) || derivadas.length >= 2) continue;
      const hoja = hojas.find(h => h.leafId === c.leafId) || (ruleRaw && ruleRaw.type === 'M' ? ruleRaw : null);
      const ins = hoja && Array.isArray(hoja.inputs) ? hoja.inputs : null;
      if (!ins || !ins[0] || !ins[1] || !ins[0].variable || !ins[1].variable) continue;
      const base = c.dIds[0] || notif.dId;
      const baseType = (devBy.get(base) || {}).deviceType;
      const idDe = (inp) => (!inp.deviceType || inp.deviceType === baseType ? base : ((devs.find(d => d.deviceType === inp.deviceType) || {}).dId || null));
      const idA = idDe(ins[0]), idB = idDe(ins[1]);
      if (!idA || !idB) continue;
      const leer = async (dId, variable) => bucketizar((await Data.find({ dId, variable, time: { $gte: from, $lte: until } }, { time: 1, value: 1, _id: 0 }).sort({ time: 1 }).lean())
        .filter(d => typeof d.value === 'number' && Number.isFinite(d.value)).map(d => ({ time: d.time, value: d.value })), bucketMs);
      const [pa, pb] = await Promise.all([leer(idA, ins[0].variable), leer(idB, ins[1].variable)]);
      const bPor = new Map(pb.map(q => [Math.floor(q.time / bucketMs), q.value]));   // se emparejan por minuto (o paso)
      const pts = [];
      for (const q of pa) {
        const b = bPor.get(Math.floor(q.time / bucketMs));
        if (b == null) continue;
        if (c.metric === 'ratio') { if (b !== 0) pts.push({ time: q.time, value: q.value / b }); }
        else pts.push({ time: q.time, value: Math.abs(q.value - b) });
      }
      if (!pts.length) continue;
      const mA = varMeta((devBy.get(idA) || {}).deviceType, ins[0].variable), mB = varMeta((devBy.get(idB) || {}).deviceType, ins[1].variable);
      const nA = mA.label || ins[0].variable.replace(/_/g, ' '), nB = mB.label || ins[1].variable.replace(/_/g, ' ');
      const propia = !derivadas.length && ruleRaw && ruleRaw.variableLabel;   // la primera lleva el nombre y la unidad de la regla
      const nombre = propia ? String(ruleRaw.variableLabel) : (c.metric === 'ratio' ? `${nA} por ${nB}` : `Diferencia entre ${nA} y ${nB}`);
      derivadas.push({ dId: base, deviceName: (devBy.get(base) || {}).name || base, variable: `${c.metric}:${ins[0].variable}:${ins[1].variable}`,
        label: nombre.charAt(0).toUpperCase() + nombre.slice(1), unit: propia && ruleRaw.unit ? ruleRaw.unit : (c.metric === 'ratio' ? (mA.unit && mB.unit ? `${mA.unit}/${mB.unit}` : null) : mA.unit),
        type: 'float', enumValues: null, derived: c.metric === 'ratio' ? `${nA} dividido ${nB}` : `diferencia entre ${nA} y ${nB}`,
        measure: 'value', threshold: typeof c.atFire.threshold === 'number' ? c.atFire.threshold : null,
        atFire: typeof c.atFire.value === 'number' ? c.atFire.value : null, limits: [], points: pts });
    }
    if (derivadas.length) series.unshift(...derivadas);
  } catch (e) { console.log("ERROR DERIVED SERIES", e && e.message); }

  // Contexto 1 — cómo empezó: avisos y cierres de TODO el sitio en la hora previa (+10 min después).
  let timeline = [];
  if (siteId) {
    const evs = await Notification.find({ ...notifFilter, siteId, ruleId: { $ne: null }, time: { $gte: fireAt - V2_CONTEXT_PRE_MS, $lte: fireAt + 10 * 60000 } },
      { time: 1, kind: 1, label: 1, severity: 1, dId: 1, deviceName: 1, ruleId: 1, mode: 1 }).sort({ time: 1 }).limit(40).lean();
    timeline = evs.map(e => ({ ts: e.time, kind: e.kind || 'fire', label: e.label || null, severity: e.severity || 'info', mode: e.mode || null,
      dId: e.dId, deviceName: (devBy.get(e.dId) || {}).name || e.deviceName || e.dId, actual: String(e._id) === String(fire._id) || (e.ruleId === notif.ruleId && e.time === fireAt) }));
    // Entradas en "Sin datos" del sitio en esa ventana (un equipo que dejó de reportar es contexto).
    try {
      const tr = await db.collection('ruletransitions').find({ siteId, to: 'E5', ts: { $gte: new Date(fireAt - V2_CONTEXT_PRE_MS), $lte: new Date(fireAt + 10 * 60000) } })
        .project({ ts: 1, dId: 1, ruleId: 1 }).sort({ ts: 1 }).limit(10).toArray();
      for (const t of tr) timeline.push({ ts: new Date(t.ts).getTime(), kind: 'sindatos', label: null, severity: 'info', dId: t.dId, deviceName: (devBy.get(t.dId) || {}).name || t.dId, actual: false });
      timeline.sort((a, b) => a.ts - b.ts);
    } catch (e) { /* sin bitácora: queda solo lo de las alarmas */ }
  }

  // Contexto 2 — equipos del sitio ahora (medición principal de su ficha, Qj4).
  const lastSeen = siteDIds.length ? await Data.aggregate([
    { $match: { dId: { $in: siteDIds }, time: { $gte: now - DAY_MS } } },
    { $group: { _id: '$dId', t: { $max: '$time' } } },
  ]) : [];
  const seenBy = new Map(lastSeen.map(x => [x._id, x.t]));
  const primPairs = devs.map(d => ({ dId: d.dId, variable: (sheetBy.get(d.deviceType) || {}).primaryVariable })).filter(p => p.variable);
  const pv = await lastValues(primPairs);
  const equipos = devs.map(d => {
    const sh = sheetBy.get(d.deviceType) || {};
    const pvar = sh.primaryVariable || null;
    const val = pvar ? pv[d.dId + '|' + pvar] : null;
    const t = seenBy.get(d.dId) || null;
    return { dId: d.dId, name: d.name || d.dId, deviceType: d.deviceType, model: [sh.manufacturer, sh.model].filter(Boolean).join(' ') || null,
      lastSeen: t, reporting: t != null && now - t <= V2_REPORTING_MS, esEste: d.dId === notif.dId,
      primary: pvar ? { variable: pvar, value: val ? val.value : null, time: val ? val.time : null, ...varMeta(d.deviceType, pvar) } : null };
  });

  // Contexto 3 — otras alarmas abiertas del sitio (7 días).
  let abiertas = [];
  if (siteId) {
    const groups = await Notification.aggregate([
      { $match: { ...notifFilter, siteId, ruleId: { $ne: null }, time: { $gte: now - 7 * DAY_MS } } },
      { $sort: { time: -1 } },
      { $group: { _id: { ruleId: '$ruleId', dId: '$dId' }, kind: { $first: { $ifNull: ['$kind', 'fire'] } }, time: { $first: '$time' }, id: { $first: '$_id' }, label: { $first: '$label' }, severity: { $first: '$severity' } } },
      { $match: { kind: { $ne: 'resolve' } } },
      { $sort: { time: -1 } }, { $limit: 12 },
    ]);
    abiertas = groups.filter(g => !(g._id.ruleId === notif.ruleId && g._id.dId === notif.dId))
      .map(g => ({ notificationId: g.id, label: g.label, severity: g.severity || 'info', firedAt: g.time, dId: g._id.dId, deviceName: (devBy.get(g._id.dId) || {}).name || g._id.dId }));
  }

  // Contexto 4 — antecedentes: la última vez que saltó (misma regla y equipo) y cómo se cerró.
  let anterior = null;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (kindOf(e) === 'resolve' || e.time >= fireAt) continue;
    const nx = events[i + 1];
    anterior = { firedAt: e.time, resolvedAt: nx && kindOf(nx) === 'resolve' ? nx.time : null, closeMode: nx && kindOf(nx) === 'resolve' ? (nx.mode || null) : null, ackBy: e.acknowledgedBy || null };
    break;
  }

  // Cómo se cerró este episodio (mode del evento de cierre).
  let closeMode = null;
  if (state === 'resolved' && resolvedAt != null) {
    const rv = events.find(e => kindOf(e) === 'resolve' && e.time === resolvedAt);
    closeMode = rv ? (rv.mode || null) : null;
  }

  return {
    fireId: String(fire._id), packId: (ruleRaw && ruleRaw._packId) || null, closeMode, rule, conditions, live, series, from, until, win: win || 'episodio', bucketMs,
    stepsDone: Array.isArray(fire.stepsDone) ? fire.stepsDone : [], faultCodes,
    ackBy: fire.acknowledgedBy || null, ackAt: fire.ackAt || null,
    site: site ? { siteCode: site.siteCode, nombre: site.nombre } : (siteId ? { siteCode: siteId, nombre: siteId } : null),
    perSite: !!(ruleRaw && ruleRaw.type === 'cross' && !(ruleRaw.scope && ruleRaw.scope.deviceType)),
    context: { timeline, equipos, abiertas, anterior },
  };
}

// spec_detalle_alarma_v2 (Qj3) — tildar / destildar un paso de la regla en la alarma.
// Se guarda en el aviso (fire) del episodio: { i, by, at }.
router.post("/alarms/:id/steps", checkAuth, async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(404).json({ status: "error", error: "Alarm not found" });
    const notifFilter = await buildWriteFilter(req, 'Notification');   // escribir exige alcance de escritura (DEC-REF-37)
    let doc = await Notification.findOne({ ...notifFilter, _id: id }).lean();
    if (!doc || !doc.ruleId) return res.status(404).json({ status: "error", error: "Alarm not found" });
    if ((doc.kind || 'fire') === 'resolve') {
      doc = await Notification.findOne({ ...notifFilter, ruleId: doc.ruleId, dId: doc.dId, kind: { $ne: 'resolve' }, time: { $lte: doc.time } }).sort({ time: -1 }).lean();
      if (!doc) return res.status(404).json({ status: "error", error: "Alarm not found" });
    }
    const i = Number(req.body && req.body.i);
    const done = !!(req.body && req.body.done);
    if (!Number.isInteger(i) || i < 0 || i > 50) return res.status(400).json({ status: "error", error: "paso inválido" });
    const actor = await User.findById(req.userData._id).select('name email').lean();
    const by = (actor && (actor.name || actor.email)) || String(req.userData._id);
    const list = (Array.isArray(doc.stepsDone) ? doc.stepsDone : []).filter(x => x.i !== i);
    if (done) list.push({ i, by, at: Date.now() });
    list.sort((a, b) => a.i - b.i);
    await Notification.updateOne({ _id: doc._id }, { $set: { stepsDone: list } });
    return res.json({ status: "success", data: { stepsDone: list } });
  } catch (error) {
    console.log("ERROR SAVING ALARM STEP", error);
    return res.status(500).json({ status: "error", error: error.message || error });
  }
});

module.exports = router;
