# PROPUESTA — Análisis de equipo (Histórico) + Manuales en Ficha de equipos · 2026-11-24 · A FIRMAR

**Origen (Franco, 2026-11-24):** nueva sección de análisis de cada equipo del hub, montada sobre **Histórico**, con cambios en **Ficha de equipos** para cargar manuales (partes, servicio, especificaciones, controladora) y sacar de ellos despiece 3D, textos, códigos de falla y variables. Arranque: **solo grupo electrógeno + su controladora**.
**Estado:** propuesta de la sala. Nada implementado. Antes de escribir código: F0 de reconocimiento read-only sobre el repo (no se pudo leer el repo en esta sesión — la carpeta WSL no es accesible desde el puente).

---

## 1 · Qué trajeron los tres manuales (medido, no supuesto)

| Manual | Qué es | Qué aporta | Estado |
|---|---|---|---|
| **A040D969 Ed. 1** (268 pp., ES) — Manual de servicio PowerCommand 1.1 / 1.1R / 1.2 | Controladora | Códigos de falla, localización de averías, menús, horómetro (décimos de h) | **Ya destilado** en la biblioteca (`cummins_pcc1302.md/.json`, 90 códigos, perfil `cummins-pcc1302`). No se re-extrae: se reutiliza. |
| **0961-0218 Issue 6** (81 pp., EN) — Parts Manual C33D5–C38D5 / C30D6–C35D6 con PowerCommand 1.1 | Partes | **Despiece real**: Sección A (motor base, 18 subconjuntos: culata, bomba de aceite, cárter, bomba de agua, arranque, inyección…) y Sección B (instalación: batería, combustible, radiador, generador, tablero de control). Cada figura con tabla Ítem · N° de parte · Descripción · Cantidad. | **Nuevo.** Hallazgo clave: los números de llamada de cada figura son **texto con coordenadas** en el PDF (verificado en pág. 11, culata: ítems 1–45 con su caja) → los puntos clickeables del despiece se generan solos, sin dibujarlos a mano. |
| **Manual de aplicación — Generadores enfriados por líquido** (182 pp., ES) | Diseño e instalación | Rangos de potencia (emergencia / primaria / continua), temperatura ambiente, altitud, derrateo, combustible | Genérico, **no es hoja de datos del modelo**. Sirve para el contexto de "carga vs potencia nominal". |

**Lo que NO traen (faltante declarado):** hoja de especificaciones del modelo exacto (kW, consumo por % de carga, capacidades de aceite/refrigerante), **plan de mantenimiento por horas** (no aparece en ninguno de los tres), mapa Modbus del PCC. Sin eso, "especificaciones del fabricante" queda parcial (regla de oro: no se inventa).

**Ojo de alcance:** el manual de partes cubre solo **C30D6–C38D5**. El parque Claro es mayormente HMI211 + PCC 1302 — hay que confirmar qué modelos de grupo hay en NEA. El despiece se ata al **modelo exacto del equipo**, nunca al tipo.

---

## 2 · Qué ya existe y se reutiliza (de la bitácora)
- `/history` (sitio → equipo → variable → rango, Highcharts) — base de la nueva pestaña.
- Fichas (`/fichas`): extractor PDF → variables (`sheetExtractor.js`), `limits` con fuente, `factoryRange`, dominio, edición (DEC-REF-111).
- Perfiles de controladora (`controllerprofiles`): umbrales con fuente, 90 códigos de falla, cascada equipo > perfil > ficha (`deviceLimits.js`).
- Motor M: `baseline`, `variance`, `stepJump`, `flatline` → base para la **banda de trabajo** aprendida.
- Detalle de alarma v2 + biblioteca de fallas con "fallas por sistema" → base de la clasificación por sección.

---

## 3 · La sala (posiciones y disensos, sin consenso fabricado)

