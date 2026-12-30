'use strict';

/* ============================================================
   GUARDAR / CARGAR AVANCE
   Persiste en localStorage bajo la clave 'arqcopy_avances'.
   Cada avance incluye: nombre, mes, año, seguro y los valores
   de entrada/salida/almuerzo de cada día.
   ============================================================ */
const STORAGE_KEY = 'arqcopy_avances';

function obtenerAvancesGuardados() {
  try {
    const lista = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(lista) ? lista.filter(item => item && typeof item === 'object' && !Array.isArray(item)) : [];
  } catch {
    return [];
  }
}

function guardarAvancesEnStorage(lista) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
}

/* Guarda el estado actual */
function guardarAvance() {
  const { nombre, mes, anio, seguro, sueldoBase, diaInicio, diaFin, almuerzoDefecto, entradaDefecto, salidaDefecto } = readState();
  const filas   = document.querySelectorAll('#tbodyDias tr[data-dia]');

  if (!filas.length) {
    mostrarStatus('Genera los días antes de guardar.', true);
    return;
  }

  // Capturar valores de cada fila (incluye estado)
  const dias = [];
  filas.forEach(fila => {
    const d = parseInt(fila.dataset.dia);
    dias.push({
      dia:      d,
      estado:   document.getElementById(`estado_${d}`)?.value || 'trabajado',
      entrada:  document.getElementById(`entrada_${d}`)?.value  || '',
      salida:   document.getElementById(`salida_${d}`)?.value   || '',
      almuerzo: document.getElementById(`almuerzo_${d}`)?.value ?? '',
    });
  });

  // Capturar descuentos adicionales
  const descuentos = [];
  document.querySelectorAll('.descuento-item').forEach(item => {
    const id = item.id.replace('descItem_', '');
    descuentos.push({
      concepto: document.getElementById(`descConcepto_${id}`)?.value || '',
      monto:    document.getElementById(`descMonto_${id}`)?.value   || '0',
    });
  });

  const avance = {
    id:             Date.now(),
    nombre:         nombre || '(Sin nombre)',
    mes,
    anio,
    seguro,
    sueldoBase,
    diaInicio,
    diaFin,
    almuerzoDefecto,
    entradaDefecto,
    salidaDefecto,
    dias,
    descuentos,
    guardadoEn: new Date().toLocaleString('es-PE'),
  };

  const lista = obtenerAvancesGuardados();
  // Reemplazar si ya existe uno con mismo nombre+mes+año
  const idx = lista.findIndex(a => a.nombre === avance.nombre && a.mes === mes && a.anio === anio);
  if (idx >= 0) {
    lista[idx] = avance;
  } else {
    lista.unshift(avance); // más reciente primero
  }

  guardarAvancesEnStorage(lista);
  mostrarStatus('Avance guardado.');
}

/* Muestra el mensaje de estado bajo los botones */
function mostrarStatus(msg, esError = false) {
  const el = document.getElementById('saveStatus');
  if (!el) return;
  el.textContent = msg;
  el.style.color = esError ? 'var(--danger)' : 'var(--success)';
  el.classList.add('visible');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('visible'), 3500);
}

/* Respaldo transaccional en memoria, únicamente mientras se aplica un archivo.
   No añade guardado automático ni cambia el formato de los avances. */
function capturarVistaAvance() {
  const regiones = ['tbodyDias', 'listaDescuentos', 'statsGrid', 'boletaContainer', 'bannerValidacion'];
  const visuales = ['stepAsistencia', 'stepDescuentos', 'stepResumen', 'btnEjemplo', 'descuentoTotalRow', 'bannerCamposPendientes', 'bannerValidacion', 'avisoBoletaDesactualizada', 'sueldoBaseInfo', 'diaInicioInfo', 'seguroInfo'];
  const textos = ['labelPeriodo', 'descuentoTotalVal', 'sueldoBaseInfoText', 'diaInicioInfoText', 'seguroInfoText', 'resumenBruto', 'resumenSeguro', 'resumenDescuentos', 'resumenNeto', 'resumenSeguroNota'];
  return {
    regiones: regiones.map(id => [id, document.getElementById(id).innerHTML]),
    controles: [...document.querySelectorAll('#contenido input:not([type="file"]), #contenido select')].map(el => ({
      id: el.id, valor: el.value, disabled: el.disabled, className: el.className,
      ariaInvalid: el.getAttribute('aria-invalid'), errorValidacion: el.getAttribute('data-error-validacion'),
    })),
    visuales: visuales.map(id => { const el = document.getElementById(id); return { id, estilo: el?.getAttribute('style'), oculto: el?.hidden }; }),
    textos: textos.map(id => [id, document.getElementById(id)?.textContent]),
    dataset: { ...document.getElementById('tbodyDias').dataset },
    registros: [...registrosPeriodo].map(([fecha, registro]) => [fecha, { ...registro }]),
    contador: descuentoIdCounter,
    firma: firmaBoletaGenerada,
  };
}

