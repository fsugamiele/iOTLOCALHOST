# SPEC — F2b · Modelos de equipo y documentos del fabricante · 2026-11-25 · CERRADA 2026-11-26 (B1–B7)

> **Estado: CERRADA (2026-11-26).** Los 7 bloques están implementados, probados (B1, B2 contra la API de
> producción con datos `zz-prueba`; B3b–B6 en P2; B7 sin red ni base) y activos en producción.
> **Ya se puede cargar el primer modelo real (`cummins-c33d5`) cuando Franco lo decida:** la condición del
> primer modelo (§1) se cumple con B7 commiteado. Al cargarlo, el seed del simulador necesita
> `SIM_MODEL_CUMMINS=cummins-c33d5` (B7) y el alta de equipos `cummins-pcc` pasa a exigir modelo (Q1).
>
> | Bloque | Commit | Mensaje |
> |---|---|---|
> | spec | `9311289` · `8dcf371` | Spec F2b + adenda §12 · bloque B7 y condición del primer modelo |
> | B1 | `f159dfe` | Fichas: indicar si el tipo de equipo tiene controladora |
> | B2 | `4be28aa` | Modelos de equipo: colección y API (ficha → modelo → controladora) |
> | B3a | `e639033` | Dependencia: busboy 1.6.0 para subir manuales por streaming |
> | B3b | `7c784ed` | Documentos del fabricante: colección, GridFS y API de carga |
> | H3 | `697790a` | API: no imprimir la URI de Mongo con credenciales al arrancar |
> | B4 | `8084296` | Documentación del modelo: estado calculado (pendiente / incompleta / completa) |
> | B5 | `b3829d5` | Equipo: modelo y número de serie con unicidad por modelo |
> | B6 | `454c084` | Alta de equipo: elegir ficha y modelo; el template se resuelve solo |
> | B7 | `5ccfcba` | Simulador: el seed manda equipmentModelId cuando la ficha tiene modelos |
> | docs | `cbb30ea` · `9f184ff` · `85a15c6` · `d7406e9` · `155bfc9` | Hallazgo B1 · deuda H1–H3 · H4 · H5–H6 · textos de B6 |

**Decisión que implementa:** DEC-REF-152 (Qa8, Qa9 parcial, Qa11, Qa12) + respuestas P1–P6 de Franco
(`spec_analisis_equipos.md §12`). Rama: `feature/analisis-equipos`.
**Recon que la funda:** F2a (2026-11-25, informe en sesión) — archivo:línea citados en cada bloque.

## 0 · CANDADO
preguntas_abiertas: **0**

> Q1 y Q2 respondidas por Franco el 2026-11-25 (§0.1). Los 7 bloques pueden entrar al firmar esta spec.
> Si durante la implementación aparece una pregunta que esta spec no contesta: SE FRENA EL BLOQUE.

### 0.1 Preguntas cerradas
| # | Pregunta | Respuesta de Franco (2026-11-25) | Afecta |
|---|---|---|---|
| Q1 | ¿El modelo es obligatorio en el alta? | **Obligatorio cuando la ficha tiene al menos un modelo cargado.** Si la ficha no tiene ninguno, se permite «Sin modelo · documentación pendiente» (transitorio). | B5 (guarda en `POST /device`), B6 |
| Q2 | Tamaño máximo de archivo subido | Variable **`DOC_MAX_MB`** en `app/.env`; **100** si no está definida. | B3b |

### 0.2 Pendiente para F2c (anotado, fuera de F2b)
- **Alta sin modelo → «Crear modelo».** Cuando exista la pantalla de Modelos (F2c), el alta de una ficha sin modelos ofrecerá «Crear modelo» en lugar de «Sin modelo · documentación pendiente». La opción transitoria de B6 se retira en F2c.
- **Descarga de archivos desde la UI (hallazgo B3b).** `GET /equipmentdocs/:id/file` exige el header `token` (`checkAuth`): un `<a href>` del navegador no lo manda. La UI de Manuales tiene que bajar el archivo con axios (`responseType: 'blob'`) o se decide otro mecanismo de autorización para descargas.

### 0.3 Decisiones de esta spec (se firman con ella)
| # | Decisión | Fundamento |
|---|---|---|
| D1 | La relación modelo → controladora vive en el **modelo** (`controllerProfiles[]`), no en el perfil. | `PUT /controllerprofiles` hace `findOneAndReplace` (`controllerprofiles.js:84`): un campo nuevo en el perfil lo borrarían los seeds de `tools/seed_perfiles/`. |
| D2 | La cobertura de un documento la declara el **documento** (`coversModels[]`, `coversProfiles[]`); el modelo no guarda referencias a documentos. | Un manual cubre varios modelos (0961-0218: C30D6–C38D5) y el de controladora cubre perfiles, no grupos. Una sola escritura, sin desincronización. |
| D3 | Leer el catálogo (modelos, documentos, archivos) = cualquier usuario autenticado; escribir = solo superadmin. | Espejo de fichas D-1 (`equipmentsheets.js:77-93`) y perfiles (`controllerprofiles.js:16`). |
| D4 | Estados del documento: `borrador → revisado → publicado`; `revisado → borrador` (rechazo); `publicado → revisado` (despublicar). Borrar solo fuera de `publicado`. Editar metadatos de un publicado sube `version` (§8 de la spec madre). | Qa3 + `spec_analisis_equipos.md:150`. |
| D5 | Bucket GridFS `manuals` (colecciones `manuals.files` / `manuals.chunks`), distinto del nombre de la colección de metadatos `equipmentdocs`. | Evita confundir `equipmentdocs` con `equipmentdocs.files`. |
| D6 | `busboy@1.6.0` (fijada, sin `^`). Engines `node >= 10.16`; el contenedor corre Node 14.21.3. | P2. |

## 1 · Presupuesto (partido en bloques por el límite de 6 archivos)
| Bloque | Concern | Tipo | Archivos (LISTA CERRADA) | n |
|---|---|---|---|---|
| **B1** | Ficha: `requiresController` | LIGERO | `app/api/models/equipment_sheet.js` · `app/api/routes/equipmentsheets.js` · `app/pages/fichas.vue` | 3 |
| **B2** | Colección `equipmentmodels` + API | NORMAL | `app/api/models/equipment_model.js` (nuevo) · `app/api/routes/equipmentmodels.js` (nuevo) · `app/api/index.js` · `app/api/routes/controllerprofiles.js` | 4 |
| **B3a** | Dependencia busboy | LIGERO | `app/package.json` · `app/package-lock.json` | 2 |
| **B3b** | Colección `equipmentdocs` + GridFS + API | PESADO | `app/api/models/equipment_doc.js` (nuevo) · `app/api/routes/equipmentdocs.js` (nuevo) · `app/api/index.js` · `app/api/routes/equipmentmodels.js` | 4 |
| **B4** | Servicio `docStatus` | NORMAL | `app/api/services/docStatus.js` (nuevo) · `app/api/routes/equipmentmodels.js` | 2 |
| **B5** | Equipo: modelo + N° de serie (API) | NORMAL | `app/api/models/device.js` · `app/api/routes/devices.js` · `app/api/routes/controllerprofiles.js` | 3 |
| **B6** | Alta ficha → modelo → template + edición en el modal | NORMAL | `app/pages/devices.vue` | 1 |
| **B7** | Simulador: el seed manda `equipmentModelId` cuando la ficha tiene modelos | LIGERO | `tools/device_simulator/seed.js` · `tools/device_simulator/lib/api.js` | 2 |