**Área 1 · Escenarios**
- *Asesor telco:* el valor para Claro/Cinetik es **llegar al sitio con el repuesto correcto**. Falla frecuente → sección → N° de parte → "kit de visita".
- *Ex-técnico telco:* el despiece sirve si el técnico lo usa con el celular en el sitio: buscar por N° de parte y por síntoma, no navegar por catálogo.
- *Confiabilidad industrial:* fallas frecuentes como **Pareto por código y por sección**. **Disenso:** no mostrar MTBF ni "vida restante" con los pocos eventos del piloto — mostrar conteos y tendencias hasta tener N suficiente.
- *Seguridad física:* sin aporte en esta fase.

**Área 2 · Software**
- *Backend senior:* tres entidades nuevas (`equipmentdocs`, `partscatalogs`, `sectionmaps`) + agregados diarios por variable. **Disenso con Frontend:** precalcular agregados diarios (rápido en el Hub con microSD) vs. calcular al vuelo (más simple). Recomienda precalcular.
- *Ing. software senior:* mismo patrón que la ficha desde PDF: **extraer → borrador → revisión humana → publicar**. Nada entra a producción sin revisión.
- *Frontend Vue:* pestaña "Análisis de equipo" dentro de Histórico, reutiliza los selectores. Quiere el 3D desde la v1. **Disenso:** Backend/Hardware lo ponen en fase posterior.
- *Integración OSS/BSS:* exportar el análisis (PDF/CSV) al NOC — después de la v1.

**Área 3 · Hardware**
- *Ing. electrónico industrial:* secciones del grupo = sistemas que medimos: lubricación, refrigeración, combustible, admisión/escape, arranque y batería, alternador, control, montaje. Cada sección lista qué variable de la ficha la observa (y cuáles no medimos: zona ciega → candidata a Sense).
- *Potencia DC:* la sección arranque/batería incluye la escala 12/24 V que ya maneja la cascada.
- *Vibración / fluidos:* `vibration_signature` (Sense) se ancla a montaje motor-alternador cuando exista.
- *Diseñador industrial:* **honestidad sobre el 3D.** Los manuales traen dibujos 2D, no modelos 3D. Opciones: (a) despiece 2D real del manual con puntos clickeables; (b) modelo 3D **esquemático propio** del grupo, por secciones, como navegación (no geometría real de piezas); (c) 3D real = CAD de Cummins (no disponible) o modelar pieza por pieza (inviable). Recomienda **b + a**.

**Área 4 · Marketing**
- *Arquitecto B2B:* el 3D esquemático coloreado por salud es la imagen de la demo. *Copywriter:* lenguaje de operador ("trabaja más caliente que de costumbre"), nunca "predice". *Diseñador gráfico:* mismos colores de severidad que Alarmas.
- **Riesgo declarado:** las figuras del manual son © Cummins. Uso interno para el dueño/mantenedor del equipo, cargadas desde su propio manual; **no** se usan en brochure, web ni deck.

---

## 4 · Propuesta unificada

### 4.1 Ficha de equipos → nueva pestaña **"Manuales"**
- Carga de PDF con: tipo (**Partes · Servicio · Especificaciones · Controladora**), modelos que cubre, edición, idioma. Se guarda archivo + huella (hash) + páginas.
- Cada tipo alimenta un destino distinto, siempre como **borrador a revisar**:

| Tipo | Se extrae | Va a |
|---|---|---|
| Partes | secciones, figuras, ítems (N° parte, descripción, cantidad), puntos clickeables | catálogo de despiece del **modelo** |
| Servicio / Controladora | códigos de falla, textos (qué significa / qué hacer), umbrales con página | perfil de controladora (camino existente + importación JSON) |
| Especificaciones | valores nominales y rangos de operación | `specs` + `limits` de la ficha, con fuente |

- Todo dato lleva **documento · edición · página**. Extracción determinística (tablas y coordenadas); lo que no se puede leer en forma estructurada se cura fuera de la plataforma y entra por JSON (como hoy los 90 códigos).

