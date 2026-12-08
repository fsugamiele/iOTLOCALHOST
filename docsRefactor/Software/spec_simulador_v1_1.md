# SPEC — v1.1 · Estabilizar el simulador (S1, S2, S3) · 2026-11-29 · FIRMADA (Qv1–Qv5, Qw1–Qw5)

**Origen:** pendientes S1, S2 y S3 de `spec_analisis_f4_f5.md` §9. El recon de v1.1 (2026-11-29, solo lectura) va
citado con archivo:línea en §1.
**Rama:** `feature/analisis-equipos`. **Sin código hasta la firma de esta spec.** El simulador de producción no se
toca hasta el despliegue, y entonces se reinicia **una sola vez**.

## 0 · Firmas

### 0.1 Firmadas por Franco (2026-11-29)
| # | Decisión |
|---|---|
| Qv1 | **S2 es operativo:** la máquina tiene que estar siempre encendida (energía sin suspensión; Docker Desktop y WSL al iniciar Windows; se recomienda una UPS). Va en el runbook, más una **alerta de cobertura baja** en el supervisor de calidad (`qa/checks/dataHealth.js`). El simulador pasa al Hub cuando exista. |
| Qv2 | **S3:** se persisten `run_hours` y `fuel_level`. La lista de variables acumulativas va **en configuración**, no hardcodeada (DEC-PROC-3). Otras variables, cuando las pida el análisis de su equipo. |
| Qv3 | **S1:** las fallas dentro de una **corrida de ensayo** se excluyen del MTBF y se muestran aparte en el Pareto, marcadas «en ensayo». |
| Qv4 | **Sin fallas espontáneas por ahora:** no hay fuente de tasas (DEC-PRED-1). |
| Qv5 | Se reactiva el **ejercicio semanal automático** con cadencia de 7 días (DEC-REF-77-A). Antes de activarlo se informa qué duración y qué horario fija la decisión. |

### 0.2 CANDADO — a firmar
| # | Pregunta | Recomendación |
|---|---|---|
| Qw1 | **Horario del ejercicio semanal.** DEC-REF-77 (iii) fija «una vez por semana, **5–10 min** en marcha, en cadencia predecible». El escenario `weekly_exercise` dura **5 min** (290 s en marcha, `sensor-engine.js:1000-1010`). **Ninguna decisión fija día ni hora.** ¿Qué día y a qué hora? | **Martes 10:00 (hora de Argentina), 5 min**: un día hábil, de mañana, que en el NOC se lee como «prueba de rutina». Día y hora van en configuración (`WEEKLY_EXERCISE_DAY`, `WEEKLY_EXERCISE_TIME`). |
| Qw2 | **Programación por reloj, no por intervalo.** Hoy el programador usa `setInterval` desde el arranque del proceso (`run.js:125`). Con el simulador reiniciándose cada 1–2 días por los cortes de la máquina, **un intervalo de 7 días nunca se cumpliría**. | Programar por **día y hora de reloj**, revisado cada minuto. Si al arrancar ya pasó la hora de esta semana y no hubo ejercicio, **no se recupera** (no se arranca el grupo a cualquier hora); se espera a la semana siguiente. Para saber si ya hubo ejercicio en la semana, el simulador lo consulta en la base (las corridas de Qw4). |
| Qw3 | **Dónde vive la lista de variables acumulativas (Qv2).** | Variable de entorno del simulador, **`SIM_PERSIST_VARS=run_hours,fuel_level`** (compose de `wanomi-sim`). El simulador se la pide a la lista de equipos (`/simulator/roster?persist=…`), así que `node` no necesita otra configuración. Sin la variable, el simulador funciona como hoy. |
| Qw4 | **Qué es una «corrida de ensayo».** | Todo comando de escenario que pasa por la API: `POST /simulator/trigger`, `/set`, `/scenario` y `/scripts/:id/run` (`simulator.js:225-649`). La corrida empieza con el comando y termina con su duración (el escenario o el guion), o con `/release`, `/reset` o `/scripts/:id/stop`, **más un margen de 15 min** para lo que deje latcheado. Un `set` sin fin queda abierto hasta `release` o `reset`, con un tope de 24 h. |
| Qw5 | **¿El ejercicio semanal automático cuenta como ensayo?** | **No.** Es operación normal: un ejercicio real puede revelar fallas reales. Como el simulador no genera fallas espontáneas (Qv4), hoy no hace diferencia. Los ejercicios lanzados a mano por la API sí son ensayo (Qw4). |

### 0.3 Respuestas firmadas por Franco al candado (2026-11-29)
- **Qw1 → martes 10:00 (hora de Argentina), 10 min** (el máximo de DEC-REF-77 iii), no 5: con 5 min la banda
  habitual tarda demasiado en juntar 30 lecturas en marcha. Por eso el escenario `weekly_exercise` pasa de 5 a
  10 min (V4).
- **Qw2 → por reloj, sin recuperar** el ejercicio si la máquina estaba apagada a esa hora.
- **Qw3 → `SIM_PERSIST_VARS`** en el simulador.
- **Qw4 → como se propuso.**
- **Qw5 → el ejercicio automático no cuenta como ensayo.**