> **Condición del primer modelo (Franco, 2026-11-25):** no se carga el primer modelo de una ficha que usa
> el simulador (`cummins-pcc`, `ATS`, `ELTEK`, `GEN`, `SEC`) hasta que B7 esté commiteado. Las pruebas de
> B2/B4/B5 que necesiten un modelo cargado se hacen en el entorno P2 o con una **ficha de prueba** que se
> borra al terminar (§9).

**Fuera de F2b (van a F2c):** pestaña «Manuales» y pantalla «Modelos» en `fichas.vue` (carga, listado, revisión); extracción de PDF a borrador; lectura de modelo/serie por Modbus (Qa9 con hierro); kit de visita. Hasta F2c, modelos y documentos se cargan por API (curl / seed HTTP).

## 2 · Consumidores (grep F2a, exhaustivo)
| Consumidor | archivo:línea | Qué le cambia |
|---|---|---|
| Alta de equipo (API) | `app/api/routes/devices.js:92-186` | B5: acepta `equipmentModelId` / `serialNumber` opcionales |
| Alta de equipo (UI) | `app/pages/devices.vue:23-40, 407-416, 703-747` | B6: ficha → modelo → template |
| Modal parámetros/controladora | `app/pages/devices.vue:286-333, 500-562` | B6: modelo + serie; perfiles filtrados por modelo |
| Asignación de perfil | `app/api/routes/controllerprofiles.js:103-138` | B5: valida perfil ∈ `model.controllerProfiles` |
| Borrado de perfil | `app/api/routes/controllerprofiles.js:90-99` | B2: 409 si un modelo lo lista |
| Alta/edición de ficha | `app/api/routes/equipmentsheets.js:89-120, 164-296` · `app/pages/fichas.vue:131-152, 573, 596-606, 740-751` | B1: `requiresController` |
| Alta por script | `tools/device_simulator/lib/api.js:104` (`POST /api/device`) · `tools/device_simulator/seed.js:184-191` | B7: manda `equipmentModelId` si la ficha tiene modelos |
| Lectores de `devices` con proyección | `qa/lib/ruleQuality.js:136` · `qa/checks/reliability.js:79` · `qa/lib/backtest.js:125` · `qa/lib/simulate.js:50` · `qa/diag/parpadeo.js:24` · `tools/clasificar_reglas.js:75` | Ninguno: proyección explícita |
| Lectores de `profileId` | `app/api/services/deviceLimits.js` · `app/api/routes/alarms.js` · `app/api/routes/rulepacks.js` · `qa/checks/reliability.js` | B5: solo cambia si `clearProfile` lo quita (caso 5.9) |
| Fixtures qa | `qa/test/ruleQuality.itest.js:8, 27-37` · `qa/test/reliability.itest.js:11` | Ninguno |
| Seeds por API | `tools/seed_fichas/seed.js` · `tools/seed_perfiles/seed_{pcc1302,energia}.js` | B1: el seed de fichas no manda `requiresController` → default `true` (caso 1.3) |

## 3 · Diff exacto por bloque

### B1 · Ficha: `requiresController`
**`app/api/models/equipment_sheet.js`** — después de `:92` (`primaryVariable`):
```js
  // spec_modelos_documentos_equipo B1 (P6, Franco 2026-11-25) — ¿el equipo tiene controladora?
  // true: obligatorios del modelo = especificaciones + manual de controladora. false (SEC, GEN):
  // solo especificaciones. Ausente en fichas viejas = true (default en lectura, sin migración).
  requiresController: { type: Boolean, default: true },
```
**`app/api/routes/equipmentsheets.js`** — después de `:184` (whitelist del PUT):
```js
    if ('requiresController' in upd) sheet.requiresController = upd.requiresController !== false;   // spec_modelos_documentos_equipo B1 (P6)
```
El POST (`:112`, `EquipmentSheet.create(newSheet)`) ya lo persiste: el schema lo acepta sin cambio de ruta.

**`app/pages/fichas.vue`**
- `:573` (estado inicial del form): agregar `requiresController: true,`.
- `:606` (`openEditModal`): agregar `requiresController: c.requiresController !== false,`.
- `:751` (payload): agregar `requiresController: this.newSheet.requiresController !== false,`.
- Después del bloque de `:143-152` (columna «Medición principal»), nueva fila:
```html
      <div class="row">
        <div class="col-12 form-group">
          <!-- spec_modelos_documentos_equipo B1 (P6): define qué documentación es obligatoria en cada modelo. -->
          <label style="display:flex;align-items:center;gap:8px">
            <input type="checkbox" v-model="newSheet.requiresController">
            Este tipo de equipo tiene controladora
          </label>
          <small class="text-muted">Si está tildado, cada modelo exige hoja de datos + manual de la controladora. Si no (sensores propios, genéricos), solo hoja de datos.</small>
        </div>
      </div>
```
**Operación posterior (dato, no código):** destildar en la UI las fichas `SEC` y `GEN` (P6). Verificar con Mongo (§10).

