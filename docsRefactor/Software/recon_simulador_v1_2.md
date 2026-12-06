# RECON — v1.2 · Simulador físicamente coherente (grupo de CR00061) · 2026-11-29 · solo lectura

**Pedido de Franco (2026-11-29):** el simulador tiene que comportarse como el equipo real, con las variables
acompañándose entre sí (ej. rpm ↔ frecuencia). Se empieza por el grupo de CR00061, que la plataforma ve como **dos
equipos**: CUMMINS (controladora por Modbus) y GEN (sensores propios del core Wanomi). La coherencia tiene que ser
por equipo y también entre los dos.
**Estado:** recon. Las firmas de §8 quedan anotadas; **la spec de v1.2 se escribe después de cerrar v1.1** (Qy6).
**Numeración:** las preguntas de este recon son **Qy1–Qy6**. Qx1–Qx10 son las del diagnóstico asistido
(`claude/propuesta_diagnostico_asistido_2026-11.md`; ese archivo no está en el repo, se lo cita por nombre).

## a · Estado actual del simulador
- **Los dos equipos comparten solo dos cosas:** la **marcha** (`sharedState.gen_running`, que fija el ATS;
  `genEnMarcha`, `sensor-engine.js:78-85`) y el **tanque** (`sharedState.tank_pct`). La CUMMINS integra el tanque y
  la GEN lo lee con ruido (`:359-386`).
- **Variables** (templates reales de CR00061):
  - **CUMMINS (15):** aceite, refrigerante, rpm, horas, batería, combustible, caudal, kW, código de falla, 4 bitmaps y
    2 setpoints.
  - **GEN (21):** combustible, caudal, kW, marcha, escape (A, B y promedio), vibración (RMS, a frecuencia de
    encendido, pico y firma), batería, red, alternador, corriente de arranque, arranques fallidos, autonomía, filtro
    de aire, presión y retorno de combustible, y agua en el combustible.
  - **La CUMMINS no publica frecuencia, tensión ni corriente del alternador.** `gen_freq` y `gen_voltage` los publica
    el ATS.
- **El resto lo calcula cada equipo por su cuenta**, con un objetivo fijo más ruido, según «en marcha / parado»:

  | Variable | Cómo se genera hoy |
  |---|---|
  | rpm | 0 ↔ 1500, rampa de 750 por lectura (`:315-330`) |
  | aceite | 240–380 kPa al azar, sin relación con rpm ni temperatura (`:332-341`) |
  | refrigerante | 75–90 °C apenas arranca: salta de 30 a 75 °C en una lectura, sin inercia (`:343-353`) |
  | caudal | 3,46 L/h fijos, sin relación con la carga (`:387-396`) |
  | kW | 10 ± 1 kW fijos (`:398-406`) |
  | escape | objetivo de 350 °C sin relación con la carga (`:416-441`) |
  | vibración | RMS de 2,5 mm/s y pico fijo en **75 Hz**, aunque cambien las rpm (`:443-468`) |
  | retorno de combustible | 4,5 L/h (`:483-488`) |
  | batería | objetivo de 14,1 / 12,6 V, sin caída en el arranque (`:497-515`) |
  | corriente de arranque | siempre 0 (`:517`) |
  | frecuencia del ATS | 50 ± 0,1 Hz, sin relación con las rpm (`:304-309`) |

  La CUMMINS y la GEN publican **cada una su propio** caudal, kW y batería, con ruidos distintos.
- **Corrección (Franco, 2026-11-29): el motor X3.3 G1 es de 4 cilindros en línea (DS93), no de 6.** La frecuencia
  de encendido en un 4 tiempos es **2× rpm/60 = 50 Hz a 1500 rpm**. El simulador la fija en **75 Hz**
  (`sensor-engine.js:457-462`, comentario «6 cilindros… 75 Hz»), **también mal**. El ½ orden (12,5 Hz) que usa para el
  inyector tapado hay que revisarlo con la misma cuenta.