## 1 · Recon (hechos medidos, 2026-11-29)
- **S2 · El simulador se recupera solo.**
  - `wanomi-sim` tiene `restart: always` (`docker_compose_production.yml:192`) y depende de que Mongo y EMQX estén
    sanos (`:213-217`). **No depende de `node`**: si la API no responde, reintenta en cada pasada (`run.js:73-76`), y
    el supervisor lo relanza si muere (`supervisor.sh:47-60`).
  - El 23/11 tardó **~5 min** en volver a publicar: 2 × `ECONNREFUSED` contra `node:3001`.
- **S2 · Los huecos son la máquina o Docker detenidos.**
  - En 60 días hubo 24 huecos de más de 15 min, que suman **32,1 días (53 %)**.
  - Son **idénticos al minuto** en CR00061-CUMMINS y CR00015-GEN. La mayoría empieza a las 23:00–03:00 de Argentina.
  - Dentro de 3 huecos revisados **no escribió ningún componente**. Las `ruletransitions` y `notifications` que hay
    son del minuto de la vuelta.
  - El supervisor se relanza justo al final de cada hueco (23/11 11:58 · 24/11 13:49 · 24/11 23:50 · 25/11 12:50 ·
    26/11 23:36).
  - **No es BACKLOG-OPS-1** (pérdida del estado de EMQX: ahí el simulador publica y se pierde el guardado): acá
    tampoco el motor, que lee MQTT directo, registró nada.
- **S1 · El simulador no genera fallas por su cuenta.**
  - Los códigos se derivan del estado (`sensor-engine.js:63-68`): 1992 = rpm > 1725 · 1438 = 3 arranques fallidos ·
    415 / 143 = aceite < 180 / < 198 en marcha. El resto lo fijan los escenarios.
  - El único azar es la oscilación del regulador (`:325`).
  - El ejercicio automático está **apagado por defecto** (`run.js:110-113`).
  - Las 23 activaciones de `fault_code` en 60 días se concentran en **días de prueba manual** (22/10, 14–15/11, 17/11
    y 29/11). **El MTBF ≈ 7,3 h mide ensayos, no el equipo.**
- **S3 · El estado se siembra fijo en cada arranque.**
  - `run_hours: 2969.1` (`field_data.js:27`, «se siembran de forma determinística… conveniente para la demo»).
  - `fuel_level: 75.0` (`sensor-engine.js:183`).
  - Medido: el horómetro vuelve a 2969,1 h (desde 2982,3 el 17/11 y desde 2971,7 el 20/11), y **el tanque salta a
    75 %** (desde 0 % el 17/11): **recargas que nunca existieron**.

## 2 · Bloques (≤ 6 archivos cada uno; uno por commit; cada uno con OK de Franco)

### V1 · Máquina siempre encendida + alerta de cobertura (Qv1)
| Archivo | Cambio |
|---|---|
| `docs/runbook_host_siempre_encendido.md` (nuevo) | Checklist: plan de energía de Windows sin suspensión ni hibernación (con la tapa cerrada, si es notebook); Docker Desktop «Start when you sign in»; inicio de sesión automático o tarea programada para que arranque sin intervención; WSL al inicio; **UPS recomendada** (autonomía mínima a definir con el consumo de la máquina). Cómo verificar: `uptime` de los contenedores y la alerta de abajo. Puntero desde `docs/runbook_emqx_saver.md`. |
| `qa/checks/dataHealth.js` | Hallazgo **«cobertura baja»** por sitio: % del tiempo con dato en la ventana (`QA_COV_WINDOW_H`, default 24 h) por debajo de `QA_COV_MIN_PCT` (default 80 %). Los parámetros van por variable de entorno, con default nombrado, como el resto del archivo. **Avisa al volver**, porque `wanomi-qa` también se detiene con la máquina. El texto del hallazgo lo dice: «la plataforma estuvo detenida X h». |

**Prueba:** el hallazgo con los datos reales de producción (solo lectura). Hoy tiene que aparecer para los sitios del
simulador, por los huecos.

**Firmas y resultado de V1 (2026-12-06):** V1 se divide en **V1a** (runbook y alerta de cobertura) y **V1b** (tope
superior en la lectura del análisis), por el límite de archivos.
- **Runbook, punto 3 (Franco):** se recomienda la **tarea programada «Al iniciar el sistema»** (o un motor Docker que
  corra sin sesión iniciada). El **inicio de sesión automático** de Windows va solo como **último recurso**, con la
  advertencia de que deja la PC sin contraseña.
- **Qz11:** 80 % de cobertura en 24 h.
- **Qz12:** despliegue conjunto hoy o mañana, **antes del martes 08/12 10:00 (ARG)**, para que el primer ejercicio
  automático salga esa semana.
- **V1a (commit `f5d6182`):**
  - `docs/runbook_host_siempre_encendido.md` (nuevo), con un puntero desde `runbook_emqx_saver.md`;
  - `qa/checks/dataHealth.js`: hallazgo **COBERTURA** por sitio (`QA_COV_WINDOW_H` 24, `QA_COV_MIN_PCT` 80,
    `QA_COV_SLOT_MIN` 5), con el mayor hueco de la ventana; `closeAbsent` también lo cierra;
  - sus textos en `qaFormat.js` y en los 4 diccionarios de `FichaHallazgo.vue`;
  - `qa/test/coverage.test.js`: 6 de 6 (100 %, 50 % con 12 h apagada, una noche apagada da < 80 %, tramos de 5 min,
    huecos en los bordes, sin lecturas).
  - **Vista previa en producción (solo lectura):** los 5 sitios con 100 % en las últimas 24 h (sin cortes desde el
    03/12): hoy no habría hallazgos.
