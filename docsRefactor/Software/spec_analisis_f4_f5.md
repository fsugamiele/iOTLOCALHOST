# SPEC — F4 + F5 · Cálculos de análisis y pestaña Análisis · 2026-11-28 · FIRMADA (Qf1–Qf8, Qg1–Qg5) · **CERRADA 2026-11-29**

**Estado (2026-11-29): F4 y F5 CERRADAS.** Revisión visual de Franco en producción OK: cabecera, paneles con banda y
líneas, superaciones, otras mediciones plegadas, fallas con causas y MTBF, los tres períodos, «Análisis gráfico» con
las tres series y ningún ID en pantalla. Rama `feature/analisis-equipos`.

| Bloque | Código | Spec / corpus |
|---|---|---|
| firmas previas | — | `2da7540` (Qa6 y Qa7 en DEC-REF-152) · `049f4bc` (spec) · `b6a57fc` (Qg1–Qg5) |
| F4a · cálculos puros | `2616547` · `bd66d05` (Qi2) | `4fa40c5` (Qh1, Qh2, S1, S3) |
| F4b · API + caché 1 h | `6804c5f` | `9958324` (Qi1–Qi4, S4, H-F4-1) |
| F4q1 · `when 'running'` (validación) | `bb01b5b` | `c256ad3` (riesgo H1) |
| F4q2 · motor y widgets | `639f043` | `c8391d0` (compuerta ampliada) |
| F4qUI · casilla «Solo en marcha» | `66342de` | `cd3bf0f` (H-F4-2, compuerta de F4q3) |
| F4q3 · carga en producción (Franco, por la UI) | — | `20f57dd` · `7436209` (rpm > 300 duplicado en A0) |
| F5a · Gráfico con varios equipos | `d43c307` | `10e7bc5` (Qj1) |
| F5b · pestaña Análisis | `97c241c` | este commit (cierre) |

**Queda abierto (§9):** S1 (frecuencia de fallas del simulador), S2 (cobertura del simulador), S3 (el horómetro del
simulador no persiste), S4 (banda «en reposo» de la batería), H-F4-1 (variables de falla y horómetro por nombre) y
H-F4-2 (la casilla depende de la sección Autonomía). También: limpiar el `rpm > 300` duplicado de A0, y que
`PUT /controllerprofiles` pisa `createdAt`.

**Decisión que implementa:** DEC-REF-152 (Qa1, Qa5, Qa6, Qa7), propuesta `spec_analisis_equipos.md` §4.3, §4.4 y §7
(trazabilidad del mockup). Fases F4 («agregados + API de análisis») y F5 («UI Análisis v1») de la propuesta §5,
**ajustadas por Qa6**: no hay agregados diarios precalculados. El análisis se calcula al abrir y se guarda en caché.
**Recon que la funda:** recon F4/F5 del 2026-11-27/28, solo lectura sobre producción y código. Va citado con
archivo:línea en §1.
**Rama:** `feature/analisis-equipos`. **Sin código hasta la firma de esta spec.**

## 0 · Firmas

### 0.1 Firmadas por Franco (2026-11-28)
| # | Decisión |
|---|---|
| Qf1 | Qa6 y Qa7 quedan registradas en la propuesta §10 y en la fila DEC-REF-152 (commit `2da7540`). |
| Qf2 | La **banda habitual** se calcula siempre sobre los **últimos 30 días** (Qa5). Todo lo demás, sobre el **período elegido**. |
| Qf3 | «En marcha» = `autonomy.runningVariable` > `autonomy.runningThreshold` de la **ficha**. Hoy, en `cummins-pcc`: `rpm` > 300. Nada hardcodeado. |
| Qf4 | Condición **por límite**: campo opcional `when: 'running'` en `limits[]` de la ficha y en `limits` del perfil. Sin el campo, el límite vale siempre. Se carga en la ficha `cummins-pcc` y en el perfil `cummins-pcc1302` (lista en §3, bloque F4q). Va en un bloque propio. |
| Qf5 | **Falla definida** = activación de un código de **tipo parada** (`faultCodes[].type = 'shutdown'`). Si el equipo es simulado, junto al MTBF y a las fallas se muestra «datos simulados». La frecuencia de fallas del simulador queda como pendiente aparte (§9, S1). |
| Qf6 | Un valor se sostiene hasta **2 × la frecuencia de envío** de la variable. Un hueco mayor cuenta como «sin dato». |
| Qf7 | El «Análisis gráfico» admite equipos de **sitios distintos**, con un **tope de 4 series en total**. |
| Qf8 | Períodos: **24 h, 7 d y 30 d**. 90 d queda para después. |

