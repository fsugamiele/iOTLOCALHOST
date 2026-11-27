# SPEC — F2c · Documentación de fichas: Modelos y Manuales en la UI · 2026-11-26 · FIRMADA (Dc1–Dc8) · **CERRADA 2026-11-27**

**Decisión que implementa:** DEC-REF-152 (Qa3, Qa8, Qa11, Qa12) sobre la base de F2b
(`spec_modelos_documentos_equipo.md`, cerrada 2026-11-26) + firmas de Franco **Qc1–Qc6** y respuestas al
candado de C0 (2026-11-26). Rama: `feature/analisis-equipos`.
**Recon que la funda:** C0 (2026-11-26, solo lectura) — archivo:línea citados en cada bloque.

**Alcance F2c:** C1 Fichas › Modelos · C2 Fichas › Manuales (subir, listar, estados borrador → revisado →
publicado, descarga con axios) · C3 «Crear modelo» en una ventana dentro del alta · C4 carga real del C33D5
en producción (al final, con su propia compuerta; acá solo enunciado). **Sin extractor de PDF** (va en F2d).
**Solo superadmin** crea, sube y cambia estados (Qc2).

**F2c CERRADA (2026-11-27).** C1a–C3 cerrados (abajo). **Dc8** (cambio de tipo de un manual no publicado)
apareció durante C4 y quedó en producción: código `66c489e`, spec `2e1d30f`. **C4** (carga real del Cummins C33D5)
cerrada con su propia spec: `spec_carga_c33d5_c4.md`, commits `7d95d96` · `32714c2` · `0e704e5` · `c1fa7c3` ·
`a6970bb` + cierre. Pendientes que pasan a otras specs: P1–P5 (§13) y P6 / D1 (§9 de la spec C4).

**Estado (2026-11-27): C1a, C1, C2 y C3 CERRADOS** — revisión visual de Franco en P2 OK; datos `zz-prueba`
limpiados y verificados en Mongo de P2; tests de qa OK; conteos de producción sin cambios (modelos 0 · fichas 5 ·
equipos 16 · controladoras 1 · documentos 0). **C4 no arrancó:** va con su propia spec y compuerta (§8).
Commits (rama `feature/analisis-equipos`, sin push):

| Bloque | Código | Spec |
|---|---|---|
| spec | — | `8898cc3`, `2cea2ee` (firmas Dc1–Dc6) |
| C1a | `3bb4c6f` | `b97928c` |
| C1 | `7905862` | `1cf7938` |
| C2 | `e893223` (Dc7, backend) · `1f2ade0` (UI) | `316087b` (Dc7) |
| C3 | `5259d27` | este commit (etiqueta de la ficha, aviso sin template, cierre) |

**Regla de UI (heredada de B6):** nada de términos de backend ni IDs internos en la pantalla (ni `modelId`,
`profileId`, `deviceType`, `dId`, `sha256`, ni nombres de campo). Cada error del servidor que la UI muestra
llega con un `code` y la UI arma el texto con nombres visibles.

## 0 · CANDADO
preguntas_abiertas: **0**

### 0.1 Respuestas firmadas al candado de C0 (Franco, 2026-11-26)
| # | Pregunta | Respuesta |
|---|---|---|
| 1 | Alta en ficha sin modelos, usuario **no** superadmin | Sigue como hoy (Q1 de F2b): «Sin modelo · documentación pendiente», con el texto agregado **«Pedí al administrador que cree el modelo»**. |
| 2 | Borrado de documento | **Borrado lógico:** `deletedAt` / `deletedBy` + entrada en el historial; el archivo en GridFS **se conserva**; se oculta de la lista y **no cuenta** para el estado de documentación; **«Restaurar» solo superadmin**. Si se sube un archivo con el mismo contenido que uno borrado, el 409 lo indica (`code: DOC_DELETED` + `existingId`) y la UI ofrece restaurarlo. |
| 3 | Pantalla | Un botón **«Documentación»** por fila de ficha → ventana con **dos pestañas: Modelos y Manuales**. |
| 4 | Equipo `TEST` (`zq9hU7nI`, sitio cr0002) | Se borra **al empezar C4**, con su propia compuerta. |
| 5 | Hoja de datos DS93-CPGK | Franco la descarga; se carga como **especificaciones en C4**. Hasta entonces `cummins-c33d5` queda **«pendiente»**. |
| — | Ajuste a C1a | El 409 por cambio de ficha de un modelo (`equipmentmodels.js:68`) también lleva `code: MODEL_SHEET_LOCKED` y conteo; la UI muestra **nombres de ficha**, nunca IDs. |

### 0.2 Corrección a Qc4
Qc4 decía que `cummins-c33d5` con partes, servicio, controladora, referencia y modelo 3D (sin
especificaciones) quedaría **«incompleta»**. Es **«pendiente»**: especificaciones es obligatoria
(`app/api/services/docStatus.js:20`) y con un obligatorio faltante el estado es `pendiente` (`:27`). Con la
hoja de datos DS93-CPGK cargada como especificaciones y todo publicado, pasa a **«completa»** (partes y
modelo 3D presentes, `:26-27`).

