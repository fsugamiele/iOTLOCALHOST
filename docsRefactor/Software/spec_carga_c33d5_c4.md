# SPEC — C4 · Carga real del Cummins C33D5 en producción · 2026-11-27 · FIRMADA (Qd1–Qd4) · **CERRADA 2026-11-27**

**Decisión que implementa:** DEC-REF-152 (Análisis de equipo). Cierra la serie F2b → F2c. El enunciado está en
`spec_documentacion_fichas_f2c.md` §8. La condición de F2b es que el primer modelo real se cargue recién después
de B7 (`spec_modelos_documentos_equipo.md`).
**Recon que la funda:** lectura de producción y del código, 2026-11-27, sin escrituras. Lo citado con archivo:línea.
**Rama:** `feature/analisis-equipos` (sin push). **Ningún paso se ejecuta sin el OK de Franco a ese paso.**

**Reparto (propuesta de Franco):**
- **Franco**, por la UI de producción: crea el modelo, sube y publica los manuales, y asigna el modelo al equipo.
- **Claude Code**: chequeo previo (solo lectura), borrado del equipo TEST con su propia compuerta, configuración del
  simulador y verificación final.

## 0 · CANDADO — preguntas que esta spec no contesta (bloquean la firma)
| # | Pregunta | Recomendación |
|---|---|---|
| Qd1 | **`SIM_MODEL_CUMMINS` no lo usa el simulador vivo.** `wanomi-sim` corre `run.js` (`supervisor.sh`), que arma su lista de equipos leyendo la base cada 45 s (DEC-REF-110, `run.js:4-8`). La variable solo la lee `seed.js:25`, que se corre a mano. Si se la pone en el `environment:` de `wanomi-sim` (`docker_compose_production.yml:196`), hay que recrear el contenedor (el simulador corta unos segundos) y `run.js` igual no la mira. ¿Dónde va? | **(b)** No tocar el contenedor. Anotar en `tools/device_simulator/README.md` que a partir de C4 toda re-siembra lleva `SIM_MODEL_CUMMINS=cummins-c33d5`. Si se olvida, el seed se detiene sin crear nada (`seed.js:268-270`). **(a)** Ponerla en el compose y recrear `wanomi-sim`. |
| Qd2 | **Reversión del paso 4 sin camino por la API.** Con el modelo asignado a CR00061-CUMMINS: (i) `PUT /device/identity` con modelo vacío da 400, porque la ficha tiene modelos (Q1, `devices.js:44-47`); (ii) `DELETE /equipmentmodels/cummins-c33d5` da 409 `MODEL_IN_USE` (`equipmentmodels.js:91`). El modelo no se puede quitar ni borrar. Solo se lo puede cambiar por otro modelo de la misma ficha. ¿Se acepta? | Aceptarlo. Si hay que deshacer, la reversión del paso 4 es una escritura a mano en Mongo (`$unset` de `equipmentModelId`/`identitySource` en `Z5tKK1rN`), con su propia compuerta, como excepción registrada a DEC-PROC-5. Anotarlo como pendiente P5 para otra spec. |
| Qd3 | **Los datos de TEST quedan en la base.** `DELETE /device` (`devices.js:239-266`) borra la regla de guardado, las de alarma, las reglas, las credenciales MQTT y el equipo, pero **no** sus 869 063 registros en `data` ni su referencia en `sites.devices` de cr0002. ¿Se dejan? | Dejarlos («no borres nada»). Los datos quedan como historia, sin equipo. La referencia en `sites.devices` queda colgada igual que otras 4 que cr0002 ya tiene (`7DfyBBwb`, `RqF7935S`, `I1OyTPMm`, `28K4w6qV`). |
| Qd4 | **Archivos de más de 100 MB.** El límite es `DOC_MAX_MB`, 100 MB por defecto (`equipmentdocs.js:18`). Si un PDF lo supera, la subida da «El archivo supera 100 MB». | Que Franco mire los tamaños antes del paso 3. Si alguno lo supera, se frena y se decide (subir `DOC_MAX_MB` en `app/.env` + reiniciar `node`, o comprimir el PDF). No me pidieron revisar Descargas, así que no lo hice. |