### 0.2 CANDADO — preguntas que esta spec no contesta (bloquean la firma)
| # | Pregunta | Recomendación |
|---|---|---|
| Qg1 | **`when` en un límite de la ficha no lo usa solo el análisis.** Hoy `when` ya existe en la ficha como objeto `{variable, op, value}` (`equipment_sheet.js:23-26`, validado en `sheetValidation.js:57-60`, usado por la ficha GEN: `tools/seed_fichas/fichas.js:24,147-148`). El edge lo copia a las **reglas** que apuntan a ese límite (`limitRef.js:142`, y en reglas cruzadas un AND, `:150-153`). En `cummins-pcc` hay **4 reglas** con `limitRef` a los límites de §3: `cummins-A0-oil-pressure-low` y `cummins-A1-oil-pressure` (cruzadas que ya miran `rpm`), `cat-GE-04` (refrigerante > 105 °C) y `cat-GE-07` (rpm > 1725). Con `when: 'running'`: **GE-04 deja de disparar con el grupo parado** (cambio real de comportamiento). A0, A1 y GE-07 suman una condición redundante. **Las 4 cambian de huella** en el próximo reload del edge (`reloadState.js:1-15`), que cierra sus alarmas abiertas («resolve-by-edit»). ¿El `when: 'running'` también vale para el motor? | **Sí, también para el motor:** es la misma condición física y un solo campo no puede significar dos cosas. Con compuerta propia en el bloque **F4q2**: antes del reload, verificar que esas 4 reglas no tengan alarmas abiertas y probar GE-04 con el backtest del supervisor (`ruleQuality`). La alternativa es un campo aparte que solo lea el análisis (por ejemplo `analysisWhen`); no lo recomiendo porque duplica la condición. |
| Qg2 | **Las líneas de los widgets y del detalle de alarma desaparecen.** `sheetCascade.js:33` y `alarms.js:1298` **saltean** todo límite con `when`, porque el widget no sabe evaluar la condición. Con Qf4, la presión de aceite, el refrigerante y las rpm de la Cummins **perderían sus líneas y colores** en el panel y en el detalle de alarma. ¿Se aceptan? | **No: que `'running'` no las saltee.** Así el widget queda como hoy (dibuja la línea siempre) y solo se saltean los `when` con forma de objeto. Es un cambio de 1 línea en cada archivo, dentro de F4q2. |
| Qg3 | **¿Cómo se cargan los `when` en producción?** La pantalla de Fichas conserva `when` al editar (`fichas.vue:659,803`), pero **no permite cargarlo**. La pantalla de controladoras tampoco. | **Script por la API** (`PUT /equipmentsheet/cummins-pcc` y `PUT /controllerprofiles/cummins-pcc1302`) con token del superadmin firmado dentro de `node`, sin imprimirlo. Antes, mostrarte el diff exacto de los límites. **Necesita tu autorización explícita**, porque en C4 pediste no generar tokens en producción. Alternativa: sumar el campo a la UI, que es otro bloque. |
| Qg4 | **Equipos reales que publican por cambio.** Con *deadband*, un equipo real publica cuando el valor cambia, más un latido cada `heartbeatSec` (300 s por defecto, `webhooks.js:89-90`). Con Qf6 literal, un valor estable durante 5 min contaría como «sin dato». El simulador publica a la frecuencia exacta: la mediana del hueco es 62 s para variables de 60 s, y Qf6 le calza. ¿Qué tope se usa? | **max(2 × frecuencia de envío, latido + frecuencia de envío)**. Para el simulador da 360 s y no cambia nada medible: los huecos normales son de 62–67 s y los largos, de horas. Es correcto para equipos reales. |
| Qg5 | **Cómo se lee Qa1.** Propuesta: Histórico queda con **dos pestañas**, «Gráfico» (lo de hoy, con selección múltiple) y «Análisis» (lo nuevo). Dentro de Análisis, el botón **«Análisis gráfico»** pasa a la pestaña Gráfico con el equipo analizado ya elegido. ¿Es así? | Así. |

### 0.3 Respuestas firmadas por Franco al candado (2026-11-28)
- **Qg1 → Sí.** `when: 'running'` vale **también para el motor**: una sola condición. Antes de la carga (F4q3), compuerta propia: verificar **0 alarmas abiertas** en A0, A1, GE-04 y GE-07, correr el **backtest de GE-04** y mostrarle el resultado a Franco antes de cargar.
- **Qg2 → `'running'` no se saltea** ni en los widgets ni en el detalle de alarma. Solo se saltea el `when` con forma de objeto, como hoy.
- **Qg3 → Sin tokens.** Bloque nuevo **F4qUI** (≤ 6 archivos): casilla «Solo con el grupo en marcha» en los límites de la ficha y en los de la controladora. Se prueba en P2 con revisión visual de Franco. **La carga en producción (F4q3) la hace Franco por la UI**, con la lista de 6 + 2 límites de §3.
- **Qg4 → Tope de hueco = max(2 × frecuencia de envío, latido + frecuencia de envío).** Reemplaza el tope de Qf6.
- **Qg5 → Así:** Histórico con dos pestañas, «Gráfico» (lo de hoy + varios equipos) y «Análisis». El botón «Análisis gráfico» salta a Gráfico con el equipo elegido.
- **Orden firmado:** F4a → F4b (no dependen de F4q) → F4q1 → F4q2 → F4qUI → F4q3 (compuerta) → F5a → F5b.

## 1 · Recon (hechos medidos; producción, solo lectura, 2026-11-27/28)
- **Histórico:**
  - Selectores encadenados en `history.vue:9-52`: sitio → equipo → hasta 4 variables numéricas del template
    (`MAX_VARIABLES = 4`, `utils/multiSeriesChart.js:12`) → preset de 1 h a 30 d (`:98-103`).
  - Los datos llegan por `GET /get-small-charts-data` con `maxPoints = 1500` (`dataprovider.js:54-75`, agrupado en el
    servidor, con permisos por `resolveScopedDIds`).
  - `samplesBy` usa la **variable** como clave (`history.vue:94,186-191`): dos equipos con la misma variable chocan.
  - `HistoryChart.vue:45` colorea por variable. `buildMultiChart` ya admite `colorBy: 'series'`.
- **`data`:**
  - 20,1 M documentos, 2,7 GB, **sin TTL**. Mongo 4.4.30 (no tiene `$percentile`).
  - Índices: `{dId, variable, time:-1}` y `{dId, time:-1}` (`models/data.js:17,24`). **No hace falta ningún
    índice nuevo.**
  - CR00061-CUMMINS en 30 días: 216 130 lecturas en 21 variables.
- **Tiempos medidos** (3 corridas):

  | Lectura o cálculo | Tiempo |
  |---|---|
  | 1 variable, 30 días | 65–76 ms |
  | 7 variables en paralelo | 225–288 ms |
  | p5/p95 exactos en Node (7 variables) | 244–283 ms |
  | p5/p95 en Mongo (`$sort` + `$push`) | 680–1 080 ms |
  | Equipo completo | 1,75–1,9 s |
  | Banda «en marcha» de la presión de aceite | 153–182 ms (sin el filtro de marcha, el p5 da 0) |
  | Fallas + arranques, 30 días | ~2,1 s |

  `$bucketAuto` no sirve: da tramos, no percentiles.
- **Cobertura:** el **71 %** de los últimos 30 días de CR00061-CUMMINS **no tiene dato**, por caídas del simulador
  (la más larga, 4,5 días). Fuera de esas caídas, los huecos son de 62–67 s (variables de 60 s) y de 31–33 s
  (variables de 30 s).
- **«En marcha»:** ficha `cummins-pcc` con `autonomy.runningVariable = rpm` y `runningThreshold = 300`. Lo usa el edge
  (`autonomy.js:64,148-149`). En 30 días hubo 10 arranques.
- **Límites:**
  - El orden de prioridad está en `deviceLimits.js:5-33`: equipo > perfil > ficha según batería > ficha. Cada límite
    lleva su `from`, pero se colapsa a uno por `variable|tipo|dirección`.
  - El análisis necesita **las dos líneas** por separado: la del fabricante (perfil) y la de Wanomi (ficha).
  - Hoy hay 14 límites en la ficha y 2 en el perfil, todos con `source`.
