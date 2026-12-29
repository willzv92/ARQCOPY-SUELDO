'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');
const ROOT = path.resolve(__dirname, '../..');

function crearApp(t, movil = false) {
  const raw = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = [...raw.matchAll(/<script src="(js\/[^\"]+)"><\/script>/g)].map(m => m[1].split('?')[0]);
  const html = raw.replace(/<script src="js\/[^\"]+"><\/script>/g, '').replace(/<link[^>]+fonts\.[^>]+>/g, '');
  const errores = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', error => errores.push(error.message));
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', virtualConsole: vc });
  const w = dom.window, d = w.document;
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.alert = () => {};
  w.confirm = () => true;
  w.matchMedia = query => ({ matches: query.includes('1023px') && movil, addEventListener() {} });
  for (const src of scripts) {
    const script = d.createElement('script');
    script.textContent = fs.readFileSync(path.join(ROOT, src), 'utf8');
    d.body.appendChild(script);
  }
  d.getElementById('mes').value = '3';
  d.getElementById('anio').value = '2026';
  w.sincronizarVistaUI();
  t.after(() => { dom.window.close(); assert.deepEqual(errores, [], 'Sin errores de ejecución de la interfaz'); });
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const input = el => el.dispatchEvent(new w.Event('input', { bubbles: true }));
  const change = el => el.dispatchEvent(new w.Event('change', { bubbles: true }));
  const tick = () => new Promise(resolve => w.queueMicrotask(resolve));
  return { w, d, click, input, change, tick };
}

function esperarEstado(w, d, prefijo) {
  return new Promise((resolve, reject) => {
    const observer = new w.MutationObserver(() => {
      if (!d.getElementById('saveStatus').textContent.startsWith(prefijo)) return;
      observer.disconnect(); w.clearTimeout(timer); resolve();
    });
    const timer = w.setTimeout(() => { observer.disconnect(); reject(new Error('No finalizó la importación')); }, 2000);
    observer.observe(d.getElementById('saveStatus'), { childList: true });
  });
}

test('estado inicial: indicadores vacíos y navegación de asistencia no disponible', t => {
  const { d } = crearApp(t);
  assert.equal(d.getElementById('resumenNeto').textContent, '—');
  assert.equal(d.getElementById('inicioVacio').hidden, false);
  assert.equal(d.querySelector('[data-section="stepAsistencia"]').getAttribute('aria-disabled'), 'true');
  assert.equal(d.querySelector('[data-section="stepAsistencia"]').tabIndex, -1);
  assert.equal(d.querySelectorAll('h1').length, 1);
});

test('generar días habilita las secciones y oculta el estado vacío', async t => {
  const { w, d, tick } = crearApp(t);
  w.generarDias(); await tick();
  assert.equal(d.getElementById('inicioVacio').hidden, true);
  assert.equal(d.querySelectorAll('#tbodyDias tr').length, 30);
  assert.equal(d.querySelector('[data-section="stepAsistencia"]').getAttribute('aria-disabled'), 'false');
  assert.equal(d.getElementById('estadoPlanilla').textContent, 'En edición');
});

test('el período del encabezado refleja los selectores de mes y año', t => {
  const { d, change } = crearApp(t);
  d.getElementById('mes').value = '1';
  d.getElementById('anio').value = '2027'; change(d.getElementById('anio'));
  assert.equal(d.getElementById('periodoActual').textContent, 'Febrero 2027');
});