function restaurarVistaAvance(vista) {
  vista.regiones.forEach(([id, html]) => { document.getElementById(id).innerHTML = html; });
  vista.controles.forEach(({ id, valor, disabled, className, ariaInvalid, errorValidacion }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.value = valor;
    el.disabled = disabled;
    el.className = className;
    if (ariaInvalid == null) el.removeAttribute('aria-invalid'); else el.setAttribute('aria-invalid', ariaInvalid);
    if (errorValidacion == null) el.removeAttribute('data-error-validacion'); else el.setAttribute('data-error-validacion', errorValidacion);
  });
  vista.visuales.forEach(({ id, estilo, oculto }) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (estilo == null) el.removeAttribute('style'); else el.setAttribute('style', estilo);
    el.hidden = oculto;
  });
  vista.textos.forEach(([id, texto]) => { const el = document.getElementById(id); if (el) el.textContent = texto; });
  const tbody = document.getElementById('tbodyDias');
  Object.keys(tbody.dataset).forEach(clave => { delete tbody.dataset[clave]; });
  Object.assign(tbody.dataset, vista.dataset);
  registrosPeriodo.clear();
  vista.registros.forEach(([fecha, registro]) => registrosPeriodo.set(fecha, registro));
  descuentoIdCounter = vista.contador;
  firmaBoletaGenerada = vista.firma;
  actualizarEstadoBoleta();
}

function aplicarAvanceValidado(avance) {
  const vista = capturarVistaAvance();
  try {
    const campos = {
      nombreEmpleado: avance.nombre === '(Sin nombre)' ? '' : avance.nombre,
      mes: avance.mes, anio: avance.anio, seguro: avance.seguro, sueldoBase: avance.sueldoBase,
      diaInicio: avance.diaInicio, diaFin: avance.diaFin,
      almuerzoDefecto: avance.almuerzoDefecto, entradaDefecto: avance.entradaDefecto, salidaDefecto: avance.salidaDefecto,
    };
    Object.entries(campos).forEach(([id, valor]) => { document.getElementById(id).value = valor; });
    reiniciarRegistrosPeriodo();
    document.getElementById('tbodyDias').innerHTML = '';
    document.getElementById('listaDescuentos').innerHTML = '';
    document.getElementById('boletaContainer').innerHTML = '';
    firmaBoletaGenerada = null;
    descuentoIdCounter = 0;
    if (!generarDias()) throw new Error('No se pudo crear el período del avance.');
    // Un día ausente del archivo es un registro pendiente, nunca una jornada inventada.
    for (let dia = avance.diaInicio; dia <= avance.diaFin; dia++) {
      document.getElementById(`entrada_${dia}`).value = '';
      document.getElementById(`salida_${dia}`).value = '';
      document.getElementById(`almuerzo_${dia}`).value = '';
    }
    avance.dias.forEach(item => {
      registrosPeriodo.set(fechaDeDia(avance, item.dia), { estado: item.estado, entrada: item.entrada, salida: item.salida, almuerzo: item.almuerzo });
      const estado = document.getElementById(`estado_${item.dia}`);
      if (!estado) return;
      estado.value = item.estado;
      document.getElementById(`entrada_${item.dia}`).value = item.entrada;
      document.getElementById(`salida_${item.dia}`).value = item.salida;
      document.getElementById(`almuerzo_${item.dia}`).value = item.almuerzo;
    });
    for (let dia = avance.diaInicio; dia <= avance.diaFin; dia++) onEstadoChange(dia, false);
    avance.descuentos.forEach(({ concepto, monto }) => {
      agregarDescuento();
      document.getElementById(`descConcepto_${descuentoIdCounter}`).value = concepto;
      document.getElementById(`descMonto_${descuentoIdCounter}`).value = monto;
    });
    actualizarInfoDiaInicio();
    actualizarInfoSueldoBase();
    actualizarTotalDescuentos();
    mostrarErroresFormulario(obtenerErroresFormulario());
    if (!obtenerErroresFormulario().length && !obtenerDiasSinHorario().length) calcularYMostrar();
    return true;
  } catch (error) {
    restaurarVistaAvance(vista);
    throw error;
  }
}