- **Fallas:**
  - Las activaciones son los cambios de `fault_code` a un código distinto de 0: 10 en 30 días (141 ×2, 415 ×2, 1438 ×2,
    1992 ×2, 488, 2898).
  - El diccionario es `faultCodes` del perfil: 90 códigos con `code`, `name`, `type` (warning / shutdown /
    configurable / event), `causes` y `logic`. Los 10 códigos activados están todos. **Ninguno tiene sección**
    (eso llega con F3).
  - Paradas en 30 días: 6. Con unas 14,5 h de motor, el MTBF del simulador da ≈ 2,4 h (S1).
- **Equipo simulado:** `devices.firmwareType = 'wanomi-sim'`.

## 2 · Qué entra y qué no
**Entra (calculable con lo que hay):**
- Cabecera: sitio, equipo, modelo, controladora, horas de motor, arranques, cobertura de datos.
- Por variable:
  - Gráfico con las líneas del fabricante y de Wanomi, más la banda habitual.
  - Superaciones: cuántas, cuánto tiempo, la última, el valor extremo.
  - Deriva.
- Fallas frecuentes (Pareto por código, con nombre, tipo y causas del fabricante).
- MTBF (Qa7 + Qf5).
- Próxima carga de combustible.
- «Análisis gráfico» con varios equipos.

**Queda fuera (depende de otra fase):**

| Pieza | Depende de |
|---|---|
| Despiece 2D y tabla de partes | Extractor de F2d |
| Repuestos sugeridos | F2d + F3 |
| Semáforo por sección, Pareto por sección y «qué hacer» por sección | Mapa de secciones (F3) |
| Visor 3D | F6 (el `.glb` ya está cargado) |
| «Batería débil en el arranque» | Código 1442 + driver |
| Fallas en campo | Mapa Modbus del PCC 1302 |

## 3 · Bloques (≤ 6 archivos cada uno; uno por commit; cada uno con OK de Franco)

### F4q1 · `when: 'running'` en ficha y perfil — validación y esquema
| Archivo | Cambio |
|---|---|
| `app/api/services/sheetValidation.js` | `when` acepta la cadena `'running'` además del objeto. Con `'running'`, la ficha **tiene que** tener `autonomy.runningVariable`, y esa variable tiene que existir. Si no: «when 'running' exige autonomy.runningVariable en la ficha». |
| `app/api/models/controller_profile.js` | `ProfileLimitSchema` suma `when: { type: String, enum: ['running'] }`. Sin esto, Mongoose lo **descarta** al guardar (esquema estricto). |
| `app/api/routes/controllerprofiles.js` | `validateLimits` (`:27-43`): `when` ausente o `'running'`; otro valor → 400. |

**Prueba en P2:** una ficha `zz-prueba` con y sin `autonomy.runningVariable`, un perfil `zz-prueba` con `when`, guardar
y releer. Un valor inválido da 400.

**Resultado de F4q1 (2026-11-28, commit `bb01b5b`):** pruebas en P2 por la API real, **18 de 18 OK**.
- **Ficha:**
  - `'running'` con variable de marcha → 200, y se conserva al releer.
  - Sin `autonomy` → 400 «when 'running' exige autonomy.runningVariable en la ficha».
  - `'otra cosa'` → 400.
  - `when` objeto (como GEN) → 200; con una variable inexistente → 400, como antes.
  - Un `PUT` parcial que quita `autonomy` dejando un límite `'running'` → 400.
- **Perfil:**
  - `'running'` → 200, y se conserva al releer.
  - `'x'` → 400.
  - Sobre una ficha sin variable de marcha → 400.
  - Sin `when` → 200.
- **Umbral propio del equipo** con `when` → 400 «when solo admite 'running' y solo en el perfil»; sin `when` → 200.
- **Regresión:** las 3 fichas reales de P2, guardadas sin cambios → 200.
- Se reinició **solo `node-p2`**. Datos `zz-prueba` limpiados y verificados en Mongo de P2.

**Riesgo de despliegue (H1, Franco 2026-11-28):** producción y P2 comparten `./app/` (deuda H1 de
`spec_modelos_documentos_equipo.md` §13). Si `node` de producción se reinicia por cualquier motivo, por ejemplo un
corte de luz, **arranca con F4q1 sin F4q2**. Si en ese lapso alguien guardara un `when: 'running'` (solo por la API,
porque no hay UI hasta F4qUI):
- `limitRef` copiaría la cadena a la regla y el motor la dejaría **«no evaluable»**: la regla no dispara;
- los widgets y el detalle de alarma saltearían esa línea.

Hoy no hay ningún `'running'` cargado, así que un reinicio solo no rompe nada. **Mitigación:** F4q2 va
inmediatamente después de F4q1, sin pausa. Si se demora más de un día, se le avisa a Franco.

### F4q2 · `when: 'running'` en el motor y en los widgets (según Qg1 y Qg2)
| Archivo | Cambio |
|---|---|
| `app/api/services/limitRef.js` | Al resolver (`:142`, `:150-153`), `'running'` se traduce a `{variable: autonomy.runningVariable, op: 'gt', value: autonomy.runningThreshold}` de la ficha. |
| `edge-engine/siteState.js` | La proyección de fichas (`:33-34`) suma `autonomy`. Hoy solo trae `deviceType` y `variables`. |
| `app/api/services/sheetCascade.js` | `:33` saltea solo los `when` con forma de objeto (Qg2). |
| `app/api/routes/alarms.js` | `:1298`, igual. |

**Prueba en P2:** el pack resuelto de una ficha `zz-prueba` lleva el `when` traducido. El widget conserva la línea.

**Resultado de F4q2 (2026-11-28, commit `639f043`).**
- **P2, 8 de 8 OK** (`resolveRule` y `resolvePacksForRead` con ficha y pack `zz-prueba`):
  - Regla D con `limitRef` a un límite `'running'` → `condition.when = {rpm, gt, 300}`.
  - Regla cruzada → `AND` con `rpm > 300` delante de la hoja. `validateCrossTree` la acepta.
  - `when` objeto (como GEN) → igual que antes. Límite sin `when` → sin cambios.
  - Ficha sin `autonomy` (en memoria) → la regla D y la cruzada quedan **sin resolver, con motivo**.
  - El supervisor de calidad (`resolvePacksForRead`) traduce igual.
  - El widget conserva la línea `'running'` y saltea la de objeto (`thresholdsFrom`).