- **V1b (commit `e827341`):**
  - `analysisData.js`: `consultaLectura` en [desde, hasta), y `ALG_VERSION` 3;
  - `analysis.test.js`: 29 de 29;
  - `tools/analysis_check.js`: las consultas usan también [desde, ahora). **Corrección pendiente de V3:** compara
    fallas y paradas **reales + en ensayo**, porque Mongo no sabe de ensayos. Con las 42 corridas cargadas marcaba 3
    diferencias falsas; ahora **todo coincide**.

### V2 · Persistir las variables acumulativas (Qv2, Qw3)
| Archivo | Cambio |
|---|---|
| `app/api/routes/simulator.js` | `GET /simulator/roster?persist=run_hours,fuel_level`. Para cada equipo devuelve `last: { variable: valor }`, con el último valor guardado de esas variables (índice `{dId, variable, time}`). Sin `persist`, la respuesta queda igual que hoy. Los nombres se validan (snake_case) y hay un tope de 10. |
| `tools/device_simulator/lib/api.js` | `getRoster(token, persist)` pasa la lista. |
| `tools/device_simulator/run.js` | Lee `SIM_PERSIST_VARS`; `bootstrapOne` le pasa `entry.last` al dispositivo. |
| `tools/device_simulator/lib/device.js` | `_initialState`: **último valor guardado > `field_data` > estado genérico**, solo para las variables persistidas. |
| `tools/device_simulator/lib/field_data.js` | Se actualiza el comentario: la siembra fija queda como valor inicial **solo la primera vez**. |
| `docker_compose_production.yml` | `SIM_PERSIST_VARS: run_hours,fuel_level` en `wanomi-sim`. |

**Prueba:** pruebas unitarias del armado del estado inicial. En P2:
- cargar lecturas `zz-prueba` por el camino real (`POST /api/saver-webhook`, con su token) sobre un equipo simulado
  `zz-prueba`;
- verificar que `roster?persist=` las devuelva;
- correr un simulador **temporal** contra P2 (`docker run --rm` en la red `wanomi-p2_default`) y ver en su log que
  arranca con el valor guardado.

P2 tiene la API del simulador habilitada pero 0 equipos simulados y el guardado caído (H5), por eso las lecturas se
cargan a mano por el webhook.

**Despliegue:** recrear `wanomi-sim` (por el cambio de compose) **una vez**; antes, el reinicio de `node` por la ruta.
**Se verifica:** después del reinicio, `run_hours` y `fuel_level` siguen desde el último valor (sin salto).

**Ajustes de Franco al diff de V2 (2026-11-29):**
- **El simulador pide `?persist=` solo al arrancar y cuando aparece un equipo nuevo**, no en cada pasada (el roster se
  consulta cada 45 s). Si esa consulta falla, esos equipos esperan a la pasada siguiente, porque arrancarlos sin su
  valor los re-sembraría.
- **Qz1:** el `reset` del simulador **conserva `run_hours` y `fuel_level`**. El horómetro nunca vuelve atrás y el
  tanque no se llena solo.
- **No existe un escenario de recarga de tanque:** ninguno de los 52 escenarios sube el tanque. Hoy se llena fijando
  `fuel_level` a mano (`/simulator/set`, que actualiza el tanque compartido, `device.js:394-396`). Además, `fuel_siphon`
  (`sensor-engine.js:648`) y `fuel_drawdown` (`:1051`) arrancan fijando 75 % y 70 %, o sea que **primero «llenan»**.
  La recarga se propone en V3, como ensayo registrado.
- El comentario de `field_data.js` («se siembran … en cada reinicio») se corrige en `device.js`.

**Resultado de V2 (2026-11-29, commit `0b3e102`), sin desplegar:**
- **Pruebas unitarias** (`tools/device_simulator/test/persist.test.js`): 8 de 8 OK.
  - Sin persistencia, los valores de siempre. Con el último valor guardado, arranca desde ahí. Sin historia, se usa
    `field_data`.
  - Una variable fuera de la lista, un valor no numérico o una variable que el rol no tiene: se ignoran.
  - El `reset` conserva el horómetro y el tanque; sin persistencia, todo vuelve al inicial.
- **P2, por el camino real** (lecturas `zz-prueba` cargadas con `POST /api/saver-webhook`):
  - `roster?persist=run_hours,fuel_level` → `last: {run_hours: 3012.4, fuel_level: 42.5}`;
  - sin `persist`, la respuesta de siempre; nombre inválido o más de 10 → 400; sin token → 401; variable sin datos →
    `last` vacío.
