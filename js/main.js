/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   ARRANQUE Y DELEGACIÓN DE EVENTOS
   ============================================================ */

/* Mapeo data-action -> handler. Ningún elemento del DOM lleva
   atributos on* en línea: todos los eventos se delegan en document
   desde este archivo, así el HTML sigue siendo HTML puro. */
const ACCIONES = {
  click: {
    'generar-dias':      () => generarDias(),
    'llenar-ejemplo':    () => llenarEjemplo(),
    'limpiar':           () => limpiarTodo(),
    'calcular':          () => manejarCalcular(),
    'imprimir':          () => imprimirBoleta(),
    'agregar-descuento': () => agregarDescuento(),
    'del-descuento':     (el) => eliminarDescuento(+el.dataset.id),
    'exportar':          () => exportarAvance(),   // exportar SIEMPRE se permite (campos pueden estar vacíos temporalmente)
    'cargar-avance':     (el) => cargarAvance(+el.dataset.id),
    'borrar-avance':     (el) => borrarAvance(+el.dataset.id),
  },
  input: {
    'seguro-input':      () => actualizarInfoSeguro(),
    'dia-inicio-input':  () => actualizarInfoDiaInicio(),
    'sueldo-base-input': () => actualizarInfoSueldoBase(),
    'dia-fin-input':     () => actualizarInfoDiaInicio(),
    'dia-libre-input':   () => actualizarInfoDiaInicio(),
    'almuerzo-defecto-input': () => actualizarInfoSueldoBase(),
    'entrada-defecto-input':  () => {},
    'salida-defecto-input':   () => {},
    'campo-dia':         (el) => onCampoChange(+el.dataset.dia),
    'desc-input':        () => actualizarTotalDescuentos(),
  },
  change: {
    'seguro-change':     () => actualizarInfoSeguro(),
    'replicar-toggle':   () => replicarHorario(null),
    'estado-change':     (el) => onEstadoChange(+el.dataset.dia),
    'importar':          (el, ev) => importarAvance(ev),
  },
};

function delegar(tipo, ev) {
  // closest(): el data-action puede estar en un botón cuyo hijo
  // (svg, span) fue el target real del click.
  const el = ev.target.closest ? ev.target.closest('[data-action]') : null;
  if (!el) return;
  const handler = ACCIONES[tipo][el.dataset.action];
  if (handler) handler(el, ev);
}

['click', 'input', 'change'].forEach(tipo => {
  document.addEventListener(tipo, (ev) => delegar(tipo, ev));
});

/* ============================================================
   VALIDACIÓN DE HORARIOS PENDIENTES
   Devuelve la lista de días marcados "Trabajado" sin horario completo.
   ============================================================ */
function obtenerDiasSinHorario() {
  const { diaInicio, diaFin } = readState();
  const total = getDiasEnMes(readState().mes, readState().anio);
  const diasFin = diaFin || total;
  const faltantes = [];

  for (let d = diaInicio; d <= diasFin; d++) {
    const estado = document.getElementById(`estado_${d}`)?.value || ESTADO_TRABAJADO;
    if (estado !== ESTADO_TRABAJADO) continue;
    const ent = document.getElementById(`entrada_${d}`)?.value;
    const sal = document.getElementById(`salida_${d}`)?.value;
    if (!ent || !sal || ent >= sal) faltantes.push(d);
  }
  return faltantes;
}

/* Muestra u oculta el banner de error de campos pendientes */
function actualizarBannerCamposPendientes() {
  const faltantes = obtenerDiasSinHorario();
  let banner = document.getElementById('bannerCamposPendientes');
  if (faltantes.length > 0) {
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'bannerCamposPendientes';
      banner.className = 'seguro-info';
      banner.style.background = 'var(--danger-bg)';
      banner.style.borderColor = 'var(--danger)';
      banner.style.color = 'var(--danger)';
      const btnCalcular = document.querySelector('[data-action="calcular"]');
      btnCalcular?.parentNode?.insertBefore(banner, btnCalcular.parentNode.firstChild);
    }
    banner.innerHTML = `
      <span class="seguro-icon">⚠</span>
      <span>Faltan campos por completar — días: ${faltantes.join(', ')}</span>
    `;
    banner.style.display = 'flex';
  } else if (banner) {
    banner.style.display = 'none';
  }
  return faltantes;
}

/* Manejador del botón Calcular: bloquea si hay campos vacíos */
function manejarCalcular() {
  const faltantes = actualizarBannerCamposPendientes();
  if (faltantes.length > 0) {
    // Mostrar mensaje de error y enfocar el primer campo faltante
    const primerDia = faltantes[0];
    const entEl = document.getElementById(`entrada_${primerDia}`);
    const salEl = document.getElementById(`salida_${primerDia}`);
    const target = (!entEl?.value || !salEl?.value || entEl.value >= salEl.value) ? (entEl || salEl) : null;
    target?.focus?.();
    return; // no generar boleta
  }
  // Ocultar banner si estaba visible y continuar con el cálculo
  const banner = document.getElementById('bannerCamposPendientes');
  if (banner) banner.style.display = 'none';
  calcularYMostrar();
}

/* ============================================================
   INICIALIZACIÓN
   ============================================================ */
(function init() {
  // Poblar selector de años
  const selectAnio = document.getElementById('anio');
  for (let y = 2026; y <= 2126; y++) {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = y;
    if (y === 2026) opt.selected = true;
    selectAnio.appendChild(opt);
  }

  // Seleccionar mes actual
  document.getElementById('mes').value = new Date().getMonth();

  // Info inicial
  actualizarInfoSeguro();
  actualizarInfoDiaInicio();
  actualizarInfoSueldoBase();
})();