### 0.3 Decisiones de esta spec — FIRMADAS por Franco (2026-11-26)
| # | Decisión | Fundamento |
|---|---|---|
| Dc1 | El autor se guarda como **snapshot** (`by` = userId + `byName` = nombre del usuario al momento de escribir). **Firmada.** | El token solo trae `_id` y `email` (`app/api/routes/users.js:50`) y `GET /user` es solo superadmin (`users.js:223-226`): quien lee manuales sin ser superadmin no podría traducir un userId a nombre. |
| Dc2 | El historial del documento es **append-only** (`history[]`), una entrada por alta, edición (con valor anterior de cada campo cambiado), cambio de estado, borrado y restauración. **Firmada.** | Qc2 + spec madre §8 («cada cambio guarda quién, cuándo y valor anterior»). Hoy faltan rechazo, despublicar, edición y borrado (C0 punto 3). |
| Dc3 | La papelera se ve con un interruptor **«Mostrar papelera»**, **solo para superadmin** (`GET /equipmentdocs?deleted=1`). **Firmada.** | Sin forma de ver lo borrado, «Restaurar» solo sería alcanzable por el 409 al re-subir (respuesta 2). |
| Dc4 | **Firmada la ALTERNATIVA.** Los documentos en la papelera **no cuentan** en el 409 al borrar un modelo (`MODEL_COVERED` cuenta solo los vigentes). **Al restaurar** un documento se **revalida su cobertura**: se quitan los modelos y controladoras que ya no existen, con una entrada en el historial que dice cuáles se quitaron. Si no le queda ningún modelo cubierto, **se restaura igual** y la UI avisa **«Este manual no cubre ningún modelo: editá su cobertura»**. | Franco: si contaran, el modelo no se podría borrar nunca, porque un manual en la papelera no se puede editar. |
| Dc5 | El ID técnico del modelo (`modelId`) **se genera solo** desde fabricante + modelo (minúsculas, guiones) y **nunca se muestra**; **si el ID generado ya existe, se le agrega un sufijo** (`-2`, `-3`…). **Firmada.** | Regla de UI. `ID_RE` de `equipmentmodels.js:12` se sigue cumpliendo. |
| Dc6 | Un documento borrado **no se descarga** (404) hasta restaurarlo. **Firmada.** | Coherente con «se oculta de la lista». |
| Dc7 | **Quien no es superadmin ve solo manuales PUBLICADOS.** `GET /equipmentdocs` filtra `status: publicado` si el usuario no es superadmin y devuelve `unpublished` (cuántos vigentes hay sin publicar, sin listarlos); `GET /equipmentdocs/:id/file` da 404 para no publicados si no es superadmin. La UI muestra «Hay manuales en revisión.» cuando `unpublished > 0`. **Firmada** (Franco, 2026-11-26, revisión de C2). | Qa3: lo extraído o cargado queda en borrador y requiere revisión humana antes de publicarse; hasta entonces no es información para el operador. |
| Dc8 | **El tipo de un documento se puede cambiar si NO está publicado** (borrador o revisado), y solo **dentro del mismo formato**: los tipos PDF entre sí; un Modelo 3D no cambia de tipo y nada pasa a Modelo 3D. La cobertura se **revalida con las reglas del tipo nuevo** (`validateDoc`). El cambio deja una entrada `edicion` con `prev.type`, que el historial muestra como «tipo: Manual de servicio → Manual de partes». Publicado: 409 `DOC_TYPE_PUBLISHED` («despublicalo antes de cambiarle el tipo»). Formato cruzado: 400 `DOC_TYPE_FORMAT`. Cobertura inválida para el tipo nuevo: 400 `DOC_BAD_COVERAGE` con `need` (`models` / `profiles` / `any`), para que la UI arme el texto de operador. **Firmada por Franco el 2026-11-27, durante C4.** | Hueco de diseño en el paso 3 de C4: el 0961-0218 se subió como Hoja de datos. El tipo no se podía editar (`equipmentdocs.js:224-226`, «cargá otro documento»), y al re-subirlo el sha256 chocaba con el de la papelera (`DOC_DELETED`), que solo ofrece restaurar. Era un callejón sin salida. |

## 1 · Presupuesto (bloques ≤ 6 archivos)
| Bloque | Concern | Tipo | Archivos (LISTA CERRADA) | n |
|---|---|---|---|---|
| **C1a** | Backend Qc2: autor, historial, borrado lógico, `code` en los errores | PESADO | `app/api/services/autor.js` (nuevo) · `app/api/models/equipment_model.js` · `app/api/routes/equipmentmodels.js` · `app/api/models/equipment_doc.js` · `app/api/routes/equipmentdocs.js` · `app/api/services/docStatus.js` | 6 |
| **C1** | Fichas › Documentación › Modelos | NORMAL | `app/components/fichas/DocumentacionFicha.vue` (nuevo) · `app/components/fichas/EquipmentModels.vue` (nuevo) · `app/components/fichas/ModelForm.vue` (nuevo) · `app/pages/fichas.vue` | 4 |
| **C2** | Fichas › Documentación › Manuales + título de Controladoras sin `deviceType` | PESADO | `app/components/fichas/EquipmentDocs.vue` (nuevo) · `app/components/fichas/DocumentacionFicha.vue` · `app/pages/fichas.vue` | 3 |
| **C3** | «Crear modelo» dentro del alta | NORMAL | `app/pages/devices.vue` (reusa `ModelForm.vue` de C1) | 1 |
| **C4** | Carga real del C33D5 en producción | — | Solo enunciado (§8); spec y compuerta propias. | — |

