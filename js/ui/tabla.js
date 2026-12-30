/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   UI — TABLA DE ASISTENCIA (PASO 2)
   ============================================================ */

'use strict';

// Solo conserva filas del período abierto al reducir/ampliar el contrato.
// No es guardado automático ni almacenamiento de otros meses.
const registrosPeriodo = new Map();

function reiniciarRegistrosPeriodo() {
  registrosPeriodo.clear();
  const tbody = document.getElementById('tbodyDias');
  if (tbody) {
    delete tbody.dataset.periodo;
    delete tbody.dataset.inicio;
    delete tbody.dataset.fin;
  }
}

/* ============================================================
   GENERAR FILAS DE LA TABLA
   Crea las filas que faltan sin borrar los valores ya ingresados
   por el usuario. Solo aplica las condiciones de inicio y cierre
   de contrato (días fuera de rango se bloquean).
   ============================================================ */
function generarDias() {
  const st = readState();
  const errores = erroresCabecera(st);
  mostrarErroresFormulario(errores);
  if (errores.length) { document.getElementById(errores[0].campo)?.focus(); return false; }
  const { mes, anio, diaInicio, diaFin, almuerzoDefecto, entradaDefecto, salidaDefecto } = st;
  const total = getDiasEnMes(mes, anio);
  const diasFin = diaFin || total;
  const tbody = document.getElementById('tbodyDias');
  const periodo = clavePeriodo(st);
  const cambiaPeriodo = tbody.children.length > 0 && tbody.dataset.periodo !== periodo;
  if (cambiaPeriodo && !confirm('Cambiar de período reiniciará la asistencia y los descuentos. Exporta el registro actual para conservarlo. ¿Continuar?')) return false;
  if (tbody.dataset.periodo === periodo) {
    document.querySelectorAll('#tbodyDias tr[data-dia]').forEach(tr => {
      const d = Number(tr.dataset.dia);
      const entrada = document.getElementById(`entrada_${d}`);
      if (entrada) registrosPeriodo.set(fechaDeDia(st, d), {
        estado: document.getElementById(`estado_${d}`).value,
        entrada: entrada.value,
        salida: document.getElementById(`salida_${d}`).value,
        almuerzo: document.getElementById(`almuerzo_${d}`).value,
      });
    });
  } else {
    registrosPeriodo.clear();
  }
  if (cambiaPeriodo) {
    document.getElementById('listaDescuentos').innerHTML = '';
    descuentoIdCounter = 0;
    document.getElementById('descuentoTotalRow').style.display = 'none';
    document.getElementById('descuentoTotalVal').textContent = fmtSol(0);
    document.getElementById('boletaContainer').innerHTML = '';
    firmaBoletaGenerada = null;
  }
  tbody.innerHTML = '';
  tbody.dataset.periodo = periodo;
  tbody.dataset.inicio = diaInicio;
  tbody.dataset.fin = diasFin;

  // Mostrar secciones
  document.getElementById('stepAsistencia').style.display  = 'block';
  document.getElementById('stepDescuentos').style.display  = 'block';
  document.getElementById('stepResumen').style.display     = 'block';
  document.getElementById('btnEjemplo').style.display      = 'inline-flex';

  // Etiqueta del período
  document.getElementById('labelPeriodo').textContent =
    `${MESES[mes]} ${anio} · días ${diaInicio}–${diasFin}`;

  // Cada fila pertenece a una fecha completa, nunca solo al número de día.
  for (let d = 1; d <= total; d++) {
    const fecha       = new Date(anio, mes, d);
    const diaSem      = fecha.getDay();
    const esFinde     = diaSem === 0 || diaSem === 6;
    const nombreD     = DIAS_SEMANA[diaSem];
    const noLaborado  = d < diaInicio || d > diasFin;

    const tr = document.createElement('tr');
    tr.dataset.dia       = d;
    tr.dataset.fecha     = fechaDeDia(st, d);
    tr.dataset.finde     = esFinde;
    tr.dataset.noLaboro  = noLaborado;
    if (esFinde)    tr.classList.add('weekend');
    if (noLaborado) tr.classList.add('no-laborado');

    if (noLaborado) {
      // Fila bloqueada: no tiene inputs editables
      tr.innerHTML = `
        <td>
          <div class="day-label">
            <span class="day-num">${d}</span>
            <span class="day-name">${nombreD}</span>
          </div>
        </td>
        <td colspan="4" style="text-align:center;">
          <span class="hours-badge badge-no-laborado">Fuera de período</span>
        </td>
        <td id="horasTrab_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
        <td id="horasExtra25_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
        <td id="horasExtra35_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
      `;
    } else {
      // Día laborable: crear con valores por defecto
      tr.innerHTML = `
        <td>
          <div class="day-label">
            <span class="day-num">${d}</span>
            <span class="day-name">${nombreD}</span>
          </div>
        </td>
        <td>
          <select id="estado_${d}" class="table-select" aria-label="Estado del día ${d}" data-action="estado-change" data-dia="${d}">
            <option value="trabajado" selected>Trabajado</option>
            <option value="falta">Falta</option>
            <option value="libre">Libre</option>
            <option value="feriado">Feriado</option>
          </select>
        </td>
        <td>
          <input type="time" id="entrada_${d}" aria-label="Hora de entrada del día ${d}"
                 value="${entradaDefecto}"
                 data-action="campo-dia" data-dia="${d}" />
        </td>
        <td>
          <input type="time" id="salida_${d}" aria-label="Hora de salida del día ${d}"
                 value="${salidaDefecto}"
                 data-action="campo-dia" data-dia="${d}" />
        </td>
        <td>
          <input type="number" class="table-number" id="almuerzo_${d}" aria-label="Almuerzo en minutos del día ${d}"
                 value="${almuerzoDefecto}" min="0" max="240"
                 data-action="campo-dia" data-dia="${d}" />
        </td>
        <td id="horasTrab_${d}">
          <span class="hours-badge">—</span>
        </td>
        <td id="horasExtra25_${d}">
          <span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>
        </td>
        <td id="horasExtra35_${d}">
          <span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>
        </td>
      `;
    }
    tbody.appendChild(tr);
    const registro = registrosPeriodo.get(tr.dataset.fecha);
    if (!noLaborado && registro) {
      document.getElementById(`estado_${d}`).value = registro.estado;
      document.getElementById(`entrada_${d}`).value = registro.entrada;
      document.getElementById(`salida_${d}`).value = registro.salida;
      document.getElementById(`almuerzo_${d}`).value = registro.almuerzo;
    }
  }

  // Calcular filas laborables que tengan valores por defecto vacíos
  for (let d = diaInicio; d <= diasFin; d++) {
    onEstadoChange(d, false);
  }

  const acum = acumularAsistencia();
  actualizarTotalesTabla(acum);
  actualizarStats(acum);
  document.getElementById('stepAsistencia').scrollIntoView({ behavior: 'smooth' });
  return true;
}

