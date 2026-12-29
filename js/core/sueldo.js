/* ============================================================
   CÁLCULO DE SUELDO — ARQ-COPY
   Reglas aplicadas:
     - Valor hora = sueldoBase ÷ 30 ÷ 8 (regla fija)
     - Sueldo base prorrateado por días de contrato sobre el mes calendario real (28/29/30/31)
     - Faltas residuales se descuentan a valor de la hora (horasNoCubiertas × valorHora)
     - Extras se pagan ADICIONALMENTE (corte diario: 25 % primeras 2 h, 35 % el resto)
     - Las extras usadas para cubrir déficit NO se pagan
     - AFP/ONP: base fija = sueldoBase × (díasSeguro ÷ díasMes), sin considerar faltas
       díasSeguro = de max(diaInicio, diaActivación) a díaFin
   ============================================================ */

function calcularSueldo(horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
                        extrasUsadas_25, extrasUsadas_35, diasEnContratoParam, diasMesParam) {
  const st             = readState();
  const tipoSeguro     = st.seguro;
  const sueldoBase     = st.sueldoBase || SUELDO_BASE;
  const valorHora      = valorHoraPara(sueldoBase);
  const diaInicioV     = st.diaInicio;
  const diaFinV        = st.diaFin || diasMesParam; // si no hay día de retiro, fin del mes

  // ── Días de contrato y días del mes ──
  const diasEnContrato = Math.max(0, diaFinV - diaInicioV + 1);
  const diasMes        = getDiasEnMes(st.mes, st.anio);

  // ── Sueldo base prorrateado por días de contrato ──
  const sueldoBaseMax     = sueldoBase * (diasEnContrato / diasMes);
  const descuentoFaltas   = horasNoCubiertas * valorHora;          // faltas residuales a valor de la hora
  const sueldoBasePagado  = sueldoBaseMax - descuentoFaltas;

  // ── Pago horas extras netas (las que sobraron tras compensar el déficit) ──
  const pagoExtras =
    totalExtras_25 * valorHora * (1 + TASA_EXTRA_25) +
    totalExtras_35 * valorHora * (1 + TASA_EXTRA_35);

  const bruto = sueldoBasePagado + pagoExtras;

  // ── Seguro: base fija sobre días de contrato, sin considerar faltas ──
  let descuentoSeguro = 0;
  let labelSeguro     = 'No Inscrito';
  let tasaSeguro      = 0;
  let baseSeguro      = sueldoBase;
  let diaActivacion   = 1;
  let esProporcionado = false;
  let diasSeguro      = diasEnContrato;

  if (tipoSeguro === 'afp' || tipoSeguro === 'onp') {
    tasaSeguro    = tipoSeguro === 'afp' ? TASA_AFP : TASA_ONP;
    diaActivacion = st.diaActivacion || 1;

    // El seguro cubre desde max(diaInicio, diaActivación) hasta díaFin
    const desdeSeguro = Math.max(diaInicioV, diaActivacion);
    diasSeguro        = Math.max(0, diaFinV - desdeSeguro + 1);

    if (diaActivacion > 1 || diaActivacion > diaInicioV) {
      // Proporcional: sueldoBase × (díasSeguro / díasMes)
      baseSeguro = sueldoBase * (diasSeguro / diasMes);
      esProporcionado = true;
    } else {
      baseSeguro = sueldoBase;
    }

    descuentoSeguro = baseSeguro * tasaSeguro;

    const pct   = (tasaSeguro * 100).toFixed(2);
    const tipo  = tipoSeguro === 'afp' ? 'AFP' : 'ONP';
    labelSeguro = esProporcionado
      ? `${tipo} (${pct}%) — ${diasSeguro} día(s) de contrato`
      : `${tipo} (${pct}%)`;
  }

  const descuentosAdicionales = obtenerDescuentosAdicionales();
  const totalDescAdicional    = descuentosAdicionales.reduce((s, d) => s + d.monto, 0);

  const neto = bruto - descuentoSeguro - totalDescAdicional;

  return {
    valorHora,
    sueldoBaseMax,
    sueldoBasePagado,
    descuentoFaltas,
    horasNoCubiertas,
    extras_25: totalExtras_25,
    extras_35: totalExtras_35,
    extrasUsadas_25,
    extrasUsadas_35,
    pagoExtras,
    bruto,
    descuentoSeguro,
    labelSeguro,
    tasaSeguro,
    baseSeguro,
    diaActivacion,
    esProporcionado,
    diasSeguro,
    diasEnContrato,
    diasMes,
    descuentosAdicionales,
    totalDescAdicional,
    neto,
  };
}