/* Abre el modal con la lista de avances guardados */
function abrirModalCargar() {
  const lista      = obtenerAvancesGuardados();
  const modal      = document.getElementById('modalCargar');
  const contenedor = document.getElementById('listaAvances');

  if (!lista.length) {
    contenedor.innerHTML = `
      <div class="modal-empty">
        <div class="modal-empty-icon">${iconoUI('documento')}</div>
        <p>Sin avances guardados.</p>
      </div>`;
  } else {
    contenedor.innerHTML = lista.map(a => `
      <div class="avance-item" id="avItem_${a.id}">
        <div class="avance-info">
          <span class="avance-nombre">${escaparHTML(a.nombre)}</span>
          <span class="avance-meta">${escaparHTML(MESES[a.mes])} ${escaparHTML(a.anio)} &nbsp;·&nbsp; ${escaparHTML(a.guardadoEn)}</span>
        </div>
        <button class="btn-cargar" data-action="cargar-avance" data-id="${a.id}">
          Abrir
        </button>
        <button class="btn-borrar" data-action="borrar-avance" data-id="${a.id}" title="Eliminar">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/>
          </svg>
        </button>
      </div>`).join('');
  }

  modal.classList.add('abierto');
}

/* Cierra el modal — click en el fondo oscuro o botón X */
function cerrarModalCargar(e) {
  // Si se pasó un evento, solo cerrar si el click fue en el overlay (fondo), no en el box
  if (e && e.target !== document.getElementById('modalCargar')) return;
  document.getElementById('modalCargar')?.classList.remove('abierto');
}

/* Carga un avance guardado y reconstruye la pantalla */
function cargarAvance(id) {
  const lista  = obtenerAvancesGuardados();
  const avance = lista.find(a => a.id === id);
  if (!avance) return;

  try {
    aplicarAvanceValidado(validarAvance(avance));
    cerrarModalCargar();
    mostrarStatus('Avance cargado.');
    document.getElementById('stepAsistencia').scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
    mostrarStatus(error.message, true);
  }
}

/* Elimina un avance del storage y refresca el modal */
function borrarAvance(id) {
  const lista    = obtenerAvancesGuardados().filter(a => a.id !== id);
  guardarAvancesEnStorage(lista);
  abrirModalCargar(); // refrescar lista
}

/* ============================================================
   EXPORTAR / IMPORTAR AVANCE (JSON)
   ============================================================ */
