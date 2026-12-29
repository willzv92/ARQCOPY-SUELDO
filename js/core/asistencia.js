/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   NÚCLEO — ASISTENCIA, TOTALES Y RESUMEN
   ============================================================ */

'use strict';

/* ============================================================
   ÚNICO BARRIDO DE LA TABLA DE ASISTENCIA
   Recorre las filas UNA sola vez y clasifica cada día en uno de
   cinco estados:

     'fuera'    → antes de inicio o después de retiro (sin horas, sin pago)
     'libre'    → día libre semanal (8 h pagadas, 0 déficit, 0 extras)
     'feriado'  → día feriado (8 h pagadas, 0 déficit, 0 extras)
     'falta'    → sin registro válido o marcado manualmente (8 h de déficit)
     'ok'       → horas reales registradas (base hasta 8 h + posibles extras)

   Todas las proyecciones (totales de la tabla, resumen del empleado,
   stats y boleta) se derivan de este mismo barrido, de modo que no
   pueden divergir entre sí.

   INVARIANTE:  horasBase + deficitBruto === horasRegla
   donde horasRegla = díasEnContrato × 8.
   Cada día del contrato aporta exactamente 8 h a uno de los dos
   acumuladores (horasBase o deficitBruto).
   ============================================================ */
function acumularAsistencia() {
  const { mes, anio, diaInicio, diaFin } = readState();
  const diasRealesMes = getDiasEnMes(mes, anio);
  const diasEnContrato = Math.max(0, diaFin - diaInicio + 1);      // días que el empleado debía trabajar (incluye libres/feriados)
  const horasRegla     = diasEnContrato * HORAS_DIARIAS;          // horas "perfectas" del período

  const detalle = [];
  const diasSinHorario = [];  // días marcados "trabajado" sin horario completo

  document.querySelectorAll('#tbodyDias tr[data-dia]').forEach(fila => {
    const d = parseInt(fila.dataset.dia);
    if (!d) return;

    // Días fuera del período de contrato → no aparecen en el detalle
    if (d < diaInicio || d > diaFin) return;

    const nombre = DIAS_SEMANA[new Date(anio, mes, d).getDay()];
    const estadoCel = document.getElementById(`estado_${d}`);
    const estadoSeleccionado = estadoCel ? estadoCel.value : '';

    // ── Día marcado explícitamente como Libre o Feriado ──
    if (estadoSeleccionado === ESTADO_LIBRE || estadoSeleccionado === ESTADO_FERIADO) {
      detalle.push({ dia: d, nombre, estado: estadoSeleccionado, horas: HORAS_DIARIAS });
      return;
    }

    // ── Día marcado explícitamente como Falta ──
    if (estadoSeleccionado === ESTADO_FALTA) {
      detalle.push({ dia: d, nombre, estado: ESTADO_FALTA, horas: 0 });
      return;
    }

    // ── Día marcado como Trabajado (o sin selector: trabajado por defecto) ──
    const entrada  = document.getElementById(`entrada_${d}`)?.value;
    const salida   = document.getElementById(`salida_${d}`)?.value;
    const almuerzo = parseInt(document.getElementById(`almuerzo_${d}`)?.value) || 0;

    // Sin registro válido → falta completa → 8 h de déficit
    if (!entrada || !salida || entrada >= salida) {
      detalle.push({ dia: d, nombre, estado: 'falta', horas: 0 });
      diasSinHorario.push(d);
      return;
    }

    const [eh, em] = entrada.split(':').map(Number);
    const [sh, sm] = salida.split(':').map(Number);
    const horas    = Math.max(0, ((sh * 60 + sm) - (eh * 60 + em) - almuerzo) / 60);

    detalle.push({ dia: d, nombre, estado: 'ok', horas });
  });

  return { diasRealesMes, diasEnContrato, horasRegla, detalle, diasSinHorario };
}

/* El seguro usa el mismo período de trabajo y excluye las faltas.
   Libres y feriados cuentan como días completos; las extras y los
   déficits de jornadas parciales no cambian la cantidad de días. */
function obtenerDiasSeguro(acum) {
  const { diasEnContrato, detalle } = acum || acumularAsistencia();
  const diasFalta = detalle.filter(({ estado }) => estado === ESTADO_FALTA).length;
  return Math.max(0, diasEnContrato - diasFalta);
}

/* ============================================================
   OBTENER TOTALES DE LA TABLA
   Clasifica cada día según su estado y acumula:
     - horasTrabajadas: suma de todas las horas de la columna (incluye 8 h de libres/feriados)
     - horasBase: horas para el sueldo (máx. 8 h/día en días trabajados, 8 h en libres/feriados)
     - extrasPool_25 / extrasPool_35: extras brutas del día (corte diario: 2 h @25 %, resto @35 %)
     - deficitBruto: horas que faltan para cubrir la jornada (solo días 'falta')
   ============================================================ */