### 0.1 Respuestas firmadas por Franco (2026-11-27)
- **Qd1 → (b).** No se toca `wanomi-sim`. Se agrega una línea en `tools/device_simulator/README.md`: toda re-siembra lleva `SIM_MODEL_CUMMINS=cummins-c33d5` (paso 5).
- **Qd2 → Sí.** El paso 4 se deshace solo con una escritura manual en Mongo, con compuerta propia → pendiente **P5** (§9).
- **Qd3 → Sí.** Quedan los datos de TEST en `data` y su referencia en `sites.devices` de cr0002 → deuda **D1** (§9).
- **Qd4 → resuelta.** A040D969 (`199506443-manual-de-servicio-power-comand-indio-…pdf`) pesa 3,7 MB y el manual de aplicación (`357509243-manual-generadores-cummins-…pdf`) 7,7 MB. Los 8 documentos están por debajo de 25 MB (el límite es 100 MB).

## 1 · Línea de base (recon 2026-11-27, producción, solo lectura)
| Qué | Valor |
|---|---|
| `equipmentmodels` · `equipmentsheets` · `devices` · `controllerprofiles` · `equipmentdocs` · `manuals.files` | 0 · 5 · 16 · 1 · 0 · 0 |
| Ficha `cummins-pcc` | «Cummins PowerCommand (PCC)». Sin `requiresController` → cuenta como **true** (hallazgo B1): el modelo exige manual de controladora para dejar de estar pendiente. |
| Controladora | `cummins-pcc1302`, ficha `cummins-pcc` (la única de producción). |
| CR00061-CUMMINS `Z5tKK1rN` | Sitio CR00061, `cummins-pcc`, controladora `cummins-pcc1302`, **sin modelo ni serie**, `firmwareType` wanomi-sim. 2 018 726 datos; último 2026-11-27 00:40 UTC (publicando). |
| TEST `zq9hU7nI` | Sitio cr0002, `cummins-pcc`, controladora `cummins-pcc1302`, sin modelo, wanomi-sim, dueño = superadmin de producción. **Publicando:** 869 063 datos desde 2026-09-23, último 00:40 UTC. Lo publica el simulador (entra por la lista que arma desde la base). |
| Reglas de guardado | Mongo 16 = EMQX 16; 0 sin regla en EMQX; 0 reglas EMQX sin fila. La de TEST existe en las dos. Reglas de alarma: 0. |
| Referencias a `zq9hU7nI` | `devices` 1 · `saverrules` 1 · `emqxauthrules` 1 · `sites` 1 (cr0002) · `data` 869 063. Ninguna en `rules`, alarmas ni eventos. |

## 2 · Los 8 documentos (ficha `cummins-pcc`)
Tipo = el nombre del desplegable de la pestaña Manuales (`EquipmentDocs.vue:135-138`). Todos en PDF salvo el 3D.
| # | Documento | Tipo | Cubre modelos | Cubre controladoras | Cuenta para el estado |
|---|---|---|---|---|---|
| 1 | DS93-CPGK (10/18) | Hoja de datos | cummins-c33d5 | — | **Obligatorio** |
| 2 | 0961-0218 Issue 6 | Manual de partes | cummins-c33d5 | — | Optativo |
| 3 | A040D969 Ed. 1 | Manual de servicio | cummins-c33d5 | cummins-pcc1302 | **Obligatorio** (manual de controladora, P4 de F2b) |
| 4 | 961-0518 Issue 1 | Manual de servicio | cummins-c33d5 | cummins-pcc1302 | Igual que el 3. Son páginas de imagen sin texto: el extractor de F2d no le va a sacar nada. |
| 5 | A029X159 Issue 19 | Manual de la controladora | — | cummins-pcc1302 | **Obligatorio**. El mapa PC1.x está en §3, págs. 9–48. |
| 6 | Manual de aplicación, enfriados por líquido | Referencia | cummins-c33d5 | — | No cuenta |
| 7 | 0983-0506 Issue 6 · Engine Service Manual X3.3 | Referencia | cummins-c33d5 | — | No cuenta. El archivo de Franco se llama «MANUAL-DE-SERVICIO-MOTOR-CUMMINS-X2-5G4.pdf», pero el contenido es del X3.3. Trae el plan de mantenimiento por horas (§C, pág. 29) y la tabla de diagnóstico (§D). Va como Referencia porque «Manual de servicio» exige controladora (`equipmentdocs.js:44`) → pendiente **P4** de F2c. |
| 8 | c33d5_open_wanomi.glb | Modelo 3D | cummins-c33d5 | — | Optativo |

