# PROPUESTA — Diagnóstico asistido: causa más probable + trabajo a ejecutar · 2026-11-29 · FIRMADA 2026-12-06

**Origen (Franco, 2026-11-29):** «con todos los datos que manejamos (telemetría en vivo, historial, documentación del fabricante), ¿podríamos determinar exactamente la causa de una falla y decirle al técnico exactamente el trabajo que tiene que ejecutar?»
**Respuesta corta de la sala:** *exactamente*, no siempre: los sensores miden síntomas, no causas. Sí podemos dar la **causa más probable con su evidencia, lo descartado y por qué, cómo confirmarla en sitio, el trabajo y los repuestos**, y mejorar la precisión con cada intervención cerrada.
**Viene de:** DEC-REF-152 (Análisis de equipo, F4/F5), propuesta `propuesta_analisis_equipos_2026-11.md` (F3 mapa de secciones, «qué hacer», kit de visita §8).
**Estado:** **FIRMADA por Franco el 2026-12-06 (DEC-REF-153).** Qx1 actualizada (6 síntomas + v4), Qx2–Qx9 según la recomendación, Qx3 en su redacción original, **Qx10 y §7 pasan a la próxima versión** (la IA se rediseñó en `propuesta_ia_diagnostico_hibrido_2026-12.md`, también diferida). Entra en la versión actual como bloque C6 del orden de cierre. Primer paso: recon solo lectura (D0).

---

## 1 · Qué tenemos hoy (hechos)
| Fuente | Qué aporta al diagnóstico | Estado |
|---|---|---|
| Perfil `cummins-pcc1302` | 90 códigos con nombre, tipo, causas y lógica | Producción |
| Textos de alarma de la ficha | significado, qué hacer, pasos, causas por límite | Producción |
| Biblioteca de fallas | clasificación «fallas por sistema»; SDMO, FG Wilson, ComAp, Eltek, Vertiv, ZTE, Eaton, baterías de litio | Repo |
| 0983-0506 motor X3.3 | §D tabla síntoma → causas numeradas; §C plan 250/500/1000 h; §O aceites | Publicado (Referencia) |
| A040D969 / 961-0518 | diagnóstico de la controladora y del alternador (961-0518 en imagen: OCR) | Publicados |
| 0961-0218 partes | N° de parte por figura (despiece) | Publicado; extracción en F2d |
| Telemetría + análisis F4 | banda habitual, deriva, superaciones, arranques, horas de motor, Pareto | Producción |
| Motor M | pendiente, flatline, salto, aceleración, proyección | Producción |
| **Mantenimiento realizado** | qué se hizo, cuándo, a qué horas | **No existe** |
| **Causa real de cada falla** | lo que encontró el técnico | **No existe** |

---

## 2 · La sala

**Área 1 · Escenarios**
- *Asesor telco:* el indicador que le importa a Claro es la **resolución en la primera visita**: llegar con la causa probable y el repuesto. El trabajo vive en **Sytex** (órdenes de Claro): Wanomi no lo reemplaza, se vincula.
- *Ex-técnico telco:* el técnico no llena formularios largos. Cierre en **3 toques desde el celular**: causa encontrada (lista), qué cambió, foto. En sitio puede no haber señal: el Hub debe servir la vista por la red local. Talleres con técnicos de Claro para cargar «lo que no dice el manual».
- *Confiabilidad industrial:* con pocos cierres no hay estadística. Hasta tener N cierres por modelo, el orden lo da el fabricante + la evidencia; después, la frecuencia real. **Disenso:** no mostrar porcentajes hasta tener datos; usar categorías (más probable / posible / descartada).
- *Seguridad física:* sin aporte en esta fase.

**Área 2 · Software**
- *Backend senior:* cada causa se describe con **evidencias declarativas** que reutilizan lo que ya calculamos (deriva, banda, flatline, salto, horas desde el último servicio, códigos activos). El diagnóstico se calcula al abrir la alarma, con caché como el análisis (Qa6).
- *Ing. software senior:* la base de conocimiento se cura por **ficha, modelo y controladora**, versionada, con el mismo ciclo que los manuales: **borrador → revisado → publicado** (Qa3), y cada entrada cita su fuente. **Disenso:** propone IA generativa para redactar borradores desde los manuales; la sala lo acepta solo como ayuda de curación, nunca en la respuesta al técnico (Qx3).
- *Frontend:* se muestra en el **detalle de alarma** (donde mira el NOC) y en **Análisis**; vista móvil para el técnico.
- *Integración OSS/BSS:* exportar el diagnóstico y recibir el cierre desde Sytex, después de la v1.