- **Simulador temporal contra P2** (`docker run --rm` en `wanomi-p2_default`, con `SIM_PERSIST_VARS`):
  - «sigue desde el último valor guardado: run_hours=3012.4, fuel_level=42.5»;
  - un **segundo equipo agregado en caliente** arrancó desde sus valores (1234,5 h y 66 %);
  - en el log de `node-p2`, el simulador pidió `?persist=` **solo 2 veces** (al arrancar y con el equipo nuevo); las
    otras 6 pasadas fueron sin `persist`.
- **Limpieza de P2:** 2 equipos y el template por la API; 4 lecturas de prueba directo en la base. Verificado en Mongo:
  0 restos. El simulador temporal se eliminó.
- **Producción, sin cambios:** `wanomi-sim` no se reinició. El código nuevo ya está en el disco que monta (`./tools`),
  pero **sin `SIM_PERSIST_VARS`**, porque el compose no se recreó: si el simulador se reiniciara, por ejemplo por un
  corte, funcionaría igual que hoy.

### V3 · Corridas de ensayo y su marca en el análisis (Qv3, Qw4)
| Archivo | Cambio |
|---|---|
| `app/api/models/sim_run.js` (nuevo) | `{ dId, siteId, kind: 'trigger'\|'set'\|'scenario'\|'script', name, by, byName, start, end, open }`. TTL de 400 días sobre `start`. |
| `app/api/routes/simulator.js` | Cada comando de Qw4 registra o cierra su corrida. El fin = `start` + duración del escenario o del guion + 15 min (Qw4). `release`, `reset` y `stop` cierran las abiertas del equipo. |
| `app/api/services/analysisData.js` | Lee las corridas del período. Cada activación de falla **dentro** de una corrida del mismo equipo (o del mismo sitio, para las cascadas) queda `enEnsayo: true`. **El MTBF cuenta solo las paradas fuera de ensayo** (Qv3). Sube `ALG_VERSION`, lo que invalida la caché. |
| `app/api/services/analysis.js` | `pareto(…, corridas)` separa `enEnsayo`. Con pruebas en `analysis.test.js`. |
| `app/components/analysis/FaultsPareto.vue` | Las fallas en ensayo van aparte, «En ensayo (N)», con la misma barra en gris. El MTBF dice «sobre K paradas fuera de ensayo». |

**Datos históricos:** no hay corridas registradas antes de V3. Las fallas pasadas siguen contando hasta que salgan de
la ventana de 30 días. **Pregunta:** ¿se cargan las corridas conocidas a mano (22/10, 14–15/11, 17/11, 29/11)? No:
no hay registro fiable de su inicio y fin (DEC-PRED-1). Se anota en el análisis: «antes del 2026-12-xx no se
registraban los ensayos».

**Prueba:** en P2, por la API, con un equipo `zz-prueba`: un comando de escenario crea la corrida, `release` la
cierra, y una falla adentro sale «en ensayo». En producción, solo lectura: que el análisis siga coincidiendo con
`tools/analysis_check.js`.

**Ajustes y firmas de Franco al diff de V3 (2026-11-29):**
- **Filtro de corridas:** `$and: [{ $or: [{dId}, {siteId}] }, { $or: [{ end: null }, { end: { $gt: desde } }] }]`, más
  `start < hasta`. No van dos `$or` en el mismo objeto. Lo arma `filtroCorridas()` en `analysisData.js`.
- **`cerrarCorridas`** (release, reset y stop de guion) **también invalida la caché** del análisis del equipo y de su
  sitio, igual que `registrarCorrida`.
- **Qz2:** nivel de la recarga en `SIM_REFILL_PCT`, 95 % por defecto. **Ojo:** `node` arma el catálogo de escenarios
  con su propio `sensor-engine.js` (`simulator.js:41`). Si se cambia, va **en los dos**, `node` y simulador.
- **Qz3:** `fuel_siphon` y `fuel_drawdown` se dejan como están, con el aviso en su descripción («arranca con el tanque
  en 75 % / 70 %: si estaba más bajo, primero lo llena»). Los pasos relativos van en v1.2 (G5).
- **Qz4:** una corrida marca como ensayo las fallas de **todos los equipos del sitio**.
- **Qz5 (nuevo):** reconstrucción única de las corridas pasadas desde el log de `node` (`POST /api/simulator/*` desde
  2026-10-16), con `byName` «reconstruido del log» y `kind` según la ruta. **Solo lectura primero:** se le muestra a
  Franco la lista (fecha, sitio, equipo, comando, duración) antes de cargar nada. Va como **bloque aparte (V3c),
  después de V3**.

**Resultado de V3 y V3b (2026-11-29), sin desplegar:**
- **Commits:** V3 `ae74f54` (`sim_run.js`, `simulator.js`, `analysis.js`, `analysis.test.js`, `analysisData.js`,
  `FaultsPareto.vue`); V3b `119ebd9` (`sensor-engine.js`: `recarga_tanque` y los avisos del sifoneo y el vaciado).
- **Pruebas unitarias:** 28 de 28 en `analysis.test.js`.
  - Nuevas: activación en ensayo · parada en ensayo fuera del MTBF · sin ensayos, idéntico a antes · forma del
    filtro, `$and` de dos `$or`.
  - El simulador (`persist.test.js`) sigue 8 de 8. `recarga_tanque` aparece en el catálogo (95 % y, con
    `SIM_REFILL_PCT=80`, 80 %).
