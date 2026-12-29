# Sistema visual de Arq-Copy

## Alcance

La aplicación conserva HTML, CSS y scripts clásicos: se puede abrir mediante
`file://`, sin compilación, framework ni dependencias nuevas. El rediseño no
modifica el motor de asistencia, las fórmulas, las tasas ni la persistencia.

## Lenguaje visual

- **Estructura:** navegación lateral, contexto del período, vista previa
  financiera y las cuatro secciones de trabajo existentes.
- **Jerarquía:** sueldo bruto, aporte AFP/ONP, descuentos adicionales y neto.
  El detalle de horas sigue disponible en el resumen y en la boleta.
- **Tipografía:** DM Sans con alternativas locales del sistema. Los importes
  usan cifras tabulares; la aplicación también funciona sin conexión a Google Fonts.
- **Espaciado:** escala de 4 px, tarjetas con bordes de 7–12 px, sombras discretas.
- **Iconografía:** SVG local de trazo consistente, sin librerías de iconos.
- **Estados:** etiquetas explícitas además del color. Libre se representa en
  verde, Feriado en ámbar y los errores en rojo.

### Tokens principales (`style.css`)

| Token | Valor | Uso |
|---|---|---|
| `--navy` | `#142337` | Navegación y texto destacado |
| `--blue` | `#0c7169` | Acción principal, verde petróleo |
| `--bg` | `#f5f7fa` | Fondo de trabajo |
| `--card` | `#ffffff` | Formularios y tarjetas |
| `--text` | `#172b42` | Texto principal |
| `--muted` | `#5d6c7e` | Texto secundario |
| `--danger` | `#b42335` | Errores y descuentos |
| `--focus` | `#287bc0` | Foco de teclado |

`--space-*`, `--font-size-*`, `--radius-*` y `--shadow-*` permiten mantener
consistentes los componentes sin añadir estilos en línea.

## Componentes y responsabilidades

- `index.html`: estructura semántica, navegación, campos y estados vacíos.
- `js/ui/componentes.js`: iconos, tarjetas estadísticas y presentación de los
  resultados financieros que entrega el motor. No recalcula importes.
- `js/ui/interfaz.js`: menú responsive, gestión de foco, período visible,
  disponibilidad de la navegación y estado de carga al importar.
- `js/ui/tabla.js`: conserva los cálculos existentes; sus plantillas añaden
  nombres accesibles y reutilizan las tarjetas de presentación.
- `js/ui/boleta.js`: conserva la información y los resultados; usa clases en
  lugar de estilos de pantalla incrustados en el documento.
- `css/print.css`: presentación independiente de la boleta en A4.

## Responsive y accesibilidad

- Desde 1024 px, navegación lateral fija; por debajo, panel desplegable.
- El panel móvil aísla el fondo con `inert`, contiene el foco, se cierra con
  Escape y devuelve el foco al botón de apertura.
- Formularios y tarjetas pasan a dos columnas en tablet y móvil.
- La tabla mantiene sus ocho columnas: tiene desplazamiento propio, encabezado
  y totales fijos. Los totales siguen dentro de la misma tabla para conservar
  su alineación.
- Acceso directo al contenido, encabezados jerárquicos, etiquetas asociadas,
  foco visible, `aria-invalid`, alertas y notificaciones accesibles.
- Importar utiliza un botón nativo operable por teclado; la carga se anuncia
  con `aria-busy` y un indicador de progreso indeterminado.
- Se respeta la preferencia de movimiento reducido en navegación y CSS.

## Verificación y publicación

```sh
npm test
npm run golden:capture:ui
```

La segunda orden permite actualizar las capturas de presentación **solo si**
los escenarios conservan configuración, textos informativos, asistencia,
resultados de sueldo, resumen y horas por fila. No sustituye la revisión
visual en navegador a distintas resoluciones.

Al publicar cambios de CSS o JavaScript, renovar conjuntamente el parámetro
`v` de los recursos en `index.html`. La hoja de impresión lleva su versión
en `js/ui/boleta.js` para evitar reutilizar archivos antiguos en caché.