C1, C2 y C3 terminan cada uno con **rebuild de Nuxt + reinicio de `node` y `node-p2` seguidos** (H1: comparten `./app/`).

## 2 · Consumidores
| Consumidor | archivo:línea | Qué le cambia |
|---|---|---|
| Lista de documentos | `app/api/routes/equipmentdocs.js:138` | C1a: oculta borrados; `?deleted=1` solo superadmin |
| Descarga | `equipmentdocs.js:151` | C1a: 404 si está borrado (Dc6) |
| Alta de documento / duplicado | `equipmentdocs.js:167-192`, `:181-183` | C1a: historial; `DOC_DUPLICATE` / `DOC_DELETED` |
| Edición / estados / borrado | `equipmentdocs.js:195`, `:217-228`, `:236` | C1a: historial; borrado lógico; ruta nueva `restore` |
| Estado de documentación | `app/api/services/docStatus.js:38` | C1a: excluye borrados |
| Modelos: alta/edición/borrado | `app/api/routes/equipmentmodels.js:45-77`, `:68`, `:79-85` | C1a: autor; `code` + conteos en los 409 |
| Fichas (tabla) | `app/pages/fichas.vue:55-81`, `:407-415`, `:519-522` | C1: botón «Documentación» + ventana con pestañas |
| Molde de componente | `app/components/fichas/ControllerProfiles.vue:13-32`, `:34-100`, `:109`, `:126` | C1/C2 copian el patrón lista ↔ formulario, `isSuperadmin` por prop, `hdr()` |
| Pestañas | `app/pages/admin/index.vue:18`, `:330`, `:345-346` | C1 importa `Tabs`/`TabPane` igual |
| Descarga por blob | `app/components/alarms/AlarmTrendChart.vue:402-414` | C2 reusa el patrón (`createObjectURL` + click + `revokeObjectURL`) |
| Alta de equipo | `app/pages/devices.vue:42` (alta) | C3: «Crear modelo» / «Pedí al administrador…» |
| Superadmin en el front | `fichas.vue:519-522` · `app/layouts/default.vue:236-239` | C3 copia el cálculo en `devices.vue` (hoy no lo tiene) |

## 3 · Diff por bloque

### C1a · Backend Qc2
**`app/api/services/autor.js`** (nuevo, `module.exports`):
```js
// spec_documentacion_fichas_f2c C1a (Qc2 · Dc1) — autor de un cambio como snapshot { by, byName }.
// El token solo trae _id y email (users.js:50): el nombre se resuelve acá y se guarda con el cambio.
async function autor(req) → { by: String(req.userData._id), byName: user.name || user.email || 'usuario' }
```
(User por `findById(...).select('name email').lean()`; si falla, `byName: 'usuario'`.)

**`app/api/models/equipment_model.js`** — campos nuevos: `createdBy`, `createdByName`, `updatedBy`, `updatedByName` (String).

**`app/api/routes/equipmentmodels.js`**
- PUT (`:45-77`): `updatedBy/Name` siempre; `createdBy/Name` en el alta; en el reemplazo se **conservan** los del previo (igual que `createdAt`, Franco 2026-11-25).
- `:68` → `409 { code: 'MODEL_SHEET_LOCKED', devices: n, from: prev.deviceType, to: m.deviceType, error }`.
- `:83` → `409 { code: 'MODEL_IN_USE', devices: n, error }`.
- `:85` → `409 { code: 'MODEL_COVERED', docs: d, error }`; **solo cuenta documentos vigentes** (`deletedAt` ausente, Dc4).
- El texto `error` se conserva para clientes por API; la UI no lo muestra.

**`app/api/models/equipment_doc.js`** — campos nuevos:
```js
  deletedAt: { type: Number }, deletedBy: { type: String }, deletedByName: { type: String },   // borrado lógico (respuesta 2)
  uploadedByName: { type: String },
  history: { type: [{ _id: false, at: Number, by: String, byName: String,
    action: { type: String, enum: ['alta', 'edicion', 'estado', 'borrado', 'restaurado'] },
    from: String, to: String, prev: Schema.Types.Mixed }], default: [] },   // Dc2, append-only
```
El índice único por contenido (`uniq_sha256`) **no cambia**: incluye a los borrados, y eso habilita `DOC_DELETED`.