test('las cuatro tarjetas financieras presentan exactamente la salida del motor existente', t => {
  const { w, d } = crearApp(t);
  d.getElementById('seguro').value = 'onp';
  d.getElementById('diaInicio').value = '5';
  d.getElementById('diaFin').value = '20';
  w.generarDias();
  d.getElementById('estado_6').value = 'falta'; w.onEstadoChange(6);
  d.getElementById('estado_7').value = 'libre'; w.onEstadoChange(7);
  d.getElementById('estado_8').value = 'feriado'; w.onEstadoChange(8);
  w.agregarDescuento(); d.getElementById('descMonto_1').value = '75'; w.actualizarTotalDescuentos();
  const a = w.acumularAsistencia(), v = w.obtenerTotalesAsistencia(a);
  const s = w.calcularSueldo(v.horasEfectivas, v.horasRegla, v.totalExtras_25, v.totalExtras_35,
    v.horasNoCubiertas, v.extrasUsadas_25, v.extrasUsadas_35, v.diasEnContrato, a);
  for (const [id, campo] of Object.entries({ resumenBruto: 'bruto', resumenSeguro: 'descuentoSeguro', resumenDescuentos: 'totalDescAdicional', resumenNeto: 'neto' })) {
    assert.equal(d.getElementById(id).textContent, w.fmtSol(s[campo]));
  }
  assert.equal(d.getElementById('resumenSeguroNota').textContent, '15 días de aporte');
  w.calcularYMostrar();
  assert.equal(d.querySelector('.boleta-total .value').textContent, d.getElementById('resumenNeto').textContent);
  assert.match(d.querySelector('[data-meta="contrato"]').textContent, /16 de 30 días/,
    'La cabecera presenta el período ya calculado por el motor, no una segunda fórmula');
});

test('el cambio de sueldo actualiza la vista previa sin alterar el valor hora', t => {
  const { w, d, input } = crearApp(t);
  w.generarDias();
  d.getElementById('sueldoBase').value = '1500'; input(d.getElementById('sueldoBase'));
  assert.equal(d.getElementById('resumenBruto').textContent, w.fmtSol(1500));
  assert.match(d.getElementById('sueldoBaseInfoText').textContent, /6\.25/);
});

test('los campos diarios tienen nombres accesibles y los encabezados identifican sus columnas', t => {
  const { w, d } = crearApp(t); w.generarDias();
  for (const el of d.querySelectorAll('#tbodyDias input, #tbodyDias select')) assert.ok(el.getAttribute('aria-label'));
  assert.equal(d.querySelectorAll('#tablaDias thead th[scope="col"]').length, 8);
  assert.equal(d.querySelector('#totalesBar th').colSpan, 5);
  assert.equal(d.querySelector('.table-wrap').tabIndex, 0);
});

test('horario incompleto: alerta accesible, foco en el campo y boleta bloqueada', async t => {
  const { w, d, input, click, tick } = crearApp(t); w.generarDias();
  const entrada = d.getElementById('entrada_2'); entrada.value = ''; input(entrada); await tick();
  click(d.querySelector('[data-action="calcular"]'));
  assert.equal(entrada.getAttribute('aria-invalid'), 'true');
  assert.equal(d.getElementById('bannerCamposPendientes').getAttribute('role'), 'alert');
  assert.match(d.getElementById('bannerCamposPendientes').textContent, /Revisa el horario de los días: 2/);
  assert.equal(d.activeElement.id, 'entrada_2');
  assert.equal(d.getElementById('boletaContainer').innerHTML, '');
});

test('libre y feriado mantienen los inputs bloqueados sin validación errónea', async t => {
  const { w, d, tick } = crearApp(t); w.generarDias();
  for (const [dia, estado] of [[1, 'libre'], [2, 'feriado']]) {
    d.getElementById('estado_' + dia).value = estado; w.onEstadoChange(dia);
  }
  await tick();
  for (const dia of [1, 2]) {
    assert.equal(d.getElementById('entrada_' + dia).disabled, true);
    assert.equal(d.getElementById('entrada_' + dia).getAttribute('aria-invalid'), 'false');
    assert.equal(d.getElementById('horasTrab_' + dia).textContent, '8.00h');
  }
});

test('menú móvil: abrir, cerrar con Escape y restaurar el foco', t => {
  const { d, w, click } = crearApp(t, true);
  const abrir = d.getElementById('abrirMenu'); abrir.focus(); click(abrir);
  assert.equal(abrir.getAttribute('aria-expanded'), 'true');
  assert.equal(d.getElementById('appShell').inert, true);
  assert.ok(d.getElementById('menuLateral').contains(d.activeElement));
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(abrir.getAttribute('aria-expanded'), 'false');
  assert.equal(d.getElementById('appShell').inert, false);
  assert.equal(d.getElementById('menuLateral').inert, true);
  assert.equal(d.activeElement.id, 'abrirMenu');
});