**Estado esperado** (`services/docStatus.js:16-29`): con 1 y (3, 4 o 5) publicados, el modelo deja de estar
**pendiente**. Con 2 y 8 publicados además, queda **completa**. 6 y 7 no cambian el estado.
**Título y origen:** el título lo pone Franco. En «origen» va «© Cummins Inc.», salvo en el `.glb`, que es
propio (Wanomi).

## 3 · Pasos (en orden; cada uno con OK de Franco antes de empezar)

### Paso 0 · Chequeo previo — Claude Code, solo lectura
- Repetir la tabla de §1 al momento de ejecutar. **Frenar** si algo difiere: modelos ≠ 0, documentos ≠ 0,
  CR00061-CUMMINS ya tiene modelo, falta `cummins-pcc1302`, saverrules Mongo ≠ EMQX o con huérfanas, o el último
  dato de `Z5tKK1rN` tiene más de 5 min.
- Tests de qa (`reliability.test.js`, `reliability.itest.js`, `ruleQuality.itest.js`).
- Salida: tabla con los valores del momento, sin credenciales.

### Paso 1 · Borrar el equipo TEST `zq9hU7nI` — Franco, por la UI (compuerta propia)
> **Cambio de Franco (2026-11-27):** lo borra Franco desde la UI de producción (Devices › X en la fila TEST), no
> Claude Code con un token firmado en el contenedor. Claude Code no genera tokens. Claude Code hace el inventario
> previo y la verificación.
- **Antes de borrar**, mostrarle a Franco el inventario del momento: el equipo (nombre, sitio, tipo, controladora),
  su regla de guardado (fila en Mongo + regla en EMQX), las credenciales MQTT (`emqxauthrules`), las reglas de
  alarma y de reglas (hoy 0), y **lo que no se borra**: los registros en `data` y la referencia en `sites.devices`
  de cr0002 (Qd3). Esperar su OK.
- **Cómo:** Franco, desde la UI de producción → `DELETE /api/device?dId=zq9hU7nI` (DEC-PROC-5).
- **Se verifica:**
  - `devices` 16 → 15.
  - `saverrules` 15 = reglas en EMQX 15, con 0 huérfanas en los dos sentidos. Ojo: si EMQX falla, `deleteSaverRule`
    (`devices.js:573-588`) devuelve false y el equipo se borra igual, y quedaría una fila huérfana.
  - `emqxauthrules` de `zq9hU7nI` = 0.
  - En el log del simulador (`docker logs wanomi-sim`), la línea «- … salió del roster — desconectando».
  - Sin datos nuevos de `zq9hU7nI` después del borrado.
  - `Z5tKK1rN` sigue publicando.
  - Sin errores de `zq9hU7nI` en `wanomi-edge`.
- **Reversión:** **no tiene.** Volver a crear el equipo le da otro dId, y los 869 063 datos quedan con el viejo.
  Por eso tiene compuerta propia.
- **Resultado (2026-11-27 01:00 UTC): OK.**
  - Franco lo borró por la UI: `DELETE /api/device?dId=zq9hU7nI 200` en el log de `node`, sin «Error deleting saver rule».
  - Equipos 15.
  - `saverrules` 15 = EMQX 15; 0 sin regla en EMQX, 0 reglas sin fila, 0 sin equipo.
  - `emqxauthrules` de TEST 0.
  - En `wanomi-sim`: «- [cr0002/CUMMINS] salió del roster — desconectando».
  - TEST: último dato 00:59:21 UTC, total congelado en 869 446.
  - `Z5tKK1rN` sigue publicando.
  - `wanomi-edge`: 0 menciones de TEST y 0 errores en las últimas 300 líneas.
  - `sites.devices` de cr0002: 6 referencias, 5 colgadas (D1).

### Paso 2 · Crear el modelo — Franco, por la UI
- Fichas › Cummins PowerCommand › Documentación › Modelos › «Nuevo modelo».
- Fabricante «Cummins», modelo «C33D5», controladora `cummins-pcc1302` tildada. El ID que se genera tiene que ser
  `cummins-c33d5` (C1, `ModelForm.vue`). Si sale con `-2`, frenar.