**`app/api/routes/equipmentdocs.js`**
| Ruta | Cambio |
|---|---|
| `GET /equipmentdocs` (`:138`) | Por defecto `deletedAt` ausente. `?deleted=1` → solo borrados, **solo superadmin** (403 si no). |
| `GET /equipmentdocs/:id/file` (`:151`) | Borrado → 404 (Dc6). |
| `POST /equipmentdocs` (`:167-192`) | `uploadedByName` + `history: [{ action: 'alta', to: 'borrador' }]`. En E11000 (`:181`): si el existente está borrado → `409 { code: 'DOC_DELETED', existingId, title }`; si no → `409 { code: 'DOC_DUPLICATE', existingId, title }`. El 413 (`:172`) suma `code: 'DOC_TOO_LARGE', maxMb: DOC_MAX_MB`; el formato que no coincide suma `code: 'DOC_BAD_FORMAT'`. |
| `PUT /equipmentdocs/:id` (`:195`) | Borrado → `409 { code: 'DOC_DELETED' }`. Entrada `edicion` con `prev` = valores anteriores **solo de los campos que cambiaron**. Si no cambió nada, no hay entrada. |
| `PUT /equipmentdocs/:id/status` (`:217`) | Borrado → `409 { code: 'DOC_DELETED' }`. Entrada `estado` con `from`/`to` en **todas** las transiciones (incluidos rechazo y despublicar). `reviewedBy/At` y `publishedBy/At` (`:227-228`) se mantienen. Transición inválida → `code: 'DOC_BAD_TRANSITION'`. |
| `DELETE /equipmentdocs/:id` (`:236`) | **Lógico:** publicado → `409 { code: 'DOC_PUBLISHED' }`; ya borrado → `409 { code: 'DOC_DELETED' }`; si no, `deletedAt/By/ByName` + entrada `borrado`. **No** se borra el archivo de GridFS ni los metadatos. |
| `PUT /equipmentdocs/:id/restore` (nueva) | Solo superadmin. No borrado → `409 { code: 'DOC_NOT_DELETED' }`. **Revalida la cobertura (Dc4):** quita de `coversModels` los modelos que ya no existen o ya no son de la ficha del documento, y de `coversProfiles` las controladoras en la misma situación. Quita `deletedAt/By/ByName` y agrega la entrada `restaurado` con `prev: { coversModels, coversProfiles }` (lo que se quitó) cuando quitó algo. **No rechaza** aunque la cobertura quede vacía o no cumpla la regla del tipo. El estado vuelve al que tenía (borrador o revisado: un publicado no se puede borrar). Responde `{ data, removed: { models: [...], profiles: [...] }, noModels: true\|false }`; con `noModels: true` la UI muestra **«Este manual no cubre ningún modelo: editá su cobertura»**. |

**`app/api/services/docStatus.js:38`** — la consulta suma `deletedAt: { $exists: false }`: un borrado no cuenta (respuesta 2).

### C1 · Fichas › Documentación › Modelos
**`app/pages/fichas.vue`**
- Fila de la tabla (`:55-81`): botón nuevo **«Documentación»** (ícono de libro), visible para todos, junto a Controladoras (`:60`).
- Ventana nueva después de `:415`, título «Documentación · ‹fabricante› ‹modelo›», `width="900px"`, que contiene `<documentacion-ficha :sheet :is-superadmin>` (patrón `:407-415`).
**`app/components/fichas/DocumentacionFicha.vue`** (nuevo): `el-tabs` con la pestaña **Modelos** → `<equipment-models>`. C2 agrega Manuales. Import de `Tabs`/`TabPane` como `admin/index.vue:330`, `:345-346`. Cada vez que cambia algo en una pestaña, la otra recarga (modelos ↔ estado de documentación).
**`app/components/fichas/EquipmentModels.vue`** (nuevo, molde `ControllerProfiles.vue`):
- Lista: por modelo, nombre (`model`), fabricante, **estado de documentación** (pendiente / incompleta / completa, con los colores de severidad) y **qué falta en palabras de operador**: `especificaciones` → «hoja de datos»; `manual de controladora` → «manual de la controladora»; `controladora del modelo` → «elegir las controladoras que admite»; `partes` → «manual de partes»; `modelo3d` → «modelo 3D». También cantidad de equipos y controladoras admitidas **por nombre**, más «creado por ‹nombre› · ‹fecha›» y «modificado por ‹nombre› · ‹fecha›».
- Vacío: «Esta ficha todavía no tiene modelos: sus equipos quedan con documentación pendiente.»
- Superadmin: «+ Nuevo modelo», «Editar», «Borrar» (con confirmación). Los demás: solo lectura.
- Errores al borrar, por `code`: `MODEL_IN_USE` → «Este modelo está asignado a N equipo(s): cambiales el modelo antes de borrarlo.» `MODEL_COVERED` → «N manual(es) cubren este modelo: sacalo de su cobertura antes de borrarlo.» `MODEL_SHEET_LOCKED` → «Este modelo está asignado a N equipo(s) de ‹nombre de la ficha›: no se puede pasar a ‹nombre de la ficha›.» El nombre de la ficha sale de la lista de fichas, nunca el `deviceType`.
**`app/components/fichas/ModelForm.vue`** (nuevo, reusable por C3):
- Props: `sheet`, `isSuperadmin`, `model` (`null` = nuevo). Emite `saved(model)` y `cancel`.
- Campos: Fabricante · Modelo (como figura en la placa) · «Cómo lo informa la controladora» (alias, opcional, separados por coma) · **Controladoras que admite** (casillas por nombre, desde `GET /controllerprofiles?deviceType=`). Si la ficha no lleva controladora (`requiresController === false`, con «ausente = true» del hallazgo B1), se ocultan las casillas y se muestra «Este tipo de equipo no lleva controladora». · Notas.
- `modelId` generado (Dc5): `slug(fabricante + '-' + modelo)`; si `GET /equipmentmodels/:id` existe y es otro modelo, sufijo `-2`, `-3`…; en edición no cambia.
- Guardar: `PUT /equipmentmodels/:modelId`. Errores 400 de validación se muestran con texto propio («Falta el modelo», «Elegí al menos una controladora o dejala vacía»…), no el del servidor.