test('menú móvil: el foco se mantiene dentro del panel con Tab y Shift+Tab', t => {
  const { w, d, click } = crearApp(t, true); click(d.getElementById('abrirMenu'));
  const elementos = [...d.querySelectorAll('#menuLateral button, #menuLateral a[href]')].filter(el => el.tabIndex >= 0);
  const primero = elementos[0], ultimo = elementos[elementos.length - 1];
  ultimo.focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  assert.equal(d.activeElement, primero);
  primero.focus(); d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  assert.equal(d.activeElement, ultimo);
});

test('navegar desde el menú móvil cierra el panel y enfoca la sección', async t => {
  const { w, d, click, tick } = crearApp(t, true); w.generarDias(); await tick();
  click(d.getElementById('abrirMenu')); click(d.querySelector('[data-section="stepResumen"]'));
  assert.equal(d.activeElement.id, 'stepResumen');
  assert.equal(d.getElementById('appShell').inert, false);
  assert.equal(d.querySelector('[aria-current="step"]').dataset.section, 'stepResumen');
});

test('importar es un botón operable por teclado que abre el selector de archivos', t => {
  const { d, click } = crearApp(t);
  let abierto = false; d.getElementById('inputImportar').click = () => { abierto = true; };
  const boton = d.querySelector('[data-ui="seleccionar-archivo"]');
  assert.equal(boton.tagName, 'BUTTON'); click(boton); assert.equal(abierto, true);
});

test('la importación muestra carga y la retira cuando finaliza, sin modificar el cálculo', async t => {
  const { w, d, change, tick } = crearApp(t);
  const avance = { nombre: 'Prueba visual', mes: 3, anio: 2026, seguro: 'onp', diaInicio: 1, diaFin: 2,
    dias: [1, 2].map(dia => ({ dia, estado: 'trabajado', entrada: '08:30', salida: '17:00', almuerzo: '30' })), descuentos: [] };
  const inputFile = d.getElementById('inputImportar');
  Object.defineProperty(inputFile, 'files', { value: [new w.File([JSON.stringify(avance)], 'avance.json', { type: 'application/json' })] });
  const completado = esperarEstado(w, d, 'Avance importado.'); change(inputFile);
  assert.equal(d.getElementById('cargaImportacion').hidden, false);
  assert.equal(d.getElementById('appShell').getAttribute('aria-busy'), 'true');
  await completado; await tick();
  assert.equal(d.getElementById('cargaImportacion').hidden, true);
  assert.equal(d.getElementById('appShell').hasAttribute('aria-busy'), false);
  assert.equal(d.getElementById('resumenSeguro').textContent, w.fmtSol(82 * .13));
});

test('un archivo inválido también retira el indicador de carga y notifica el error', async t => {
  const { w, d, change, tick } = crearApp(t);
  const inputFile = d.getElementById('inputImportar');
  Object.defineProperty(inputFile, 'files', { value: [new w.File(['no es JSON'], 'error.json')] });
  const completado = esperarEstado(w, d, 'JSON no válido.'); change(inputFile);
  await completado; await tick();
  assert.equal(d.getElementById('cargaImportacion').hidden, true);
  assert.equal(d.getElementById('saveStatus').getAttribute('role'), 'status');
});

test('limpiar restaura navegación, estado vacío y tarjetas sin importes antiguos', async t => {
  const { w, d, tick } = crearApp(t); w.generarDias(); w.limpiarTodo(); await tick();
  assert.equal(d.getElementById('resumenNeto').textContent, '—');
  assert.equal(d.getElementById('inicioVacio').hidden, false);
  assert.equal(d.querySelector('[data-section="stepAsistencia"]').getAttribute('aria-disabled'), 'true');
});

test('boleta conserva ingresos, descuentos, neto, cinco tarjetas y botón de impresión', t => {
  const { w, d } = crearApp(t); w.generarDias(); w.calcularYMostrar();
  assert.equal(d.querySelectorAll('.boleta .resumen-item').length, 5);
  assert.match(d.querySelector('.boleta').textContent, /Total ingresos \(bruto\)/);
  assert.match(d.querySelector('.boleta').textContent, /Neto a pagar/);
  assert.ok(d.querySelector('[data-action="imprimir"]'));
  assert.equal(d.querySelectorAll('.boleta [style]').length, 0, 'Estilos de pantalla e impresión separados del HTML');
});