- **P2, por la API real, 16 de 16 OK** (equipos `zz-prueba` a y b en CR99001, c sin sitio):
  - escenario → corrida con autor y sitio, fin = 30 s + 15 min;
  - `set` → abierta; `release` → cerrada a ahora + 15 min; `trigger` → su duración + 15 min; `reset` → cierra las
    abiertas;
  - una corrida nueva en el sitio **invalida la caché** de otro equipo del sitio, y cerrarla también;
  - una 415 cargada por el webhook en el equipo **b** durante una corrida lanzada en **a** sale **«en ensayo»**
    (Qz4); en el equipo **c**, de otro sitio, la misma falla cuenta como real;
  - **el filtro contra Mongo real** excluye una corrida que terminó antes del período y una de otro sitio, e incluye
    una abierta que empezó antes y las del sitio.
- **Limpieza de P2:** 3 equipos y el template por la API; 8 corridas, 6 lecturas, 2 entradas de caché y 1 referencia
  del sitio, directo en la base (`DELETE /device` no saca la referencia del sitio, deuda D1). Verificado: 0 restos.
- **Producción:** `tools/analysis_check.js` con el código nuevo (solo lectura) **coincide**; todavía no hay corridas.
  **Riesgo de despliegue (H1):** el código de V3 ya está en el disco que montan `node` y el simulador. Si `node` se
  reiniciara antes del despliegue (por ejemplo, un corte), las rutas del simulador empezarían a registrar corridas y
  el análisis usaría `ALG_VERSION` 2. Es el comportamiento buscado y no rompe nada. La pantalla (`FaultsPareto.vue`)
  cambia recién con el build.

### V4 · Ejercicio semanal automático (Qv5, Qw1, Qw2, Qw5)
| Archivo | Cambio |
|---|---|
| `tools/device_simulator/run.js` | El programador pasa de `setInterval` a **día y hora de reloj** (`WEEKLY_EXERCISE_DAY`, `WEEKLY_EXERCISE_TIME`, zona `America/Argentina/Buenos_Aires`), revisado cada minuto. Sin recuperación de ejercicios perdidos (Qw2). Se mantiene `WEEKLY_EXERCISE_ENABLED`. |
| ~~`tools/device_simulator/lib/api.js`~~ | **Sale del bloque (Qz6):** no se consulta la base. |
| `tools/device_simulator/lib/sensor-engine.js` | `weekly_exercise` pasa de 5 a **10 min** (Qw1): `duration_ms` 600000, parada a los 590 s. La descripción del escenario se actualiza. |
| `docker_compose_production.yml` | `WEEKLY_EXERCISE_ENABLED: "true"`, `WEEKLY_EXERCISE_DAY: "2"` (martes), `WEEKLY_EXERCISE_TIME: "10:00"`. |

**Prueba:** el cálculo del próximo ejercicio con relojes simulados (pruebas unitarias). En P2, con el simulador
temporal y el horario puesto a «dentro de 2 min», un ejercicio de 10 min: el ATS arranca con la red presente
(DEC-REF-77-A), la Cummins sigue el estado compartido y vuelve a parar.

**Firmas de Franco al diff de V4 (2026-12-06):**
- **Qz6:** sin consulta a la base. Dispara en el **minuto exacto**, un proceso no repite el mismo día y no se recupera
  (Qw2). Por eso V4 **no toca `api.js` ni `node`**. El único caso de doble ejercicio es un reinicio del simulador
  dentro de ese mismo minuto: improbable e inofensivo.
- **Qz7:** solo los ATS de los sitios de **`WEEKLY_EXERCISE_SITES`** (configuración), con CR00061 en el compose. Hoy
  el otro ATS simulado es TEST2 (cr0002, P6), que no tiene grupo.

**Resultado de V4 (2026-12-06, commit `bd9bac6`), sin desplegar:**
- **Archivos:** `lib/ejercicio.js` (nuevo, puro), `run.js` (programador por reloj), `sensor-engine.js`
  (`weekly_exercise` de 10 min), compose (`WEEKLY_EXERCISE_*`), `test/ejercicio.test.js`.
  `WEEKLY_EXERCISE_INTERVAL_MIN` deja de existir.
- **Pruebas unitarias:** 8 de 8.
  - Martes 10:00 toca, a cualquier segundo del minuto.
  - 10:01, 09:59 y el lunes no tocan.
  - No repite el mismo día; el martes siguiente vuelve a tocar.
  - Un reinicio de 10:05 a 10:59 no recupera (Qw2).
  - La zona horaria se respeta en el cambio de día UTC, y medianoche se lee 00:00.
  - Lista de sitios: una vacía = ninguno.
  - `weekly_exercise` dura 10 min y para a los 590 s.
  - V2 sigue 8 de 8.
- **P2, con un simulador temporal** y un suscriptor MQTT en `wanomi-p2_default` (ficha ATS temporal; ATS `zz-prueba`
  en CR99001 y otro sin sitio; una CUMMINS `zz-prueba` en CR99001):
  - con el horario a 2 min, disparó **una vez** a las 10:14, **solo en el ATS de CR99001**; el de fuera de la lista
    no cambió nunca de estado (Qz7);
  - el ATS pasó a STARTING y RUNNING (220 V, 50 Hz) **con la red presente** (217 V, DEC-REF-77-A); la CUMMINS del
    sitio siguió la marcha (rpm 1500 y aceite 250 kPa en 30 s);
  - **paró a los 10 min** (ATS en STOPPED a las 13:24:21 UTC, rpm 0 a las 13:24:33);
  - **0 corridas registradas** (Qw5).
