/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   UI — TABLA DE ASISTENCIA (PASO 2)
   ============================================================ */

'use strict';

/* ============================================================
   GENERAR FILAS DE LA TABLA
   ============================================================ */
function generarDias() {
  const { mes, anio, diaInicio, diaFin, almuerzoDefecto, entradaDefecto, salidaDefecto } = readState();
  const total = getDiasEnMes(mes, anio);
  const diasFin = diaFin || total;

  // Mostrar secciones
  document.getElementById('stepAsistencia').style.display  = 'block';
  document.getElementById('stepDescuentos').style.display  = 'block';
  document.getElementById('stepResumen').style.display     = 'block';
  document.getElementById('btnEjemplo').style.display      = 'inline-flex';

  // Etiqueta del período
  const inicioLabel = diaInicio > 1 ? ` — inicio: día ${diaInicio}` : '';
  const finLabel    = diasFin < total ? ` — retiro: día ${diasFin}` : '';
  document.getElementById('labelPeriodo').textContent =
    `${MESES[mes]} ${anio} — ${total} días${inicioLabel}${finLabel}`;

  // Construir filas de la tabla
  const tbody = document.getElementById('tbodyDias');
  tbody.innerHTML = '';

  for (let d = 1; d <= total; d++) {
    const fecha       = new Date(anio, mes, d);
    const diaSem      = fecha.getDay();
    const esFinde     = diaSem === 0 || diaSem === 6;
    const nombreD     = DIAS_SEMANA[diaSem];
    const noLaborado  = d < diaInicio || d > diasFin;

    const tr = document.createElement('tr');
    tr.dataset.dia       = d;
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
          <span class="hours-badge badge-no-laborado">No laboró</span>
        </td>
        <td id="horasTrab_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
        <td id="horasExtra25_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
        <td id="horasExtra35_${d}"><span class="hours-badge badge-no-laborado">—</span></td>
      `;
    } else {
      // Todos empiezan como Trabajado; el usuario puede cambiar a Libre/Feriado desde el selector
      tr.innerHTML = `
        <td>
          <div class="day-label">
            <span class="day-num">${d}</span>
            <span class="day-name">${nombreD}</span>
          </div>
        </td>
        <td>
          <select id="estado_${d}" class="table-select" data-action="estado-change" data-dia="${d}">
            <option value="trabajado" selected>Trabajado</option>
            <option value="falta">Falta</option>
            <option value="libre">Libre</option>
            <option value="feriado">Feriado</option>
          </select>
        </td>
        <td>
          <input type="time" id="entrada_${d}"
                 value="${entradaDefecto}"
                 data-action="campo-dia" data-dia="${d}" />
        </td>
        <td>
          <input type="time" id="salida_${d}"
                 value="${salidaDefecto}"
                 data-action="campo-dia" data-dia="${d}" />
        </td>
        <td>
          <input type="number" class="table-number" id="almuerzo_${d}"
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
  }

  // Calcular solo las filas laborables con valores predeterminados
  for (let d = diaInicio; d <= diasFin; d++) {
    calcularFila(d);
  }

  const acum = acumularAsistencia();
  actualizarTotalesTabla(acum);
  actualizarStats(acum);
  document.getElementById('stepAsistencia').scrollIntoView({ behavior: 'smooth' });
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
  [entrada, salida, almuerzo].forEach(() => {}); // placeholder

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
  if (!entrada || !salida || entrada >= salida) {
    tieneError = true;
    fila.classList.add('fila-error');
    if (!entrada) document.getElementById(`entrada_${dia}`)?.classList.add('input-error');
    if (!salida || entrada >= salida) document.getElementById(`salida_${dia}`)?.classList.add('input-error');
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
   brutas (sin compensar déficit).
   ============================================================ */
function actualizarTotalesTabla(acum) {
  const celTot   = document.getElementById('totalHorasTrab');
  const celExtra = document.getElementById('totalHorasExtra');
  const bar      = document.getElementById('totalesBar');
  if (!celTot || !celExtra || !bar) return;

  const { detalle } = acum || acumularAsistencia();

  let sumTrab  = 0;
  let sumExtra = 0;
  let hayDatos = false;

  detalle.forEach(({ estado, horas }) => {
    if (estado === 'fuera') return;
    hayDatos = true;
    sumTrab += horas;
    if (estado === 'ok' && horas > HORAS_DIARIAS) {
      sumExtra += horas - HORAS_DIARIAS;
    }
  });

  if (!hayDatos) { bar.style.display = 'none'; return; }

  bar.style.display  = 'flex';
  celTot.textContent   = fmtHrs(sumTrab);
  celExtra.textContent = sumExtra > 0 ? '+' + fmtHrs(sumExtra) : '0h';
}

/* ============================================================
   STATS (resumen en tiempo real)
   ============================================================ */
function actualizarStats(acum) {
  const statsGrid = document.getElementById('statsGrid');
  if (!statsGrid) return;

  const a = acum || acumularAsistencia();
  actualizarTotalesTabla(a);

  const { diasRealesMes, diasEnContrato, horasRegla, horasTrabajadas, horasEfectivas, totalExtras, totalExtras_25, totalExtras_35, deficitBruto, horasNoCubiertas, diasLibres, diasSinHorario, extrasUsadas_25, extrasUsadas_35 } = obtenerTotalesAsistencia(a);
  const s = calcularSueldo(
    horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
    extrasUsadas_25, extrasUsadas_35, diasEnContrato
  );

  // Construir mensaje de días sin horario
  let msgSinHorario = '';
  if (diasSinHorario && diasSinHorario.length > 0) {
    msgSinHorario = `<span class="stat-value c-danger" style="font-size:0.75rem;">⚠ ${diasSinHorario.length} día(s) sin horario: ${diasSinHorario.join(', ')}</span>`;
  }

  statsGrid.innerHTML = `
    <div class="stat-card">
      <span class="stat-label">Días del Mes</span>
      <span class="stat-value c-blue">${diasRealesMes}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Días de Contrato</span>
      <span class="stat-value c-blue">${diasEnContrato}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Días Libres / Feriados</span>
      <span class="stat-value c-blue">${diasLibres}</span>
    </div>
    ${msgSinHorario ? `
    <div class="stat-card">
      <span class="stat-label">Sin Horario</span>
      ${msgSinHorario}
    </div>` : ''}
    <div class="stat-card">
      <span class="stat-label">Valor Hora</span>
      <span class="stat-value c-blue">${fmtSol(valorHoraPara(readState().sueldoBase))}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">H. Extras 25 %</span>
      <span class="stat-value c-orange">${totalExtras_25.toFixed(2)}h</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">H. Extras 35 %</span>
      <span class="stat-value c-orange">${totalExtras_35.toFixed(2)}h</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Pago H. Extras</span>
      <span class="stat-value c-orange">${fmtSol(s.pagoExtras)}</span>
    </div>
    ${horasNoCubiertas > 0 ? `
    <div class="stat-card">
      <span class="stat-label">Horas sin cubrir</span>
      <span class="stat-value c-danger">${horasNoCubiertas.toFixed(2)}h</span>
    </div>` : ''}
    <div class="stat-card">
      <span class="stat-label">Sueldo Bruto</span>
      <span class="stat-value">${fmtSol(s.bruto)}</span>
    </div>
    <div class="stat-card">
      <span class="stat-label">Sueldo Neto</span>
      <span class="stat-value c-green">${fmtSol(s.neto)}</span>
    </div>
  `;
}

/* ============================================================
   REPLICAR HORARIO A TODOS LOS DÍAS
   ============================================================ */
function replicarHorario(diaFuente) {
  const activo    = document.getElementById('chkReplica').checked;
  if (!activo) return;
  const { diaInicio, diaFin, almuerzoDefecto, entradaDefecto, salidaDefecto } = readState();
  const diasFin   = diaFin || getDiasEnMes(readState().mes, readState().anio);

  const filas = Array.from(document.querySelectorAll('#tbodyDias tr[data-dia]'));

  // Determinar día fuente
  let dRef = diaFuente;
  if (!dRef) {
    for (const fila of filas) {
      const d = parseInt(fila.dataset.dia);
      if (d < diaInicio || d > diasFin) continue;
      const est = document.getElementById(`estado_${d}`)?.value || ESTADO_TRABAJADO;
      if (est !== ESTADO_TRABAJADO) continue;
      if (document.getElementById(`entrada_${d}`)?.value) { dRef = d; break; }
    }
  }
  if (!dRef) return;

  const entradaRef  = document.getElementById(`entrada_${dRef}`)?.value  || '';
  const salidaRef   = document.getElementById(`salida_${dRef}`)?.value   || '';
  const almuerzoRef = document.getElementById(`almuerzo_${dRef}`)?.value || '60';

  if (!entradaRef) return;

  filas.forEach(fila => {
    const d = parseInt(fila.dataset.dia);
    if (d < diaInicio || d > diasFin) return;
    if (d === dRef) return;
    const estSel = document.getElementById(`estado_${d}`)?.value || ESTADO_TRABAJADO;
    if (estSel !== ESTADO_TRABAJADO) return;

    const entEl = document.getElementById(`entrada_${d}`);
    const salEl = document.getElementById(`salida_${d}`);
    const almEl = document.getElementById(`almuerzo_${d}`);
    if (!entEl) return;
    entEl.value = entradaRef;
    salEl.value = salidaRef;
    almEl.value = almuerzoRef;
    calcularFila(d);
  });
}

/* Se llama desde oninput de cualquier campo de la tabla o cambio de estado */
function onCampoChange(dia) {
  calcularFila(dia);
  replicarHorario(dia);
}

function onEstadoChange(dia) {
  const estadoSel = document.getElementById(`estado_${dia}`)?.value || ESTADO_TRABAJADO;
  const entEl = document.getElementById(`entrada_${dia}`);
  const salEl = document.getElementById(`salida_${dia}`);
  const almEl = document.getElementById(`almuerzo_${dia}`);
  const fila = document.querySelector(`#tbodyDias tr[data-dia="${dia}"]`);

  if (estadoSel === ESTADO_LIBRE) {
    if (entEl) { entEl.value = ''; entEl.disabled = true; }
    if (salEl) { salEl.value = ''; salEl.disabled = true; }
    if (almEl) { almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-feriado');
    fila?.classList.add('fila-libre');
  } else if (estadoSel === ESTADO_FERIADO) {
    if (entEl) { entEl.value = ''; entEl.disabled = true; }
    if (salEl) { salEl.value = ''; salEl.disabled = true; }
    if (almEl) { almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-libre');
    fila?.classList.add('fila-feriado');
  } else if (estadoSel === ESTADO_FALTA) {
    if (entEl) { entEl.value = ''; entEl.disabled = true; }
    if (salEl) { salEl.value = ''; salEl.disabled = true; }
    if (almEl) { almEl.value = '0'; almEl.disabled = true; }
    fila?.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
  } else {
    fila?.classList.remove('fila-error', 'fila-libre', 'fila-feriado');
    if (entEl) { entEl.disabled = false; if (!entEl.value) entEl.value = readState().entradaDefecto; }
    if (salEl) { salEl.disabled = false; if (!salEl.value) salEl.value = readState().salidaDefecto; }
    if (almEl) { almEl.disabled = false; if (!almEl.value) almEl.value = readState().almuerzoDefecto; }
  }
  calcularFila(dia);
  actualizarStats();
}