### C2 · Fichas › Documentación › Manuales
**`app/components/fichas/DocumentacionFicha.vue`** — segunda pestaña **Manuales** → `<equipment-docs>`.
**`app/pages/fichas.vue:412`** — el título de la ventana de Controladoras pasa a «Controladoras · ‹nombre de la ficha›», sin el `deviceType` (revisión de C1, Franco 2026-11-26).
**`app/components/fichas/EquipmentDocs.vue`** (nuevo):
- **Subir (superadmin):** botón «+ Subir manual» abre el formulario:
  - Tipo: Hoja de datos · Manual de la controladora · Manual de servicio · Manual de partes · Modelo 3D · Referencia (→ `especificaciones` · `controladora` · `servicio` · `partes` · `modelo3d` · `referencia`).
  - Archivo: `<input type="file">` oculto + botón (patrón `fichas.vue:12-22`), `accept` según el tipo (`.pdf`; Modelo 3D `.glb,.ifc`). El formato se deduce de la extensión.
  - Título (por defecto, el nombre del archivo sin extensión) · Código del documento · Edición · Idioma (Español / Inglés / Otro) · Origen.
  - **Cubre:** casillas de modelos (por nombre) y de controladoras (por nombre), visibles según el tipo. Se validan en la UI las mismas reglas que en el servidor (B3b): especificaciones, partes y modelo 3D → al menos un modelo; controladora y servicio → al menos una controladora; referencia → al menos uno de los dos.
  - Envío: `FormData` con `meta` (JSON) **antes** de `file`, `$axios.post('/equipmentdocs', fd, { headers: { token }, onUploadProgress })`, sin fijar `Content-Type`. Barra de progreso.
  - Errores por `code`: `DOC_DUPLICATE` → «Ese archivo ya está cargado como «‹título›».» `DOC_DELETED` → «Ese archivo está en la papelera como «‹título›».» + botón **Restaurar**. `DOC_TOO_LARGE` → «El archivo supera el máximo permitido (‹maxMb› MB).» `DOC_BAD_FORMAT` → «El archivo no es un ‹PDF / modelo 3D› válido.» Cualquier otro → «No se pudo subir el manual. Revisá los datos e intentá de nuevo.»
- **Lista:** agrupada por estado (Publicados · Revisados · Borradores). Por documento: título, tipo (en palabras), código / edición / idioma, páginas, tamaño en MB, **qué cubre por nombre**, «subido por ‹nombre› · ‹fecha›» y el último cambio del historial.
- **Acciones:**
  - Todos: **Descargar**, con `$axios.get('/equipmentdocs/:id/file', { headers, responseType: 'blob' })` + patrón `AlarmTrendChart.vue:402-414`; nombre = el del archivo original.
  - Superadmin, según la transición permitida: «Marcar revisado» (borrador → revisado) · «Publicar» (revisado → publicado) · «Volver a borrador» (revisado → borrador) · «Despublicar» (publicado → revisado).
  - Superadmin: «Editar» (título, código, edición, idioma, origen, cobertura) y «Borrar» (no si está publicado: «Despublicalo antes de borrarlo»).
  - Todos: **«Historial»** desplegable: «‹fecha› · ‹nombre› · subió / editó (‹campo›: ‹antes› → ‹después›) / pasó de ‹estado› a ‹estado› / borró / restauró». Los nombres de campo se traducen.
- **Papelera (Dc3):** interruptor «Mostrar papelera» (solo superadmin) → lista de borrados con «Restaurar».
- Usuario no superadmin: lista + Descargar + Historial; sin formulario ni botones de escritura.

### C3 · «Crear modelo» dentro del alta
**`app/pages/devices.vue`**
- `computed.isSuperadmin`, copia de `fichas.vue:519-522`.
- Alta, campo Modelo (`:42`), cuando la ficha elegida no tiene modelos:
  - Superadmin → botón **«Crear modelo»** que abre una ventana con `<model-form :sheet :is-superadmin="true" :model="null">`. Al `saved(model)`: recargar los modelos de la ficha y dejar elegido el nuevo. La ficha pasa a tener modelos: desde ahí el modelo es obligatorio (Q1).
  - No superadmin → igual que hoy (desplegable deshabilitado «Sin modelo · documentación pendiente») + texto **«Pedí al administrador que cree el modelo.»** (respuesta 1).