**Área 3 · Hardware**
- *Ing. electrónico industrial:* separar **falla del sensor** de **falla del equipo** es la primera pregunta de cada árbol. Cada sección lista sus **zonas ciegas** → candidatas a sensores Sense.
- *Potencia DC:* «batería débil en el arranque» depende del código 1442 de la controladora.
- *Vibración / fluidos:* vibración y calidad de aceite suman evidencia cuando exista Sense; no en v1.
- *Diseñador industrial:* **QR en el gabinete** del equipo que abre su página (diagnóstico, historial, kit).

**Área 4 · Marketing**
- *Copywriter:* lenguaje de técnico con experiencia: «causa más probable», «para confirmar», nunca «predice» ni «seguro».
- *Arquitecto B2B:* es el diferencial de la demo: de «hay una alarma» a «andá con este filtro y este aceite».

---

## 3 · Propuesta
1. **Mapa de secciones (F3)** del C33D5: sección ↔ variables ↔ códigos ↔ figuras del despiece ↔ repuestos.
2. **Base de conocimiento de diagnóstico:** por síntoma → causas posibles → **evidencia que las distingue** → **prueba de confirmación en sitio** → **trabajo** → **repuestos** (N° de parte, de F2d) → cita (documento, página).
3. **Motor de diagnóstico:** evalúa cada evidencia contra telemetría, análisis, códigos y mantenimiento; ordena las causas y **explica por qué** cada una sube, baja o se descarta.
4. **Registro de intervención:** el técnico cierra con causa encontrada, trabajo hecho, repuestos, horómetro y foto (+ N° de OT de Sytex). Alimenta el **historial de mantenimiento** y la **frecuencia real** de causas por modelo.
5. **Plan de mantenimiento por horas** (0983-0506 §C): vencimientos A/B/C/D con el horómetro; un servicio vencido es evidencia en el diagnóstico.
6. **Kit de visita** (propuesta de análisis §8) armado desde el diagnóstico.

**Ejemplo (C33D5, código 415, presión de aceite baja) — ilustrativo:**
> Más probable: filtro de aceite saturado — la presión bajó despacio 3 semanas (deriva), temperatura normal, 480 h desde el último cambio (plan: 500 h).
> Descartado: falla del sensor — lectura estable y coherente con las rpm.
> Confirmar en sitio: nivel con varilla y presión con manómetro mecánico.
> Llevar: filtro Fleetguard LF16087 (A040T499) + 6,8 L CH4 15W40.

---

## 4 · Fases (con compuertas)
| Fase | Qué | Criterio de cierre |
|---|---|---|
| D0 | Recon solo lectura: biblioteca de fallas, `faultCodes`, textos de ficha, detalle de alarma v2, dónde engancha en la alarma, métricas del motor M reutilizables | veredicto con archivo:línea |
| D1 | F3 mapa de secciones del C33D5 | cada sección con variables, códigos, figuras y zonas ciegas |
| D2 | Base de conocimiento v1: **6 síntomas** del C33D5 (presión de aceite baja, temperatura alta, falla de arranque 1438, sobrevelocidad 1992, tensión de batería baja, **sobrecorriente 1471/1472**) | curada desde los manuales, revisada y publicada |
| D3 | Registro de intervención + historial de mantenimiento + plan por horas | cierre desde el celular en 3 pasos, probado en P2 |
| D4 | Motor de diagnóstico + vista en detalle de alarma y Análisis | **banco de casos**: el simulador inyecta causas conocidas y la causa correcta sale primera |
| D5 | Kit de visita desde el diagnóstico | depende de F2d (despiece) |
| D6 | Realimentación: frecuencia real por modelo, métrica de acierto | con cierres reales |

Dependencias: F2d (repuestos), S1/S2 del simulador (escenarios y cobertura para el banco de casos), simulador v1.2 (física coherente para el banco).

---

## 5 · Decisiones — FIRMADAS 2026-12-06 (DEC-REF-153)
| # | Pregunta | Decisión |
|---|---|---|
| Qx1 | Alcance en esta versión | **C33D5 + PCC 1302, 6 síntomas:** presión de aceite baja, temperatura alta, falla de arranque 1438, sobrevelocidad 1992, batería baja y **sobrecorriente 1471/1472** (nuevo, origen: caso real TCA 02–04/12). **+ v4:** ATS, rectificador y baterías con el mismo molde (síntomas en la spec de v4). Tandas siguientes de 3–5 síntomas (§6.5) dentro de esta versión si hay tiempo. |
| Qx2 | ¿Cómo se muestra la probabilidad? | **Categorías** (más probable / posible / descartada) con su porqué; porcentajes recién con N cierres por modelo. |
| Qx3 | ¿IA generativa? | **No en la respuesta al técnico** (determinística y citable). Sí, como ayuda para redactar **borradores** de la base de conocimiento, siempre con revisión humana (Qa3). |
| Qx4 | ¿Quién cierra la intervención? | Rol nuevo **técnico**: solo ve sus sitios y solo puede cerrar intervenciones; 3 pasos desde el celular. |
| Qx5 | Órdenes de trabajo | Wanomi **no reemplaza Sytex**: registro propio con campo «N° de OT»; integración en la próxima versión (v5). |
| Qx6 | ¿Dónde se ve? | **Detalle de alarma** (principal) + Análisis + vista móvil; QR en el gabinete opcional. |
| Qx7 | Validación | **Banco de casos** con escenarios del simulador por causa. |
| Qx8 | Orden | D0 → D1 → D2 → D3 → D4; F2d en paralelo para D5. |
| Qx9 | Cobertura fuera de los síntomas con diagnóstico | **Tres niveles** (§6.1): toda alarma muestra al menos el texto de la ficha (nivel 0) o las causas del fabricante (nivel 1); la pantalla dice qué nivel muestra. |
| Qx10 | ¿Dónde va la IA? | **Diferida a la próxima versión** (Franco, 2026-12-06: esta versión no incluye modelos de IA). |

