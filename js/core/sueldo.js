/* ============================================================
   CÁLCULO DE SUELDO — ARQ-COPY
   Reglas aplicadas:
     - Valor hora = sueldoBase ÷ 30 ÷ 8 (redondeo hacia abajo a 2 decimales)
     - Mes calendario completo = sueldo base mensual íntegro
     - Período parcial = (sueldoBase ÷ 30) × días de contrato
     - Faltas residuales se descuentan a valor de la hora (horasNoCubiertas × valorHora)
     - Extras se pagan ADICIONALMENTE (corte diario: 25 % primeras 2 h, 35 % el resto)
     - Las extras usadas para cubrir déficit NO se pagan
     - AFP/ONP: base = sueldoBase × (díasSeguro ÷ 30)
       díasSeguro = período de inicio a fin, excluyendo faltas e incluyendo libres/feriados
   ============================================================ */

function calcularSueldo(horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
                        extrasUsadas_25, extrasUsadas_35, diasEnContratoParam, acum) {
  const st             = readState();
  const tipoSeguro     = st.seguro;
  const sueldoBase     = st.sueldoBase || SUELDO_BASE;
  const valorHora      = valorHoraPara(sueldoBase);
  const diaInicioV     = st.diaInicio;
  const diaFinV        = st.diaFin || getDiasEnMes(st.mes, st.anio);

  // ── Días de contrato ──
  const diasEnContrato = Math.max(0, diaFinV - diaInicioV + 1);

  // Un contrato que cubre todo el mes devenga la base mensual completa,
  // independientemente de que el mes tenga 28, 29, 30 o 31 días.
  // Los períodos parciales mantienen el prorrateo legal sobre divisor 30.
  const valorDia       = sueldoBase / DIAS_MES_BASE;
  const diasCalendario  = getDiasEnMes(st.mes, st.anio);
  const mesCompleto     = diaInicioV === 1 && diaFinV === diasCalendario;
  const sueldoBaseMax   = mesCompleto ? sueldoBase : valorDia * diasEnContrato;
  const descuentoFaltas   = horasNoCubiertas * valorHora;          // faltas residuales a valor de la hora
  const sueldoBasePagado  = sueldoBaseMax - descuentoFaltas;

  // ── Pago horas extras netas (las que sobraron tras compensar el déficit) ──
  const pagoExtras =
    totalExtras_25 * valorHora * (1 + TASA_EXTRA_25) +
    totalExtras_35 * valorHora * (1 + TASA_EXTRA_35);

  const bruto = sueldoBasePagado + pagoExtras;

  // ── Seguro: mismo período de trabajo, excluyendo faltas ──
  let descuentoSeguro = 0;
  let labelSeguro     = 'No Inscrito';
  let tasaSeguro      = 0;
  let baseSeguro      = sueldoBase;
  let esProporcionado = false;
  const diasSeguro    = obtenerDiasSeguro(acum);

  if (tipoSeguro === 'afp' || tipoSeguro === 'onp') {
    tasaSeguro    = tipoSeguro === 'afp' ? TASA_AFP : TASA_ONP;
    // Proporcional: sueldoBase × (díasSeguro / 30)
    baseSeguro = sueldoBase * (diasSeguro / DIAS_MES_BASE);
    esProporcionado = true;

    descuentoSeguro = baseSeguro * tasaSeguro;

    const pct   = (tasaSeguro * 100).toFixed(2);
    const tipo  = tipoSeguro === 'afp' ? 'AFP' : 'ONP';
    labelSeguro = `${tipo} (${pct}%) — ${diasSeguro} día(s) para seguro`;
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
    esProporcionado,
    diasSeguro,
    diasEnContrato,
    descuentosAdicionales,
    totalDescAdicional,
    neto,
  };
}
