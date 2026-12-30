# Arq-Copy — Planilla de Sueldos

Aplicación **estática** (sin build, sin servidor) para calcular planillas de
sueldo en Perú según la normativa vigente: sueldo mínimo **S/ 1,230**,
jornada de **8 h diarias / 30 días al mes**, horas extras al **25 %** (primeras
2 h) y al **35 %** (a partir de la 3.ª), y descuentos de **AFP (11,37 %)** u
**ONP (13 %)** sobre el sueldo base.

## Cómo usarla

Doble clic en `index.html`. No necesita servidor, ni npm, ni compilar.

```
01 Datos del empleado   → nombre, mes, año, seguro, sueldo base, día de inicio
02 Registro asistencia  → horas de entrada/salida por día
03 Descuentos           → adelantos y consumos
04 Boleta de pago       → cálculo e impresión / PDF
```

### Sueldo base variable en el tiempo

En el paso 01 se puede editar el **sueldo base del mes** (default: S/ 1,230, el mínimo vigente). Se aplica a todos los empleados del mismo período y se persiste con cada avance (guardar/cargar/exportar/importar). Al cambiarlo se recalcula automáticamente:

- el **valor hora** (`sueldo base ÷ 30 ÷ 8`),
- el **sueldo base máximo** del período (Regla 1),
- el **sueldo proporcional** (Regla 3),
- la **base del descuento AFP/ONP**.

Las reglas de cálculo (Reglas 1-3, extras al 25 % / 35 %, AFP 11.37 % / ONP 13 %) **no se modifican**; solo varía el monto de entrada.

## Estructura

```
index.html               UI de los 4 pasos
style.css                estilos de la app
favicon.svg / favicon.ico icono de marca, vectorial y multirresolución
css/print.css            estilos solo para imprimir (van dentro del iframe)
js/
  constants.js           constantes legales y tablas
  lib/fechas.js          getDiasEnMes, getDiasHabiles, esFinDeSemana
  lib/formato.js         fmtSol, fmtHrs, fmtResumenHoras
  lib/validacion.js      validación de formularios y avances importados
  core/asistencia.js     barrido único de la tabla, totales y resumen
  core/sueldo.js         cálculo de sueldo (Reglas 1-3)
  ui/form.js             cabecera del formulario (Paso 1)
  ui/componentes.js      iconos y componentes de presentación reutilizables
  ui/interfaz.js         navegación, accesibilidad y estados visuales
  ui/tabla.js            tabla de asistencia (Paso 2)
  ui/descuentos.js       descuentos adicionales (Paso 3)
  ui/ejemplos.js         ejemplo y limpiar
  ui/boleta.js           boleta de pago e impresión (Paso 4)
  store/avances.js       persistencia localStorage + export/import JSON
  main.js                arranque y delegación de eventos
tests/
  unit/*.test.js         pruebas unitarias (node --test, sin dependencias)
  harness/golden.js      golden master de 16 escenarios
  harness/delegacion.js  pruebas de los data-action (jsdom)
  ui/interfaz.test.js    navegación, vista previa y accesibilidad (jsdom)
  fixtures/golden.json   salidas esperadas
```

### Nota de diseño: scripts clásicos, no módulos ES

`index.html` carga **scripts clásicos en orden**, no `<script type="module">`.
Los módulos ES están bloqueados por CORS cuando el archivo se abre con
`file://`, así que obligarían a servir la app por HTTP para poder abrirla con
doble clic. Los nombres viven en el scope global; la separación por carpetas y
el prefijo de dominio de cada archivo evitan colisiones.

Tampoco hay atributos `on*` en línea: todos los eventos se delegan en
`document` desde `ACCIONES{}` en `js/main.js` mediante `data-action`.

## Reglas de cálculo

| | Condición | Resultado |
|---|---|---|
| **Regla 1** | Jornada completa, sin faltas | Sueldo base S/ 1,230 + horas extras |
| **Regla 2** | Faltas cubiertas por horas extras | Sueldo completo; las extras usadas **no** se pagan |
| **Regla 3** | Faltas sin cobertura | Sueldo proporcional: `(horas efectivas / horas reglamentarias) × base` |

