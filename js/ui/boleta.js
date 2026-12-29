'use strict';

/* ============================================================
   GENERAR BOLETA
   ============================================================ */
function calcularYMostrar() {
  const { nombre: nombreRaw, mes, anio, diaInicio: diaInicioV, sueldoBase } = readState();
  const nombre = nombreRaw || 'Empleado sin nombre';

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
    ? 'Sueldo base proporcional'
    : 'Sueldo base';

  const rowSueldoBase = `
    <div class="boleta-row">
      <div class="label">${labelSueldoBase}${consultaCalculo('Sueldo base', `${fmtSol(sueldoBase)} ÷ 30 × ${textoDias(diasEnContrato)}`)}</div>
      <span class="value">${fmtSol(s.sueldoBaseMax)}</span>
    </div>`;

  const rowDescuentoFaltas = horasNoCubiertas > 0
    ? `
      <div class="boleta-row">
        <div class="label desc">Faltas no compensadas${consultaCalculo('Faltas no compensadas', `${horasNoCubiertas.toFixed(2)} h × ${fmtSol(s.valorHora)}/h`)}</div>
        <span class="value desc">- ${fmtSol(s.descuentoFaltas)}</span>
      </div>`
    : '';

  // ── Extras netas (después de compensar déficit)
  let rowsExtras = '';
  if (s.extras_25 > 0) {
    rowsExtras += `
      <div class="boleta-row">
        <div class="label">Horas extra 25 %${consultaCalculo('Horas extra 25 %', `${fmtHrs(s.extras_25)} × ${fmtSol(s.valorHora * (1 + TASA_EXTRA_25))}/h · horas netas, después de compensar faltas`)}</div>
        <span class="value extra">+ ${fmtSol(s.extras_25 * s.valorHora * (1 + TASA_EXTRA_25))}</span>
      </div>`;
  }
  if (s.extras_35 > 0) {
    rowsExtras += `
      <div class="boleta-row">
        <div class="label">Horas extra 35 %${consultaCalculo('Horas extra 35 %', `${fmtHrs(s.extras_35)} × ${fmtSol(s.valorHora * (1 + TASA_EXTRA_35))}/h · horas netas, después de compensar faltas`)}</div>
        <span class="value extra">+ ${fmtSol(s.extras_35 * s.valorHora * (1 + TASA_EXTRA_35))}</span>
      </div>`;
  }

  // ── Extras usadas para compensar déficit (informativa, no se pagan)
  const horasCompensadas = (s.extrasUsadas_25 || 0) + (s.extrasUsadas_35 || 0);
  const rowCompensacion = horasCompensadas > 0 ? `
      <div class="boleta-row boleta-row--informativa">
        <div class="label">Compensación de faltas<small class="concept-note">${fmtHrs(horasCompensadas)} de extras · sin pago</small></div>
        <span class="value">—</span>
      </div>` : '';

  // ── Seguro (mismo período de trabajo, excluyendo faltas)
  let seccionSeguro = '';
  if (s.descuentoSeguro > 0) {
    seccionSeguro = `
      <div class="boleta-row">
        <div class="label">${etiquetaRegimen(s)}${consultaCalculo('Aporte previsional', `Base: ${fmtSol(sueldoBase)} ÷ 30 × ${textoDias(s.diasSeguro)} = ${fmtSol(s.baseSeguro)}. Excluye faltas; incluye libres y feriados.`)}</div>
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
    ? resumen.diasDebeList.map(dd => `Día ${dd.dia} ${dd.nombre} · ${fmtHrs(dd.horas)}`).join('<br>')
    : '—';

  const diasDebeHorasTotal = resumen.diasDebeList.reduce((s, d) => s + d.horas, 0);

  // Las mismas tarjetas semánticas se estilizan por separado en pantalla y PDF.
  function tarjetaResumen(clases, label, value, note, noteFinal = '') {
    return `<div class="resumen-item ${clases}">
      <span class="resumen-label">${label}</span>
      <span class="resumen-value">${value}</span>
      ${note ? `<span class="resumen-note">${note}</span>` : ''}
      ${noteFinal ? `<span class="resumen-note--total">${noteFinal}</span>` : ''}
    </div>`;
  }

  const resumenHTML = `
    <details class="boleta-resumen consultation">
      <summary class="boleta-section-title">Detalle de asistencia</summary>
      <div class="resumen-grid">
        ${tarjetaResumen('resumen-item--extra25', 'Extras 25 % brutas', fmtHrs(resumen.extrasPool_25), '')}
        ${tarjetaResumen('resumen-item--extra35', 'Extras 35 % brutas', fmtHrs(resumen.extrasPool_35), '')}
        ${tarjetaResumen('resumen-item--debe', 'Jornadas incompletas', fmtHrs(resumen.horasDebe), '')}
        ${tarjetaResumen('resumen-item--diasdebe', 'Faltas', diasDebeDetalle, '',
          diasDebeHorasTotal > 0 ? 'Total: ' + fmtHrs(diasDebeHorasTotal) : '')}
        ${tarjetaResumen('resumen-item--adescontar', 'Déficit bruto',
          fmtHrs(resumen.horasADescontar), 'Antes de compensar horas extra.')}
      </div>
    </details>
  `;


  return `
    <div class="boleta">

      <div class="boleta-header">
        <div>
          <div class="boleta-brand">Arq<span>-Copy</span></div>
          <div class="boleta-tipo">Boleta de pago</div>
        </div>
        <div class="boleta-periodo-text">
          Período: ${MESES[mes]} ${anio}<br>
          Emisión: ${hoy}
        </div>
      </div>

      <div class="boleta-empleado">
        <h3>${nombre}</h3>
        <dl class="boleta-meta">
          <div><dt>Régimen</dt><dd>${etiquetaRegimen(s)}</dd></div>
          <div><dt>Contrato</dt><dd data-meta="contrato">${diasEnContrato} de ${diasRealesMes} días${diaInicioV > 1 ? ` · inicio ${diaInicioV}` : ''}</dd></div>
          <div><dt>Horas requeridas</dt><dd>${fmtHrs(horasRegla)}</dd></div>
          <div><dt>Valor hora</dt><dd>${fmtSol(s.valorHora)}</dd></div>
        </dl>
      </div>

      <!-- INGRESOS -->
      <div class="boleta-section">
        <div class="boleta-section-title ingreso">Ingresos</div>
        ${rowSueldoBase}
        ${rowDescuentoFaltas}
        ${rowCompensacion}
        ${rowsExtras}
        <div class="boleta-subtotal">
          <span>Total ingresos (bruto)</span>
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
          <span>Total descuentos</span>
          <span class="value">- ${fmtSol(s.descuentoSeguro + s.totalDescAdicional)}</span>
        </div>
      </div>` : ''}

      <hr class="boleta-divider" />

      <div class="boleta-total">
        <span class="label">Neto a pagar</span>
        <span class="value">${fmtSol(s.neto)}</span>
      </div>

      <hr class="boleta-divider" />

      ${resumenHTML}

      <div class="boleta-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="imprimir">
          ${iconoUI('imprimir')}
          Imprimir / PDF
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
  if (!boletaEl) { alert('Genera la boleta antes de imprimir.'); return; }

  // Clonar la boleta y quitar el botón de imprimir
  const clone = boletaEl.cloneNode(true);
  clone.querySelector('.boleta-actions')?.remove();
  // El PDF conserva todo el detalle aunque esté plegado en pantalla.
  clone.querySelectorAll('details').forEach(detalle => { detalle.open = true; });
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
  <link rel="stylesheet" href="css/print.css?v=20261229-textos-1"/>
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