- **Desde este momento rige Q1:** toda alta nueva de un equipo `cummins-pcc` exige modelo. Una re-siembra del
  simulador sin `SIM_MODEL_CUMMINS` se detiene (Qd1).
- **Se verifica (Claude):** `equipmentmodels` = 1; `modelId` `cummins-c33d5`; `controllerProfiles`
  [`cummins-pcc1302`]; `createdByName` con el nombre de Franco; estado **pendiente**.
- **Reversión:** borrar el modelo desde la misma pestaña (todavía no está asignado ni cubierto).

### Paso 3 · Subir, revisar y publicar los 8 documentos — Franco, por la UI
- Pestaña Manuales, con el tipo y la cobertura de §2. Para cada uno: subir → «Marcar revisado» → «Publicar».
- Orden sugerido: 1, 5, 3, 4, 2, 8, 6, 7. Así el estado pasa a «incompleta» con los obligatorios y a «completa»
  con el 2 y el 8.
- **Se verifica (Claude):**
  - `equipmentdocs` = 8, todos publicados, con la cobertura de §2.
  - `manuals.files` = 8. El `sha256` y los bytes de cada uno, contra lo que diga Franco del original, si lo
    quiere comparar.
  - `docStatus` de `cummins-c33d5` = **completa**, y el de la ficha `cummins-pcc` = completa.
  - Como no superadmin (usuario noc), la lista muestra los 8 (Dc7).
- **Reversión:** «Despublicar» → «Borrar» cada documento (van a la papelera). El archivo queda en GridFS (P1).
- **Incidencias durante la carga:**
  - El 0961-0218 se subió como Hoja de datos. El tipo no se podía cambiar, y al re-subirlo chocaba con la papelera:
    callejón sin salida. Se resolvió con **Dc8** (F2c: código `66c489e`, spec `2e1d30f`), y Franco le corrigió el
    tipo desde la UI después de restaurarlo.
  - El A040D969 se había cargado con el archivo del manual de aplicación (`357509243…`). Ese documento pasó a
    Referencia («Manual de aplicación · generadores enfriados por líquido»), y el A040D969 se subió con su archivo
    real (`199506443…`).
  - El `.glb` se borró y se restauró sin cambios.
- **Resultado (2026-11-27 11:36 UTC): OK.**
  - 8 documentos, los 8 publicados. 0 en la papelera.
  - `manuals.files` 8: cada documento tiene su archivo en GridFS, no hay archivos sin documento y no hay sha256
    repetidos.

  | Documento | Tipo | Cubre | Archivo |
  |---|---|---|---|
  | DS93 CPGK · Hoja de datos C33D5 | Hoja de datos | C33D5 | `567010748-Cummins-C33D5-Data-Sheet.pdf` (0,7 MB, 3 págs) |
  | A029X159 Issue 19 · Mapa de registros Modbus | Manual de la controladora | PCC 1302 | `377206653-A029X159-I19-201709-modbus.pdf` (1,2 MB, 672 págs) |
  | A040D969 Ed. 1 · Manual de servicio PowerCommand 1.1 | Manual de servicio | C33D5 + PCC 1302 | `199506443-manual-de-servicio-power-comand-indio-…pdf` (3,5 MB, 268 págs) |
  | 961-0518 Issue 1 · Manual de servicio del generador | Manual de servicio | C33D5 + PCC 1302 | `985972167-C33D5.pdf` (22,4 MB, 128 págs) |
  | 0961-0218 Issue 6 · Manual de partes | Manual de partes | C33D5 | `466829399-0961-0218-I6-…pdf` (18,4 MB, 81 págs) |
  | Manual de aplicación · generadores enfriados por líquido | Referencia | C33D5 | `357509243-manual-generadores-cummins-…pdf` (7,4 MB, 182 págs) |
  | 0983-0506 Issue 6 · Manual de servicio del motor X3.3 | Referencia | C33D5 | `516954346-MANUAL-DE-SERVICIO-MOTOR-CUMMINS-X2-5G4.pdf` (2,8 MB, 69 págs) |
  | C33D5 open · modelo Wanomi (v2) | Modelo 3D | C33D5 | `c33d5_open_wanomi.glb` (29 KB) |

  - `docStatus`: `cummins-c33d5` **completa** (sin faltantes, ni obligatorios ni optativos). Ficha `cummins-pcc`
    **completa**.
  - CR00061-CUMMINS sigue publicando (último dato hace 14 s) y todavía sin modelo, antes del paso 4.