- **El riesgo H1, visto en vivo en P2:** el `PUT` del pack de prueba disparó un reload en caliente en el edge de P2
  **antes** de reiniciarlo, con el `limitRef` viejo en memoria. Ese proceso **descartó la cruzada** («forma
  inválida — Hay una condición que no se reconoce»): con el código viejo, `'running'` genera una hoja sin variable.
  Después del reinicio, con F4q2, la misma regla cargó y quedó vigilando. Es la falla que describía el riesgo de
  F4q1: queda demostrada y cerrada.
- **Detalle de alarma (`alarms.js:1298`):** se verificó leyendo el código, con la misma condición que
  `sheetCascade` (que sí se probó). En P2 no hay alarmas de esa ficha para probarlo por la ruta.
- **Limpieza de P2:** pack, ficha, 4 `rule_snapshots` y 1 `ruletransitions` `zz-prueba` borrados y verificados en
  Mongo. Se reiniciaron `node-p2` y `wanomi-edge-p2`.
- **Producción, el mismo día que F4q1 (cierra el riesgo H1):**
  - Huellas de las 71 reglas resueltas **antes** (con el `limitRef` viejo) y **después** del reinicio de `node`,
    `wanomi-edge` y `wanomi-qa` (2026-11-28 16:53 UTC): **71 = 71, 0 distintas, 0 descartadas**.
  - Log del edge sin «descartada»; los 6 packs cargados. El supervisor de calidad, escuchando.
  - Tests de qa OK; `/fichas`, `/devices` e `/history` en 200. El simulador sigue publicando.
  - Conteos sin cambios. Límites `'running'` en producción: **0**, así que todavía no cambió nada del motor.

**Compuerta de F4q3, ampliada (Franco, 2026-11-28).** El motor **no** descarta el transitorio de arranque: Qh1 es
solo del análisis. Antes de que Franco cargue los `when`:
- **Backtest de las 4 reglas (A0, A1, GE-04 y GE-07)**, no solo de GE-04, simulando `when: 'running'` sobre los
  últimos 30 días.
- **Para cada una:**
  - disparos totales;
  - cuántos caen dentro de `max(frecuencia, 15 s)` desde un arranque;
  - si la regla exige duración sostenida (`graceSec`).

  Hoy: A0 `graceSec` 420 s; **GE-04 `graceSec` 0**, dispara apenas cruza.
- **Si alguna dispararía en los arranques:** proponer el ajuste (duración mínima en la regla) como pregunta para
  firmar, **antes** de cargar.
- **Además, como estaba:** 0 alarmas abiertas en las 4 reglas. Hoy hay 0 alarmas abiertas en total.

### F4qUI · Casilla «Solo con el grupo en marcha» (Qg3)
- En el editor de límites de la ficha (`app/pages/fichas.vue`, junto a `:659` y `:803`) y en el de la controladora
  (`app/components/fichas/ControllerProfiles.vue`): una casilla por límite, «Solo con el grupo en marcha».
  - Tildada guarda `when: 'running'`. Destildada lo quita.
  - Un `when` con forma de objeto (ficha GEN) **no se toca**: la casilla queda deshabilitada, con el texto «Condición
    propia de la ficha».
- Si la ficha no tiene variable de marcha (`autonomy.runningVariable`), la casilla queda deshabilitada con
  «Definí la variable de marcha de la ficha».
- Archivos (≤ 6, lista exacta en el diff del bloque): `app/pages/fichas.vue` y
  `app/components/fichas/ControllerProfiles.vue`, más lo que haga falta para el texto del límite.
- **Texto (Franco, 2026-11-28):** «Solo en marcha» en los dos editores, no «Solo con el grupo en marcha»: las fichas no son solo de grupos.
- **Hallazgo al escribirlo:** `ControllerProfiles.vue:175` armaba los límites al guardar **sin `when`**, así que editar la controladora lo borraba. Se corrige en este bloque.
- **Prueba:** en P2, revisión visual de Franco.
- **Resultado de F4qUI (commit `66342de`):** build de Nuxt y reinicio seguido de `node` y `node-p2`. Revisión visual de
  Franco en P2 OK.
  - **Ficha con marcha:** tildar y destildar se conserva al guardar (versión v3 en Mongo).
  - **Ficha sin marcha** y **condición propia:** casillas deshabilitadas, con su aviso. El `when` objeto
    (batería, grupo en marcha = 1) se conservó al guardar.
  - **Controladora:** después de 3 guardados desde la pantalla (`PUT /controllerprofiles`), el crítico < 180 kPa
    **sigue con `when: 'running'`**. Ya no se pierde.
  - Datos `zz-prueba` limpiados y verificados en Mongo de P2.
  - **Detalle visto al verificar (anterior a F4qUI, no se corrige ahora):** `PUT /controllerprofiles` reemplaza
    el documento entero (`findOneAndReplace`, `controllerprofiles.js:91`) y descarta `createdAt`. La fecha de
    creación queda igual a la del último guardado.

**Resultado de la compuerta de F4q3 (2026-11-28/29, producción, solo lectura).**
- **Alarmas abiertas:** **0** en A0, A1, GE-04 y GE-07. Las alarmas abiertas viven en `rulefsm.alarmOpen`; la única
  abierta en producción es `cat-AR-08`, de otro equipo. (`notifications` es historial, sin estado: no sirve para
  esto.)
- **Reproducción de 30 días sobre CR00061-CUMMINS** (45 200 lecturas de rpm, aceite y refrigerante; 10 arranques):
  - con el umbral efectivo del equipo (`deviceLimits.applyDeviceProfile`);
  - con el FSM del motor: disparo cuando la condición se sostiene `graceSec` (`ruleFsm.js:69-79`), y `cooldownSec`
    entre avisos;
  - con `when` = último valor de rpm > 300, como lo evalúa `ruleEngine.js:132-136`.

  **Calibración exacta** contra los disparos reales de 30 días (A1: 1; GE-07: 2; cada uno con su cierre). El backtest
  del supervisor (`qa/lib/backtest.js`) no servía: para las reglas D no aplica `when` ni `graceSec`.

  | Regla | Condición efectiva | graceSec | Sin `when` | Con `when` | En el margen desde un arranque | En 5 min |
  |---|---|---|---|---|---|---|
  | A0 | aceite < 198 kPa (perfil) y rpm > 300 | 420 | 0 | 0 | 0 (60 s) | 0 |
  | A1 | aceite < 180 kPa (perfil) y rpm > 300 | 60 | 1 | 1 | 0 (60 s) | 0 |
  | GE-04 | refrigerante > 105 °C (ficha) | 0 | 0 | 0 | 0 (60 s) | 0 |
  | GE-07 | rpm > 1725 (ficha) | 0 | 2 | 2 | 0 (30 s) | 1 |

