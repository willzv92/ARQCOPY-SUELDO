'use strict';

/* Componentes de presentación compartidos. No calculan remuneraciones. */
const ICONOS_UI = {
  usuario: '<path d="M20 21v-2a6 6 0 0 0-12 0v2"/><circle cx="14" cy="7" r="4"/><path d="M4 8v6m-3-3h6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18m-13 4h.01M12 15h.01M16 15h.01"/>',
  ajustes: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  documento: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8m-8 4h5"/>',
  escudo: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8.5 11.5 2.5 2.5 4.5-5"/>',
  cartera: '<path d="M20 8V5a2 2 0 0 0-2-2L5 6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h15V8H5"/><path d="M20 12h-5v5h5m-3-2.5h.01"/>',
  flecha: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  editar: '<path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m14 5 5 5"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  informacion: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  papelera: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  descargar: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  subir: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v5h16v-5"/>',
  agregar: '<path d="M12 5v14M5 12h14"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  cerrar: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  inicio: '<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/>',
  dispositivo: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  calculadora: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M8 6h8M8 11h1m6 0h1M8 15h1m6 0h1M8 19h1m6 0h1"/>',
  desplazar: '<path d="M3 12h18m-4-4 4 4-4 4M7 8l-4 4 4 4"/>',
  alerta: '<path d="m12 3 10 18H2Z"/><path d="M12 9v4m0 4h.01"/>',
  imprimir: '<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v8H6Z"/>',
};

function iconoUI(nombre) {
  return `<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONOS_UI[nombre] || ICONOS_UI.informacion}</svg>`;
}

function escaparHTML(valor) {
  return String(valor).replace(/[&<>"']/g, caracter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[caracter]));
}

function tarjetaEstadistica(label, valor, variante = '') {
  return `<div class="stat-card ${variante}"><span class="stat-label">${label}</span><span class="stat-value">${valor}</span></div>`;
}

function textoDias(cantidad) {
  return `${cantidad} ${cantidad === 1 ? 'día' : 'días'}`;
}

function etiquetaRegimen(s) {
  return s.tasaSeguro > 0 ? s.labelSeguro.split(' — ')[0] : 'Sin afiliación';
}

function consultaCalculo(etiqueta, contenido) {
  return `<details class="calculation-disclosure"><summary aria-label="Cálculo: ${etiqueta}">Ver cálculo</summary><div class="calculation-breakdown">${contenido}</div></details>`;
}

/* Recibe exclusivamente los resultados del motor existente. */
function actualizarResumenFinanciero(s) {
  const valores = {
    resumenBruto: s ? fmtSol(s.bruto) : '—',
    resumenSeguro: s ? fmtSol(s.descuentoSeguro) : '—',
    resumenDescuentos: s ? fmtSol(s.totalDescAdicional) : '—',
    resumenNeto: s ? fmtSol(s.neto) : '—',
    resumenSeguroNota: s ? (s.tasaSeguro > 0 ? `${textoDias(s.diasSeguro)} de aporte` : 'Sin afiliación') : 'Días aportables según contrato',
  };
  Object.entries(valores).forEach(([id, texto]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = texto;
  });
}