### Paso 4 · Asignar el modelo a CR00061-CUMMINS — Franco, por la UI
- Equipos › CR00061-CUMMINS › parámetros › Modelo «Cummins C33D5», **sin serie** (`PUT /device/identity`,
  `devices.vue:310`). La controladora `cummins-pcc1302` es del modelo, así que no hay `PROFILE_MISMATCH`.
- **Se verifica (Claude):** `Z5tKK1rN` con `equipmentModelId` `cummins-c33d5`, `identitySource` «instalador», sin
  `serialNumber`, y `profileId` sin cambios. Sus umbrales propios (`limitOverrides`) sin cambios.
- **Reversión:** ver **Qd2**. No hay camino por la API.
- **Resultado (2026-11-27 11:47 UTC): OK.**
  - `Z5tKK1rN`: `equipmentModelId` `cummins-c33d5`, `identitySource` «instalador», **sin** `serialNumber`.
  - Controladora `cummins-pcc1302`, sin cambios.
  - `limitOverrides` ausente. No lo registré en el paso 0 para este equipo, pero el único camino del
    `PUT /device/identity` que lo quita es `PROFILE_MISMATCH` + `clearProfile` (`devices.js:405-411`), y la
    controladora es del modelo.
  - Sigue publicando (último dato hace 28 s).
  - `saverrules` 15 = EMQX 15; 0 sin regla en EMQX, 0 reglas sin fila, 0 sin equipo.

### Paso 5 · Simulador — Claude Code
- Según Qd1. Con (b): una línea en `tools/device_simulator/README.md`, en su propio commit.
- **Se verifica:** el simulador sigue publicando `Z5tKK1rN` (no se reinicia nada con (b)).
- **Resultado:** README, punto 4 de «Configuración» (commit `a6970bb`). `wanomi-sim` no se tocó: sigue corriendo
  desde 2026-11-26 23:36 UTC.

### Paso 6 · Verificación final — Claude Code, solo lectura
| Qué | Esperado |
|---|---|
| `equipmentmodels` · `equipmentsheets` · `devices` · `controllerprofiles` · `equipmentdocs` · `manuals.files` | 1 · 5 · 15 · 1 · 8 · 8 |
| Estado de `cummins-c33d5` / ficha `cummins-pcc` | completa / completa |
| CR00061-CUMMINS | modelo `cummins-c33d5`, sin serie, controladora `cummins-pcc1302` |
| Simulador | último dato de `Z5tKK1rN` de hace < 2 min; TEST sin datos nuevos |
| Reglas de guardado | Mongo 15 = EMQX 15; 0 huérfanas en los dos sentidos |
| Regresión | tests de qa OK; `/fichas` y `/devices` en 200 |

- **Resultado (2026-11-27 11:47 UTC): OK, todo como lo esperado.**
  - `equipmentmodels` 1 · `equipmentsheets` 5 · `devices` 15 · `controllerprofiles` 1 · `equipmentdocs` 8 (8 publicados, 0 en la
    papelera) · `manuals.files` 8.
  - `cummins-c33d5` **completa**; ficha `cummins-pcc` **completa**.
  - CR00061-CUMMINS: modelo `cummins-c33d5`, sin serie, controladora `cummins-pcc1302`. Último dato hace 4 s.
  - TEST: último dato 00:59:21 UTC, total congelado en 869 446.
  - `saverrules` 15 = EMQX 15, 0 huérfanas en los dos sentidos. cr0002: 5 referencias colgadas (D1).
  - Tests de qa OK (`reliability.test.js` 12 OK, `reliability.itest.js`, `ruleQuality.itest.js`).
  - `/fichas` y `/devices` en 200 en producción y P2.
  - `wanomi-sim` y `wanomi-edge`: 0 errores en las últimas 300 líneas.

## Cierre de C4 (2026-11-27)
Primer modelo real en producción: **Cummins C33D5** (`cummins-c33d5`), con su documentación **completa**
(8 manuales publicados), asignado a **CR00061-CUMMINS**. El equipo de prueba TEST se borró. Quedan abiertos
**P5** (no se puede quitar el modelo de un equipo por la API), **P6** (TEST2) y la deuda **D1** (referencias
colgadas en cr0002). Sobre la marcha apareció y se resolvió **Dc8** (F2c).