---

## 6 · Cómo crece la base de conocimiento (agregado 2026-11-29, consulta de Franco)

### 6.1 · Cobertura por niveles (ninguna alarma queda sin información)
| Nivel | Qué ve el técnico | Para qué fallas | Estado |
|---|---|---|---|
| **0 · Texto de la ficha** | qué significa, qué hacer, pasos | cualquier límite superado | Producción |
| **1 · Causas del fabricante** | nombre del código, tipo (aviso / parada) y causas posibles del manual, **sin ordenar** | cualquier código de la controladora (90 del PCC 1302) | Datos cargados; falta mostrarlo |
| **2 · Diagnóstico completo** | causa más probable con evidencia, descartadas, confirmación, trabajo y repuestos | síntomas con árbol publicado (6 en esta versión) | D2–D5 |

### 6.2 · Organización en tres niveles (como la documentación)
| Nivel | Qué guarda | Ejemplo |
|---|---|---|
| **Ficha** (tipo de equipo) | causas y pruebas comunes al tipo | «filtro de aceite saturado» vale para cualquier grupo diésel |
| **Modelo** | repuestos, capacidades, plan de mantenimiento | C33D5: LF16087, 6,8 L, cambio cada 500 h |
| **Controladora** | códigos de falla y su lógica | PCC 1302: 415 = parada por presión de aceite baja |

Un modelo nuevo de la misma ficha reutiliza lo genérico; solo se cargan sus repuestos y los códigos de su controladora.

### 6.3 · Fuentes
| Fuente | Cómo entra | Peso |
|---|---|---|
| **Manuales del fabricante** | se extraen tablas de diagnóstico y de códigos (OCR para los PDF en imagen); entran como **borrador** | piso inicial |
| **Biblioteca de fallas existente** | SDMO, FG Wilson, ComAp, Eltek, Vertiv, ZTE, Eaton, litio → convertidas a este formato | arranque rápido para otros equipos |
| **Cierres de los técnicos** | causa real de cada falla; una causa que no estaba en la lista queda **propuesta** como entrada nueva | la más valiosa con el tiempo |
| **Experiencia de los técnicos de Claro** | talleres; entra con fuente «experiencia de campo» y autor | lo que ningún documento tiene |
| **Patrones en la telemetría** | señales previas a una falla (ej. deriva de presión antes del 415) → evidencia nueva, confirmada contra los cierres | lo que permite anticipar |

### 6.4 · Ciclo de cada entrada
1. **Borrador** con cita (manual y página, N° de cierre o técnico).
2. **Revisado → publicado** (Qa3). Nada llega al técnico sin revisión humana.
3. **Caso en el banco:** el simulador reproduce la causa y el diagnóstico tiene que encontrarla.
4. **Medición en uso:** porcentaje de acierto por entrada; las que nunca aciertan se revisan, las que más aciertan suben de prioridad.

### 6.5 · Cómo se suman síntomas al nivel 2
- **Prioridad = frecuencia × costo de una visita sin resolver**, desde el Pareto de fallas y los cierres. Cada cierre de una falla sin diagnóstico completo suma a su prioridad.
- Cada síntoma nuevo entra como **paquete completo**: árbol, evidencias, caso de banco y repuestos. Ritmo propuesto: **3–5 síntomas por iteración**.
- **Candidatos para la tanda siguiente del C33D5:** combustible (consumo anormal / posible robo), tensión o frecuencia de salida fuera de rango (AVR), el alternador no carga la batería, refrigerante bajo, falla de sensores (circuito abierto), y la **falla de la cascada del sitio** (corte de red → ATS no transfiere → el grupo no toma carga), apoyada en las reglas compuestas.

---

## 7 · Dónde va la IA — DIFERIDO a la próxima versión
Reemplazado por `propuesta_ia_diagnostico_hibrido_2026-12.md` (Qh1–Qh10, firmadas y diferidas). En esta versión el diagnóstico es determinístico: reglas, evidencias y base de conocimiento publicada, sin modelos de IA.