### 4.2 Mapa de secciones (la pieza que une todo)
Tabla por modelo: **sección ↔ variables de la ficha ↔ códigos de falla ↔ figuras del despiece**. Ej.: *Lubricación* ↔ `oil_pressure` ↔ códigos del sistema de aceite del perfil ↔ figuras "Lubricating Oil Filter / Pump / Sump". Se siembra para C-series + PCC 1.1 con la clasificación por sistema que ya tiene la biblioteca.

### 4.3 Histórico → pestaña **"Análisis de equipo"**
1. **Cabecera:** sitio, equipo, modelo, controladora, horas de motor, semáforo por sección.
2. **Despiece:** grupo 3D esquemático (click en sección) → figura 2D real con puntos → tabla de partes. Buscador por N° de parte.
3. **Por sección:**
   - Histórico de cada variable con **banda de fábrica** (límites/rango con fuente) y **banda de trabajo** aprendida (p5–p95 del baseline, 30 días) — dibujadas distintas; la aprendida nunca reemplaza un límite de fábrica sin firma.
   - **Umbrales superados:** cuántas veces, cuánto tiempo, última vez, valor máximo.
   - **Fallas frecuentes:** Pareto por código con nombre y causas del fabricante.
   - **Deriva:** "la presión de aceite trabaja 12 % por debajo de su banda habitual desde hace 3 semanas".
4. **Qué hacer:** recomendación accionable con el repuesto asociado (ítem y N° de parte), formato DEC-REF-24.

### 4.4 Datos
- Agregados diarios por equipo y variable (mín, máx, media, p5/p95, minutos fuera de banda, n° de superaciones), generados por el motor; la página lee agregados, no la serie cruda (salvo zoom).
- PDFs y catálogo viven en el **servidor central**; al Hub bajan solo los derivados (perfil, umbrales).

---

## 5 · Fases (con compuertas)
| Fase | Qué | Criterio de cierre |
|---|---|---|
| F0 | Reconocimiento read-only: `history.vue`, esquema de datos, `equipmentsheet`, `controllerprofile`, almacenamiento del baseline | veredicto escrito con archivo:línea |
| F1 | Pestaña Manuales: modelo `equipmentdocs`, carga, listado (sin extracción) | 3 manuales cargados y listados |
| F2 | Extractor del manual de partes → borrador → revisión → catálogo | 0961-0218 completo, ítems y puntos verificados contra las páginas |
| F3 | Mapa de secciones C-series + PCC 1.1 | cada sección con sus variables, códigos y figuras |
| F4 | Agregados diarios + API de análisis | números verificados contra consulta directa a Mongo |
| F5 | UI Análisis v1 (despiece 2D + paneles por sección) | recorrido completo con datos del simulador |
| F6 | 3D esquemático de navegación | click en sección = misma vista que el 2D |
| F7 | Especificaciones del modelo | **bloqueada** hasta tener la hoja de datos del modelo |

Después: ATS, rectificador, baterías, con el mismo molde.

---

## 6 · Decisiones a firmar
| # | Pregunta | Recomendación de la sala |
|---|---|---|
| Qa1 | ¿Pestaña dentro de Histórico o página propia? | **Pestaña en Histórico** (tu pedido; reutiliza selectores). |
| Qa2 | ¿Qué es el "3D"? | **3D esquemático propio por secciones + despiece 2D real del manual.** Disenso Frontend: 3D en v1. Sala: F6. |
| Qa3 | ¿Extracción automática publica directo? | **No.** Siempre borrador + revisión humana. |
| Qa4 | ¿Dónde viven los PDFs? | **Servidor central**; el Hub solo recibe derivados. |
| Qa5 | Banda de trabajo aprendida | **p5–p95, 30 días, distinta de la de fábrica**, nunca la reemplaza sin firma. |
| Qa6 | Agregados precalculados o al vuelo | **Precalculados diarios.** Disenso Frontend registrado. |
| Qa7 | MTBF / vida restante | **No en v1**: conteos y tendencias hasta tener datos suficientes. |
| Qa8 | Modelos del parque | **Confirmar** qué grupos hay en NEA y conseguir la hoja de datos de cada modelo (desbloquea F7). |