- El modal de parámetros (`:303`) no cambia.
- **Etiqueta de la ficha en el alta (Franco, 2026-11-26, revisión de C3)** — el desplegable de B6 (`devices.vue:30`) mostraba «‹fabricante› ‹modelo› (‹deviceType›)», contra la regla de UI. Pasa a: fabricante + modelo de la ficha, **sin deviceType**; vacío → «Ficha sin nombre». Si dos fichas quedan con la misma etiqueta, se agrega su **categoría** (la de la tabla de `/fichas`: «Energía y red», «Grupo y combustible», «Seguridad física», «Infraestructura»; sin categoría → «sin categoría»). Si aun así coinciden, se numeran « (1)», « (2)» en el orden en que llegan. Nunca el deviceType.
- **Aviso de ficha sin template (Franco, 2026-11-26, revisión de C3)** — el aviso de B6 («La ficha ‹deviceType› no tiene un template visible para tu usuario…», en el alta y en la notificación al confirmar) mostraba el ID. Pasa a depender del rol, sin ID:
  - Superadmin → «Esta ficha todavía no tiene un template: creá uno en Templates.»
  - Resto → «Esta ficha todavía no está lista para dar de alta equipos: pedí al administrador que cree su template.»

## 4 · Campos que entran / salen / mutan
| Campo | Entra | Dónde |
|---|---|---|
| `equipmentmodels.createdBy/ByName`, `updatedBy/ByName` | C1a | `equipment_model.js` |
| `equipmentdocs.deletedAt/By/ByName`, `uploadedByName`, `history[]` | C1a | `equipment_doc.js` |
| `code` (+ conteos / `maxMb` / `existingId`) en respuestas 4xx | C1a | `equipmentmodels.js`, `equipmentdocs.js` |
| Ruta `PUT /equipmentdocs/:id/restore`, filtro `?deleted=1` | C1a | `equipmentdocs.js` |
Nada sale. Los documentos y modelos existentes (hoy 0 en producción) no necesitan migración: los campos nuevos son opcionales y `history` arranca vacío.

## 5 · Casos raros — ENUMERADOS
| # | Caso | Comportamiento |
|---|---|---|
| 1 | Re-subir un archivo borrado | 409 `DOC_DELETED` → la UI ofrece Restaurar. |
| 2 | Re-subir un archivo vigente | 409 `DOC_DUPLICATE` con su título. |
| 3 | Borrar un publicado | 409 `DOC_PUBLISHED`; la UI no muestra «Borrar» en publicados. |
| 4 | Borrar dos veces / editar o cambiar estado de un borrado | 409 `DOC_DELETED`. |
| 5 | Restaurar un no borrado | 409 `DOC_NOT_DELETED`. |
| 6 | Restaurar un documento que cubría modelos o controladoras que ya no existen | Se restaura; se quitan de la cobertura y el historial registra cuáles (Dc4). |
| 6b | Restaurar y que no le quede ningún modelo cubierto | Se restaura igual; la UI avisa «Este manual no cubre ningún modelo: editá su cobertura». No cuenta para el estado de ningún modelo. Al editarlo, la cobertura se valida con la regla del tipo. |
| 7 | Documento borrado que cubría el único manual obligatorio | El estado del modelo vuelve a «pendiente» (`docStatus` lo excluye). |
| 8 | Descargar un borrado | 404 (Dc6). |
| 9 | No superadmin pide `?deleted=1` | 403. |
| 10 | Borrar un modelo cubierto solo por documentos en la papelera | Se borra (Dc4: los borrados no cuentan). Si después se restaura uno de esos documentos, el modelo se quita de su cobertura (caso 6). |
| 11 | Dos modelos con el mismo fabricante + modelo | El segundo recibe sufijo `-2` en el ID (Dc5); en la UI se distinguen por nombre y notas. |
| 12 | Editar un modelo | El ID no cambia; `createdBy/At` se conservan. |
| 13 | Usuario borrado después de escribir | El historial muestra el `byName` guardado (Dc1). |
| 14 | Edición sin cambios reales | No agrega entrada al historial. |
| 15 | «Crear modelo» en el alta por un no superadmin | No aparece el botón; se muestra «Pedí al administrador que cree el modelo.» |
| 16 | Ficha sin controladora en ModelForm | Sin casillas de controladoras; el servidor igual rechaza perfiles (B2 regla 5). |
| 17 | Archivo de más de `DOC_MAX_MB` | 413 `DOC_TOO_LARGE` con `maxMb`. |

## 6 · Path real del consumidor (DEC-PROC-5)
- Modelos: `findOneAndReplace(..., { runValidators: true })` (`equipmentmodels.js`), como hoy.
- Documentos: alta por `EquipmentDoc.create`; edición, estados, borrado y restauración por `.save()` del documento (el historial se agrega con `doc.history.push`).
- Las pruebas se hacen **por la API real y por la UI en P2**, nunca escribiendo en Mongo a mano.