## b · Incoherencias medidas (CR00061, 30 días, producción, solo lectura)
| Chequeo | Resultado |
|---|---|
| Aceite > 0, kW > 0 o caudal > 0 con rpm = 0; aceite = 0 con rpm ≥ 1400 | **< 0,05 %**: solo transitorios. La marcha está bien acoplada. |
| Frecuencia del ATS vs rpm × 4/120 | 0,5 % fuera de ±1 Hz. Pasa porque es fija en 50 Hz, no porque siga a las rpm. |
| **Consumo vs carga** | **Correlación −0,02**; la carga nunca sale de 9–11 kW. Contra el DS93 (3 / 4,4 / 6,1 / 8,7 L/h a ¼ / ½ / ¾ / plena) no se puede comparar: no hay curva. |
| **Tanque vs consumo integrado** | Baja medida 183 % contra 65 % de `fuel_rate` integrado. La diferencia son los escenarios de sifoneo y vaciado acelerado, más las recargas falsas de cada reinicio (S3). |
| Vibración vs marcha (GEN vs rpm de CUMMINS) | < 0,01 % fuera. |
| **Frecuencia dominante de la vibración vs rpm** | Fija en **75 Hz, incluso con rpm = 1800**. No sigue a las rpm. Con 4 cilindros debería ser 50 Hz a 1500 rpm. |
| Caudal GEN vs CUMMINS | 1,9 % con más de 0,5 L/h de diferencia: dos medidores independientes de lo mismo. |
| kW GEN vs CUMMINS | **6 %** con más de 1 kW de diferencia: la misma magnitud con dos ruidos. |
| Escape vs carga | **Correlación 0,02.** 0,3 % de las lecturas con más de 100 °C y el grupo parado (se enfría 2–8 °C por lectura). |
| **Retorno / ida de combustible** | **Mediana 1,29: el retorno es mayor que la ida**, lo que es físicamente imposible. |
| Horómetro | Vuelve atrás **9 veces** (S3). |
| Batería en el arranque | En 11 arranques no hay **ninguna caída** registrada; la corriente de arranque es 0 en las 25 242 lecturas. |

## c · Relaciones a modelar
| Relación | Respaldo del fabricante | Lo que falta |
|---|---|---|
| rpm → frecuencia (f = rpm·polos/120; 1500 → 50 Hz) | Física (4 polos, 50 Hz). DS93: 1500 rpm. | Nada. |
| Carga → tensión / corriente | DS93: potencia nominal (**a verificar en el PDF**). Regulación de tensión. | La carga del sitio: ver **Qy1**. |
| Carga → caudal | **DS93: 3 / 4,4 / 6,1 / 8,7 L/h a ¼ / ½ / ¾ / plena** (interpolación lineal). Campo: 3,46 L/h (DEC-REF-79 ii). | Curva en vacío o enfriamiento (hoy 30 %, sin fuente). |
| Ida, retorno y consumo neto | DS93: **alimentación máx. 40 L/h**. | **Propuesta:** ida ≈ caudal de la bomba (función de rpm, ~40 L/h a régimen) · consumo = curva de carga · retorno = ida − consumo. El caudalímetro de ida **mide la ida, no el consumo**; el consumo neto = ida − retorno, publicado por el GEN como derivado. **Falta** el caudal de la bomba vs rpm (0983-0506 o medido). |
| Caudal → tanque | Capacidad de 250 L (DEC-REF-79 i). | Nada: se integra el consumo neto, sin el retorno. |
| Presión de gasoil vs rpm y filtro | DS93: **restricción máx. 73,66 mmHg**, entrada máx. 60 °C. | Curva de presión de la bomba vs rpm; ΔP del filtro limpio y saturado. |
| Aceite vs rpm y temperatura | A040D969: parada < 180 kPa (415), aviso (143). | **Curva de presión vs rpm** (ralentí / régimen; buscar en 0983-0506 §C/§D) y caída con la temperatura. |
| Temperatura de aceite vs refrigerante | Modbus 40037 existe. | Constante térmica y diferencia de régimen. |
| Refrigerante vs carga y ambiente | Régimen 75–95 °C (DEC-REF-87). | **Constantes de tiempo** de calentamiento y enfriamiento; temperatura ambiente del sitio (hoy no existe). |
| Escape vs carga | **DS93: 600 °C standby / 550 °C prime a plena carga.** | Temperatura a carga parcial (supuesto lineal desde ~200 °C en vacío, sin fuente) y por banco. |
| Vibración sincronizada con rpm | Física: **1× = rpm/60 = 25 Hz** a 1500 rpm; **encendido (4 cil., 4 tiempos) = 2× = 50 Hz**. **ISO 10816 como criterio general, no dato del fabricante.** | Nivel de base real del C33D5 (medido); amplitudes por falla. **En 4 cilindros la desalineación (2×) coincide en frecuencia con el encendido:** para separarlas hacen falta **amplitud y forma** (relación 2×/1×, direccionalidad, fase), no solo la frecuencia. |
| Admisión y escape | **DS93: admisión máx. 2,5 kPa; contrapresión máx. 4,75 kPa.** | Curva vs caudal de aire (hoy ΔP = 0,12 × kW, sin fuente). |
| Batería en el arranque y recarga (12 V) | A040D969: códigos 441 / 1442; umbrales de DEC-REF. | **Caída típica en el arranque** (CCA de la batería, corriente del motor de arranque) y curva de carga del alternador. |
| Horómetro | PCC: Run Hours. | v1.1 V2 lo persiste; avanza solo en marcha y nunca vuelve atrás. |