| Commit | Qué |
|---|---|
| `7d95d96` | Spec C4 + P4 en F2c §13 |
| `32714c2` | Firmas Qd1–Qd4, P5, D1 |
| `0e704e5` | Paso 1 por la UI, resultado y P6 (TEST2) |
| `66c489e` · `2e1d30f` | Dc8 (código · spec F2c): cambio de tipo de un manual no publicado |
| `c1fa7c3` | Resultado del paso 3 |
| `a6970bb` | Paso 5: README del simulador (`SIM_MODEL_CUMMINS`) |
| este commit | Resultados de los pasos 4 a 6 y cierre |

## 4 · Campos que entran / salen / mutan
Ningún cambio de código ni de esquema.
- **Entran datos:** 1 modelo, 8 documentos con 8 archivos en GridFS, y `equipmentModelId`/`identitySource` en
  `Z5tKK1rN`.
- **Sale:** el equipo `zq9hU7nI` con su regla de guardado y sus credenciales.

## 5 · Casos raros
| # | Caso | Qué se hace |
|---|---|---|
| 1 | El ID del modelo sale `cummins-c33d5-2` | Frenar: hay un modelo previo que el paso 0 no vio. |
| 2 | Un PDF supera 100 MB | Qd4. |
| 3 | La subida da «ya está subido» (`DOC_DUPLICATE`) | Es el mismo archivo dos veces (por ejemplo el 3 y el 4 con el mismo contenido). Frenar y comparar. |
| 4 | El estado queda «incompleta» tras subir los 8 | Falta publicar el 2 o el 8, o su cobertura no incluye `cummins-c33d5`. |
| 5 | El simulador no saca a TEST en 2 min | Mirar `logs/sim-CR00061.log`. Si `getRoster` falla, el simulador conserva el estado (`run.js:73-76`). |
| 6 | Queda una regla de guardado huérfana | Frenar y avisar; no se borra nada a mano sin compuerta. |

## 6 · Path real (DEC-PROC-5)
Todo por la API, igual que la UI. La única excepción posible es la reversión del paso 4 (Qd2), y necesita compuerta propia.

## 7 · Reversión (resumen)
Al revés de como se hizo: paso 4 (Qd2) → paso 3 (despublicar y borrar) → paso 2 (borrar el modelo). El paso 1 no
se revierte.

## 8 · Commits
| # | Qué | Mensaje |
|---|---|---|
| 0 | esta spec + P4 en F2c §13 | `Spec C4: carga real del Cummins C33D5 en producción` |
| 1 | firma de Franco (respuestas Qd1–Qd4, P5, D1) | `Spec C4: firmas Qd1–Qd4` |
| 2 | README del simulador (si Qd1 = b) | `Simulador: la re-siembra lleva SIM_MODEL_CUMMINS desde C4` |
| 3 | cierre (valores del paso 6) | `Spec C4: cierre` |

## 9 · Pendientes y deuda que deja C4
| # | Qué | Evidencia | Estado |
|---|---|---|---|
| P5 | **No hay forma, por la API, de quitarle el modelo a un equipo de una ficha con modelos.** `PUT /device/identity` con modelo vacío da 400 por Q1 (`devices.js:44-47`) y `DELETE /equipmentmodels/:id` da 409 `MODEL_IN_USE` (`equipmentmodels.js:91`). Solo se puede cambiar por otro modelo de la misma ficha. | Recon de C4 (2026-11-27). | Abierto; va en otra spec. Para C4 (Qd2): se deshace con escritura manual en Mongo, con compuerta propia. |
| D1 | **`sites.devices` de cr0002 apunta a equipos que ya no existen:** hoy 4 (`7DfyBBwb`, `RqF7935S`, `I1OyTPMm`, `28K4w6qV`); después del paso 1, 5 (se suma `zq9hU7nI`). `DELETE /device` (`devices.js:239-266`) no saca el dId del sitio. | Recon de C4 (2026-11-27). | Deuda; no se corrige en C4 (Qd3). |
| P6 | **TEST2 (`aFhyGNCK`, ATS, cr0002) también es un equipo de prueba.** Queda pendiente decidir si se borra. | Franco, 2026-11-27. | Abierto; **no en C4**. |