## 7 · Cómo se prueba (P2; solo se reinicia `node-p2` salvo el rebuild de Nuxt)
Datos de prueba con prefijo `zz-prueba`, borrados al final y verificados en Mongo de P2.
- **C1a (API):**
  - Alta de modelo → `createdByName` = nombre del superadmin de P2; editar → `updatedByName` cambia, `createdBy/At` no.
  - Los cuatro 409 de modelos con su `code` y conteos.
  - Documento: alta → historial `[alta]`; revisado → borrador → revisado → publicado → revisado: **5 entradas `estado`** con `from`/`to`; editar título → entrada `edicion` con `prev.title`; editar sin cambios → sin entrada.
  - Borrar → `deletedAt` + entrada `borrado`; el archivo sigue en `manuals.files` (conteo igual); no aparece en `GET`; sí aparece en `?deleted=1` como superadmin; 403 para el usuario `noc` de P2.
  - Re-subir el mismo archivo → 409 `DOC_DELETED`; restaurar → vuelve con su estado y entrada `restaurado`.
  - Dc4: borrar un manual de partes que cubre un solo modelo → borrar ese modelo da **200** (el borrado no cuenta) → restaurar el manual: `removed.models` = [ese modelo], `noModels: true`, entrada `restaurado` con lo quitado, el manual vuelve con cobertura vacía y no cuenta para ningún estado.
  - `docStatus`: un modelo `completa` pasa a `pendiente` al borrar su hoja de datos y vuelve a `completa` al restaurarla.
  - Descarga de un borrado → 404.
  - 413 con `DOC_MAX_MB` por defecto (archivo sintético de 101 MB en `/tmp`, GridFS en 0 después).
- **Dc7 (API):** un usuario no superadmin recibe solo publicados y el conteo `unpublished`; la descarga de un borrador o revisado le da 404 y la de un publicado, 200; el superadmin sigue viendo todo.
- **Dc8 (API + UI, P2):**
  - Un documento `zz-prueba` en borrador pasa de Manual de servicio a Manual de partes → 200, con entrada `edicion` y `prev.type: servicio`. El historial dice «tipo: Manual de servicio → Manual de partes».
  - Lo mismo en revisado → 200.
  - En publicado → 409 `DOC_TYPE_PUBLISHED`, con el texto «despublicalo antes de cambiarle el tipo».
  - Hoja de datos → Manual de la controladora sin controladora → 400 `DOC_BAD_COVERAGE` (`need: profiles`), con texto de operador.
  - PDF → Modelo 3D, y Modelo 3D → otro tipo → 400 `DOC_TYPE_FORMAT`.
  - En la papelera → 409 `DOC_DELETED`.
  - En la UI, el desplegable de tipo está habilitado en borrador y revisado, sin la opción Modelo 3D, y deshabilitado con aviso en publicado y en Modelo 3D. Al pasar a un tipo «solo modelos» se limpian las controladoras.
  - El `docStatus` del modelo cambia según el tipo nuevo.
- **C1 / C2 (UI, revisión visual de Franco en P2):** botón «Documentación» → pestañas; alta, edición y borrado de modelos con los textos de error; subida con progreso, duplicado y papelera; transiciones; historial; descarga (sha256 del archivo bajado = original); vista de un no superadmin sin botones de escritura. **Revisar que ningún texto muestre IDs ni términos internos.**
- **C3 (UI) · etiquetas:** dos fichas `zz-prueba` con el mismo fabricante y modelo y distinta categoría (se distinguen por categoría) y otras dos con la misma categoría (se numeran).
- **C3 (UI):** como superadmin, ficha sin modelos → «Crear modelo» → el modelo queda elegido y el alta sale con él. Como no superadmin → texto «Pedí al administrador que cree el modelo».
- **Regresión:** tests de qa (`reliability.itest.js`, `ruleQuality.itest.js`, `reliability.test.js`); páginas `/devices` y `/fichas` en 200 en producción y P2 después de cada rebuild; conteos de producción iguales.

## 8 · C4 · Carga real del C33D5 (solo enunciado; spec y compuerta propias)
Orden previsto, cada paso con OK de Franco:
1. Borrar el equipo de prueba `TEST` (`zq9hU7nI`, sitio cr0002) (respuesta 4).
2. Crear el modelo `cummins-c33d5` en la ficha `cummins-pcc`, con la controladora `cummins-pcc1302` admitida.
3. Subir los manuales: partes 0961-0218, servicio / controladora A040D969, manual de aplicación (referencia), el `.glb` propio y la hoja de datos DS93-CPGK (especificaciones, cuando Franco la descargue). Revisar y publicar.
4. Asignar el modelo a `CR00061-CUMMINS` (`Z5tKK1rN`) con su número de serie si se conoce.
5. Si se re-siembra el simulador: `SIM_MODEL_CUMMINS=cummins-c33d5` (B7).
Sin la hoja de datos, `cummins-c33d5` queda **«pendiente»** (§0.2). Desde el paso 2, el alta de equipos `cummins-pcc` exige modelo (Q1).

