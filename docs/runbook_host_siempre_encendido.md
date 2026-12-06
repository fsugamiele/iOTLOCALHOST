# Runbook — máquina siempre encendida (spec_simulador_v1_1 V1 · Qv1)

## Por qué
La plataforma de desarrollo y el piloto corren en una sola máquina Windows con Docker Desktop sobre WSL 2. En 60 días
(medido el 2026-11-29) hubo **24 huecos de datos que suman 32,1 días (53 %)**, con **todo detenido a la vez**: Mongo,
EMQX, `node`, el motor y el simulador. La mayoría empezaba de noche (23:00–03:00) y terminaba a media mañana.

No es el simulador. Desde DEC-REF-109 el simulador es un contenedor con `restart: always` y vuelve a publicar en unos
5 min. **Es la máquina que se suspende, se apaga o se reinicia y no vuelve a levantar Docker sola.**

Mientras la máquina está detenida, las reglas no evalúan, no hay alarmas y el análisis sale sobre menos tiempo. El
simulador pasa al Hub cuando exista; hasta entonces vale este runbook.

## Checklist (Windows)
1. **Energía.** Panel de control › Opciones de energía (o Configuración › Sistema › Inicio/apagado y suspensión):
   - con corriente: **Suspender: Nunca** y **Hibernar: Nunca**;
   - en una notebook: **Al cerrar la tapa: No hacer nada**;
   - desactivar «Inicio rápido» si la máquina se apaga a veces.
2. **Docker Desktop.** Settings › General: **«Use the WSL 2 based engine»** activado.
3. **Que Docker arranque sin que nadie inicie sesión.** Es la parte importante: hoy Docker Desktop arranca al
   iniciar sesión, y después de un corte de luz nadie la inicia.
   - **Recomendado:** una **tarea programada** del Programador de tareas con el disparador **«Al iniciar el
     sistema»**, que ejecute Docker Desktop (o el servicio de Docker) con la opción «Ejecutar tanto si el usuario
     inició sesión como si no». Alternativa equivalente: un motor Docker que corra como servicio, sin sesión
     iniciada.
   - **Último recurso:** el **inicio de sesión automático de Windows**. **Advertencia: deja la PC sin contraseña**
     para cualquiera que tenga acceso físico. Usarlo solo si lo anterior no funciona, y con la máquina en un lugar
     cerrado.
4. **Actualizaciones de Windows.** Configurar «Horas activas» para que no reinicie sola de madrugada. Después de
   una actualización, comprobar que el punto 3 siga funcionando.
5. **UPS (recomendada).** Una UPS evita la mayoría de los cortes cortos. La autonomía mínima se define midiendo el
   consumo de la máquina; con que cubra los cortes habituales de la zona alcanza, porque el punto 3 resuelve los
   largos.

## Cómo verificar
- `docker ps`: todos los contenedores con el mismo «Up» (si se reinició la máquina, todos muestran la misma hora).
- Supervisor de calidad (`/admin/calidad`): el hallazgo **«Cobertura baja»** aparece cuando un sitio tuvo datos menos
  del 80 % de las últimas 24 h. **Avisa después:** si la máquina se apaga, el supervisor también se detiene, y el
  hallazgo aparece al volver, con el mayor hueco de la ventana.
- En WSL, `uptime -s`: desde cuándo está levantada la máquina virtual.

## Si igual hay huecos
- Ver la hora del corte: `docker inspect -f '{{.State.StartedAt}}' node mongo emqx` (si todos arrancaron juntos, fue
  la máquina).
- Si el simulador no publica con el resto sano, ver `docs/runbook_emqx_saver.md` y la nota de recuperación del
  simulador (DEC-REF-109).