### B2 · Colección `equipmentmodels`
**`app/api/models/equipment_model.js`** (nuevo):
```js
// spec_modelos_documentos_equipo B2 (DEC-REF-152 · Qa12) — MODELO exacto de un equipo (nivel 2):
// Ficha (deviceType) → Modelo (C33D5) → Controladora (perfil). La documentación NO se guarda acá:
// cada documento declara qué modelos cubre (D2) y el estado se calcula (docStatus, P3).
// module.exports (patrón controller_profile.js:6): lo puede requerir el worker qa sin babel.
const mongoose = require('mongoose');
const { Schema } = mongoose;

const EquipmentModelSchema = new Schema({
  modelId:      { type: String, required: true, unique: true },   // 'cummins-c33d5' (minúsculas, números, guiones)
  deviceType:   { type: String, required: true, index: true },    // ficha (DEC-REF-91)
  manufacturer: { type: String, default: '' },
  model:        { type: String, required: true },                 // como figura en la placa: 'C33D5'
  aliases:      { type: [String], default: [] },                  // lo que devuelve la controladora (Modbus 43033–43048, Qa9)
  controllerProfiles: { type: [String], default: [] },            // profileId admitidos (D1)
  notes:        { type: String, default: '' },
}, { timestamps: true, collection: 'equipmentmodels' });

module.exports = mongoose.models.EquipmentModel || mongoose.model('EquipmentModel', EquipmentModelSchema);
```
**`app/api/routes/equipmentmodels.js`** (nuevo) — rutas:
| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /equipmentmodels[?deviceType=]` | autenticado | Lista ordenada por `deviceType, model`. B4 le suma `docStatus`. |
| `GET /equipmentmodels/:modelId` | autenticado | Modelo + `devices` (conteo de `Device.countDocuments({equipmentModelId})`). |
| `PUT /equipmentmodels/:modelId` | superadmin | Crea o reemplaza. Body `{ model: {...} }`. `findOneAndReplace(..., { upsert: true, new: true, runValidators: true })`, espejo de `controllerprofiles.js:69-88`. |
| `DELETE /equipmentmodels/:modelId` | superadmin | 409 si algún equipo lo usa. B3b agrega: 409 si algún documento lo cubre. |

Validaciones del PUT, en este orden (400 salvo que se indique):
1. `modelId` cumple `/^[a-z0-9][a-z0-9-]*$/` (mismo `ID_RE` que `controllerprofiles.js:11`).
2. `model.deviceType` y `model.model` no vacíos.
3. Existe la ficha `deviceType`.
4. Cada `profileId` de `controllerProfiles` existe y su `deviceType` es el del modelo.
5. Si la ficha tiene `requiresController === false` y `controllerProfiles` no está vacío → 400 «esta ficha no lleva controladora».
6. Si el modelo ya existe, cambia de `deviceType` y hay equipos que lo usan → **409**.

**`app/api/index.js`** — después de `:46`:
```js
app.use("/api", require("./routes/equipmentmodels.js"));  // spec_modelos_documentos_equipo B2 (DEC-REF-152 · Qa12)
```
**`app/api/routes/controllerprofiles.js`** — en el DELETE, después de `:94`:
```js
    const EquipmentModel = require("../models/equipment_model.js");
    const m = await EquipmentModel.countDocuments({ controllerProfiles: req.params.profileId });
    if (m) return res.status(409).json({ status: "error", error: `el perfil está listado en ${m} modelo(s) de equipo: quitalo de esos modelos primero` });
```
(el `require` sube al encabezado, junto a `:7`).

### B3a · Dependencia busboy
`docker exec node npm install --save-exact busboy@1.6.0` → cambia `app/package.json` y `app/package-lock.json`.
**Corrección al supuesto de P2:** no hay imagen propia que reconstruir. El servicio `node` usa la imagen estándar `node:14` con `./app/` montado (`docker_compose_production.yml:16-21`) y arranca con `npm run start` (`:35`). Las dependencias van a `app/node_modules` del host: basta `npm install` dentro del contenedor + `docker restart node`.

### B3b · Colección `equipmentdocs` + GridFS
**`app/api/models/equipment_doc.js`** (nuevo):
```js
// spec_modelos_documentos_equipo B3b (DEC-REF-152 · Qa3/Qa4/Qa11 · P2/P4) — documento del fabricante.
// Metadatos acá; el archivo vive en GridFS, bucket 'manuals' (D5). La cobertura la declara el
// documento (D2). module.exports: lo puede requerir el worker qa sin babel.
const mongoose = require('mongoose');
const { Schema } = mongoose;

const TYPES = ['especificaciones', 'controladora', 'servicio', 'partes', 'modelo3d', 'referencia'];
const STATUS = ['borrador', 'revisado', 'publicado'];

const EquipmentDocSchema = new Schema({
  type:           { type: String, enum: TYPES, required: true },
  deviceType:     { type: String, required: true },        // ficha
  coversModels:   { type: [String], default: [] },         // modelId[]
  coversProfiles: { type: [String], default: [] },         // profileId[] (controladora / servicio, P4)
  title:          { type: String, required: true },
  docCode:        { type: String, default: '' },           // '0961-0218', 'A040D969'
  edition:        { type: String, default: '' },           // 'Issue 6', 'Ed. 1'
  language:       { type: String, default: '' },           // 'es' | 'en' (texto libre corto)
  pages:          { type: Number },                        // PDF: contado en el servidor; 3D: ausente
  format:         { type: String, enum: ['pdf', 'glb', 'ifc'], required: true },  // Qa11
  file: {
    gridId:   { type: Schema.Types.ObjectId, required: true },  // _id en manuals.files
    filename: { type: String, required: true },
    bytes:    { type: Number, required: true },
    sha256:   { type: String, required: true },
  },
  origin:      { type: String, default: '' },              // de dónde salió (© del fabricante, spec madre §3 Área 4)
  status:      { type: String, enum: STATUS, default: 'borrador' },  // Qa3
  uploadedBy:  { type: String },
  reviewedBy:  { type: String }, reviewedAt:  { type: Number },
  publishedBy: { type: String }, publishedAt: { type: Number },
  version:     { type: Number, default: 1 },
}, { timestamps: true, collection: 'equipmentdocs' });

EquipmentDocSchema.index({ 'file.sha256': 1 }, { unique: true, name: 'uniq_sha256' });
EquipmentDocSchema.index({ deviceType: 1, type: 1 });
EquipmentDocSchema.index({ coversModels: 1 });
EquipmentDocSchema.index({ coversProfiles: 1 });

module.exports = mongoose.models.EquipmentDoc || mongoose.model('EquipmentDoc', EquipmentDocSchema);
module.exports.TYPES = TYPES;
module.exports.STATUS = STATUS;
```
**`app/api/routes/equipmentdocs.js`** (nuevo) — rutas:
| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /equipmentdocs[?deviceType=&modelId=&profileId=&status=]` | autenticado | Lista de metadatos (sin archivo). |
| `GET /equipmentdocs/:id/file` | autenticado | `bucket.openDownloadStream(gridId).pipe(res)` con `Content-Type` (`application/pdf`, `model/gltf-binary`, `application/x-step` para `.ifc`) y `Content-Disposition: inline; filename="…"`. |
| `POST /equipmentdocs` | superadmin | Multipart: campo `meta` (JSON) **antes** del campo `file`. Streaming a GridFS (ver abajo). |
| `PUT /equipmentdocs/:id` | superadmin | Edita `title, docCode, edition, language, origin, coversModels, coversProfiles`. Inmutables: `type, format, deviceType, file`. Si está `publicado` → `version += 1` (D4). `.save()`. |
| `PUT /equipmentdocs/:id/status` | superadmin | Body `{ status }`. Transiciones de D4; cualquier otra → 409. Marca `reviewedBy/At` o `publishedBy/At` con `req.userData._id` y `Date.now()`. |
| `DELETE /equipmentdocs/:id` | superadmin | 409 si está `publicado`. Borra metadatos y después `bucket.delete(gridId)`; si falla el segundo paso queda un archivo huérfano en GridFS → se loguea con el `gridId`. |

