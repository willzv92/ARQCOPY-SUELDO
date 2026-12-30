'use strict';

let firmaBoletaGenerada = null;

function obtenerFirmaBoleta() {
  const ids = ['nombreEmpleado', 'mes', 'anio', 'seguro', 'sueldoBase', 'diaInicio', 'diaFin', 'almuerzoDefecto', 'entradaDefecto', 'salidaDefecto'];
  const campos = ids.map(id => document.getElementById(id)?.value ?? '');
  const dias = [...document.querySelectorAll('#tbodyDias tr[data-dia]')].map(tr => {
    const d = tr.dataset.dia;
    return [tr.dataset.fecha, d, ...['estado', 'entrada', 'salida', 'almuerzo'].map(campo => document.getElementById(`${campo}_${d}`)?.value ?? '')];
  });
  const descuentos = [...document.querySelectorAll('.descuento-item')].map(item => {
    const id = item.id.replace('descItem_', '');
    return [document.getElementById(`descConcepto_${id}`)?.value ?? '', document.getElementById(`descMonto_${id}`)?.value ?? ''];
  });
  return JSON.stringify({ campos, periodo: document.getElementById('tbodyDias')?.dataset.periodo, dias, descuentos });
}

function actualizarEstadoBoleta() {
  const boleta = document.querySelector('#boletaContainer .boleta');
  const aviso = document.getElementById('avisoBoletaDesactualizada');
  if (!boleta) { if (aviso) aviso.hidden = true; return; }
  const desactualizada = firmaBoletaGenerada !== obtenerFirmaBoleta()
    || obtenerErroresFormulario().length > 0 || obtenerDiasSinHorario().length > 0;
  if (aviso) aviso.hidden = !desactualizada;
  const boton = boleta.querySelector('[data-action="imprimir"]');
  if (boton) { boton.disabled = desactualizada; boton.setAttribute('aria-disabled', String(desactualizada)); }
}

/* ============================================================
   GENERAR BOLETA
   ============================================================ */
function calcularYMostrar() {
  const errores = obtenerErroresFormulario();
  if (errores.length) { mostrarErroresFormulario(errores); actualizarEstadoBoleta(); return false; }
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
  firmaBoletaGenerada = obtenerFirmaBoleta();
  actualizarEstadoBoleta();

  document.getElementById('boletaContainer').scrollIntoView({ behavior: 'smooth' });
  return true;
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

  // ── Sueldo base: mensual menos los días que quedan fuera del contrato ──
  const mesCompleto = diaInicioV === 1 && diasEnContrato === diasRealesMes;
  const labelSueldoBase = mesCompleto ? 'Sueldo base mensual' : 'Sueldo base proporcional';
  const diasFueraContrato = Math.max(0, diasRealesMes - diasEnContrato);
  const detalleSueldoBase = mesCompleto
    ? `Sueldo mensual íntegro · ${textoDias(diasEnContrato)} calendario`
    : `${fmtSol(sueldoBase)} − (${fmtSol(sueldoBase)} ÷ 30 × ${textoDias(diasFueraContrato)} fuera del contrato)`;

  const rowSueldoBase = `
    <div class="boleta-row">
      <div class="label">${labelSueldoBase}${consultaCalculo('Sueldo base', detalleSueldoBase)}</div>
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
        <span class="label">${escaparHTML(d.concepto)}</span>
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
        <h3>${escaparHTML(nombre)}</h3>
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
  actualizarEstadoBoleta();
  if (firmaBoletaGenerada !== obtenerFirmaBoleta() || obtenerErroresFormulario().length || obtenerDiasSinHorario().length) {
    mostrarStatus('Datos modificados o pendientes. Genera una boleta válida antes de imprimir.', true);
    return false;
  }
  const firmaImpresion = firmaBoletaGenerada;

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
  <link rel="stylesheet" href="css/print.css?v=20261229-sueldo-mensual-1"/>
</head>
<body>${boletaHTML}</body>
</html>`);
  doc.close();

  // Esperar a que las fuentes carguen, luego imprimir
  const imprimirSiVigente = () => {
    if (firmaImpresion !== firmaBoletaGenerada || firmaImpresion !== obtenerFirmaBoleta()) {
      actualizarEstadoBoleta();
      mostrarStatus('Los datos cambiaron durante la preparación. Genera la boleta de nuevo.', true);
      return;
    }
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  };
  iframe.onload = function () {
    const iwin = iframe.contentWindow;
    if (iwin.document.fonts && iwin.document.fonts.ready) {
      iwin.document.fonts.ready.then(imprimirSiVigente);
    } else {
      setTimeout(function () {
        imprimirSiVigente();
      }, 600);
    }
  };
}
