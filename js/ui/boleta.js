'use strict';

/* ============================================================
   GENERAR BOLETA
   ============================================================ */
function calcularYMostrar() {
  const { nombre: nombreRaw, mes, anio, diaInicio: diaInicioV, sueldoBase } = readState();
  const nombre = nombreRaw || 'Empleado Sin Nombre';

  // Un solo barrido de la tabla, compartido por totales y resumen
  const acum = acumularAsistencia();
  const { diasRealesMes, horasRegla, horasTrabajadas, horasEfectivas, totalExtras, totalExtras_25, totalExtras_35, deficitBruto, horasNoCubiertas, diasEnContrato, diasLibres, extrasUsadas_25, extrasUsadas_35 } = obtenerTotalesAsistencia(acum);
  const s = calcularSueldo(
    horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
    extrasUsadas_25, extrasUsadas_35, diasEnContrato, acum
  );

  const hoy = new Date().toLocaleDateString('es-PE', {
    day: '2-digit', month: 'long', year: 'numeric'
  });

  const resumen = obtenerResumenEmpleado(acum);

  const html = renderBoleta({
    mes, anio, nombre, hoy, s, resumen, sueldoBase,
    diasRealesMes, horasRegla, diaInicioV, diasEnContrato, diasLibres,
    horasEfectivas, horasNoCubiertas, deficitBruto,
  });

  document.getElementById('boletaContainer').innerHTML = html;

  document.getElementById('boletaContainer').scrollIntoView({ behavior: 'smooth' });
}

/* ============================================================
   RENDER DE LA BOLETA DE PAGO
   Presentación pura: recibe los datos ya calculados y devuelve
   el HTML. No lee el DOM ni ejecuta cálculos de negocio.
   ============================================================ */