Flujo del `POST` (busboy):
1. `busboy({ headers: req.headers, limits: { files: 1, fields: 1, fileSize: MAX_DOC_BYTES } })`, con (Q2):
   ```js
   // Q2 (Franco 2026-11-25): tope configurable en app/.env; 100 MB si no está definida o no es un número > 0.
   const DOC_MAX_MB = Number(process.env.DOC_MAX_MB) > 0 ? Number(process.env.DOC_MAX_MB) : 100;
   const MAX_DOC_BYTES = DOC_MAX_MB * 1024 * 1024;
   ```
   El default 100 es hardcodeado a propósito (DEC-PROC-3, declarado). Agregar `DOC_MAX_MB` a `app/.env` es opcional y requiere `docker restart node`. `installer.txt` no se toca: su sincronía con `app/.env` sigue sin decisión (CLAUDE.md §4).
2. Campo `meta` → `JSON.parse`; validación de cobertura (tabla abajo). Si falla → 400 y se descarta el archivo sin escribir.
3. Campo `file` sin `meta` previo → 400 «mandá meta antes que file».
4. Primer chunk: verificación de formato por contenido — `pdf` empieza con `%PDF-`; `glb` con `glTF`; `ifc` con `ISO-10303-21`. Si no coincide con `meta.format` → se aborta la subida y se borra lo escrito.
5. Stream → `bucket.openUploadStream(filename, { contentType, metadata: { deviceType, type } })`, calculando `sha256` y `bytes` en el `data`.
6. Si el stream emite `limit` → se aborta, se borra lo escrito en GridFS, **413**.
7. Al cerrar: `EquipmentDoc.create({...meta, file, uploadedBy, status: 'borrador'})`. Si da `E11000` en `uniq_sha256` → se borra el archivo recién subido y **409** con el `_id` del documento existente.
8. Si `format === 'pdf'`: contar páginas con `pdfjs-dist/legacy/build/pdf.js` (mismo import que `services/sheetExtractor.js:15`) leyendo el archivo desde GridFS; si falla, `pages` queda ausente y **no** se aborta. `updateOne` del campo `pages`.

Validación de cobertura por tipo (pasos 2 y PUT):
| Tipo | `coversModels` | `coversProfiles` | `format` |
|---|---|---|---|
| especificaciones, partes | ≥ 1 | — | pdf |
| modelo3d | ≥ 1 | — | glb o ifc |
| controladora, servicio | opcional | ≥ 1 | pdf |
| referencia | al menos uno de los dos | | pdf |
Además: cada `modelId` existe y su `deviceType` es el del documento; cada `profileId` existe y su `deviceType` es el del documento.

**`app/api/index.js`** — después de la línea de B2:
```js
app.use("/api", require("./routes/equipmentdocs.js"));  // spec_modelos_documentos_equipo B3b (GridFS + busboy, P2)
```
No hace falta tocar `:20-21`: `express.json()` solo parsea `application/json`; el multipart pasa intacto a busboy.

**`app/api/routes/equipmentmodels.js`** — en el DELETE, además del chequeo de equipos:
```js
    const d = await EquipmentDoc.countDocuments({ coversModels: req.params.modelId });
    if (d) return res.status(409).json({ status: "error", error: `${d} documento(s) cubren este modelo: quitalo de su cobertura primero` });
```

### B4 · Servicio `docStatus`
**`app/api/services/docStatus.js`** (nuevo):
```js
// spec_modelos_documentos_equipo B4 (P3, Franco 2026-11-25) — estado de documentación CALCULADO,
// no guardado. Solo cuentan los documentos 'publicado' (Qa3).
//   pendiente  = falta un obligatorio · incompleta = obligatorios OK, falta un optativo · completa
// Obligatorios (P6): especificaciones (+ manual de controladora si la ficha requiresController).
// Manual de controladora (P4): tipo controladora o servicio con coversProfiles ∩ model.controllerProfiles.
// Optativos: partes, modelo3d. 'referencia' no cuenta.
import EquipmentSheet from "../models/equipment_sheet.js";
const EquipmentModel = require("../models/equipment_model.js");
const EquipmentDoc = require("../models/equipment_doc.js");

const CONTROLLER_TYPES = ['controladora', 'servicio'];
const RANK = { pendiente: 0, incompleta: 1, completa: 2 };

function statusOfModel(m, sheet, docs) {
  const covers = (t) => docs.some(d => d.type === t && d.coversModels.includes(m.modelId));
  const needsCtrl = !sheet || sheet.requiresController !== false;
  const missing = [];
  if (!covers('especificaciones')) missing.push('especificaciones');
  if (needsCtrl) {
    const ok = docs.some(d => CONTROLLER_TYPES.includes(d.type) && d.coversProfiles.some(p => m.controllerProfiles.includes(p)));
    if (!ok) missing.push(m.controllerProfiles.length ? 'manual de controladora' : 'controladora del modelo');
  }
  const optionalMissing = ['partes', 'modelo3d'].filter(t => !covers(t));
  const status = missing.length ? 'pendiente' : (optionalMissing.length ? 'incompleta' : 'completa');
  return { status, missing, optionalMissing };
}

// → { models: { modelId: {status, missing, optionalMissing} }, sheets: { deviceType: {status, models} } }
async function docStatus({ deviceType } = {}) {
  const q = deviceType ? { deviceType } : {};
  const [sheets, models, docs] = await Promise.all([
    EquipmentSheet.find(q).lean(),
    EquipmentModel.find(q).lean(),
    EquipmentDoc.find({ ...q, status: 'publicado' }).select('type coversModels coversProfiles').lean(),
  ]);
  const sheetBy = new Map(sheets.map(s => [s.deviceType, s]));
  const out = { models: {}, sheets: {} };
  for (const m of models) out.models[m.modelId] = statusOfModel(m, sheetBy.get(m.deviceType), docs);
  for (const s of sheets) {
    const mine = models.filter(m => m.deviceType === s.deviceType).map(m => out.models[m.modelId].status);
    const worst = mine.length ? mine.reduce((a, b) => (RANK[a] <= RANK[b] ? a : b)) : 'pendiente';
    out.sheets[s.deviceType] = { status: worst, models: mine.length };
  }
  return out;
}

module.exports = { docStatus, statusOfModel };
```
**Hallazgo de B1 (prueba 2026-11-25): `requiresController` ausente = `true` (comparar `!== false`).** Los GET de fichas usan `.lean()` (`equipmentsheets.js:80`, `:300`), que **no aplica defaults**: las fichas viejas que nunca pasaron por `.save()` después de B1 (`cummins-pcc`, `ATS`, `ELTEK`) devuelven el campo **ausente**, no `true`. Todo consumidor de `requiresController` (este servicio, la regla 5 del PUT de B2, `fichas.vue`, B6) compara `!== false`; nunca `=== true` ni truthiness. No se migra ni se corrige en B1.
Efecto colateral observado: el `.save()` del PUT escribe además los defaults que faltaban en fichas viejas (SEC v2 → v3 quedó con `primaryVariable: ""`); mismo significado que ausente, no se investiga (decisión Franco 2026-11-25).

**`app/api/routes/equipmentmodels.js`**:
- `GET /equipmentmodels` suma `docStatus` a cada modelo (`docStatus({ deviceType })`, una sola llamada por request).
- Ruta nueva `GET /docstatus[?deviceType=]` → devuelve el objeto completo (para la lista de fichas en F2c y el alta en B6).