- **Limpieza de P2:** equipos, templates y la ficha ATS temporal por la API, y la referencia del sitio directo en la
  base. Verificado: 0 restos. Los dos contenedores temporales se eliminaron.
- **Producción:** el código está en el disco que monta el simulador, pero **sin `WEEKLY_EXERCISE_ENABLED`**, así que
  el programador queda inactivo hasta el despliegue. Si el simulador se reiniciara antes, lo único distinto sería
  que un `weekly_exercise` lanzado a mano dura 10 min.

**Riesgo H1 materializado (verificado 2026-12-06):** el 2026-12-03 a las 13:15 UTC se reiniciaron todos los
contenedores (corte o reinicio de la máquina). Desde entonces, `node` de producción corre con el código de V2 y V3
del disco:
- las rutas registran corridas (0 hasta ahora, porque nadie lanzó ensayos);
- la lista de equipos admite `persist` (nadie lo usa todavía);
- el análisis usa `ALG_VERSION` 2.

El simulador, sin las variables del compose, se comporta como antes: no persiste nada y el ejercicio está inactivo.
Nada se rompió, pero el despliegue de V2 y V3 quedó «medio hecho»: hay que cerrar V3c y V1 y hacer el despliegue
conjunto cuanto antes.

### V3c · Corridas de ensayo pasadas, reconstruidas del log (Qz5, Qz8–Qz10)
**Fuente:** el log de `node` (morgan) solo registra «POST /api/simulator/… 200», sin hora, equipo ni escenario. Se usó
el log del **simulador** (`docker logs -t wanomi-sim`): cada comando recibido con su equipo (`[sitio/rol] CMD …`),
con la hora que guarda Docker en cada línea. Cubre desde el **2026-10-16 00:51 (ARG)**.
- 2075 comandos → **1042 corridas** con las reglas de Qw4: 123 escenarios (todos en el catálogo), 908 `set` y 11
  silencios. Los `snapshot` (914) no cuentan.
- Unidas por solape en el mismo sitio: **42 sesiones**, 367 h.
- Cobertura: de las 23 activaciones de falla de CR00061-CUMMINS desde el 01/10, **21 caen en una sesión**. Las dos 488
  del 06/10 y del 13/10 son anteriores al log y **quedan como reales** (Franco).

**Firmas de Franco (2026-12-06):**
- **Qz8:** se mantiene el tope de 24 h para los `set` sin `reset` (25 corridas).
- **Qz9:** `dId: "(no identificado)"` cuando la sesión no es de un solo equipo identificado (26 de 42; el log dice
  «CR00061/ELTEK» y hay 4). **Ninguna pantalla lo muestra:** al análisis solo llegan la cantidad de ensayos y desde
  cuándo se registran (`analysisData.js:128`).
- **Qz10:** **una corrida por sesión** (42). `kind` = comando principal (29 `scenario`, 13 `set`); el detalle de
  comandos en `name`; `byName: «reconstruido del log»`.

**Prueba en P2:** la carga inserta 42 y vacía la caché; una segunda carga se niega; el filtro de 30 días da 13
sesiones de CR00061, 1 de CR00015 y 0 de otro sitio; el borrado deja 0.

**Análisis de CR00061-CUMMINS (30 d), simulado en memoria y después real en producción:**

| | Antes (0 corridas) | Con las 42 sesiones |
|---|---|---|
| Ensayos en el período | 0 | **13** |
| Registrados desde | — | 15/10 21:52 (ARG) |
| Fallas reales / en ensayo | 11 / 0 | **0 / 11** |
| Paradas reales / en ensayo | 6 / 0 | **0 / 6** |
| MTBF | ≈ 14,2 h (6 paradas en 85,1 h de motor) | **datos insuficientes (0 de 5)** |
| Bandas, superaciones, horas de motor y arranques | — | idénticos |

**Carga en producción (2026-12-06):** 42 documentos (`MODO=cargar`); el análisis real da exactamente lo de la tabla.
Los archivos quedan en `tools/simruns_reconstruidas/`: `sesiones.json` (los 42), `cargar.js`, y los dos scripts que
los generaron.

**Reversión:**
```
{ echo -n "const DOCS = "; cat tools/simruns_reconstruidas/sesiones.json; echo ";"; cat tools/simruns_reconstruidas/cargar.js; } \
  | docker exec -i -e MODO=borrar -w /home/node/app node node -
# o, en Mongo:
db.simruns.deleteMany({ byName: "reconstruido del log" }); db.analysiscaches.deleteMany({})
```

**Hallazgo (al simular):** la lectura del análisis (`analysisData.js`, función `leer`) pide `time ≥ desde` **sin tope
superior**. Una lectura llegada segundos después de `ahora` se cuela, y dos cálculos seguidos pueden diferir en un
valor. Se corrige en V1 (`time < hasta`).