- **Lectura:**
  - **Ninguna dispara en los arranques**, así que no se propone ajuste de duración mínima.
  - El `when` no cambia ningún disparo en estos 30 días. A0 y A1 ya exigen rpm > 300, y rpm > 1725 ya implica
    marcha.
  - El disparo de GE-07 a menos de 5 min de un arranque es la sobrevelocidad del simulador (1800 rpm; la rampa
    normal llega a 1500), no un transitorio.
- **Límite de la evidencia:**
  - Cobertura de ~24 % en los 30 días (S2).
  - **GE-04 no tuvo eventos**: la reproducción no prueba su comportamiento.
  - El único cambio real de GE-04 con F4q3 es que deja de disparar con el grupo parado (temperatura que sube después
    de apagarlo).
- **Justo antes de la carga:** volver a verificar 0 alarmas abiertas en las 4 reglas.

### F4q3 · Carga de los `when` en producción (sin código; la hace Franco por la UI; compuerta propia, Qg1)
**Ficha `cummins-pcc`** (6 de 14 límites):

| Variable | Límite | `when` |
|---|---|---|
| `oil_pressure` | aviso < 200 kPa | `'running'` |
| `oil_pressure` | parada < 100 kPa | `'running'` |
| `coolant_temp` | aviso > 100 °C | `'running'` |
| `coolant_temp` | parada > 105 °C | `'running'` |
| `rpm` | aviso > 1575 | `'running'` |
| `rpm` | parada > 1725 | `'running'` |

Sin `when` (valen siempre): `battery_voltage` < 11,8 / < 11 / > 15 / > 16 V (la batería importa más con el grupo
parado), `fuel_level` < 25 / < 15 % y `autonomy_hours` < 48 / < 12 h. La ficha no tiene límite de refrigerante
**bajo**, así que «bajo no» no tiene dónde aplicarse hoy.

**Perfil `cummins-pcc1302`** (2 de 2):

| Variable | Límite | `when` |
|---|---|---|
| `oil_pressure` | parada < 180 kPa (código 415) | `'running'` |
| `oil_pressure` | aviso < 198 kPa | `'running'` |

**Antes de cargar (Qg1):** Claude Code verifica 0 alarmas abiertas en A0, A1, GE-04 y GE-07 y corre el backtest de
GE-04, y se lo muestra a Franco. **Carga:** Franco, por la UI (Qg3). **Después:**
- Releer ficha y perfil.
- El reload del edge sin errores.
- Las 4 reglas con su huella nueva.
- Las líneas siguen en el panel.

**Reversión:** el mismo `PUT` sin `when`.

**Resultado de F4q3 (2026-11-29 16:03 UTC). Carga de Franco por la UI de producción: OK.**
- **Control previo** (15:59 UTC): 0 alarmas abiertas y 0 en espera de `graceSec` en A0, A1, GE-04 y GE-07; 0 límites
  `'running'` cargados.
- **En Mongo, exactamente la lista de §3:**
  - **Ficha `cummins-pcc`** (versión 15): aceite < 200 / < 100, refrigerante > 100 / > 105 y rpm > 1575 / > 1725 con
    `when: 'running'`. Batería (4), combustible (2) y autonomía (2) sin `when`. Los textos de alarma se conservaron.
  - **Perfil `cummins-pcc1302`:** aceite < 180 y < 198 con `when: 'running'`; se conservaron los 90 códigos y las 5
    variantes.
  - Ninguna otra ficha tiene `'running'`.
- **Edge:** «Reload OK … editadas: 4 [cummins-A0-oil-pressure-low, cummins-A1-oil-pressure, cat-GE-04, cat-GE-07] ·
  intactas: 67 · keys estado borradas: 4». El reload del perfil, «editadas: 0». Sin «descartada».
- **Huellas** contra las de antes de F4q2: 71 reglas, **4 nuevas (exactamente esas 4)**, 67 iguales, 0 descartadas.
- **Reglas resueltas:**
  - GE-04 → `coolant_temp > 105` con `when {rpm gt 300}`.
  - GE-07 → `rpm > 1725` con `when {rpm gt 300}`.
  - A0 → `AND(rpm > 300, AND(rpm > 300, aceite < 200))`; en vivo el umbral efectivo sigue siendo el del perfil.
- **Panel:** las líneas siguen (`thresholdsFrom`): aceite 200 / 100, refrigerante 100 / 105, rpm 1575 / 1725 (Qg2).
- **Análisis (30 días, 1,2 s):** bandas de aceite 240,0 / 324,6 kPa (n 3 148), refrigerante 75,0 / 89,4 °C (n 3 149)
  y rpm 1 492 / 1 509 (n 5 803), con 26, 19 y 27 lecturas de transitorios descartadas. Batería, combustible y
  autonomía sin banda (Qi4). Aceite < 200 en marcha: 1 superación de 7 min (antes contaba el grupo parado).
- **Después:**
  - Alarmas abiertas: solo `cat-AR-08` (otro equipo).
  - 0 notificaciones de las 4 reglas desde la carga.
  - Tests de qa OK; `/fichas`, `/devices` e `/history` en 200.
- **Detalle (Franco, 2026-11-29):** A0 quedó con «rpm > 300» **duplicado**: la regla ya lo tenía en su `crossExpr` y el `when: 'running'` del límite lo vuelve a sumar (`AND(rpm > 300, AND(rpm > 300, aceite < 200))`). A1 queda igual. No tiene efecto en la evaluación; se limpia más adelante, sacando la hoja `rpm > 300` de la regla, que con eso cambiaría de huella.
- **F4 queda completo:** F4a, F4b, F4q1, F4q2, F4qUI y F4q3. Sigue F5a.

### F4a · Cálculos puros
| Archivo | Cambio |
|---|---|
| `app/api/services/analysis.js` | Funciones puras, sin base de datos (detalle abajo). |
| `app/api/services/analysis.test.js` | Pruebas con series sintéticas: hueco > tope, wrap del horómetro, empates del Pareto, n = 4 / 5 del MTBF, recargas. Se corren con `node`, al estilo de `qa/test/reliability.test.js`. |