function renderBoleta({ mes, anio, nombre, hoy, s, resumen, sueldoBase,
                        diasRealesMes, horasRegla, diaInicioV, diasEnContrato, diasLibres,
                        horasEfectivas, horasNoCubiertas, deficitBruto }) {
  const diasNoLibres = diasEnContrato - diasLibres;

  // ── Sueldo base: (sueldoBase / 30) × días de contrato ──
  const labelSueldoBase = diaInicioV > 1 || diasEnContrato < DIAS_MES_BASE
    ? `Sueldo Base Prorrateado (${fmtSol(sueldoBase)} ÷ 30 × ${diasEnContrato} días)`
    : `Sueldo Base Mensual (mes completo)`;

  const rowSueldoBase = `
    <div class="boleta-row">
      <span class="label">${labelSueldoBase}</span>
      <span class="value">${fmtSol(s.sueldoBaseMax)}</span>
    </div>`;

  const rowDescuentoFaltas = horasNoCubiertas > 0
    ? `
      <div class="boleta-row">
        <span class="label desc">Descuento faltas (${horasNoCubiertas.toFixed(2)} h × ${fmtSol(s.valorHora)} h)</span>
        <span class="value desc">- ${fmtSol(s.descuentoFaltas)}</span>
      </div>`
    : '';

  // ── Extras netas (después de compensar déficit)
  let rowsExtras = '';
  if (s.extras_25 > 0) {
    rowsExtras += `
      <div class="boleta-row">
        <span class="label">H. Extras netas 25 % (${fmtHrs(s.extras_25)} × ${fmtSol(s.valorHora * (1 + TASA_EXTRA_25))})</span>
        <span class="value extra">+ ${fmtSol(s.extras_25 * s.valorHora * (1 + TASA_EXTRA_25))}</span>
      </div>`;
  }
  if (s.extras_35 > 0) {
    rowsExtras += `
      <div class="boleta-row">
        <span class="label">H. Extras netas 35 % (${fmtHrs(s.extras_35)} × ${fmtSol(s.valorHora * (1 + TASA_EXTRA_35))})</span>
        <span class="value extra">+ ${fmtSol(s.extras_35 * s.valorHora * (1 + TASA_EXTRA_35))}</span>
      </div>`;
  }

  // ── Extras usadas para compensar déficit (informativa, no se pagan)
  const horasCompensadas = (s.extrasUsadas_25 || 0) + (s.extrasUsadas_35 || 0);
  const rowCompensacion = horasCompensadas > 0 ? `
      <div class="boleta-row boleta-row--informativa">
        <span class="label">
          H. Extras usadas para cubrir faltas (${fmtHrs(horasCompensadas)}) — no se pagan
        </span>
        <span class="value">—</span>
      </div>` : '';

  // ── Seguro (mismo período de trabajo, excluyendo faltas)
  let seccionSeguro = '';
  if (s.descuentoSeguro > 0) {
    seccionSeguro = `
      <div class="boleta-row">
        <span class="label">${s.labelSeguro} — base: ${fmtSol(sueldoBase)} ÷ 30 × ${s.diasSeguro} días sin faltas = ${fmtSol(s.baseSeguro)}</span>
        <span class="value desc">- ${fmtSol(s.descuentoSeguro)}</span>
      </div>`;
  }

  // ── Descuentos adicionales
  let rowsDescAdicional = '';
  s.descuentosAdicionales.forEach(d => {
    rowsDescAdicional += `
      <div class="boleta-row">
        <span class="label">${d.concepto}</span>
        <span class="value desc">- ${fmtSol(d.monto)}</span>
      </div>`;
  });

  const hayDescuentos = s.descuentoSeguro > 0 || s.totalDescAdicional > 0;
  

  // ── Ítem: Días Debe (lista detallada de días con falta total)
  const diasDebeDetalle = resumen.diasDebeList.length > 0
    ? resumen.diasDebeList.map(dd => {
        const horasTotalMin = Math.round(dd.horas * 60);
        const hh = String(Math.floor(horasTotalMin / 60)).padStart(2, '0');
        const mm = String(horasTotalMin % 60).padStart(2, '0');
        return `Día ${dd.dia} ${dd.nombre} = ${hh}:${mm} = ${dd.horas.toFixed(2)}h`;
      }).join('<br>')
    : '—';

  const diasDebeHorasTotal = resumen.diasDebeList.reduce((s, d) => s + d.horas, 0);

  // Las mismas tarjetas semánticas se estilizan por separado en pantalla y PDF.
  function tarjetaResumen(clases, label, value, note, noteFinal = '') {
    return `<div class="resumen-item ${clases}">
      <span class="resumen-label">${label}</span>
      <span class="resumen-value">${value}</span>
      <span class="resumen-note">${note}</span>
      ${noteFinal ? `<span class="resumen-note--total">${noteFinal}</span>` : ''}
    </div>`;
  }

  const resumenHTML = `
    <div class="boleta-resumen">
      <div class="boleta-section-title">Resumen de asistencia</div>
      <div class="resumen-grid">
        ${tarjetaResumen('resumen-item--extra25', 'Horas Extras 25%',
          resumen.extrasPool_25 > 0 ? fmtResumenHoras(resumen.extrasPool_25) : '00:00 = 0.00h', 'Brutas, sin descontar déficit')}
        ${tarjetaResumen('resumen-item--extra35', 'Horas Extras 35%',
          resumen.extrasPool_35 > 0 ? fmtResumenHoras(resumen.extrasPool_35) : '00:00 = 0.00h', 'Brutas, sin descontar déficit')}
        ${tarjetaResumen('resumen-item--debe', 'Horas Debe',
          resumen.horasDebe > 0 ? fmtResumenHoras(resumen.horasDebe) : '00:00 = 0.00h', 'Días con jornada incompleta')}
        ${tarjetaResumen('resumen-item--diasdebe', 'Días Debe', diasDebeDetalle, '',
          diasDebeHorasTotal > 0 ? 'Total: ' + fmtResumenHoras(diasDebeHorasTotal) : '')}
        ${tarjetaResumen('resumen-item--adescontar', 'Horas a Descontar',
          fmtResumenHoras(resumen.horasADescontar), 'Horas Debe + Días Debe')}
      </div>
    </div>
  `;


  return `
    <div class="boleta">

      <div class="boleta-header">
        <div>
          <div class="boleta-brand">Arq<span>-Copy</span></div>
          <div class="boleta-tipo">Boleta de Pago</div>
        </div>
        <div class="boleta-periodo-text">
          Período: ${MESES[mes]} ${anio}<br>
          Emitida: ${hoy}
        </div>
      </div>

      <div class="boleta-empleado">
        <h3>${nombre}</h3>
        <p>
          Seguro: ${s.labelSeguro}
          &nbsp;|&nbsp;
          Días de contrato: ${diasEnContrato} de ${diasRealesMes}${diaInicioV > 1 ? ` (inicio día ${diaInicioV})` : ''} &nbsp;|&nbsp; Horas regl.: ${horasRegla}h
          &nbsp;|&nbsp;
          Valor hora: ${fmtSol(s.valorHora)}
        </p>
      </div>

      <!-- INGRESOS -->
      <div class="boleta-section">
        <div class="boleta-section-title ingreso">Ingresos</div>
        ${rowSueldoBase}
        ${rowDescuentoFaltas}
        ${rowCompensacion}
        ${rowsExtras}
        <div class="boleta-subtotal">
          <span>Total Ingresos (Bruto)</span>
          <span class="value">${fmtSol(s.bruto)}</span>
        </div>
      </div>

      <!-- DESCUENTOS -->
      ${hayDescuentos ? `
      <div class="boleta-section">
        <div class="boleta-section-title descuento">Descuentos</div>
        ${seccionSeguro}
        ${rowsDescAdicional}
        <div class="boleta-subtotal boleta-subtotal--descuento">
          <span>Total Descuentos</span>
          <span class="value">- ${fmtSol(s.descuentoSeguro + s.totalDescAdicional)}</span>
        </div>
      </div>` : ''}

      <hr class="boleta-divider" />

      <div class="boleta-total">
        <span class="label">Sueldo Neto a Pagar</span>
        <span class="value">${fmtSol(s.neto)}</span>
      </div>

      <hr class="boleta-divider" />

      ${resumenHTML}

      <div class="boleta-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="imprimir">
          ${iconoUI('imprimir')}
          Imprimir / Guardar PDF
        </button>
      </div>
    </div>
  `;
}