## 9 · Disenso registrado
| Posición A | Posición B | Evidencia que las distinguiría | Estado |
|---|---|---|---|
| Papelera visible por interruptor (Dc3) | Solo alcanzable por el 409 al re-subir | Uso real: ¿se borra por error a menudo? | **Resuelto:** firmada A (interruptor, solo superadmin). |
| `MODEL_COVERED` cuenta borrados (Dc4 original) | Ignorar borrados y revalidar al restaurar | — | **Resuelto:** firmada B. Con A el modelo no se podría borrar nunca, porque un manual en la papelera no se puede editar (Franco). |

## 10 · IDs reservados
Ninguno. Si la firma necesita fila propia en el corpus, el número lo asigna el script de registro con el mayor DEC-REF usado en el repo + 1 (hoy 153).

## 11 · Reversión
Cada bloque es un commit; `git revert` en orden inverso. Los campos nuevos son opcionales: el código revertido los ignora. Los documentos borrados lógicamente quedan como documentos normales si se revierte C1a (aparecerían de nuevo en la lista); antes de revertir C1a en producción, revisar si hay borrados.

## 12 · Orden de commits (un tema por commit)
| # | Bloque | Mensaje propuesto |
|---|---|---|
| 0 | spec | `Spec F2c: documentación de fichas (modelos y manuales en la UI)` |
| 1 | C1a | `Modelos y manuales: autor, historial, papelera y códigos de error` |
| 2 | C1 | `Fichas: pestaña Modelos en Documentación` |
| 3 | C2 | `Fichas: pestaña Manuales (subir, estados, descarga, papelera)` |
| 4 | C3 | `Alta de equipo: crear el modelo desde el alta` |
| — | C4 | Spec y commits propios. |

## 13 · Pendientes para otra spec
| # | Pendiente | Evidencia | Estado |
|---|---|---|---|
| P2 | **Alta concurrente de modelos.** El `PUT /equipmentmodels/:modelId` hace upsert; si dos superadmin crean a la vez el mismo fabricante + modelo, el segundo pisa al primero (la UI busca un ID libre antes de guardar, Dc5, pero entre esa búsqueda y el `PUT` no hay bloqueo). **Solución:** que el backend rechace el alta cuando el ID ya existe (crear ≠ editar). | Diseño de C1 (`ModelForm.vue`, `generarId` + `PUT`). | Abierto; va en otra spec. |
| P3 | **El formulario de Controladoras muestra el campo «Identificador»** (`profileId`) **a todos los usuarios**, no solo al superadmin (`app/components/fichas/ControllerProfiles.vue:36-37`), contra la regla de UI de B6. | Revisión visual de C1 en P2 (Franco, 2026-11-26). | Abierto; **no se toca en F2c**. (El título de la ventana de Controladoras, que mostraba el `deviceType`, **se corrige en C2**.) |
| P4 | **Falta un tipo de documento «Manual del motor».** Hoy el «Manual de servicio» exige al menos una controladora (`app/api/routes/equipmentdocs.js:44`). Un manual de servicio del motor, que no es de ninguna controladora, solo entra como «Referencia», que no cuenta para el estado. | Spec C4 (2026-11-27): el 0983-0506 Issue 6 (Engine Service Manual X3.3) del C33D5 se carga como Referencia. | Abierto; se evalúa en otra spec. |
| P5 | **No se le puede quitar el modelo a un equipo de una ficha con modelos** (Q1 + `MODEL_IN_USE`). Detalle en `spec_carga_c33d5_c4.md` §9. | Recon de C4 (2026-11-27). | Abierto; va en otra spec. |
| P7 | **Reemplazo de un manual publicado.** Hoy se hace como **documento nuevo** (mismo tipo y cobertura): se publica el nuevo **antes** de despublicar el viejo, para que el estado del modelo no baje; el viejo va a la papelera o se dejan ambos (se distinguen por idioma). El archivo de un documento **no se reemplaza en el mismo registro** (trazabilidad). **Pendiente para F2d:** campo «Reemplaza a…» que muestre la cadena de versiones y avise que el despiece extraído del manual viejo hay que re-extraerlo; el documento viejo **no se purga** (P1) mientras haya datos que lo citen. | Aprobado por Franco 2026-11-27. | Abierto; va en F2d. |
| P1 | **Purga definitiva de la papelera.** Con el borrado lógico de C1a, un documento borrado y **su archivo en GridFS** (`manuals.files` / `manuals.chunks`) se conservan sin límite: el espacio no se libera y no hay forma de eliminarlos por API. | Prueba de C1a en P2 (2026-11-26): tras borrar, el conteo de GridFS no cambia (B1); la limpieza de los datos de prueba tuvo que borrar documentos y archivos directo en la base de P2. | Abierto; va en otra spec (criterio de purga, quién la hace, si deja rastro). |

**Nota de C1a:** `services/autor.js` es CommonJS puro (`require(...).default` + `module.exports`, patrón `routes/qa.js:31-35`). `services/docStatus.js` mezcla `import` (`:8`) con `module.exports` (`:51`) desde B4; no se tocó en C1a.