Funciones de `analysis.js`:
- **`tramos(serie, freqS, latidoS)`:** a cada lectura le asigna una duración hasta la siguiente, con tope = max(2 × freq, latido + freq) (Qg4).
- **`enMarcha(serieRunning, umbral)`:** intervalos en marcha (Qf3).
- **`banda(serie, intervalosMarcha)`:** p5/p95 exactos, interpolados, solo en marcha (Qa5). Si hay menos de 30
  lecturas, «sin banda».
- **`superaciones(serie, limite, intervalosMarcha)`:** cuántas (cruces hacia afuera), minutos (suma de tramos),
  última vez y valor extremo. Respeta `when` (Qf4).
- **`arranques(serieRunning, umbral)`.**
- **`deriva(serie7d, banda)`:** mediana en marcha de los últimos 7 días contra la banda. Si queda fuera, da el % y
  «desde hace N días» (días seguidos con mediana diaria fuera). Frase por plantilla, sin IA.
- **`pareto(serieFault, diccionario)`:** activaciones = cambios a un código distinto de 0 y distinto del anterior.
  Devuelve nombre, tipo y causas. Si un código no está en el diccionario: «código N (sin descripción en el
  perfil)».
- **`horasMotor(serieRunHours)`:** suma de los incrementos positivos. Si el horómetro desborda (cae cerca del tope
  de 6553,5 h), suma el wrap. Otras caídas se ignoran y se informan.
- **`mtbf(paradas, horas)`:** con n ≥ 5, horas / n. Si no, «datos insuficientes (n de 5)» (Qa7).
- **`proximaCarga(serieFuel, tanque)`:** consumo diario medio, descontando las subidas (recargas), y días = nivel
  actual / consumo diario.

**Respuestas firmadas por Franco al revisar F4a (2026-11-28):**
- **Qh1 — los transitorios de arranque y parada no cuentan.** En cada intervalo en marcha se descarta una ventana
  de `margenS` desde el arranque, **en tiempo** (default `max(frecuencia de envío, 15 s)`), y la **lectura de la
  parada** (la última del intervalo). Lo hace `estable()`, y `superaciones()` informa `descartadas`. Rige para los
  límites con `when: 'running'`.
  - Contra producción (30 días): las superaciones del aceite < 200 kPa en marcha bajan de **13** (transitorios de
    1 min en 0 kPa) a **1** real (7 min, mínimo 77 kPa), con 26 lecturas descartadas.
- **Qh2 — el consumo diario se calcula sobre el tiempo con dato** (suma de tramos). Solo cuentan las bajas entre
  lecturas sin hueco, y `minPaso = 0`. Con una cobertura de combustible < 50 %, el resultado lleva
  `bajaCobertura: true` para que la UI lo avise.
  - Contra producción: cobertura 23,7 % → `bajaCobertura` y ≈ 3 días.
- **«Última»** = el inicio de la última superación (no el de la última lectura violada).
- **Resultado:** commit `2616547`. 22 pruebas OK en el contenedor `node`.

### F4b · API de análisis + caché
| Archivo | Cambio |
|---|---|
| `app/api/services/analysisData.js` | Lecturas y contexto (detalle abajo). |
| `app/api/models/analysis_cache.js` | `{dId, period, huella, result, computedAt, expiresAt}`. Índice único `{dId, period, huella}` y TTL `expireAfterSeconds: 0` sobre `expiresAt` = cálculo + 1 h. Al leer también se compara `expiresAt` con la hora actual, porque el TTL de Mongo borra con hasta ~60 s de demora. |
| `app/api/routes/analysis.js` | `GET /api/analysis?dId&period=24h\|7d\|30d` (detalle abajo). |
| `app/api/index.js` | `app.use("/api", require("./routes/analysis.js"))`. |
| `tools/analysis_check.js` | Verificación, criterio de cierre de F4 (propuesta §5): recalcula cada número con consultas directas a Mongo (`aggregate` y `find`) y lo compara con la API. Diferencia > 0,5 % → falla. |

Lecturas de `analysisData.js`:
- Por variable, con el índice existente (`{dId, variable, time}`).
- El contexto: equipo, modelo, perfil, ficha y template (frecuencias y latido).
- Los límites **separados por origen** (fabricante, Wanomi y equipo), con su `source` y su `when`.
- La **huella**: hash de modelo y perfil del equipo, `limitOverrides`, límites y `autonomy` de la ficha, límites y
  `faultCodes` del perfil, y frecuencias del template.

`GET /api/analysis`:
- **Permisos:** `resolveScopedDIds`. Un equipo fuera del alcance da `data: null` (patrón DEC-REF-34).
- **Caché:** con un acierto, responde con `cache: 'hit'` y `computedAt`. Si no, calcula, guarda y responde.
- **Respuesta** (nombres visibles; los IDs no se muestran en la UI):
  - `equipo`: nombre, sitio, modelo, controladora, `simulado`.
  - `periodo`: desde, hasta, `cobertura` en %.
  - `motor`: horas del período y actual, arranques.
  - `variables[]`, una por cada variable con al menos un límite en la ficha o el perfil (así no se hardcodea la
    lista: DEC-PROC-3), cada una con:
    - `banda` (sobre 30 días);
    - `limites[]` con su origen y fuente;
    - `superaciones[]`;
    - `deriva`.
  - `fallas`: Pareto y número de paradas.
  - `mtbf`.
  - `combustible`: próxima carga.
  - `cache` y `computedAt`.

**Respuestas firmadas por Franco al revisar F4b (2026-11-28) y resultado** (commits `bd66d05` Qi2 y `6804c5f` F4b):
- **Alcance del superadmin:** `resolveScopedDIds` le devuelve **la lista de todos los equipos** (`scope.js:52`:
  `scopeFilterFor` → `{}`; `:206`: `Device.distinct('dId')`). No hizo falta adaptarlo.
- **Qi1:** `fault_code` y `run_hours` por defecto. La ficha puede cambiarlos con `analysis.faultVariable` /
  `analysis.hoursVariable`. El default por nombre queda como hallazgo **H-F4-1** (§9).
- **Qi2:** la ventana de Qh1 también se descarta en la **banda** y en la **deriva**. 24 pruebas OK. En
  producción, la banda del aceite (simulando F4q3 en memoria) usa 3 148 lecturas en lugar de 3 174, y p5/p95
  quedan en 240 / 324,6 kPa.
- **Qi3:** sin cambios. Hasta F4q3, los límites cuentan siempre.
- **Qi4:** la banda (y la deriva) solo se calculan para variables con al menos un límite `when: 'running'`.
  Pendiente **S4** (§9).
