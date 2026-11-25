#!/usr/bin/env python3
"""F1 · Registra en el corpus la decisión «Análisis de equipo + documentación en Ficha».
Uso (desde la raíz del repo):
  python3 tools/corpus/registrar_dec_analisis.py --esperado DEC-REF-NNN            → simulación
  python3 tools/corpus/registrar_dec_analisis.py --esperado DEC-REF-NNN --aplicar  → escribe
--esperado = última DEC-REF que hoy figura como fila en §5 (valor de base). Si no coincide, se detiene.
El número nuevo es el mayor DEC-REF usado en TODO el repo (docs/, docsRefactor/, tools/, app/, qa/
y mensajes de git) + 1: hay DEC-REF citadas en la bitácora que no tienen fila en §5 (deuda de corpus).
Inserta UNA fila nueva al final de la tabla §5 (append-only: no toca filas existentes)."""
import argparse, datetime, pathlib, re, subprocess, sys

CORPUS = pathlib.Path('docsRefactor/WanomiRefactor.md')

DECISION = (
    "**Análisis de equipo + documentación del fabricante en Ficha (Franco, 2026-11-24/25; spec "
    "`docsRefactor/Software/spec_analisis_equipos.md`).** Arranca con grupo electrógeno + controladora "
    "(Cummins C33D5 · PowerCommand 1.1, CR00061). "
    "**Qa1:** pestaña nueva «Análisis» en Histórico; dentro, botón «Análisis gráfico» que abre el gráfico actual "
    "con las mismas funciones + selección múltiple de equipos (comparar variables de un equipo o entre equipos). "
    "**Qa2:** 3D propio con render profesional (envolvente real de la hoja de datos, nodos `<sección>__<pieza>`) + "
    "despiece 2D real del manual de partes; la geometría CAD del fabricante se suma si alguien con Revit exporta el .rfa. "
    "**Qa3:** todo lo extraído de un manual queda en borrador y requiere revisión humana antes de publicarse. "
    "**Qa4:** PDF y catálogos viven en el servidor central; al Hub bajan solo derivados (perfil, umbrales). "
    "**Qa5:** banda habitual = p5–p95 de 30 días en marcha, dibujada aparte de la del fabricante; nunca la reemplaza sin firma. "
    "**Qa7:** MTBF visible solo con ≥ 5 fallas definidas, sobre horas de motor; si no, «datos insuficientes (N de 5)»; "
    "vida restante fuera de la v1. "
    "**Qa8 (regla de Franco):** la ficha es donde todo nace — un equipo se crea eligiendo una ficha existente o creando "
    "una; la ficha determina modelo y controladora y exige la documentación del fabricante. "
    "**Qa9:** modelo y serie se leen de la controladora (Modbus 43033–43064, A029X159 §12, a verificar sobre el PDF); "
    "mientras tanto los carga el instalador. **Qa10:** fallas frecuentes calculadas por Wanomi desde la falla activa "
    "(40012/40013); Modbus no trae historial. **Qa11:** tipo «Modelo 3D» en Manuales acepta .glb e .ifc (convertido en "
    "servidor con IfcOpenShell); .rfa se convierte afuera. "
    "**Qa12:** tres niveles — Ficha (tipo: variables y límites genéricos) → Modelo (documentación obligatoria: hoja de "
    "datos + manual de controladora; partes y 3D optativos con marca «documentación incompleta») → Controladora (perfil); "
    "fichas existentes quedan «documentación pendiente» sin bloquear equipos. "
    "**Kit de visita:** colección propia, estados borrador → enviado → usado, PDF/CSV, N° de parte copiado al armar. "
    "**Pendiente de firma:** Qa6 (cálculo al abrir + caché)."
)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--esperado', required=True, help='última DEC-REF presente hoy en §5')
    ap.add_argument('--aplicar', action='store_true')
    a = ap.parse_args()

    text = CORPUS.read_text(encoding='utf-8')
    lines = text.split('\n')
    rows = [i for i, l in enumerate(lines) if re.match(r'^\| DEC-REF-\d+ \|', l)]
    if not rows:
        sys.exit('ERROR: no encontré filas DEC-REF en §5.')
    ids = [int(re.match(r'^\| DEC-REF-(\d+) \|', lines[i]).group(1)) for i in rows]
    ultimo = max(ids)
    if f'DEC-REF-{ultimo}' != a.esperado:
        sys.exit(f'DETENIDO: la última DEC-REF es DEC-REF-{ultimo}, no {a.esperado}. Revisar antes de seguir.')
    usados = set(ids)
    for carpeta in ['docs', 'docsRefactor', 'tools', 'app/api', 'qa']:
        p = pathlib.Path(carpeta)
        if not p.exists():
            continue
        for f in p.rglob('*'):
            if f.is_file() and f.suffix in ('.md', '.js', '.json', '.txt', '.html', '.py') and 'node_modules' not in f.parts:
                try:
                    usados.update(int(n) for n in re.findall(r'DEC-REF-(\d+)', f.read_text(encoding='utf-8', errors='ignore')))
                except OSError:
                    pass
    log = subprocess.run(['git', 'log', '--all', '--format=%B'], capture_output=True, text=True).stdout
    usados.update(int(n) for n in re.findall(r'DEC-REF-(\d+)', log))
    nuevo = max(usados) + 1
    fuera = sorted(n for n in usados if n > ultimo)
    if fuera:
        print(f'AVISO: DEC-REF citadas en el repo sin fila en §5: {fuera} (deuda de corpus, se registra aparte).')
    fila = f'| DEC-REF-{nuevo} | {datetime.date.today().isoformat()} | {DECISION} |'
    pos = max(rows)  # inserta después de la última fila de la tabla
    print(f'Última DEC-REF: DEC-REF-{ultimo} (línea {pos + 1}). Nueva: DEC-REF-{nuevo}.')
    print('Fila a insertar (primeros 300 caracteres):\n  ' + fila[:300] + '…')
    if not a.aplicar:
        print('\nSimulación: no se escribió nada. Repetir con --aplicar.')
        return
    lines.insert(pos + 1, fila)
    CORPUS.write_text('\n'.join(lines), encoding='utf-8')
    print(f'Escrito: {CORPUS} (+1 fila).')


if __name__ == '__main__':
    main()