## d · Origen de cada variable (DEC-SENSOR-3)
- **PowerCommand por Modbus** (consolidado en `docsRefactor/_biblioteca_campo/registros_consolidado_gef.md:36-67`,
  **a verificar contra A029X159 §3, págs. 9–48**):
  - del generador: tensión y corriente por fase, frecuencia, kW, kVA y factor de potencia;
  - del motor: batería (40035), presión de aceite (40036), temperatura de aceite (40037), refrigerante (40038), caudal
    de combustible (40041, solo con ECM), rpm (40042), arranques (40043) y horas (40044/45);
  - el estado (40011) y el código y tipo de falla (40012/13).
- **Core Wanomi (GEN):** vibración, termocuplas de escape por banco, filtro de aire, presión y retorno de combustible,
  agua en el combustible, corriente de arranque, alternador y nivel por ultrasonido.
- **Duplicados:** el GEN publica `fuel_rate`, `genset_power_kw` y `battery_voltage`, que también da la controladora.
- **DEC-SENSOR-3** (`WanomiRefactor.md:65`: «flag `source: physical | inferred | connect` obligatorio por variable»)
  **no está implementado: ninguna de las 38 variables** de las fichas Cummins (16) y GEN (22) lo tiene.

## e · Vínculo CUMMINS ↔ GEN
**Hoy no existe.** Los dos equipos solo comparten `siteId` (CR00061); ningún campo dice «son el mismo grupo». Las
reglas cruzadas los encuentran por tipo de equipo dentro del sitio, así que **con dos grupos en un sitio no se podría
saber cuál es cuál**. Para v2 hace falta un identificador de activo común en los dos equipos, más que el análisis de
un equipo lea también las variables de su activo (ej. presión de aceite de CUMMINS + vibración de GEN). Ver Qy2.

## f · Propuesta
- **Estado físico único por grupo** en el simulador (`sharedState[assetId]`), con la carga de Qy1. De ahí se derivan
  las relaciones de (c), y **cada equipo publica su vista**: la CUMMINS lo de Modbus, la GEN lo de sus sensores, cada
  uno con su ruido. Los duplicados coinciden dentro del error de cada sensor.
- **Invariantes de coherencia.** Sirven como prueba del simulador y como chequeo de sensor dañado en datos reales.

  | Tipo | Invariantes |
  |---|---|
  | Dentro de CUMMINS | f ≈ rpm·4/120 (±0,5 Hz) · aceite = 0 ⇔ rpm = 0 (tolerancia de un tick) · kW > 0 ⇒ rpm > 0 · consumo ≈ curva DS93(kW) (±15 %) · horómetro monótono · refrigerante con pendiente acotada |
  | Cruzados | vibración RMS ≈ 0 ⇔ rpm = 0 · pico de vibración ∈ {1× = rpm/60, encendido = 2× rpm/60} · caudal de ida > 0 ⇔ rpm > 0 · retorno < ida · Δtanque ≈ ∫(ida − retorno) · kW GEN ≈ kW CUMMINS · batería GEN ≈ batería CUMMINS · escape crece con la carga y cae parado |
  | Entre fuentes (Qy3) | Cada duplicado, contra su par de la otra fuente: una diferencia sostenida fuera del error de los sensores = sensor dañado. |