Las extras se aplican en orden decreciente de costo (35 % primero, luego 25 %).

**Invariante** (`js/core/asistencia.js`): cada día aporta exactamente 8 h a
uno de dos acumuladores, por lo que `horasBase + deficitBruto === horasRegla`
siempre. Todas las proyecciones (tabla, resumen, stats y boleta) derivan del
mismo barrido único, así que no pueden divergir entre sí.

## Tests

```bash
npm install        # solo la primera vez (jsdom, para las pruebas de UI)
npm test           # unit + golden + delegación + interfaz
```

| Script | Qué hace | Dependencias |
|---|---|---|
| `npm run test:unit` | 56 pruebas con `node --test` | ninguna |
| `npm run test:golden` | 16 escenarios contra `tests/fixtures/golden.json` | jsdom |
| `npm run test:ui` | 38 comprobaciones de `data-action` y persistencia | jsdom |
| `npm run test:design` | 38 pruebas de interfaz, cálculo, importación, impresión y accesibilidad | jsdom |
| `npm run golden:capture` | regenera los fixtures (revisar el diff) | jsdom |
| `npm run golden:capture:ui` | regenera presentación, bloqueando cambios en los cálculos | jsdom |
| `npm run golden:capture:copy` | actualiza textos, conservando cifras y resultados del motor | jsdom |

Los tests unitarios cargan el bundle real `js/*.js` en un contexto `vm` de
Node con un DOM falso, así que siempre ejercitan el mismo código que corre en
el navegador.

## Validación y cambios de período

- Al cambiar mes/año, «Generar días» pide confirmación y reinicia la asistencia
  solo después de aceptarla. Para cambiar el rango del contrato dentro del mismo
  mes, conserva los registros de las mismas fechas y crea los días nuevos.
- La boleta no se calcula ni se imprime con encabezados, horarios o importes
  inválidos. Los días Trabajados sin horario quedan pendientes; Libre y Feriado
  no requieren entrada ni salida.
- El contrato que cubre todo el mes paga el sueldo base mensual completo,
  aunque el calendario tenga 28, 29, 30 o 31 días. Para períodos parciales:
  `base mensual − (base mensual ÷ 30 × días fuera del contrato)`. Las faltas
  dentro del contrato mantienen su descuento por horas vigente.
- Una boleta visible se marca como desactualizada al editar sus datos. Hay que
  regenerarla antes de imprimir. El aviso no altera los cálculos.
- Importar valida el archivo completo antes de aplicarlo. Conserva horarios
  vacíos y rechaza estructuras inválidas sin sustituir el registro actual.
- Exportar sigue permitido para guardar un borrador incompleto; ese archivo no
  incluye un cálculo que pudiera parecer válido.

## Interfaz y sistema de diseño

El diseño utiliza azul marino, verde petróleo y neutros, con navegación lateral
responsive, formularios agrupados y tarjetas de bruto, aporte, descuentos y neto.
La tabla conserva sus ocho columnas y sus totales alineados al desplazarse.
La boleta tiene estilos separados para pantalla y PDF, sin modificar sus importes.

Los tokens visuales, componentes y pautas de accesibilidad se documentan en
[`docs/DISENO.md`](docs/DISENO.md). No se añadieron dependencias de producción.
Los criterios editoriales y de consulta secundaria se recogen en
[`docs/MICROCOPY.md`](docs/MICROCOPY.md).

## Limitaciones conocidas

- `js/store/avances.js` contiene un clúster de persistencia en `localStorage`
  (`guardarAvance`, `abrirModalCargar`, `cargarAvance`, `borrarAvance`, …) que
  **no tiene botones** en `index.html`: es código alcanzable solo por
  programación, no por la UI. Solo `mostrarStatus` está en uso (lo llaman
  exportar/importar). Cada avance ahora guarda `sueldoBase`; los avances
  antiguos que no lo traigan usan el default S/ 1,230 sin romper.
- La navegación de secciones se habilita al generar los días del mes.

## Restaurar

Antes de refactorizar se creó el tag `backup-antes-refactor` y la rama
`backup` sobre el último estado original.

```bash
git switch backup            # o: git switch backup-antes-refactor
```