- **Verificación (`tools/analysis_check.js`, producción, solo lectura):** CR00061-CUMMINS en 24 h, 7 d y 30 d.
  Coinciden **todos** los números (lecturas por variable, activaciones, paradas, horas de motor). Con
  `CHECK_WHEN=oil_pressure,coolant_temp,rpm` (F4q3 simulado en memoria) coinciden también n, p5 y p95 de las 3
  bandas.
- **Tiempos sin caché:** 395–582 ms. El resultado pesa ~8 KB.
- **P2 (API real), todo OK:**
  - período inválido → 400 `BAD_PERIOD`;
  - superadmin → 200 con datos, incluso de un equipo sin sitio de otro usuario;
  - noc fuera de alcance → `null`, dentro de alcance → el mismo resultado;
  - equipo inexistente → `null`;
  - `miss` → `hit`; cambiar un límite de la ficha → `miss`; volverlo a su valor → `hit`; otro período → `miss`;
  - TTL a 60 min; índices `dId_1_period_1_huella_1` (único) y `expiresAt_1` (TTL 0);
  - equipo simulado → `simulado: true`.

  P2 no tiene telemetría: ahí se probaron el contrato, los permisos y la caché, y los números se verificaron
  contra producción. Datos `zz-prueba` limpiados y verificados en Mongo de P2.
- **Producción:** `node` reiniciado una vez. `/api/analysis` sin token → 401; colección `analysiscaches` creada
  con sus índices y 0 documentos; `/fichas`, `/devices` e `/history` en 200; tests de qa OK; conteos sin cambios.

### F5a · «Análisis gráfico» con varios equipos (Qa1, Qf7, Qg5)
**Ajustada al revisar el diff (Franco, 2026-11-29):**
- **Qj1:** las pestañas «Gráfico» / «Análisis» **pasan a F5b**, junto con su contenido. Así la pestaña Análisis no
  aparece vacía en producción.
- `multiSeriesChart.js` **no cambia**: agrupa los ejes por unidad con la clave `variable` de cada serie, y alcanza
  con que esa clave sea `dId|variable`.
- La llegada por `/history?dId=…` **no se resuelve solo en `mounted`**. Se aplica **una sola vez**, cuando el equipo
  aparece en el store (un `watch` sobre los equipos más la llamada al terminar la carga inicial), así funciona aunque
  el store cargue después.

| Archivo | Cambio |
|---|---|
| `app/pages/history.vue` | Equipo **múltiple**, de cualquier sitio permitido: cambiar de sitio no borra lo elegido, y las opciones son los equipos del sitio más los ya elegidos. «Series» agrupadas por equipo, con clave `dId\|variable` y **tope de 4 en total** (Qf7). Sacar un equipo saca sus series. Con más de un equipo, cada serie se nombra «Equipo · Variable»; si dos equipos se llaman igual, se agrega el sitio, nunca el dId. Llegada con `?dId=` (Qg5). |
| `app/components/HistoryChart.vue` | Prop `colorBy`: `'series'` cuando hay más de un equipo; `'variable'`, como hoy, con uno solo. |

**Resultado de F5a (2026-11-29, commit `d43c307`):** build de Nuxt y reinicio seguido de `node` y `node-p2`. Revisión
visual de Franco **en producción OK**:
- un equipo se ve igual que antes;
- dos equipos de sitios distintos (CR00061-CUMMINS + CR00015-GEN): «Equipo · Variable», colores distintos y ejes por
  unidad;
- tope de 4 series;
- sacar un equipo quita sus series;
- `?dId=` con recarga sin caché llega con el equipo elegido.

### F5b · Pestaña Análisis v1
| Archivo | Cambio |
|---|---|
| `app/services/analysisClient.js` | `fetchAnalysis({axios, token, dId, period})`, al estilo de `historyClient.js`. |
| `app/components/analysis/AnalysisTab.vue` | Selector de sitio y equipo, y de período (24 h / 7 d / 30 d). Botón «Análisis gráfico». Estados de carga, error y «sin datos». Errores con `$notify` en rojo y una línea en la pantalla (criterio de C1). |
| `app/components/analysis/AnalysisHeader.vue` | Modelo, controladora, horas de motor, arranques, «con dato el X % del período», etiqueta **«datos simulados»** y «calculado hace N min». |
| `app/components/analysis/VariablePanel.vue` | Gráfico de la serie, con la banda habitual sombreada y las líneas del fabricante (continuas) y de Wanomi (de trazos) dibujadas distinto. Leyenda «Fabricante: …» / «Wanomi: …» con la fuente en el tooltip. Debajo, la tabla de superaciones y la frase de deriva. |
| `app/components/analysis/FaultsPareto.vue` | Barras por código con nombre, tipo y cantidad; las causas al desplegar. Tarjeta de MTBF: «MTBF ≈ N h (sobre K paradas en H h de motor)» o «datos insuficientes (K de 5)». «Datos simulados» al lado cuando corresponde. |
| `app/pages/history.vue` | **Pestañas «Gráfico» y «Análisis» (Qg5, movidas desde F5a por Qj1).** «Gráfico» es lo de F5a. «Análisis» monta `AnalysisTab`, y su botón «Análisis gráfico» pasa a «Gráfico» con el equipo elegido (`?dId=`). |

Regla de UI (B6): ni IDs ni términos de backend. Los códigos de falla del fabricante sí se muestran, porque son del
manual.


**Resultado de F5b (2026-11-29, commit `97c241c`):** build de Nuxt y reinicio seguido de `node` y `node-p2`. Revisión visual de Franco en producción OK con CR00061-CUMMINS.
- **Respuestas al diff:**
  - Qk1: 30 días por defecto.
  - Qk2: las variables sin banda van plegadas, y sus paneles piden la serie recién al desplegarse.
  - Qk3: el botón reemplaza la selección del Gráfico y llega con las variables con banda, hasta 4. El evento lleva `{ dId, variables }`.
## 4 · Campos que entran / salen / mutan
| Campo | Bloque |
|---|---|
| `equipmentsheets.variables[].limits[].when` acepta `'running'` | F4q1 |
| `controllerprofiles.limits[].when` (`'running'`) | F4q1 |
| Reglas resueltas por el edge: `condition.when` traducido | F4q2 |
| Colección nueva `analysiscaches` (con TTL) | F4b |

Nada sale y no hace falta migrar: sin `when`, todo funciona como hoy.