- **Fallas con síntomas físicos** para el banco de casos del diagnóstico (Qx7): un parámetro de degradación sobre el
  estado físico, con su tasa.
  - **Filtro de aceite saturado:** la presión baja lentamente, a igual rpm y temperatura.
  - **Filtro de gasoil saturado:** baja la presión de alimentación y sube la restricción; más saturado, pierde
    potencia (sube el escape, cae el kW máximo).
  - **Desbalanceo:** sube la vibración **1× (25 Hz)**, con el pico en rpm/60.
  - **Desalineación:** sube la **2× (50 Hz)**. **En 4 cilindros coincide con el encendido**: el simulador la marca
    con **relación 2×/1× alta y aumento direccional (radial y axial)**, no solo con la frecuencia, y el diagnóstico la
    separa por amplitud y forma.
  - **Soportes flojos:** sube la RMS en banda ancha.
  - **Inyector tapado o goteando:** escape desparejo entre bancos y frecuencia de encendido (2×) modulada; ya existe a
    medias, con los números de 6 cilindros, a corregir.
  - Cada falla marca su corrida de ensayo (v1.1 V3).

## g · Veredicto
**Viable, pero es un rediseño del motor del simulador para el grupo, no un parche.** Hoy la marcha está bien acoplada;
falta la física continua (carga, inercia, curvas) y el vínculo entre los dos equipos. Faltan además datos que hay que
sacar de los manuales cargados (DS93, 0983-0506, A029X159) o medir. Lo que no tenga fuente va «PROVISORIO»
(DEC-PRED-1, Qy4).

## h · Bloques propuestos
| Bloque | Qué | Archivos |
|---|---|---|
| **G0** | Extraer de DS93, 0983-0506 y A029X159 los números de (c) a una tabla con documento y página. Sin código. | `docsRefactor/_biblioteca_campo/c33d5_fisica.md` |
| **G1** | `assetId` en el equipo, con un nombre visible, y DEC-SENSOR-3 (`source`) en las variables de las fichas Cummins y GEN. | modelo `device.js`, `equipment_sheet.js`, `sheetValidation.js`, `devices.js`, `fichas.vue` |
| **G2** | Estado físico del grupo: carga (Qy1), rpm → frecuencia, consumo DS93, ida / retorno / neto, tanque y escape. | `lib/grupo_fisica.js` (nuevo), `sensor-engine.js`, `device.js`, pruebas |
| **G3** | Inercias térmicas, aceite vs rpm y temperatura, batería en el arranque, vibración sincronizada con rpm (**1× = rpm/60, encendido = 2× rpm/60 en 4 cilindros**; corrige los 75 Hz). | `lib/grupo_fisica.js`, `sensor-engine.js`, pruebas |
| **G4** | Invariantes como chequeo del supervisor de calidad (sensor dañado, incluido el de entre fuentes de Qy3), con su prueba sobre el simulador. | `qa/checks/coherencia.js` (nuevo), `qa/lib/…`, pruebas |
| **G5** | Fallas con síntomas físicos para el banco del diagnóstico. **Desalineación y encendido** se separan por amplitud y forma (2×/1×, direccionalidad), no por frecuencia. | `lib/grupo_fisica.js`, catálogo de escenarios en `sensor-engine.js` |

## 8 · Firmas de Franco (2026-11-29), para la spec de v1.2
| # | Firma |
|---|---|
| Qy1 | **Carga del grupo** = carga DC de los Eltek ÷ rendimiento del rectificador + **carga AC base configurable** (aires). **En el ejercicio semanal con red presente el grupo corre en vacío**, salvo que el ensayo transfiera carga. **Hay que tenerlo en cuenta para la banda habitual:** el ejercicio en vacío no se mezcla con marcha bajo carga (estado de carga en la banda o banda separada; a definir en la spec). |
| Qy2 | **`assetId` explícito en los dos equipos.** En pantalla, un nombre visible («Grupo 1»), nunca el ID. |
| Qy3 | **Los duplicados se publican los dos**, cada uno con su `source`, y se usan para el **invariante entre fuentes** (sensor dañado). |
| Qy4 | **Se aceptan valores PROVISORIO marcados, pero G0 primero.** |
| Qy5 | **DEC-SENSOR-3 ahora para las fichas Cummins y GEN**; las demás, después. |
| Qy6 | **v1.2 va después de v1.1.** |