/* ============================================================
   IMPRIMIR / GUARDAR PDF
   Usa un iframe oculto dentro de la misma página.
   No requiere ventanas emergentes.
   ============================================================ */
function imprimirBoleta() {
  const boletaEl = document.querySelector('#boletaContainer .boleta');
  if (!boletaEl) { alert('Primero genera la boleta de pago.'); return; }

  // Clonar la boleta y quitar el botón de imprimir
  const clone = boletaEl.cloneNode(true);
  clone.querySelector('.boleta-actions')?.remove();
  const boletaHTML = clone.outerHTML;

  

  // Eliminar iframe previo si existe
  const previo = document.getElementById('iframePrint');
  if (previo) previo.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'iframePrint';
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:210mm;height:297mm;border:none;visibility:hidden;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Boleta Arq-Copy</title>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="css/print.css?v=20261229-impresion-1"/>
</head>
<body>${boletaHTML}</body>
</html>`);
  doc.close();

  // Esperar a que las fuentes carguen, luego imprimir
  iframe.onload = function () {
    const iwin = iframe.contentWindow;
    if (iwin.document.fonts && iwin.document.fonts.ready) {
      iwin.document.fonts.ready.then(function () {
        iwin.focus();
        iwin.print();
      });
    } else {
      setTimeout(function () {
        iwin.focus();
        iwin.print();
      }, 600);
    }
  };
}