---

## 7 · Trazabilidad dato por dato del mockup (2026-11-24, pedido de Franco)
Leyenda: **Existe** = ya está en la plataforma · **Calculable** = los datos ya se guardan, falta el cálculo/pantalla · **Depende** = necesita algo que hoy no tenemos.

| Bloque del mockup | De dónde sale | Estado |
|---|---|---|
| Modelo, controladora, perfil, 90 códigos | ficha + perfil `cummins-pcc1302`; modelo exacto = campo nuevo del equipo (ver §8) | Existe / campo nuevo |
| Horas de motor | variable `run_hours` (horómetro PCC, tope 6553,5 h → manejar desborde) | Existe |
| Arranques en 30 días | contar pasos a "en marcha" en `data` (la telemetría por cambio sí publica el cambio de estado) | Calculable |
| Semáforo por sección | peor estado entre alarmas activas de la sección y deriva; necesita el mapa de secciones | Calculable (tras F3) |
| Serie del gráfico | colección `data` (saver ON) | Existe |
| Líneas del fabricante | `limits` del perfil, con código y fuente | Existe |
| Líneas Wanomi | `limits` de la ficha (fuel 25/15 %, refrigerante 95 °C) | Existe |
| Banda habitual p5–p95 "en marcha" | agregado diario nuevo, filtrado por estado del grupo | Calculable (F4) |
| Texto de deriva | mediana 7 d vs banda habitual, frase por plantilla | Calculable (F4) |
| "Bajo la banda: 41 h" | minutos fuera de banda (valor sostenido hasta el siguiente mensaje + latido) | Calculable (F4) |
| "Batería débil en el arranque ×3" | **NO** de nuestra telemetría (la caída dura segundos y la publicación por cambio puede no verla): sale del **código 1442 de la controladora** | Depende del driver |
| Fallas frecuentes | activaciones de `fault_code` + nombres del diccionario del perfil | Calculable con simulador · **Depende** en campo del mapa Modbus del PCC (falta) |
| Qué hacer | plantilla por sección y por condición (biblioteca de fallas), sin IA | Calculable (curación por sección) |
| "Próxima carga en 12 días" | consumo diario medio de los agregados ÷ nivel actual | Calculable (F4) |
| Repuestos sugeridos | mapa sección ↔ ítems del catálogo | Calculable (F2–F3) |
| Dibujo por secciones | plantilla SVG por tipo de equipo, una vez | A construir (F6) |
| Despiece: filas y puntos | extractor del manual de partes (verificado: págs. 11, 21, 23, 25) | Calculable (F2) |
| Despiece: figura | página del PDF renderizada a imagen en el servidor | Calculable (F2) |
| Ficha › Manuales y revisión | entidad `equipmentdocs` + estados del borrador | A construir (F1–F2) |

**Condición general:** con el simulador todo se puede calcular y mostrar. En campo, los datos de la controladora (códigos, horómetro, eventos de arranque) dependen del driver Connect y del **mapa Modbus del PCC 1302, que sigue faltando**.