## 3 · Qué cambia en producción
| Bloque | Datos históricos | Reglas | Análisis |
|---|---|---|---|
| V1 | Nada (los huecos pasados quedan). | Nada. | La cobertura sube hacia adelante si se cumple el runbook. |
| V2 | Nada se reescribe. Las caídas pasadas del horómetro las ignora `horasMotor`. | Se terminan las recargas falsas de cada reinicio (combustible y sifoneo dejan de verlas). | Horas de motor y recargas coherentes. |
| V3 | Nada. Los ensayos se registran desde el despliegue. | Nada: las alarmas de ensayo siguen saliendo (son la prueba). | MTBF y Pareto separan «en ensayo». Con el simulador sin fallas espontáneas, el MTBF va a decir «datos insuficientes», que es lo honesto. |
| V4 | Nada. | Un arranque por semana: las reglas de aceite, refrigerante y rpm «solo en marcha» y las de ejercicio (catálogo D1/D2, A1/A2) se evalúan regularmente. | Arranques regulares: aparecen bandas y deriva de forma estable. |

## 3b · Despliegue conjunto de V1–V4 (2026-12-06, pasos 0–5)
**Qz13 (Franco):** el horómetro de CR00061-CUMMINS arranca desde **2969,1 h** (relevamiento de campo #15). Los valores
más altos de la base (máx. 3048,8 h el 03/10) son de ensayos (`service_due` lo lleva a 2999,5 h).

| Paso | Qué | Resultado |
|---|---|---|
| 0 · Referencia (lectura) | HEAD `3cd1f0a`, sin cambios. Contenedores arrancados el 03/12 13:15 UTC (el corte). 71 huellas, 0 descartadas. `analysis_check` coincide. 42 corridas. Tests de qa OK. 15 equipos publicando. Horómetro 2969,10; tanques CUMMINS 75,54 · GEN CR00061 75,64 · CR00015 73,19 · CR00073 74,29 · CR00203 73,62. | OK |
| 1 · Build de Nuxt | 14:12:47 → 14:15:56 UTC. | OK |
| 2 · `node` y `node-p2`, seguidos | Reinicio a las 14:16 UTC. Textos nuevos en el build («En ensayo (», «Cobertura baja», «fuera de ensayo»). `/fichas`, `/devices`, `/history` y `/admin/calidad` en 200 en los dos, 11 de 11 archivos sin error. `analysis_check` coincide (`ALG_VERSION` 3). | OK |
| 3 · `wanomi-qa` | Reinicio a las 14:18:44 UTC. La primera Capa B nueva (14:26:22): «Capa B OK · findings=0»; COBERTURA 0 (todos los sitios al 100 %). Tests de qa OK (incluido `coverage.test`). | OK |
| 4 · Recrear `wanomi-sim` | `docker compose -f docker_compose_production.yml up -d --no-deps wanomi-sim` a las 14:26:38 UTC; solo se recreó el simulador. Variables en el contenedor: `SIM_PERSIST_VARS`, `WEEKLY_EXERCISE_ENABLED/DAY/TIME/SITES`. En su log: «Variables persistidas: run_hours, fuel_level», «sigue desde el último valor guardado» en los 5 equipos con esas variables (CUMMINS run_hours=2969.1), 15 equipos en línea y «Ejercicio semanal ACTIVO — día 2 a las 10:00 · 10 min · sitios: CR00061». | OK |
| 5 · Continuidad (14:37 UTC) | **Un solo** pedido con `?persist=` (el del arranque) y 14 pasadas sin `persist`. Horómetro **2969,10 → 2969,10**. Tanques sin salto: CUMMINS 75,41 → 75,40 · GEN CR00061 75,49 → 75,49 · CR00015 73,15 → 73,15 · CR00073 74,35 → 74,34 · CR00203 73,65 → 73,64. **15 de 15 equipos publicando.** **71 huellas iguales**, 0 descartadas. Edge sin «descartada» ni errores. | OK |

**Paso 6 · martes 2026-12-08, 10:00 (ARG) = 13:00 UTC — qué se verifica:**
1. En el log de `wanomi-sim`: «[CR00061/ATS] weekly_exercise (programado 2026-12-08 10:00)» **una sola vez**, y ningún
   ejercicio en TEST2 (cr0002).
2. CR00061-ATS: `gen_status` STARTING → RUNNING (~10:00:05) con **la red presente** (DEC-REF-77-A: `mains_voltage` sin
   corte) y STOPPED a las ~10:09:50.
3. CR00061-CUMMINS: rpm a 1500 y presión de aceite en rango durante ~10 min, y de vuelta a 0. El **horómetro sube
   ~0,17 h** (desde 2969,1) y **no vuelve atrás**.
4. **0 corridas nuevas** en `simruns` (Qw5): siguen las 42 reconstruidas.
5. **Sin alarmas de arranque:** A0, A1, GE-04 y GE-07 sin disparos (compuerta de F4q3). Ninguna alarma de pérdida de
   red (el ejercicio no corta la red).
6. Análisis de CR00061-CUMMINS (30 d): +1 arranque, la banda del aceite / refrigerante / rpm suma lecturas en marcha,
   y el MTBF sigue en «datos insuficientes».
7. Si la máquina estuvo apagada a las 10:00, **no hay ejercicio esa semana** (Qw2): se anota y se espera al 15/12.

**Resultado del paso 6 (martes 2026-12-08, verificado 10:35 ARG; hora ARG = UTC − 3):**

| # | Qué | Resultado |
|---|---|---|
| 1 | Un solo ejercicio, nada en TEST2 | **OK.** En el log de `wanomi-sim`, una sola línea «[CR00061/ATS] weekly_exercise (programado 2026-12-08 10:00)» a las 10:00:04, y «complete» a las 10:10:26. TEST2: `gen_status` STOPPED toda la ventana, sin rpm. |
| 2 | ATS con red presente | **OK, con un desvío de horario.** STARTING 10:00:04 → RUNNING 10:00:10 → **STOPPED 10:10:16** (se esperaba ~10:09:50: el motor para a las 10:09:55 y el ATS informa STOPPED 21 s después). Red presente toda la ventana: `mains_voltage` entre 210 y 227 V. |
| 3 | CUMMINS y horómetro | **OK.** rpm entre 1491 y 1509, de 10:00:30 a 10:09:55. Presión de aceite en marcha entre 240 y 254 kPa; refrigerante, máximo 77 °C. Horómetro **2978,917 → 2979,083 (+0,167 h)**, sin retrocesos. |
| 4 | 0 corridas nuevas | **El ejercicio no creó ninguna** (Qw5 OK). Pero en `simruns` hay **6 corridas nuevas que no son del ejercicio**: «set» manuales del usuario wanomi desde la pantalla del simulador (07/12 11:57–11:58 y 08/12 09:22–09:24 ARG), `genset_running` en CR00061-GEN y `gen_status` en CR00061-ATS. **Las 6 siguen abiertas** (`end` vacío). Total: 48. |
| 5 | Sin A0, A1, GE-04, GE-07 ni pérdida de red | **OK.** Ninguna de esas reglas disparó, y no hubo alarmas de pérdida de red. **Hallazgo:** `cat-TR-04` «Grupo en marcha con retorno de red» (aviso) disparó a las 10:05:41 y se resolvió a las 10:10:49. El ejercicio es con red presente (DEC-REF-77-A), así que la regla lo toma como un ATS que no volvió a la red: **va a saltar todos los martes**. Queda para C3. |
| 6 | Análisis de 30 días | **OK.** 13 arranques en 30 días. Desde el despliegue hay 3 tramos de marcha: el del ejercicio (+1) y dos manuales (07/12 11:58 y 08/12 09:23 ARG). La banda de aceite incluye las lecturas del ejercicio (p5–p95 240–334 kPa, n = 5776). MTBF «insuficiente» (0 de 5). |
| 7 | Máquina encendida | **Sí,** a las 10:00. La PC se reinició en la madrugada: los datos se cortaron a las 21:57 del 07/12 y volvieron a las 22:59 ARG. El simulador **siguió desde el último valor guardado** (horómetro 2978,883, tanques sin salto). V2 quedó verificado en un reinicio real. |

**Observaciones (fuera del criterio del paso 6):**
- **Horómetro desde el paso 5: 2969,10 → 2979,08 (+9,98 h).** Casi todo viene del «set» manual del 07/12 a las 11:58 ARG: el
  grupo quedó en marcha **~10 h** (599 min), hasta que la PC se apagó. Al volver arrancó detenido, porque solo persisten
  `run_hours` y `fuel_level`. El tanque del CUMMINS bajó a 61,5 %. Esa marcha también disparó F4, SG-02, SG-04, TR-04, AR-08,
  GA1 (autonomía) y las de baseline de rendimiento de combustible del 07/12.
- **Las 6 corridas abiertas** son de prueba de la pantalla. Para el análisis, un «set» abierto se corta solo en `TOPE_SET_MS`
  (`analysisData.js:129`). En el registro igual quedan sin cierre. No las toqué: cerrarlas o dejarlas lo decide Franco.

**Veredicto del paso 6: OK.** El ejercicio semanal funciona como se firmó. Quedan dos hallazgos para después: TR-04 en el
ejercicio (C3) y las corridas manuales abiertas.

## 4 · Orden y commits
| # | Bloque | Mensaje |
|---|---|---|
| 0 | esta spec | `Spec v1.1: estabilizar el simulador (S1, S2, S3)` |
| 1 | firmas Qw1–Qw5 (Qw1: 10 min) | `Spec v1.1: firmas Qw1–Qw5` |
| 2 | V1 | `Runbook y supervisor: máquina siempre encendida y alerta de cobertura` |
| 3 | V2 | `Simulador: persistir variables acumulativas` |
| 4 | V3 | `Simulador y análisis: corridas de ensayo` |
| 5 | V4 | `Simulador: ejercicio semanal por día y hora` |

V2 y V4 tocan `run.js`, `api.js` y el compose: van en commits separados y **se despliegan juntos** (un solo reinicio
del simulador). V3 va antes que V4, porque V4 usa el registro de corridas para no repetir el ejercicio.

**Reversión:** `git revert` en orden inverso. Sin `SIM_PERSIST_VARS` ni `WEEKLY_EXERCISE_ENABLED`, el simulador
vuelve a funcionar como hoy. La colección de corridas se puede vaciar sin pérdida para el motor.