function exportarAvance() {
  const st = readState();
  const tbody = document.getElementById('tbodyDias');
  const periodoDistinto = tbody.dataset.periodo && tbody.dataset.periodo !== clavePeriodo(st);
  const contexto = { ...st };
  if (periodoDistinto) {
    const [anioTabla, mesTabla] = tbody.dataset.periodo.split('-').map(Number);
    Object.assign(contexto, { anio: anioTabla, mes: mesTabla - 1, diaInicio: Number(tbody.dataset.inicio), diaFin: Number(tbody.dataset.fin) });
  }
  const { nombre, mes, anio, seguro, sueldoBase, diaInicio, diaFin, diaLibre, almuerzoDefecto, entradaDefecto, salidaDefecto } = contexto;
  const filas         = document.querySelectorAll('#tbodyDias tr[data-dia]');

  if (!filas.length) {
    mostrarStatus('Genera los días antes de exportar.', true);
    return;
  }

  const total = getDiasEnMes(mes, anio);
  const diasFin = diaFin || total;

  // ── 1. Recalcular todas las filas antes de exportar
  //    Así se asegura que todos los cambios realizados en la app (edición de
  //    entradas/salidas/almuerzo, toggle "Replicar horario", etc.) queden
  //    reflejados en el DOM antes de capturar el estado.
  const rangoValido = erroresCabecera(contexto).length === 0;
  if (!periodoDistinto && rangoValido) filas.forEach(fila => {
    const d = Number(fila.dataset.dia);
    if (d >= diaInicio && d <= diasFin) calcularFila(d);
  });

  // ── 2. Capturar asistencia día a día (incluye estado)
  const dias = [];
  filas.forEach(fila => {
    const d = parseInt(fila.dataset.dia);
    if (rangoValido && (d < diaInicio || d > diasFin)) return;
    dias.push({
      dia:      d,
      estado:   document.getElementById(`estado_${d}`)?.value || 'trabajado',
      entrada:  document.getElementById('entrada_' + d)?.value  || '',
      salida:   document.getElementById('salida_'  + d)?.value   || '',
      almuerzo: document.getElementById('almuerzo_' + d)?.value ?? '',
    });
  });

  // ── 3. Capturar descuentos adicionales
  const descuentos = [];
  document.querySelectorAll('.descuento-item').forEach(item => {
    const id = item.id.replace('descItem_', '');
    descuentos.push({
      concepto: document.getElementById('descConcepto_' + id)?.value || '',
      monto:    document.getElementById('descMonto_'    + id)?.value || '0',
    });
  });

  // ── 4. Calcular totales y sueldo (resumen / boleta) para incluir en el snapshot
  const puedeCalcular = !periodoDistinto && obtenerErroresFormulario().length === 0;
  const acum = puedeCalcular ? acumularAsistencia() : null;
  const totales = puedeCalcular ? obtenerTotalesAsistencia(acum) : null;
  const sueldo = puedeCalcular ? calcularSueldo(
    totales.horasEfectivas,
    totales.horasRegla,
    totales.totalExtras_25,
    totales.totalExtras_35,
    totales.horasNoCubiertas,
    totales.extrasUsadas_25,
    totales.extrasUsadas_35,
    totales.diasEnContrato, acum
  ) : null;

  const avance = {
    nombre:         nombre || '(Sin nombre)',
    mes, anio, seguro, sueldoBase,
    diaInicio, diaFin, diaLibre,
    almuerzoDefecto, entradaDefecto, salidaDefecto,
    dias, descuentos,
    // Snapshot del cálculo al momento de exportar (resumen y boleta de pago)
    calculo: sueldo ? {
      horasRegla:        totales.horasRegla,
      horasTrabajadas:   totales.horasTrabajadas,
      horasBase:         totales.horasBase,
      horasEfectivas:    totales.horasEfectivas,
      totalExtras:       totales.totalExtras,
      totalExtras_25:    totales.totalExtras_25,
      totalExtras_35:    totales.totalExtras_35,
      deficitBruto:      totales.deficitBruto,
      horasNoCubiertas:  totales.horasNoCubiertas,
      sueldoProporcional: sueldo.sueldoProporcional,
      pagoExtras:        sueldo.pagoExtras,
      bruto:             sueldo.bruto,
      descuentoSeguro:   sueldo.descuentoSeguro,
      labelSeguro:       sueldo.labelSeguro,
      totalDescAdicional: sueldo.totalDescAdicional,
      neto:              sueldo.neto,
    } : null,
    exportadoEn: new Date().toLocaleString('es-PE'),
  };

  const blob = new Blob([JSON.stringify(avance, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'arqcopy_' + (nombre || 'avance').replace(/\s+/g, '_') + '_' + MESES[mes] + anio + '.json';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  mostrarStatus(periodoDistinto ? `Avance exportado: ${MESES[mes]} ${anio}, período del registro generado.` : 'Avance exportado.');
}

function importarAvance(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    let avance;
    try {
      avance = JSON.parse(e.target.result);
    } catch (err) {
      mostrarStatus('JSON no válido. Selecciona un archivo de avance.', true);
      return;
    }

    try {
      aplicarAvanceValidado(validarAvance(avance));
      mostrarStatus('Avance importado.');
      document.getElementById('stepAsistencia').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      mostrarStatus(err.message || 'No se pudo importar el avance.', true);
    }
  };
  reader.onerror = function() {
    mostrarStatus('No se pudo leer el archivo.', true);
  };
  reader.readAsText(file);
  event.target.value = '';
}
