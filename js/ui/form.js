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
    sueldoBase:    parseFloat(el('sueldoBase')?.value) || SUELDO_BASE,
    diaInicio:     Math.max(1, parseInt(el('diaInicio')?.value) || 1),
    diaFin:        Math.max(1, parseInt(el('diaFin')?.value) || getDiasEnMes(parseInt(el('mes').value) || 0, parseInt(el('anio').value) || 2026)),
    diaLibre:      parseInt(el('diaLibre')?.value) || DIA_LIBRE_DEFECTO,
    almuerzoDefecto: parseInt(el('almuerzoDefecto')?.value) || ALMUERZO_DEFECTO,
    entradaDefecto:  el('entradaDefecto')?.value  || HORARIO_DEFECTO.entrada,
    salidaDefecto:   el('salidaDefecto')?.value   || HORARIO_DEFECTO.salida,
    diaActivacion: parseInt(el('diaActivacion')?.value) || 1,
  };
}

/* ============================================================
   INFO DE SEGURO SOCIAL
   ============================================================ */
function actualizarInfoSeguro() {
  const { seguro: tipo, diaActivacion: dia } = readState();
  const banner      = document.getElementById('seguroInfo');
  const texto       = document.getElementById('seguroInfoText');
  const grupodia    = document.getElementById('grupoDiaActivacion');

  // Mostrar / ocultar campo de día de activación
  if (tipo !== 'ninguno') {
    grupodia.style.display = 'flex';
  } else {
    grupodia.style.display = 'none';
    banner.style.display   = 'none';
    return;
  }

  const tasa  = tipo === 'afp' ? TASA_AFP : TASA_ONP;
  const label = tipo === 'afp' ? 'AFP (11.37%)' : 'ONP (13%)';

  const { sueldoBase, diaFin: diaFinV, diaInicio: diaInicioV, mes, anio } = readState();
  const total = getDiasEnMes(mes, anio);
  const desdeSeguro = Math.max(diaInicioV, dia);
  const diasSeguro  = Math.max(0, (diaFinV || total) - desdeSeguro + 1);

  // Base del seguro: sueldoBase × (díasSeguro / días del mes), sin considerar faltas
  const baseSeguro  = sueldoBase * (diasSeguro / total);
  const descCalc    = baseSeguro * tasa;

  banner.style.display = 'flex';
  if (dia <= 1 && !(diaFinV || total) > total) {
    texto.textContent = `${label}: base sobre sueldo base completo ${fmtSol(sueldoBase)} → descuento = ${fmtSol(descCalc)}.`;
  } else {
    texto.textContent = `${label}: activación día ${dia}, contrato hasta día ${diaFinV || total}. `
      + `Base proporcional = ${fmtSol(sueldoBase)} × (${diasSeguro}/${total} días) = ${fmtSol(baseSeguro)} → descuento = ${fmtSol(descCalc)}.`;
  }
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
  const sueldoMaximo = sueldoBase * (diasEnContrato / total);

  if (dia <= 1 && (!diaFinV || diaFinV >= total)) {
    banner.style.display = 'none';
    return;
  }

  const diasAntes = dia - 1;
  const diasDespues = total - diasFin;
  let msg = `Contrato del día ${dia} al día ${diasFin} de ${MESES[mes]} ${anio} `
    + `(${diasEnContrato} día(s) de contrato sobre ${total} días del mes). `
    + `Sueldo base máximo del período: S/ ${sueldoMaximo.toFixed(2)}.`;

  if (diasAntes > 0) msg += ` Los primeros ${diasAntes} día(s) del mes no se pagan.`;
  if (diasDespues > 0) msg += ` Después del día ${diasFin} no se pagan días.`;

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
  const esDefecto = base === SUELDO_BASE;
  banner.style.display = 'flex';
  texto.textContent = `Valor hora: ${fmtSol(vh)} (S/ ${base.toLocaleString('es-PE')} ÷ 30 ÷ 8).`
    + (esDefecto ? ' Usando el sueldo mínimo vigente.' : ' Sueldo base personalizado para este período.');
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
  const esDefecto = base === SUELDO_BASE;
  banner.style.display = 'flex';
  texto.textContent = `Valor hora: ${fmtSol(vh)} (S/ ${base.toLocaleString('es-PE')} ÷ 30 ÷ 8).`
    + (esDefecto ? ' Usando el sueldo mínimo vigente.' : ' Sueldo base personalizado para este período.');
}

