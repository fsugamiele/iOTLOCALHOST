'use strict';
// spec_simulador_v1_1 V4 (Qv5 · Qw1 · Qw2 · Qz6 · Qz7) — cuándo toca el ejercicio semanal. Por RELOJ (día y hora
// locales), no por intervalo desde el arranque: con reinicios cada 1–2 días, un intervalo de 7 días nunca se cumpliría.
// Sin recuperación (Qw2): si a esa hora la máquina estaba apagada, se espera a la semana siguiente. Sin consulta a la
// base (Qz6): dispara en el MINUTO exacto y un proceso no repite el mismo día. Funciones puras (se prueban sin reloj).

const DIAS = { dom: 0, lun: 1, mar: 2, mié: 3, mie: 3, jue: 4, vie: 5, sáb: 6, sab: 6 };

// Día de la semana (0 = domingo), "HH:MM" y fecha "AAAA-MM-DD" de `now` en la zona `tz`.
function local(now, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('es-AR', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const hora = p.hour === '24' ? '00' : p.hour;   // algunos ICU dan 24 a medianoche
  return {
    dia: DIAS[String(p.weekday).replace('.', '').toLowerCase()],
    hhmm: `${hora}:${p.minute}`,
    fecha: new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now),
  };
}

// Devuelve la fecha local si `now` cae en el minuto programado y este proceso no disparó ese día; si no, null.
// cfg = { dia: 0..6, hora: 'HH:MM', tz }. `ultimaFecha` = fecha local del último disparo de este proceso.
function toca(now, cfg, ultimaFecha) {
  const l = local(now, cfg.tz);
  return l.dia === Number(cfg.dia) && l.hhmm === cfg.hora && ultimaFecha !== l.fecha ? l.fecha : null;
}

// Qz7 — solo se ejercitan los ATS de los sitios de la lista (vacía = ninguno).
function sitiosDe(env) {
  return String(env || '').split(',').map((s) => s.trim()).filter(Boolean);
}

module.exports = { local, toca, sitiosDe };