function obtenerTotalesAsistencia(acum) {
  const { diasEnContrato, horasRegla, detalle, diasSinHorario } = acum || acumularAsistencia();

  let horasTrabajadas  = 0;  // suma de toda la columna "Horas Trab." (incluye libres/feriados 8 h)
  let horasBase        = 0;  // horas base para el sueldo (cap 8 h/día; extras NO se suman aquí)
  let extrasPool_25    = 0;  // h.e. al 25 % disponibles (brutas, antes de compensar)
  let extrasPool_35    = 0;  // h.e. al 35 % disponibles (brutas, antes de compensar)
  let deficitBruto     = 0;  // horas que faltan para cubrir la jornada

  detalle.forEach(({ estado, horas }) => {
    if (estado === 'fuera') return; // no aporta nada

    if (estado === ESTADO_LIBRE || estado === ESTADO_FERIADO) {
      horasTrabajadas += HORAS_DIARIAS;
      horasBase       += HORAS_DIARIAS;
      return;
    }

    if (estado === ESTADO_FALTA) {
      deficitBruto += HORAS_DIARIAS;
      return;
    }

    // estado === 'ok' → horas reales registradas
    horasTrabajadas += horas;
    // horasBase cuenta cada día como máximo 8 h: las extras NO se suman aquí
    horasBase += Math.min(horas, HORAS_DIARIAS);

    if (horas > HORAS_DIARIAS) {
      // Extras del día — corte diario: primeras 2 h → 25 %, resto → 35 %
      const extras = horas - HORAS_DIARIAS;
      extrasPool_25 += Math.min(extras, 2);
      extrasPool_35 += Math.max(0, extras - 2);
    } else if (horas < HORAS_DIARIAS) {
      deficitBruto += (HORAS_DIARIAS - horas);
    }
  });

  // ── COMPENSACIÓN (Regla del usuario):
  // Las extras cubren el déficit. Orden: tramo 35 % primero (más caro),
  // luego tramo 25 %. Las horas extras usadas NO se pagan.
  let deficitRestante = deficitBruto;

  const usado_35 = Math.min(deficitRestante, extrasPool_35);
  extrasPool_35   -= usado_35;
  deficitRestante -= usado_35;

  const usado_25 = Math.min(deficitRestante, extrasPool_25);
  extrasPool_25   -= usado_25;
  deficitRestante -= usado_25;

  // Redondear a 4 decimales para evitar falsos déficits por punto flotante
  const horasNoCubiertas = Math.round(deficitRestante * 10000) / 10000;

  // Extras netas: las que sobran del pool tras compensar el déficit.
  const totalExtras_25 = extrasPool_25;
  const totalExtras_35 = extrasPool_35;
  const totalExtras    = totalExtras_25 + totalExtras_35;

  // Horas efectivas para el sueldo proporcional.
  // = horasBase + extras usadas para compensar déficit (las extras usadas se suman solo en la parte de compensación)
  // Cuando no hay déficit residual se fija en horasRegla.
  const horasEfectivas = horasNoCubiertas > 0
    ? Math.min(horasBase, horasRegla) + (usado_35 + usado_25)
    : horasRegla;

  // Días del contrato que son libres o feriados (para mostrar en UI)
  const diasLibres = detalle.filter(x => x.estado === ESTADO_LIBRE || x.estado === ESTADO_FERIADO).length;

  return {
    diasRealesMes: getDiasEnMes(readState().mes, readState().anio),
    diasEnContrato,
    horasRegla,
    horasTrabajadas,
    horasBase,
    horasEfectivas,
    totalExtras,
    totalExtras_25,
    totalExtras_35,
    deficitBruto,
    horasNoCubiertas,
    extrasUsadas_25: usado_25,
    extrasUsadas_35: usado_35,
    diasLibres,
    diasSinHorario,
  };
}

/* ============================================================
   OBTENER RESUMEN DEL EMPLEADO
   Proyección derivada del MISMO barrido que obtenerTotalesAsistencia:
   recorre acum.detalle en lugar de volver a interpretar el DOM.
   No duplica lógica de clasificación.
   ============================================================ */
function obtenerResumenEmpleado(acum) {
  const { detalle } = acum || acumularAsistencia();

  let extrasPool_25  = 0;
  let extrasPool_35  = 0;
  let horasDebe      = 0;   // déficit de días con registro parcial (< 8h) en estado 'ok'
  const diasDebeList = [];  // días sin ningún registro válido (estado 'falta')

  detalle.forEach(({ dia, nombre, estado, horas }) => {
    if (estado === ESTADO_FALTA) {
      diasDebeList.push({ dia, nombre, horas: HORAS_DIARIAS });
      return;
    }

    if (estado === ESTADO_LIBRE || estado === ESTADO_FERIADO || estado === 'fuera') return;

    if (horas > HORAS_DIARIAS) {
      const extras = horas - HORAS_DIARIAS;
      extrasPool_25 += Math.min(extras, 2);
      extrasPool_35 += Math.max(0, extras - 2);
    } else if (horas < HORAS_DIARIAS) {
      horasDebe += (HORAS_DIARIAS - horas);
    }
  });

  const horasDiasDebe   = diasDebeList.reduce((s, d) => s + d.horas, 0);
  const horasADescontar = Math.round((horasDebe + horasDiasDebe) * 10000) / 10000;

  return {
    extrasPool_25,
    extrasPool_35,
    horasDebe,
    diasDebeList,
    horasADescontar,
  };
}