### B5 · Equipo: modelo + N° de serie
**`app/api/models/device.js`** — después de `:45` (`limitOverrides`):
```js
    // spec_modelos_documentos_equipo B5 (DEC-REF-152 · Qa8/Qa9/Qa12 · P5) — modelo exacto y serie del
    // equipo instalado. Optativos: un equipo sin modelo queda «documentación pendiente» (Qa12).
    // serialNumber exige equipmentModelId (la unicidad es por modelo).
    equipmentModelId: { type: String, default: undefined },
    serialNumber:     { type: String, default: undefined },
    identitySource:   { type: String, enum: ['instalador', 'controladora'], default: undefined },  // Qa9
```
Después de `:49` (plugin):
```js
// P5 — un N° de serie no se repite dentro del mismo modelo. Parcial: equipos sin serie no participan.
deviceSchema.index({ equipmentModelId: 1, serialNumber: 1 },
  { unique: true, name: 'uniq_model_serial', partialFilterExpression: { serialNumber: { $exists: true } } });
```
El índice lo crea Mongoose al arrancar (`autoIndex` por defecto, `useCreateIndex: true` en `index.js:98`).

**`app/api/routes/devices.js`**
- Helper nuevo arriba de `:31`:
```js
// spec_modelos_documentos_equipo B5 — valida modelo/serie contra el deviceType que vino del TEMPLATE
// (DEC-REF-91/92: el modelo nunca es autor del deviceType). Devuelve { err, code, set, unset }.
async function resolveIdentity(equipmentModelId, serialNumber, deviceType, selfDId) { … }
```
  Reglas: `serialNumber` se recorta; vacío = ausente. Serie sin modelo → 400. Modelo inexistente → 400. `model.deviceType !== deviceType` → 400. Serie repetida en el mismo modelo (`Device.findOne({ equipmentModelId, serialNumber, dId: { $ne: selfDId } })`) → **409**.
- `POST /device`: después de `:124`, llamar `resolveIdentity(...)` y responder el error **antes** de `createSaverRule` (`:144`), para no dejar una regla de guardado huérfana. Si todo está bien: `identitySource = 'instalador'`. Además capturar `E11000` de `Device.create` (`:145`) → 409.
- **Guarda Q1 en `POST /device`** (también antes de `:144`): si `EquipmentModel.countDocuments({ deviceType: newDevice.deviceType }) > 0` y no vino `equipmentModelId` → **400** «esta ficha tiene modelos cargados: elegí el modelo del equipo». Con 0 modelos se acepta sin modelo (transitorio hasta F2c, §0.2). La guarda aplica solo al alta: los equipos ya creados sin modelo no se invalidan cuando su ficha gana un modelo.
- **`PUT /device/identity` con `equipmentModelId: null`** en un equipo cuya ficha tiene modelos → **400**, misma regla que el alta (inferida de Q1 para que la guarda no se esquive por edición).
- Ruta nueva después de `:333`, `PUT /device/identity`. Body `{ dId, equipmentModelId: string|null, serialNumber: string|null, clearProfile?: true }`. Write-gate `buildWriteFilter(req, 'Device')` igual que `:304-306`. `equipmentModelId: null` borra modelo y serie. Si el equipo tiene `profileId` que no está en `model.controllerProfiles` (y la lista no está vacía) → **409 `code: 'PROFILE_MISMATCH'`** salvo `clearProfile: true`, que además hace `$unset: { profileId: 1, limitOverrides: 1 }` y publica reload al edge (mismo bloque que `:323-327`). Sin cambio de perfil no hay reload.

**`app/api/routes/controllerprofiles.js`** — en `PUT /device/profile`, después de `:117`:
```js
        if (dev.equipmentModelId) {   // spec_modelos_documentos_equipo B5 — perfil coherente con el modelo
          const m = await EquipmentModel.findOne({ modelId: dev.equipmentModelId }).lean();
          if (m && m.controllerProfiles.length && !m.controllerProfiles.includes(pid))
            return res.status(400).json({ status: "error", error: `el modelo ${m.model} admite ${m.controllerProfiles.join(', ')}, no ${pid}` });
        }
```

### B6 · Alta ficha → modelo → template (UI)
**`app/pages/devices.vue`**
- `:23-40` (columna «Template»): se reemplaza por tres controles en fila:
  1. **Ficha** — `el-select` sobre `sheets` (de `GET /equipmentsheet`), etiqueta `manufacturer model (deviceType)`.
  2. **Modelo** — `el-select` sobre `models` (de `GET /equipmentmodels?deviceType=`), con el estado `docStatus` al lado de cada modelo. Q1: si la ficha tiene modelos, el modelo es **obligatorio** y no hay opción vacía; si no tiene ninguno, el desplegable muestra solo «Sin modelo · documentación pendiente» (transitorio, §0.2).
  3. **Template** — visible solo si `templatesDeFicha.length > 1`; con 1 se elige solo.
  Más un `base-input` **N° de serie (opcional)**, habilitado solo con modelo elegido.
- `data()` `:407-416`: `sheets: []`, `models: []`, `newDevice` suma `deviceType: ""`, `equipmentModelId: ""`, `serialNumber: ""`.
- `computed`: `templatesDeFicha() { return this.templates.filter(t => t.deviceType === this.newDevice.deviceType); }`.
- `watch: 'newDevice.deviceType'` → recarga `models`, limpia modelo y serie, auto-elige template si hay 1.
- `createNewDevice` `:703-747`: valida ficha elegida; si `models.length > 0` y no hay modelo elegido → aviso «Elegí el modelo del equipo» y no envía (Q1); si `templatesDeFicha.length === 0` → aviso «La ficha X no tiene un template visible para tu usuario: creá uno en Templates» y no envía; manda `equipmentModelId` / `serialNumber` solo si tienen valor; `409` → muestra el mensaje del backend.
- Modal de parámetros (`:286-333`, `:500-562`): suma Modelo + N° de serie arriba; el desplegable de controladora (`:310-312`) se filtra por `model.controllerProfiles` cuando la lista no está vacía. `saveRefParams` llama `PUT /device/identity` **antes** de `PUT /device/profile`; ante `PROFILE_MISMATCH` pide confirmación y reintenta con `clearProfile: true`.