## 8 · Respuestas a consultas de Franco
- **Kit de visita:** se guarda como entidad `visitkits` (sitio, equipo, alarma que lo originó, ítems con N° de parte copiado al momento, autor, fecha, estado borrador → enviado → usado). Historial por sitio. Descarga en PDF y CSV. "Adjuntar a la orden de trabajo": Wanomi no tiene órdenes; la orden vive en Sytex → hoy archivo descargable, integración después.
- **Modelo del equipo:** (a) hoy, el instalador lo elige en el alta/edición del equipo de una lista que sale de los modelos que cubren los manuales cargados (C33D5…) + N° de serie, confirmado con la placa en el comisionado; (b) con fierro, si el mapa Modbus expone modelo/serie, se lee y una diferencia dispara aviso (como la huella del perfil). El dibujo por secciones es una plantilla por **tipo** (grupo, ATS, rectificador) editable en la ficha; un 3D real solo si el fabricante entrega CAD.
- **Editar la revisión:** estados borrador → revisado → publicado. Lo publicado se edita con "Editar" (patrón DEC-REF-111, solo superadmin): corregir fila, mover o agregar punto arrastrando sobre la figura, re-extraer una página. Cada cambio sube versión y guarda quién, cuándo y valor anterior; se puede volver atrás. Los kits ya guardados no cambian (copian el N° de parte).

## 9 · Documentación faltante — búsqueda 2026-11-24
| Necesidad | Encontrado | Fuente | Estado |
|---|---|---|---|
| **Modelo 3D (CAD/BIM)** | "Diesel Generator, India, X3.3 Series, 26-35 kW" — cubre **C30D6, C33D5, C35D6, C38D5** (misma serie que el manual de partes) | BIMobject, publicado por Cummins | Requiere cuenta BIMobject (gratuita) para descargar. Es un modelo BIM de **envolvente** (gabinete/skid), no de piezas internas → sirve para el 3D de navegación, no para un 3D pieza por pieza. CAD de piezas: Cummins no lo publica. |
| **Hoja de datos C33D5** | DS93-CPGK RevE (24/2/2012), distribuidor Taranis Power | taranispower.com.au | Leída (no descargada). Datos: 33 kVA/26,4 kW standby · 30 kVA/24 kW prime · motor X3.3-G1 4 cil. aspiración natural · 1500 rpm · sobrevelocidad 1725 ±25 rpm · aceite 6,5 L · refrigerante 9,6 L · arranque 12 V · alternador PI144G · escape 600/550 °C · open 1753×930×1250, 710 kg seco. Consumo por % de carga: dos filas (gph y L/h) con etiquetas ambiguas en la extracción → verificar sobre el PDF. Hojas relacionadas: SS19-CPGK (spec), DD50-OS550/CS550 (derrateo). |
| **Mapa Modbus PCC 1.x** | A029X159 Issue 26 (6-2020), sección 12, págs. 451–477 | csdieselgenerators.com (distribuidor) | Leído por extracto (no descargado; **verificar sobre el PDF antes de implementar**). Registros: modo 40010 (0 Off/1 Auto/2 Manual) · estado 40011 · **falla activa 40012 + tipo 40013** (0 normal/1 aviso/4 parada) · batería 40061 (×0,1 V) · aceite 40062 (kPa) · refrigerante 40064 (×0,1 °C) · rpm 40068 · **arranques 40069** · horas 40070–40071 (segundos, 32 bits) · V L-N 40018–20 · V L-L 40022–25 · I 40026–29 (×0,1 A) · Hz 40044 · **modelo 43033–43048 · serie 43049–43064** (ASCII). RS485 TB15-3/4/1. **Sin historial de fallas por Modbus** → "fallas frecuentes" lo calcula Wanomi con 40012/40013. |
| **Plan de mantenimiento (manual del operador C33D5)** | No es público. Existe el *Generator Service Manual* 961-0518 (C33D5/C38D5/C30D6/C35D6, 12-2007), de pago | Cummins QuickServe Online (cuenta de Franco) | Pendiente |

**Impacto:** el modelo y la serie del grupo se pueden leer de la controladora (resuelve §8 b); el contador de arranques existe (40069); el horómetro por Modbus viene en segundos (distinto de la pantalla en décimos de hora).