## 5 · Casos raros
| # | Caso | Comportamiento |
|---|---|---|
| 1 | Período sin datos (cobertura 0 %) | «Sin datos en este período». Banda, MTBF y fallas, solo si hay dato. |
| 2 | Menos de 30 lecturas en marcha en 30 días | «Sin banda habitual (pocos datos en marcha)». |
| 3 | La ficha no tiene `autonomy.runningVariable` | No hay banda «en marcha»: se calcula sobre todo el período, con el aviso «sin variable de marcha en la ficha». Los límites con `when` no se evalúan. |
| 4 | El horómetro baja | Se ignora la caída y se informa (wrap del tope de 6553,5 h: se suma). |
| 5 | Código de falla fuera del diccionario | «Código N (sin descripción en el perfil)». |
| 6 | Equipo sin perfil | Solo las líneas de Wanomi. El Pareto muestra solo códigos. |
| 7 | Equipo sin modelo | La cabecera dice «Modelo sin cargar». El análisis sigue. |
| 8 | Cambio de límites o de perfil dentro de la hora | La huella cambia: se recalcula. |
| 9 | Dos usuarios abren a la vez | Los dos calculan y el segundo guardado gana (índice único + upsert). No hay bloqueo, porque el costo es de 1–3 s. |
| 10 | Más de 4 series en «Análisis gráfico» | El selector no deja pasar de 4 y avisa «máximo 4 series». |

## 6 · Path real (DEC-PROC-5)
- Lecturas con los mismos índices y la misma colección que el histórico.
- La caché se escribe con el modelo Mongoose.
- Las pruebas se hacen en P2, por la API, con datos `zz-prueba`. La verificación de F4b usa CR00061-CUMMINS de
  producción, solo lectura.

## 7 · Cómo se prueba
- **F4a:** `node app/api/services/analysis.test.js`, con todas las pruebas OK.
- **F4b:**
  - `tools/analysis_check.js` contra CR00061-CUMMINS de producción en 24 h, 7 d y 30 d, solo lectura.
  - Tiempos sin caché y con caché.
  - Caché: la 2.ª llamada da `hit`; si cambia un límite en P2, `miss`; después de 1 h, `miss`.
  - Permisos: un usuario sin alcance recibe `null`.
- **F4q1 y F4q2:** en P2 (ver cada bloque).
- **F4q3:** compuerta propia en producción.
- **F5a y F5b:** revisión visual de Franco en P2: un recorrido completo con CR00061-CUMMINS.
- **Regresión:** tests de qa; `/fichas`, `/devices` y `/history` en 200 en producción y en P2; conteos de producción.

## 8 · Orden y commits
| # | Bloque | Mensaje |
|---|---|---|
| 0 | esta spec | `Spec F4/F5: cálculos y pestaña Análisis` |
| 1 | firmas Qg1–Qg5 | `Spec F4/F5: firmas Qg1–Qg5` |
| 2 | F4q1 | `Fichas y controladoras: límite solo en marcha (when 'running')` |
| 3 | F4q2 | `Motor y widgets: when 'running' en límites` |
| 4 | F4qUI | `Fichas y controladoras: casilla «Solo con el grupo en marcha»` |
| 4b | F4q3 | (sin código) resultado en la spec |
| 5 | F4a | `Análisis: cálculos puros (banda, superaciones, fallas, MTBF)` |
| 6 | F4b | `Análisis: API con caché de 1 h` |
| 7 | F5a | `Histórico: análisis gráfico con varios equipos` |
| 8 | F5b | `Histórico: pestaña Análisis` |

F4a y F4b no dependen de F4q: pueden ir antes si F4q se demora. Hasta que F4q3 esté cargado, el análisis trata los
límites como «siempre».

**Reversión:** `git revert` en orden inverso. La colección de caché se puede vaciar sin pérdida. F4q3 se revierte
con el mismo `PUT` sin `when`.

## 9 · Pendientes fuera de F4/F5
| # | Pendiente | Evidencia | Estado |
|---|---|---|---|
| S1 | **Frecuencia de fallas del simulador.** 6 paradas en 44 h de motor en 30 días (suma de incrementos del horómetro, `horasMotor`): MTBF ≈ **7,3 h**. En una demo se lee como un grupo malo. *Corrige el ≈ 2,4 h de la primera versión, que restaba máximo − mínimo del horómetro sin ver sus caídas (S3).* | Corrida de F4a contra CR00061-CUMMINS, 2026-11-28 (Qf5). | Abierto; va en otra spec (el simulador). |
| S2 | **Cobertura del simulador:** el 71 % de los últimos 30 días sin dato, por caídas. La banda y el MTBF salen sobre el 29 % restante. | Recon F4/F5 (huecos de hasta 4,5 días). | Abierto; ligado a `ops_recovery_post_reboot` (el simulador no se recupera solo tras un corte). |
| S4 | **Banda «en reposo» de la tensión de batería**, para detectar el desgaste de la batería. Qi4 deja la banda solo para variables con límites `when: 'running'`. | Firma de Qi4, 2026-11-28. | Abierto; fuera de F4/F5. |
| H-F4-1 | **Hallazgo DEC-PROC-3:** las variables del código de falla y del horómetro se toman por nombre por defecto (`fault_code`, `run_hours`; `analysisData.js`). La ficha puede cambiarlas (`analysis.faultVariable` / `analysis.hoursVariable`), pero no hay UI para eso. `alarms.js:1257` ya hardcodeaba `'fault_code'`. | Qi1, 2026-11-28. | Registrado; se resuelve si se suma el campo a la UI de Fichas. |
| H-F4-2 | **La casilla «Solo en marcha» exige `autonomy.fuelVariable` + `runningVariable`.** La variable de marcha vive en la sección Autonomía de la ficha, que solo se guarda si hay combustible (`fichas.vue`: `autonomy` se manda solo con `fuelVariable`; `validateAutonomy` pide tanque y consumo). Un equipo con marcha pero sin tanque no podría usar la casilla. | F4qUI, Franco 2026-11-28. | Registrado; no se cambia ahora. |
| S3 | **El horómetro del simulador no persiste entre reinicios:** `run_hours` vuelve atrás **9 veces** en 30 días. `horasMotor` ignora esas caídas y las cuenta (`caidas`). Con datos reales, una caída que no sea el desborde del PCC (6553,5 h) sería un hallazgo. | Corrida de F4a contra CR00061-CUMMINS, 2026-11-28. | Abierto; va con S1 (el simulador). |