**Textos de la UI (revisión visual de Franco en P2, 2026-11-26).** Regla: **nada de términos de backend ni IDs internos en la UI** (ni `profileId`, ni `dId`, ni claves como `clearProfile` o `battery_nominal_v`).
- **Cartel de `PROFILE_MISMATCH`:** no muestra el `error` del servidor; se arma en la UI con nombres visibles: «La controladora asignada (‹fabricante modelo›) no corresponde al modelo ‹model›, que admite ‹nombres›. Si seguís, se quita la controladora del equipo junto con sus umbrales propios.» `profileId` → nombre con la lista de perfiles ya cargada; si no está, «otra controladora».
- **Aviso bajo «Modelo» en el modal:** si el modelo elegido no admite la controladora actual: «La controladora actual (‹nombre›) no corresponde a este modelo: al guardar se te va a pedir quitarla.»
- **Aviso de guardado del modal:** nombre del equipo (no el `dId`); si cambió modelo o serie, resumen «GE: parámetros de instalación guardados — modelo C38D5 · serie 345 · sin controladora»; si solo cambió la controladora, «— controladora ‹nombre›» o «— sin controladora». **Se quitó** el detalle `clave=valor` de los parámetros de instalación que mostraba el aviso anterior.
- **Controladora elegida en el mismo guardado:** si en el modal ya se eligió una controladora que el modelo nuevo admite, al aceptar el cartel se conserva y se asigna; solo se quita la que no corresponde.

### B7 · Simulador: el seed manda `equipmentModelId` cuando la ficha tiene modelos
Requiere B2 (lee `GET /equipmentmodels`). Debe estar commiteado **antes** de cargar el primer modelo de `cummins-pcc`, `ATS`, `ELTEK`, `GEN` o `SEC`.

**`tools/device_simulator/lib/api.js`** — después de `createDevice` (`:103-107`):
```js
// spec_modelos_documentos_equipo B7 — modelos cargados para una ficha (Q1: si hay, el alta exige uno).
async function getEquipmentModels(token, deviceType) {
  const r = await request('GET', `/api/equipmentmodels?deviceType=${encodeURIComponent(deviceType)}`, null, token);
  if (r.body?.status !== 'success') throw new Error(`getEquipmentModels(${deviceType}) failed: ${r.body?.error ?? `HTTP ${r.status}`}`);
  return r.body.data;
}
```
(y sumarla al `module.exports` del archivo).

**`tools/device_simulator/seed.js`**
- Las definiciones de template por rol (`:40`, `:59`, `:82`, `:111`) aceptan un campo opcional `equipmentModelId` (ausente hoy).
- `ensureDevice` (`:166-195`), antes de `api.createDevice` (`:184`):
  - `const models = await api.getEquipmentModels(token, role);`
  - Si `models.length === 0` → alta igual que hoy (sin modelo).
  - Si `models.length > 0` y la definición del rol trae `equipmentModelId` que está en `models` → se manda en el body de `:184-191`.
  - Si `models.length > 0` y la definición no lo trae o no está en la lista → **el seed se detiene** con «La ficha <role> tiene modelos (<lista>): poné equipmentModelId en la definición del rol». No elige un modelo por su cuenta.
- La firma de `ensureDevice` recibe la definición del rol (o su `equipmentModelId`) desde el bucle de `:272-277`.

**ELTEK:** `seed.js` no crea equipos `ELTEK` (solo los cuatro roles de arriba); los equipos simulados ELTEK nacen por el alta de la UI con el interruptor «simulado» (`devices.vue:44-49`), que en B6 ya exige modelo. La condición del primer modelo igual lo incluye.

**Prueba:** con 0 modelos en las fichas del simulador, `seed.js` contra una base limpia crea lo mismo que hoy (mismos nombres, `deviceType` y bindeo). Con la ficha de prueba de §9 y un rol de prueba: sin `equipmentModelId` → se detiene con el mensaje; con él → el equipo nace con `equipmentModelId`.

## 4 · Campos que entran / salen / mutan
| Campo | Entra | Sale | Muta | Dónde |
|---|---|---|---|---|
| `equipmentsheets.requiresController` | B1 | — | PUT ficha | `equipment_sheet.js` |
| `equipmentsheets.manual` | — | — | — (queda `null`, reemplazado por `equipmentdocs`; no se borra) | `equipment_sheet.js:89` |
| colección `equipmentmodels` | B2 | — | PUT/DELETE | nuevo |
| colección `equipmentdocs` + bucket `manuals.files` / `manuals.chunks` | B3b | — | PUT, status, DELETE | nuevo |
| `devices.equipmentModelId`, `serialNumber`, `identitySource` | B5 | — | alta, `PUT /device/identity` | `device.js` |
| índice `devices.uniq_model_serial` | B5 | — | — | `device.js` |

## 5 · Casos raros — ENUMERADOS
| # | Caso | Comportamiento |
|---|---|---|
| 1.1 | Ficha vieja sin `requiresController` | Se lee como `true` (default de Mongoose y `!== false` en el servicio). |
| 1.2 | Se destilda `requiresController` en una ficha cuyos modelos tienen `controllerProfiles` | Se permite; los modelos dejan de exigir el manual. El PUT de modelo empieza a rechazar perfiles nuevos (B2 regla 5); los existentes no se tocan. |
| 1.3 | `tools/seed_fichas/seed.js` recrea SEC/GEN | Vuelven con `true`: hay que destildar de nuevo. Se declara; el seed no se toca en F2b. |
| 2.1 | Modelo con `controllerProfiles` vacío en ficha que requiere controladora | `docStatus` = pendiente, falta «controladora del modelo». |
| 2.2 | Borrar un perfil listado en un modelo | 409 (B2). |
| 2.3 | Cambiar el `deviceType` de un modelo con equipos | 409 (B2 regla 6). |
| 3.1 | El mismo PDF dos veces (p. ej. «manual.pdf» y «manual (1).pdf») | 409 por `uniq_sha256`; se borra el archivo recién subido. |
| 3.2 | Archivo > `MAX_DOC_BYTES` | 413; se borra lo escrito en GridFS. |
| 3.2b | `DOC_MAX_MB` ausente, vacía, no numérica o ≤ 0 | Se usa 100 MB. |
| 3.3 | El contenido no coincide con `format` (un .docx renombrado a .pdf) | 400; se borra lo escrito. |
| 3.4 | `file` llega antes que `meta` | 400. |
| 3.5 | El PDF no se puede abrir para contar páginas | Se guarda igual, sin `pages`. |
| 3.6 | Borrar un documento publicado | 409: hay que despublicarlo primero (D4). |
| 3.7 | Falla el borrado en GridFS después de borrar los metadatos | Archivo huérfano; queda en el log con su `gridId`. |
| 3.8 | Un documento cubre un modelo que después se borra | No pasa: el DELETE del modelo da 409 si hay documentos que lo cubren. |
| 4.1 | Ficha sin modelos | `docStatus` de la ficha = pendiente (Qa12). |
| 4.2 | Documento en borrador o revisado | No cuenta para el estado. |
| 5.1 | Serie sin modelo | 400. |
| 5.2 | Serie repetida en el mismo modelo | 409 (chequeo previo + `E11000` de respaldo). |
| 5.3 | Misma serie en modelos distintos | Permitido. |
| 5.4 | Serie con espacios o vacía | Se recorta; vacía = ausente (no entra al índice parcial). |
| 5.5 | Modelo de otra ficha | 400. |
| 5.6 | Alta por script sin los campos nuevos (`tools/device_simulator`) | Igual que hoy mientras la ficha no tenga modelos. Cuando la tenga → 400 (Q1). Lo resuelve **B7**; hasta entonces rige la condición del primer modelo (§1). |
| 5.6b | Ficha con modelos, alta sin modelo (API o UI) | 400 (Q1). |
| 5.6c | La ficha gana su primer modelo y ya tiene equipos sin modelo | Siguen válidos; quedan «pendiente» hasta que se les asigne modelo. |
| 5.6d | Quitar el modelo a un equipo cuya ficha tiene modelos | 400 (misma regla que el alta). |
| 5.7 | Los 16 equipos existentes | Sin cambios; estado «pendiente» porque no tienen modelo. |
| 5.8 | Perfil fuera del modelo en `PUT /device/profile` | 400. |
| 5.9 | Cambiar el modelo a uno que no admite el perfil asignado | 409 `PROFILE_MISMATCH`; con `clearProfile` se quitan perfil y umbrales propios y se recarga el edge. |
| 6.1 | La ficha no tiene template visible para el usuario | El alta avisa y no envía. (Hoy hay 1 template por ficha y ninguno sin `deviceType`.) |
| 6.2 | La ficha tiene más de un template | Aparece el desplegable de template. |