**Actualización 2026-11-24 (tarde):** descargados de BIMobject (cuenta de Franco) los 6 modelos Revit 2024 del C33D5: `Generator_Set-Diesel-Cummins-C33_D5-60Hz-24KWe-{Standard_Skid-175L | Compliance_Skid-189L | Option_Skid-500L}-{Open | Enclosure}.rfa` (el nombre dice "60Hz" aunque el C33D5 es de 50 Hz: error de rotulado de Cummins). La ficha de BIMobject describe el control como "PowerStart" (texto genérico de la serie India); nuestro equipo es PowerCommand 1.1. Única fuente: formato .rfa. **Conversión sin Revit (pedido de Franco: librería):** `RvtIO` (.NET 8, lee .rfa/.rvt sin Revit, exporta IFC; v0.3.0, temprana) → `IfcOpenShell IfcConvert` (abierto) → .glb servido por Wanomi (three.js). Alternativa comercial autohospedable: xeoRVT (Creoox). La conversión es una sola vez por modelo.

**Prueba RvtIO (2026-11-24, autorizada por Franco):** compilado desde fuente (RvtIO 0.6.3 + OpenMcdf 3.4.0 + SharpZipLib 1.4.2 + IOScene 0.1.2, .NET 10). Sobre `C33_D5-...-Standard_Skid-175L-Open.rfa`: lectura completa (2351 elementos, 970 segmentos, 0 fallas) pero **0 elementos con geometría** — la geometría del grupo (≈110 MB descomprimidos) no la decodifica; IFC exportado vacío. **RvtIO no sirve para estos modelos.** Decisión propuesta: Wanomi no corre un conversor .rfa permanente; acepta **.glb** (y **.ifc**, convertido en el servidor con IfcOpenShell) en Ficha › Manuales; los .rfa se convierten una vez por modelo fuera de la plataforma (Autodesk APS Model Derivative o Revit + exportador glTF gratuito).

**3D propio (2026-11-24, aprobado por Franco):** APS descartado (el nivel gratuito es de uso no comercial). Se generó `c33d5_open_wanomi.glb` (29 KB, 22 piezas) con `build_c33d5.py` (trimesh): envolvente real DS93-CPGK 1753×930×1250 mm, volúmenes aproximados por sección; cada nodo se llama `<sección>__<pieza>` (refr, lub, adm, comb, arr, alt, ctrl, est) → el visor colorea por salud y resalta la sección tocada. Visor de prueba publicado (three.js r170). La geometría real de Cummins queda para cuando alguien con Revit exporte el .rfa.

## 10 · Firmas de Franco (2026-11-25)
- **Qa1 — FIRMADA con cambio:** pestaña nueva **Análisis**. Dentro, botón **"Análisis gráfico"** que lleva al gráfico actual con las mismas funciones; se agrega **selección múltiple de equipos** para comparar variables de un mismo equipo o de equipos distintos.
- **Qa2:** resuelta 2026-11-24 (3D propio con render profesional + despiece 2D real).
- **Qa3, Qa4, Qa5, Qa9, Qa10, Qa11 — FIRMADAS** según recomendación.
- **Qa6 — FIRMADA (Franco, 2026-11-28; reemplaza «precalculados diarios»):** el análisis **se calcula al abrir**, sobre el **período elegido**, y se guarda en **caché 1 h por equipo y período**. La banda habitual va siempre sobre 30 días (Qa5, Qf2 de la spec F4/F5).
- **Qa7 — FIRMADA (Franco, 2026-11-25; registrada en DEC-REF-152):** MTBF visible solo con **≥ 5 fallas definidas, sobre horas de motor**; si no, «datos insuficientes (N de 5)». Vida restante **fuera de la v1**. «Falla definida» = código de tipo parada (Qf5, spec F4/F5).
- **Qa8 — REEMPLAZADA por regla de Franco:** la ficha es donde todo nace. Para agregar un equipo se elige una ficha existente o se crea una; la ficha determina **modelo y controladora**; crearla **exige cargar la documentación del fabricante** del equipo y modelo.