test('pantalla: ingresos y descuentos destacados frente al resumen compacto', t => {
  const { w, d } = crearApp(t);
  d.getElementById('seguro').value = 'onp';
  w.generarDias(); w.calcularYMostrar();
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const pantalla = new JSDOM(`<style>${css}</style>${d.querySelector('.boleta').outerHTML}`);
  t.after(() => pantalla.window.close());
  const tamano = selector => parseFloat(pantalla.window.getComputedStyle(pantalla.window.document.querySelector(selector)).fontSize);
  assert.equal(tamano('.boleta-section-title.ingreso'), 16);
  assert.equal(tamano('.boleta-section-title.descuento'), 16);
  assert.equal(tamano('.boleta-row .label'), 14);
  assert.equal(tamano('.boleta-row .value'), 15);
  assert.equal(tamano('.boleta-subtotal'), 16);
  assert.equal(tamano('.resumen-value'), 12);
  assert.ok(tamano('.boleta-row .label') > tamano('.resumen-label'));
  assert.ok(tamano('.boleta-row .value') > tamano('.resumen-value'));
  assert.ok(tamano('.boleta-total .value') > tamano('.boleta-subtotal'));
});

test('impresión: ingresos y descuentos tienen mayor tamaño que el resumen informativo', t => {
  const { w, d } = crearApp(t);
  d.getElementById('seguro').value = 'onp';
  w.generarDias(); w.calcularYMostrar();
  const css = fs.readFileSync(path.join(ROOT, 'css/print.css'), 'utf8');
  const impresion = new JSDOM(`<style>${css}</style>${d.querySelector('.boleta').outerHTML}`);
  t.after(() => impresion.window.close());
  const tamano = selector => parseFloat(impresion.window.getComputedStyle(impresion.window.document.querySelector(selector)).fontSize);
  assert.equal(tamano('.boleta-section-title.ingreso'), 12);
  assert.equal(tamano('.boleta-section-title.descuento'), 12);
  assert.equal(tamano('.boleta-row .label'), 10.5);
  assert.equal(tamano('.boleta-row .value'), 11);
  assert.equal(tamano('.boleta-subtotal'), 12);
  assert.ok(tamano('.boleta-row .label') > tamano('.resumen-label'));
  assert.ok(tamano('.boleta-row .value') > tamano('.resumen-value'));
  assert.ok(tamano('.boleta-section-title.ingreso') > tamano('.boleta-resumen .boleta-section-title'));
  assert.ok(tamano('.boleta-total .value') > tamano('.boleta-subtotal'));
});

test('controles con etiquetas, IDs únicos e iconos decorativos fuera del árbol accesible', t => {
  const { w, d } = crearApp(t); w.generarDias(); w.agregarDescuento();
  const ids = [...d.querySelectorAll('[id]')].map(el => el.id);
  assert.equal(ids.length, new Set(ids).size);
  for (const control of d.querySelectorAll('input:not([hidden]), select')) {
    assert.ok(control.getAttribute('aria-label') || control.labels.length, `Etiqueta de ${control.id}`);
  }
  for (const svg of d.querySelectorAll('svg')) assert.equal(svg.getAttribute('aria-hidden'), 'true');
});

test('tokens: texto y estados con contraste mínimo 4.5:1; contorno de campos al menos 3:1', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[\da-f]{3}(?:[\da-f]{3})?);/gi)].map(([, nombre, valor]) => [nombre, valor]));
  const luminancia = hex => {
    if (hex.length === 4) hex = '#' + [...hex.slice(1)].map(c => c + c).join('');
    const [r, g, b] = hex.slice(1).match(/../g).map(h => {
      const n = parseInt(h, 16) / 255;
      return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
    });
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const contraste = (a, b) => {
    const [max, min] = [luminancia(a), luminancia(b)].sort((a, b) => b - a);
    return (max + .05) / (min + .05);
  };
  for (const [texto, fondo] of [['text', 'card'], ['muted', 'card'], ['muted-light', 'card'], ['danger', 'danger-bg'], ['success', 'success-bg'], ['warning', 'warning-bg']]) {
    assert.ok(contraste(tokens[texto], tokens[fondo]) >= 4.5, `${texto} sobre ${fondo}`);
  }
  assert.ok(contraste('#ffffff', tokens.blue) >= 4.5, 'Botón primario');
  assert.ok(contraste(tokens['control-border'], '#ffffff') >= 3, 'Bordes de controles editables');
});