## 6 · Path real del consumidor (DEC-PROC-5)
- Fichas: `equipmentsheets.js:112` `.create()` y `:257` `.save()` — B1 se verifica por la API, no escribiendo en Mongo.
- Modelos: `findOneAndReplace(..., { runValidators: true })`, espejo de `controllerprofiles.js:84`.
- Documentos: `EquipmentDoc.create()` + `.save()`; archivo por `GridFSBucket.openUploadStream`.
- Equipo: alta por `Device.create` (`devices.js:145`); identidad por `Device.updateOne` con write-gate, igual que `:316-320`.
- Índices: los crea Mongoose al reiniciar `node`; se verifican con `getIndexes()`, no se crean a mano.

## 7 · Disenso registrado
| Posición A | Posición B | Evidencia que las distinguiría | Estado |
|---|---|---|---|
| Estado calculado en cada request (P3) | Guardarlo en caché | Tiempo de `GET /docstatus` con el parque real (hoy: 5 fichas, 0 modelos) | Abierto; sin impacto en F2b |
| Archivos en GridFS (P2) | Volumen en disco | Crecimiento del backup `.archive` con los manuales cargados (hoy `MANUALES/` = 48 archivos, 78 MB) | Firmado GridFS; se mide en F2c |

## 8 · IDs reservados
Ninguno. Esta spec no reserva números DEC-REF (deuda de corpus abierta: 120–151 sin fila en §5, 120 reservado en dos specs). Si la firma necesita fila propia, el número lo asigna `tools/corpus/registrar_dec_analisis.py` o su sucesor al registrarla.

## 9 · Cómo se prueba (por la API real, con `token` en el header)
- **B1:** `PUT /api/equipmentsheet/SEC` con `{newEquipmentSheet:{requiresController:false}}` → Mongo `equipmentsheets.findOne({deviceType:'SEC'}).requiresController === false`; `GET` de una ficha sin tocar → `true`. `version` subió en 1.
- **Ficha de prueba (condición del primer modelo, §1):** las pruebas que necesitan un modelo cargado usan la ficha `zz-prueba-f2b` (1 variable `rpm`), el perfil `zz-prueba-pcc` y, para B5, el template `zz-prueba-f2b-tpl`, o se corren en P2. Al terminar se borran en este orden: equipos de prueba → documentos → modelos → perfil → template → ficha, y se verifica con Mongo que no quedó nada con prefijo `zz-prueba`. **Nunca** se carga un modelo en `cummins-pcc`, `ATS`, `ELTEK`, `GEN` o `SEC` antes de B7.
- **B2:** crear `zz-prueba-c33d5` en la ficha `zz-prueba-f2b` con `controllerProfiles:['zz-prueba-pcc']` → 200; repetir con un perfil inexistente → 400; con `deviceType:'SEC'` y un perfil → 400 (por B1, una vez destildada SEC; no crea nada); `DELETE /controllerprofiles/zz-prueba-pcc` → 409.
- **B3a:** `docker exec node node -e "require('busboy')"` sin error; `git diff --stat` = solo `package.json` y `package-lock.json`.
- **B3b:** `curl -F meta=@meta.json -F file=@0961-0218.pdf` (19,3 MB) → 200, `pages` = 81 (spec madre §1); repetir → 409; Mongo: `manuals.files` tiene 1 documento con `length` = bytes del archivo; `GET /equipmentdocs/:id/file` → `sha256sum` igual al original.
- **B4:** con el modelo de prueba de B2 y sin documentos → pendiente (faltan especificaciones y manual); publicar un doc `servicio` que cubra `zz-prueba-pcc` → sigue pendiente (faltan especificaciones); publicar `especificaciones` → incompleta; `partes` + `modelo3d` → completa. Ficha `SEC` sin modelos → pendiente.
- **B3b (Q2):** sin `DOC_MAX_MB` un archivo de 101 MB → 413; con `DOC_MAX_MB=20` y `docker restart node`, el manual de 19,3 MB pasa y uno de 21 MB → 413 (después se saca la variable).
- **B5:** `getIndexes()` en `devices` muestra `uniq_model_serial` con `partialFilterExpression`; casos 5.1, 5.2, 5.3, 5.5, 5.6b, 5.6d, 5.9 por curl; el alta sin campos nuevos sigue devolviendo `dId` + `password`; no quedan `saverrules` huérfanas tras un 409 (contar antes y después).
- **Regresión:** `docker exec wanomi-qa node /home/qa/qa/test/reliability.itest.js` y `ruleQuality.itest.js` pasan sin cambios; `tools/apertura.sh` verde.

## 10 · Costuras que este bloque cambia
| Costura | Antes | Después | Verificación |
|---|---|---|---|
| Alta de equipo | template → `deviceType` | ficha → modelo → template → `deviceType` (backend igual) | §9 B5/B6 |
| Ficha ↔ documentación | `manual: ObjectId` reservado y siempre null | `equipmentdocs` con cobertura por modelo/perfil | §9 B3b/B4 |
| Perfil ↔ equipo | solo `deviceType` coincide | además ∈ `model.controllerProfiles` si el equipo tiene modelo | §9 B5 |

## 11 · Reversión
- Cada bloque es un commit; se revierte con `git revert <hash>` en orden inverso.
- Datos: las colecciones nuevas (`equipmentmodels`, `equipmentdocs`, `manuals.files`, `manuals.chunks`) se pueden borrar sin afectar lo existente. Los campos nuevos de `devices` y `equipmentsheets` son opcionales: el código revertido los ignora. El índice `uniq_model_serial` se borra con `dropIndex` si hace falta.
- Backup previo obligatorio antes de B5 (primer cambio sobre `devices`): `mongodump --archive` (ya ignorado por `.gitignore`).

