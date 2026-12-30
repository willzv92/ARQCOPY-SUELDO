'use strict';

/* ============================================================
   ESTADO DEL FORMULARIO
   Único punto de lectura de los inputs de cabecera. Toda la
   lógica de cálculo consume este objeto en lugar de volver a
   preguntarle al DOM campo por campo.
   ============================================================ */
function readState() {
  const el = (id) => document.getElementById(id);
  return {
    nombre:        el('nombreEmpleado').value.trim(),
    mes:           parseInt(el('mes').value),
    anio:          parseInt(el('anio').value),
    seguro:        el('seguro').value,
    sueldoBase:    numeroConDefecto(el('sueldoBase')?.value, SUELDO_BASE),
    diaInicio:     numeroConDefecto(el('diaInicio')?.value, 1),
    diaFin:        numeroConDefecto(el('diaFin')?.value, getDiasEnMes(Number(el('mes').value), Number(el('anio').value))),
    almuerzoDefecto: numeroConDefecto(el('almuerzoDefecto')?.value, ALMUERZO_DEFECTO),
    entradaDefecto:  el('entradaDefecto')?.value  || HORARIO_DEFECTO.entrada,
    salidaDefecto:   el('salidaDefecto')?.value   || HORARIO_DEFECTO.salida,
  };
}

/* ============================================================
   INFO DE SEGURO SOCIAL
   ============================================================ */
function actualizarInfoSeguro(acum) {
  const { seguro: tipo, sueldoBase, diaInicio, diaFin } = readState();
  const banner      = document.getElementById('seguroInfo');
  const texto       = document.getElementById('seguroInfoText');
  if (tipo === 'ninguno') {
    banner.style.display   = 'none';
    return;
  }

  const tasa  = tipo === 'afp' ? TASA_AFP : TASA_ONP;
  const label = tipo === 'afp' ? 'AFP (11.37%)' : 'ONP (13%)';

  const diasSeguro  = obtenerDiasSeguro(acum);
  const baseSeguro  = sueldoBase * (diasSeguro / DIAS_MES_BASE);
  const descCalc    = baseSeguro * tasa;

  banner.style.display = 'flex';
  texto.textContent = `${label} · días ${diaInicio}–${diaFin}. `
    + `Base: ${fmtSol(sueldoBase)} × (${diasSeguro}/30 días) = ${fmtSol(baseSeguro)}. Aporte: ${fmtSol(descCalc)}.`;
}

/* ============================================================
   INFO DE DÍA DE INICIO Y RETIRO LABORAL
   ============================================================ */
function actualizarInfoDiaInicio() {
  const { mes, anio, diaInicio: dia, diaFin: diaFinV, sueldoBase } = readState();
  const banner  = document.getElementById('diaInicioInfo');
  const texto   = document.getElementById('diaInicioInfoText');
  if (!banner || !texto) return;

  const total = getDiasEnMes(mes, anio);
  const diasFin = diaFinV || total;
  const diasEnContrato = Math.max(0, diasFin - dia + 1);
  const valorDia = sueldoBase / DIAS_MES_BASE;
  const diasFueraContrato = Math.max(0, total - diasEnContrato);
  const sueldoMaximo = sueldoBase - valorDia * diasFueraContrato;

  if (dia <= 1 && (!diaFinV || diaFinV >= total)) {
    banner.style.display = 'none';
    return;
  }

  const diasAntes = dia - 1;
  const diasDespues = total - diasFin;
  let msg = `${MESES[mes]} ${anio} · días ${dia}–${diasFin} (${textoDias(diasEnContrato)}). `
    + `Valor día: S/ ${valorDia.toFixed(2)}. Base del período: S/ ${sueldoMaximo.toFixed(2)}.`;

  if (diasAntes > 0) msg += ` Sin pago: ${textoDias(diasAntes)} antes del inicio.`;
  if (diasDespues > 0) msg += ` Sin pago después del día ${diasFin} (${textoDias(diasDespues)}).`;

  banner.style.display = 'flex';
  texto.textContent = msg;
}

/* ============================================================
   INFO DE SUELDO BASE Y VALOR HORA DERIVADO
   ============================================================ */
function actualizarInfoSueldoBase() {
  const { sueldoBase: base } = readState();
  const banner  = document.getElementById('sueldoBaseInfo');
  const texto   = document.getElementById('sueldoBaseInfoText');
  if (!banner || !texto) return;

  const vh      = valorHoraPara(base);
  banner.style.display = 'flex';
  texto.textContent = `Valor hora: ${fmtSol(vh)}. Base: ${fmtSol(base)} ÷ 30 ÷ 8; truncado a 2 decimales.`;
}