test('criterios bajo consulta: campos operativos visibles y reglas completas disponibles', t => {
  const { d, click } = crearApp(t);
  const consulta = d.getElementById('criteriosCalculo');
  assert.equal(consulta.open, false);
  for (const id of ['sueldoBase', 'seguro', 'diaInicio', 'diaFin', 'entradaDefecto', 'salidaDefecto']) {
    assert.equal(d.getElementById(id).closest('details'), null, `${id} permanece fuera de la ayuda plegable`);
  }
  click(consulta.querySelector('summary'));
  assert.equal(consulta.open, true);
  assert.match(consulta.textContent, /truncado a 2 decimales/);
  assert.match(consulta.textContent, /excluye faltas; incluye libres y feriados/);
  assert.match(consulta.textContent, /Regenerar conserva los registros existentes/);
});

test('boleta: desglose consultable sin recalcular ni modificar resultados', t => {
  const { w, d, click } = crearApp(t);
  d.getElementById('seguro').value = 'onp';
  w.generarDias(); w.calcularYMostrar();
  const neto = d.querySelector('.boleta-total .value').textContent;
  const detalle = d.querySelector('.calculation-disclosure');
  assert.equal(detalle.open, false);
  assert.equal(d.querySelector('.boleta-resumen').open, false);
  assert.ok(detalle.querySelector('summary').getAttribute('aria-label'));
  click(detalle.querySelector('summary')); assert.equal(detalle.open, true);
  assert.match(detalle.textContent, /30 días/);
  click(detalle.querySelector('summary')); assert.equal(detalle.open, false);
  assert.equal(d.querySelector('.boleta-total .value').textContent, neto);
});

test('impresión incluye todos los desgloses sin abrir la boleta original', t => {
  const { w, d } = crearApp(t);
  d.getElementById('seguro').value = 'onp';
  d.getElementById('diaInicio').value = '5';
  d.getElementById('diaFin').value = '20';
  w.generarDias();
  d.getElementById('estado_7').value = 'falta'; w.onEstadoChange(7);
  w.calcularYMostrar();
  w.imprimirBoleta();
  const iframe = d.getElementById('iframePrint');
  iframe.contentWindow.print = () => {};
  const copia = iframe.contentDocument;
  assert.ok(copia.querySelectorAll('details').length >= 4);
  assert.ok([...copia.querySelectorAll('details')].every(el => el.open));
  assert.ok([...d.querySelectorAll('.boleta details')].every(el => !el.open));
  assert.equal(copia.querySelector('.boleta-total .value').textContent, d.querySelector('.boleta-total .value').textContent);
  assert.ok(copia.body.textContent.includes(w.fmtSol(615)), 'La base de aporte se conserva en el documento');
  assert.equal(copia.querySelectorAll('.resumen-item').length, 5);
});

test('asistencia: la consulta conserva estados, recargos y orden de compensación', t => {
  const { d, click } = crearApp(t);
  const ayuda = d.querySelector('.table-help');
  assert.equal(ayuda.open, false);
  click(ayuda.querySelector('summary')); assert.equal(ayuda.open, true);
  assert.match(ayuda.textContent, /8 h pagadas/);
  assert.match(ayuda.textContent, /Primeras 2 h diarias al 25 %/);
  assert.match(ayuda.textContent, /primero con extras al 35 % y luego al 25 %/);
  assert.match(ayuda.textContent, /Las usadas no se pagan/);
});

test('déficit bruto y faltas no compensadas se distinguen sin cambiar sus valores', t => {
  const { w, d } = crearApp(t); w.generarDias();
  d.getElementById('estado_7').value = 'falta'; w.onEstadoChange(7);
  d.getElementById('salida_6').value = '20:00'; w.calcularFila(6);
  w.calcularYMostrar();
  assert.equal(d.querySelector('.resumen-item--adescontar .resumen-label').textContent, 'Déficit bruto');
  assert.equal(d.querySelector('.resumen-item--adescontar .resumen-value').textContent, '8.00h');
  const descuento = [...d.querySelectorAll('.boleta-row')].find(el => el.textContent.includes('Faltas no compensadas'));
  assert.match(descuento.querySelector('.calculation-breakdown').textContent, /5\.00 h/);
  assert.ok(descuento.textContent.includes(w.fmtSol(5 * 5.12)));
});