## 11 · Veredicto F0 (informe 2026-11-25 13:20)
- Rama actual **feature/grafcet-g1b** (no feature/telco-support): confirmar sobre cuál se trabaja.
- Histórico: `app/pages/history.vue` + `app/components/HistoryChart.vue`; commit ab9018f ya permite varias variables en un gráfico (falta ver si cruza equipos).
- Fichas: `app/pages/fichas.vue`, `components/fichas/ControllerProfiles.vue`, rutas `equipmentsheets.js` (tiene el extractor PDF) y `controllerprofiles.js`; modelos `equipment_sheet.js`, `controller_profile.js`, `device.js`, `data.js` (colección `data`, **sin TTL**), `notifications.js`, `forensic_event.js`, `reliability_snapshot.js` (TTL 90 d).
- Frontend: `pdfjs-dist` 2.16 ya instalado (sirve para mostrar páginas de manuales); **three.js no está**.
- Baseline del motor M: solo dentro de reglas, no se guarda → la banda habitual la calcula el análisis.
- **Riesgos:** `backup_iotix_2026-10-14_2336.archive` sin trackear en la raíz del repo (no debe entrar a git); `docsRefactor/_biblioteca_campo/MANUALES/` sin trackear (PDF de terceros: definir si van a git o a volumen).
- Consulta Mongo falló por autenticación (variables mal cargadas) → repetir.

## 12 · Adenda 2026-11-25 — Qa12 y respuestas de Franco a F2a
> Adenda ≠ especificación (plantilla de spec, §0). El diff exacto vive en
> `docsRefactor/Software/spec_modelos_documentos_equipo.md` (F2b). Decisión registrada: DEC-REF-152.

**Qa12 (firmada 2026-11-25, texto de la fila DEC-REF-152):** tres niveles — **Ficha** (tipo: variables y límites genéricos) → **Modelo** (documentación obligatoria: hoja de datos + manual de controladora; partes y 3D optativos con marca «documentación incompleta») → **Controladora** (perfil). Las fichas existentes quedan «documentación pendiente» sin bloquear equipos.

**Respuestas a las preguntas abiertas de F2a:**
| # | Pregunta | Respuesta de Franco |
|---|---|---|
| P1 | Alta: ¿se elige ficha o template? | En el alta se elige **ficha → modelo**; el template se resuelve solo según el `deviceType` de la ficha (si hay más de uno, desplegable). En backend el `deviceType` **sigue saliendo del template** (DEC-REF-91/92 no se toca). |
| P2 | ¿Dónde viven los archivos? | **GridFS** (`mongoose.mongo.GridFSBucket`) + **busboy** para subir por streaming directo a GridFS, sin base64. Se acepta sumar la dependencia. |
| P3 | Estado de documentación | **Calculado** (servicio `docStatus`), no guardado. |
| P4 | Tipos de documento | Un manual tipo **«servicio»** cumple el obligatorio de controladora si su `coversProfiles` incluye el `profileId`. Se agrega el tipo **«referencia»** (optativo, no cuenta como obligatorio). |
| P5 | Unicidad del N° de serie | `serialNumber` **optativo**; índice **único parcial** `{equipmentModelId, serialNumber}` cuando `serialNumber` existe. |
| P6 | Equipos sin controladora | La ficha gana **`requiresController`** (Boolean, default `true`; `false` para SEC y GEN). Obligatorios: con controladora = especificaciones + manual de controladora; sin controladora = solo especificaciones. |

**Medido en F2a (2026-11-25):** 5 fichas (`cummins-pcc`, `ATS`, `SEC`, `GEN`, `ELTEK`, todas con `manual: null`), 1 perfil (`cummins-pcc1302`), 16 equipos (2 con `profileId`), 5 templates (1 por ficha, ninguno sin `deviceType`). El manual de partes 0961-0218 pesa 19,3 MB: supera el máximo de 16 MB por documento de Mongo y, en base64, el parser de 25 MB de `app/api/index.js:20`.