## 12 · Orden de commits (un tema por commit)
| # | Bloque | Mensaje propuesto |
|---|---|---|
| 0 | spec | `Spec: modelos de equipo y documentos del fabricante (F2b) + adenda §12` |
| 1 | B1 | `Fichas: indicar si el tipo de equipo tiene controladora` |
| 2 | B2 | `Modelos de equipo: colección y API (ficha → modelo → controladora)` |
| 3 | B3a | `Dependencia: busboy 1.6.0 para subir manuales por streaming` |
| 4 | B3b | `Documentos del fabricante: colección, GridFS y API de carga` |
| 5 | B4 | `Documentación del modelo: estado calculado (pendiente / incompleta / completa)` |
| 6 | B5 | `Equipo: modelo y número de serie con unicidad por modelo` |
| 7 | B6 | `Alta de equipo: elegir ficha y modelo; el template se resuelve solo` |
| 8 | B7 | `Simulador: el seed manda equipmentModelId cuando la ficha tiene modelos` |

Condición: el primer modelo de `cummins-pcc`, `ATS`, `ELTEK`, `GEN` o `SEC` se carga recién después del commit 8.

B3a: busboy se instala con `npm install` dentro del contenedor `node`; el commit incluye **`app/package.json` y `app/package-lock.json`**, y nada más.

## 13 · Deuda registrada (hallazgos de la verificación de P2, 2026-11-25)
| # | Hallazgo | Evidencia | Estado |
|---|---|---|---|
| H1 | **Producción y P2 comparten `./app/`.** `node` y `node-p2` montan el mismo directorio (`docker_compose_production.yml:20`, `docker_compose_p2.yml:34`); P2 solo superpone su `.env` (`p2/app.env`, `:ro`, `docker_compose_p2.yml:35`). Todo código escrito para probar en P2 queda en disco para producción y entra en su próximo reinicio de `node` (incluido uno no planificado, p. ej. corte de luz). | Verificado con `docker inspect` y el compose. | Abierto. Mitigación vigente: probar en P2 sin reiniciar `node`; commitear solo lo probado. |
| H2 | **`JWT_SECRET` igual en P2 y producción.** Un token firmado para P2 tiene firma válida en producción. Hoy lo mitiga que los usuarios difieren (el superadmin de prod no existe en P2 y viceversa → `checkAuth` no encuentra grants). | Comparación de la línea en `p2/app.env` vs `app/.env` sin imprimir valores. | Abierto. Rotar el de P2 no afecta a producción (CLAUDE.md §4: alcance de rotación). |
| H3 | **`app/api/index.js:95` imprime la URI de Mongo con usuario y contraseña** (`console.log(uri)`) en el log de `node` y `node-p2`. | Lectura de `index.js:85-95`. | Se corrige en un commit aparte después de B3b. La contraseña ya quedó en los logs anteriores de ambos contenedores. |

| H4 | **El log de `node` en producción no tiene rotación y escribe una línea por dato guardado.** Cada `POST /api/saver-webhook` deja el bloque `Data created successfully: {…}` (7 líneas) + la línea de morgan. Medido 2026-11-25 23:29–23:38 UTC: **20 000 líneas en 8 min 20 s ≈ 40 líneas/s, ≈ 1,2 KB/s de texto ≈ 100 MB/día de texto** (en disco más, por el envoltorio JSON de cada línea). Volumen total acumulado (medido 2026-11-25 con `docker logs node | wc -c`, 174 s): **≈ 381 MB de texto** desde que se creó el contenedor `node` (2026-10-16); en disco es más, por el envoltorio JSON de cada línea (no medido: el archivo está dentro de la VM de Docker Desktop). El total es menor que ritmo actual × días: el ritmo de hoy no es el promedio del período. `docker_compose_production.yml` **no** define `logging` para `node` (solo `mongo`: `driver: "none"`, `:41-42`), ni `wanomi-edge`, `emqx`, `wanomi-qa`, `wanomi-sim`: usan `json-file` **sin `max-size` ni `max-file`** (`docker inspect`: `LogConfig.Config = {}`). P2 sí lo tiene (`node-p2`: `max-size: 10m`, `max-file: 3`). No hay `/etc/docker/daemon.json`. | `docker inspect` de cada contenedor; ritmo con `docker logs -t --tail 20000 node`. El archivo vive dentro de la VM de Docker Desktop: no se pudo leer su tamaño en disco desde WSL. | Abierto. **Riesgo para la microSD del Hub** (llenado y desgaste). Va con la instalación del Hub. **Solución propuesta:** (1) copiar a producción y al Hub la rotación que ya usa P2 (`logging: { driver: json-file, options: { max-size: 10m, max-file: 3 } }`) en todos los servicios con log; (2) reducir el log por dato del `saver-webhook` (`Data created successfully` + línea de morgan por cada dato). |
| H5 | **P2 no crea reglas de guardado.** El recurso saver de `emqx-p2` está caído (`[EMQX] saver resource not alive yet`, reintentos sin fin en el log de `node-p2`); `createSaverRule` falla sin loguear y `saverrules` de P2 queda en 0 (prod: 16). Mismo síntoma que **BACKLOG-OPS-1** (recursos EMQX con `is_alive=false`, `docs/runbook_emqx_saver.md`). | Prueba de B5 (2026-11-26): 4 altas exitosas, `saverrules` P2 = 0 antes y después. | Abierto. **Consecuencia:** la prueba «un 409 no deja `saverrules` huérfanas» de B5 queda cubierta por el **orden del código** (`devices.js:163` responde el rechazo antes de `createSaverRule` en `:185`; el respaldo por E11000 borra la regla en `:191`), no por conteo (decisión Franco 2026-11-26). |
| H6 | **`deleteSaverRule` falla con `Cannot read property 'emqxRuleId' of null`** al borrar un equipo que no tiene regla de guardado. Código previo a F2b. | Log de `node-p2` durante la limpieza de B5. | Abierto; no se corrige ahora. |
| H7 | **La contraseña del equipo se guarda en texto plano** en `devices.password` (`app/api/routes/devices.js:181`, `newDevice.password = plainPassword`) **y la tabla de Devices la muestra en una columna** (`app/pages/devices.vue:103`, `<el-table-column prop="password" label="Password">`). Código previo a F2b; el simulador depende de eso (`tools/device_simulator/seed.js:4-9`). | Lectura de código (2026-11-26). | Abierto; no se corrige ahora. |
| H8 | **El frontend de P2 llama a su API por la IP de LAN** (`192.168.1.186:3101`) en lugar de `localhost`: `AXIOS_BASE_URL` de `p2/app.env` apunta a esa IP (también `MQTT_HOST`), y `app/nuxt.config.js:81,88` la toma como `baseURL`. Si cambia la IP de la PC, P2 deja de funcionar. | Comparación en `p2/app.env` sin imprimir el resto de los valores. | Abierto. |

**Pendiente para la instalación del Hub (decisión Franco 2026-11-25, no se hace ahora):**
- Rotar `MONGO_PASSWORD` (cierra lo que H3 ya dejó escrito en logs).
- Rotar el `JWT_SECRET` de P2 para que deje de ser igual al de producción (cierra H2).