/* ============================================================
   CÁLCULO DE FILA INDIVIDUAL
   ============================================================ */
function calcularFila(dia) {
  const estadoSel = document.getElementById(`estado_${dia}`)?.value || ESTADO_TRABAJADO;
  const entrada   = document.getElementById(`entrada_${dia}`)?.value;
  const salida    = document.getElementById(`salida_${dia}`)?.value;
  const almuerzo  = parseInt(document.getElementById(`almuerzo_${dia}`)?.value) || 0;

  const celTrab  = document.getElementById(`horasTrab_${dia}`);
  const celExtra25 = document.getElementById(`horasExtra25_${dia}`);
  const celExtra35 = document.getElementById(`horasExtra35_${dia}`);
  const fila     = document.querySelector(`#tbodyDias tr[data-dia="${dia}"]`);
  if (!celTrab || !celExtra25 || !celExtra35 || !fila) return;

  // Limpiar clases de error previas
  fila.classList.remove('fila-error');
  ['entrada', 'salida', 'almuerzo'].forEach(campo => document.getElementById(`${campo}_${dia}`)?.classList.remove('input-error'));

  // ── Estados sin inputs ──
  if (estadoSel === ESTADO_LIBRE) {
    celTrab.innerHTML  = `<span class="hours-badge badge-libre">${fmtHrs(HORAS_DIARIAS)}</span>`;
    celExtra25.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    celExtra35.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    fila.classList.remove('fila-error', 'fila-feriado');
    fila.classList.add('fila-libre');
    actualizarStats();
    return;
  }

  if (estadoSel === ESTADO_FERIADO) {
    celTrab.innerHTML  = `<span class="hours-badge badge-feriado">${fmtHrs(HORAS_DIARIAS)}</span>`;
    celExtra25.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    celExtra35.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    fila.classList.remove('fila-error', 'fila-libre');
    fila.classList.add('fila-feriado');
    actualizarStats();
    return;
  }

  if (estadoSel === ESTADO_FALTA) {
    celTrab.innerHTML  = `<span class="hours-badge badge-absent">0.00h</span>`;
    celExtra25.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    celExtra35.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    fila.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
    actualizarStats();
    return;
  }

  // ── Estado TRABAJADO ──
  // Validar que tenga entrada y salida
  let tieneError = false;
  const erroresFila = erroresRegistroDia({ estado: estadoSel, entrada, salida, almuerzo: document.getElementById(`almuerzo_${dia}`)?.value ?? '' }, dia);
  if (!entrada || !salida || entrada >= salida || erroresFila.length) {
    tieneError = true;
    fila.classList.add('fila-error');
    if (!entrada) document.getElementById(`entrada_${dia}`)?.classList.add('input-error');
    if (!salida || entrada >= salida) document.getElementById(`salida_${dia}`)?.classList.add('input-error');
    erroresFila.forEach(({ campo }) => document.getElementById(campo)?.classList.add('input-error'));
  } else {
    fila.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
    document.getElementById(`entrada_${dia}`)?.classList.remove('input-error');
    document.getElementById(`salida_${dia}`)?.classList.remove('input-error');
  }

  if (tieneError) {
    celTrab.innerHTML  = `<span class="hours-badge badge-absent" style="color:var(--danger);">⚠ Completa horario</span>`;
    celExtra25.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    celExtra35.innerHTML = `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
    actualizarStats();
    return;
  }

  const [eh, em] = entrada.split(':').map(Number);
  const [sh, sm] = salida.split(':').map(Number);
  const minutos  = (sh * 60 + sm) - (eh * 60 + em) - almuerzo;
  const horas    = Math.max(0, minutos / 60);
  const extras   = Math.max(0, horas - HORAS_DIARIAS);
  const extras25 = Math.min(extras, 2);
  const extras35 = Math.max(0, extras - 2);

  celTrab.innerHTML = `<span class="hours-badge badge-normal">${fmtHrs(horas)}</span>`;
  celExtra25.innerHTML = extras25 > 0
    ? `<span class="hours-badge badge-extra">+${fmtHrs(extras25)}</span>`
    : `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;
  celExtra35.innerHTML = extras35 > 0
    ? `<span class="hours-badge badge-extra">+${fmtHrs(extras35)}</span>`
    : `<span class="hours-badge badge-extra" style="opacity:0.35;">0h</span>`;

  actualizarStats();
}

/* ============================================================
   TOTALES AL PIE DE LA TABLA
   Proyección del mismo barrido: horas brutas del mes y extras
   separadas en tramo 25 % y tramo 35 %.
   ============================================================ */
function actualizarTotalesTabla(acum) {
  const celTot   = document.getElementById('totalHorasTrab');
  const celExtra25 = document.getElementById('totalHorasExtra25');
  const celExtra35 = document.getElementById('totalHorasExtra35');
  const bar      = document.getElementById('totalesBar');
  if (!celTot || !celExtra25 || !celExtra35 || !bar) return;

  const { detalle } = acum || acumularAsistencia();

  let sumTrab  = 0;
  let sumExtra25 = 0;
  let sumExtra35 = 0;
  let hayDatos = false;

  detalle.forEach(({ estado, horas }) => {
    if (estado === 'fuera') return;
    hayDatos = true;
    sumTrab += horas;
    if (estado === 'ok' && horas > HORAS_DIARIAS) {
      const extras = horas - HORAS_DIARIAS;
      sumExtra25 += Math.min(extras, 2);
      sumExtra35 += Math.max(0, extras - 2);
    }
  });

  if (!hayDatos) { bar.style.display = 'none'; return; }

  bar.style.display  = 'table-row';
  celTot.textContent   = fmtHrs(sumTrab);
  celExtra25.textContent = sumExtra25 > 0 ? '+' + fmtHrs(sumExtra25) : '0h';
  celExtra35.textContent = sumExtra35 > 0 ? '+' + fmtHrs(sumExtra35) : '0h';
}

/* ============================================================
   STATS (resumen en tiempo real)
   ============================================================ */
function actualizarStats(acum) {
  const statsGrid = document.getElementById('statsGrid');
  if (!statsGrid) return;
  if (obtenerErroresFormulario().length) {
    statsGrid.innerHTML = '';
    actualizarResumenFinanciero(null);
    actualizarEstadoBoleta();
    return;
  }

  const a = acum || acumularAsistencia();
  actualizarTotalesTabla(a);
  actualizarInfoSeguro(a);

  const { diasRealesMes, diasEnContrato, horasRegla, horasTrabajadas, horasEfectivas, totalExtras, totalExtras_25, totalExtras_35, deficitBruto, horasNoCubiertas, diasLibres, diasSinHorario, extrasUsadas_25, extrasUsadas_35 } = obtenerTotalesAsistencia(a);
  const s = calcularSueldo(
    horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
    extrasUsadas_25, extrasUsadas_35, diasEnContrato, a
  );

  // Construir mensaje de días sin horario
  let msgSinHorario = '';
  if (diasSinHorario && diasSinHorario.length > 0) {
    msgSinHorario = `Revisar días: ${diasSinHorario.join(', ')}`;
  }

  statsGrid.innerHTML = [
    tarjetaEstadistica('Días del mes', diasRealesMes),
    tarjetaEstadistica('Días de contrato', diasEnContrato),
    tarjetaEstadistica('Libres / feriados', diasLibres),
    tarjetaEstadistica('Valor hora', fmtSol(valorHoraPara(readState().sueldoBase))),
    tarjetaEstadistica('Extras 25 % netas', `${totalExtras_25.toFixed(2)}h`, 'stat-card--extra'),
    tarjetaEstadistica('Extras 35 % netas', `${totalExtras_35.toFixed(2)}h`, 'stat-card--extra'),
    tarjetaEstadistica('Pago de extras', fmtSol(s.pagoExtras), 'stat-card--extra'),
    horasNoCubiertas > 0 ? tarjetaEstadistica('Déficit pendiente', `${horasNoCubiertas.toFixed(2)}h`, 'stat-card--warning') : '',
    msgSinHorario ? tarjetaEstadistica('Horario pendiente', msgSinHorario, 'stat-card--warning stat-card--pending') : '',
  ].join('');
  actualizarResumenFinanciero(document.querySelectorAll('#tbodyDias tr[data-dia]').length ? s : null);
  actualizarEstadoBoleta();
}

/* Se llama desde oninput de cualquier campo de la tabla o cambio de estado */
function onCampoChange(dia) {
  calcularFila(dia);
}

function onEstadoChange(dia, completarHorario = true) {
  const estadoSel = document.getElementById(`estado_${dia}`)?.value || ESTADO_TRABAJADO;
  const entEl = document.getElementById(`entrada_${dia}`);
  const salEl = document.getElementById(`salida_${dia}`);
  const almEl = document.getElementById(`almuerzo_${dia}`);
  const fila = document.querySelector(`#tbodyDias tr[data-dia="${dia}"]`);

  if (estadoSel === ESTADO_LIBRE) {
    if (entEl) { if (completarHorario) entEl.value = ''; entEl.disabled = true; }
    if (salEl) { if (completarHorario) salEl.value = ''; salEl.disabled = true; }
    if (almEl) { if (completarHorario) almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-feriado');
    fila?.classList.add('fila-libre');
  } else if (estadoSel === ESTADO_FERIADO) {
    if (entEl) { if (completarHorario) entEl.value = ''; entEl.disabled = true; }
    if (salEl) { if (completarHorario) salEl.value = ''; salEl.disabled = true; }
    if (almEl) { if (completarHorario) almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-libre');
    fila?.classList.add('fila-feriado');
  } else if (estadoSel === ESTADO_FALTA) {
    if (entEl) { if (completarHorario) entEl.value = ''; entEl.disabled = true; }
    if (salEl) { if (completarHorario) salEl.value = ''; salEl.disabled = true; }
    if (almEl) { if (completarHorario) almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
  } else {
    fila?.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
    if (entEl) { entEl.disabled = false; if (completarHorario && !entEl.value) entEl.value = readState().entradaDefecto; }
    if (salEl) { salEl.disabled = false; if (completarHorario && !salEl.value) salEl.value = readState().salidaDefecto; }
    if (almEl) { almEl.disabled = false; if (completarHorario && !almEl.value) almEl.value = readState().almuerzoDefecto; }
  }
  calcularFila(dia);
  actualizarStats();
}
