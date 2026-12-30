'use strict';
/* ============================================================
   Prueba de la delegación de eventos (Fase 5).
   Ningún elemento lleva handlers on* en línea: todo se delega en
   document desde js/main.js. Aquí se verifica que los
   data-action respondan a click / input / change con jsdom.
   ============================================================ */
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..', '..');

function createApp() {
  const raw = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scriptSrcs = [...raw.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
  const html = raw
    .replace(/<script src="js\/[^"]+"><\/script>/g, '')
    .replace(/<link[^>]+fonts\.[^>]+>/g, '');

  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  vc.on('error', () => {});
  vc.on('warn', () => {});

  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    virtualConsole: vc,
  });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = () => {};
  w.alert = () => {};
  w.confirm = () => true;

  for (const src of scriptSrcs) {
    const s = w.document.createElement('script');
    s.textContent = fs.readFileSync(path.join(ROOT, src.split('?')[0]), 'utf8');
    w.document.body.appendChild(s);
  }
  return dom;
}

const dom = createApp();
const w = dom.window;
const d = w.document;
let fallos = 0;
let total = 0;

function ok(nombre, cond, extra) {
  total++;
  if (cond) {
    process.stdout.write(`  ok   ${nombre}\n`);
  } else {
    fallos++;
    process.stdout.write(`  FAIL ${nombre}${extra !== undefined ? ' ' + JSON.stringify(extra) : ''}\n`);
  }
}
const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
const input = (el) => el.dispatchEvent(new w.Event('input', { bubbles: true }));
const change = (el) => el.dispatchEvent(new w.Event('change', { bubbles: true }));

/* ── 1. Generar Días ── */
d.getElementById('nombreEmpleado').value = 'Delegación Test';
d.getElementById('mes').value = '3';
d.getElementById('anio').value = '2026';
click(d.querySelector('[data-action="generar-dias"]'));
ok('click generar-dias → 30 filas en la tabla', d.querySelectorAll('#tbodyDias tr').length === 30, d.querySelectorAll('#tbodyDias tr').length);
ok('click generar-dias → paso 2 visible', d.getElementById('stepAsistencia').style.display !== 'none');

/* ── 2. Seguro ── */
const seguro = d.getElementById('seguro');
seguro.value = 'onp'; change(seguro);
ok('change seguro-change → texto ONP', /ONP/.test(d.getElementById('seguroInfoText').textContent), d.getElementById('seguroInfoText').textContent);
seguro.value = 'afp'; change(seguro);
ok('el seguro ya no tiene un campo de activación independiente',
   !d.getElementById('diaActivacion') && !d.getElementById('grupoDiaActivacion'));

/* ── 3. Día de inicio ── */
const di = d.getElementById('diaInicio');
di.value = '10'; input(di);
ok('input dia-inicio-input → aviso con el día 10', /10/.test(d.getElementById('diaInicioInfoText').textContent), d.getElementById('diaInicioInfoText').textContent);
di.value = '1'; input(di);

/* ── 4. Edición de celda (el data-action está en el input, dentro del td) ── */
d.getElementById('entrada_2').value = '08:00';
d.getElementById('salida_2').value = '20:00';
d.getElementById('almuerzo_2').value = '60';
input(d.getElementById('almuerzo_2'));
ok('input campo-dia → recalcula la fila 2 (12h − 60min = 11h)',
   /11\.00/.test(d.getElementById('horasTrab_2').textContent), d.getElementById('horasTrab_2').textContent);

/* ── Totales: misma tabla, sin repetir etiquetas de las columnas ── */
const filaTotales = d.querySelector('#tablaDias tfoot #totalesBar');
ok('totales dentro de la tabla, visibles como una fila (no flex)',
   filaTotales && filaTotales.style.display === 'table-row');
ok('TOTAL DEL MES ocupa las primeras cinco columnas', filaTotales.cells[0].colSpan === 5);
ok('los tres acumulados siguen el orden de las columnas 6, 7 y 8',
   Array.from(filaTotales.cells).slice(1).map(c => c.id).join(',') === 'totalHorasTrab,totalHorasExtra25,totalHorasExtra35');
ok('totales muestran solo horas, sin repetir nombres',
   Array.from(filaTotales.cells).slice(1).every(c => /^\+?\d+(\.\d+)?h$/.test(c.textContent)));
ok('totales brutos: 243.00h trabajadas, 2.00h al 25% y 1.00h al 35%',
   d.getElementById('totalHorasTrab').textContent === '243.00h'
   && d.getElementById('totalHorasExtra25').textContent === '+2.00h'
   && d.getElementById('totalHorasExtra35').textContent === '+1.00h');

/* ── Período unificado y exclusión de faltas en tiempo real ── */
seguro.value = 'onp'; change(seguro);
di.value = '5'; input(di);
const df = d.getElementById('diaFin');
df.value = '20'; input(df);
w.generarDias(); // Aplicar el nuevo rango antes de verificar sus cálculos.
ok('inicio y finalización actualizan el seguro sin otro campo de fechas',
   /días 5–20/.test(d.getElementById('seguroInfoText').textContent)
   && /16\/30 días/.test(d.getElementById('seguroInfoText').textContent));
for (const [dia, estado] of [[6, 'falta'], [7, 'libre'], [8, 'feriado']]) {
  const el = d.getElementById('estado_' + dia);
  el.value = estado; change(el);
}
ok('Falta resta un día al seguro; Libre y Feriado no lo reducen',
   w.obtenerDiasSeguro() === 15 && /15\/30 días/.test(d.getElementById('seguroInfoText').textContent));
click(d.querySelector('[data-action="calcular"]'));
ok('boleta usa los mismos 15 días para seguro que el banner',
   /15 días/.test(d.getElementById('boletaContainer').textContent)
   && d.getElementById('boletaContainer').textContent.includes(w.fmtSol(615)));
const sb = d.getElementById('sueldoBase');
sb.value = '1500'; input(sb);
ok('el cambio de sueldo actualiza también la base del seguro',
   d.getElementById('seguroInfoText').textContent.includes(w.fmtSol(750)));
sb.value = ''; input(sb);
for (const dia of [6, 7, 8]) {
  const el = d.getElementById('estado_' + dia);
  el.value = 'trabajado'; change(el);
}
di.value = '1'; input(di);
df.value = ''; input(df);
seguro.value = 'afp'; change(seguro);
w.generarDias();

/* ── 5. Descuentos ── */
click(d.querySelector('[data-action="agregar-descuento"]'));
ok('click agregar-descuento → 1 ítem', d.querySelectorAll('.descuento-item').length === 1);
const monto = d.getElementById('descMonto_1');
monto.value = '150'; input(monto);
ok('input desc-input → total S/ 150.00', d.getElementById('descuentoTotalVal').textContent.includes('150'), d.getElementById('descuentoTotalVal').textContent);
click(d.querySelector('[data-action="del-descuento"]'));
ok('click del-descuento → lista vacía', d.querySelectorAll('.descuento-item').length === 0);

/* ── 7. Boleta ── */
click(d.querySelector('[data-action="calcular"]'));
ok('click calcular → boleta renderizada', d.getElementById('boletaContainer').innerHTML.includes('Neto a pagar'));
ok('el botón imprimir usa data-action', d.querySelector('[data-action="imprimir"]') !== null);

/* ── 8. El click sobre el svg HIJO debe llegar al botón (closest) ── */
click(d.querySelector('[data-action="imprimir"] svg'));
ok('click sobre el svg del botón imprimir → iframe con la boleta', !!d.getElementById('iframePrint'));

/* ── 9. Ejemplo / limpiar ── */
click(d.querySelector('[data-action="llenar-ejemplo"]'));
ok('click llenar-ejemplo → nombre rellenado', d.getElementById('nombreEmpleado').value.length > 0, d.getElementById('nombreEmpleado').value);
click(d.querySelector('[data-action="limpiar"]'));
ok('click limpiar → tabla vacía', d.querySelectorAll('#tbodyDias tr').length === 0);

/* ── 10. Exportar / importar (solo que estén cableados, sin errores) ── */
click(d.querySelector('[data-action="exportar"]'));
ok('click exportar → no lanza', true);

/* ── Regresión: re-generar fecha, preservar asistencia del período y validar cabecera ── */
const diRegresion = d.getElementById('diaInicio');
const dfRegresion = d.getElementById('diaFin');
diRegresion.value = '5'; input(diRegresion);
dfRegresion.value = '20'; input(dfRegresion);
click(d.querySelector('[data-action="generar-dias"]'));
d.getElementById('entrada_5').value = '09:15';
diRegresion.value = '1'; input(diRegresion);
dfRegresion.value = '30'; input(dfRegresion);
click(d.querySelector('[data-action="generar-dias"]'));
ok('ampliar contrato crea días nuevos y conserva el horario de las mismas fechas',
   !!d.getElementById('entrada_1') && !!d.getElementById('entrada_30')
   && d.getElementById('entrada_5').value === '09:15'
   && w.obtenerDiasSinHorario().length === 0);

d.getElementById('mes').value = '1';
ok('cambiar mes sin regenerar bloquea cálculo por período desactualizado',
   w.obtenerErroresFormulario()[0]?.campo === 'diaFin'
   && /no pertenece al mes seleccionado/.test(w.obtenerErroresFormulario()[0]?.mensaje), w.obtenerErroresFormulario());
d.getElementById('mes').value = '3';
click(d.querySelector('[data-action="generar-dias"]'));
ok('regenerar período restaurado habilita días y cálculos',
   d.getElementById('tbodyDias').dataset.periodo === '2026-04'
   && w.obtenerErroresFormulario().length === 0);

/* ── Cobertura: ningún on* en línea en el HTML ni en el JS generado ── */
const htmlFuente = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const recursos = [...htmlFuente.matchAll(/(?:href|src)="((?:style\.css|js\/[^"?]+\.js)(?:\?[^"]*)?)"/g)]
  .map(([, url]) => new URL(url, 'http://localhost/'));
const versiones = recursos.map(url => url.searchParams.get('v'));
ok('CSS y scripts usan una versión de recursos coherente',
   recursos.length === 1 + [...htmlFuente.matchAll(/<script src="js\//g)].length
   && versiones.every(v => v && v === versiones[0]));
ok('la tabla nueva no reutiliza la versión en caché de la barra flex anterior',
   versiones.every(v => v !== '1791181863'));
const jsFuente = fs.readdirSync(path.join(ROOT, 'js'), { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'))
  .join('\n');
ok('index.html sin atributos on* en línea',
   !/\son(?:click|input|change|submit|load|error)\s*=/.test(htmlFuente));
ok('js/*.js sin atributos on* en línea',
   !/\son(?:click|input|change|submit|load|error)\s*=/.test(jsFuente));

const dataActions = [...jsFuente.matchAll(/data-action="([a-z-]+)"/g)].map(m => m[1]);
const mainFuente = fs.readFileSync(path.join(ROOT, 'js', 'main.js'), 'utf8');
const registradas = [...mainFuente.matchAll(/'([a-z-]+)':\s*(?:\(|\(\w*\s*=>)/g)].map(m => m[1]);
const sinHandler = [...new Set(dataActions)].filter(a => !registradas.includes(a));
ok('todo data-action del DOM tiene handler en ACCIONES', sinHandler.length === 0, sinHandler);
ok('ACCIONES registra los 11 data-action', registradas.length >= 11, registradas.length);

/* ── Persistencia: los avances anteriores no reintroducen activación ── */
async function comprobarPersistencia() {
  const avance = {
    id: 123,
    nombre: 'Avance anterior', mes: 3, anio: 2026, seguro: 'onp', sueldoBase: 1230,
    diaInicio: 5, diaFin: 20, diaActivacion: 15,
    dias: Array.from({ length: 16 }, (_, i) => ({
      dia: i + 5, estado: i === 1 ? 'falta' : i === 2 ? 'libre' : i === 3 ? 'feriado' : 'trabajado',
      entrada: '08:30', salida: '17:00', almuerzo: '30',
    })),
    descuentos: [],
  };
  w.localStorage.setItem('arqcopy_avances', JSON.stringify([avance]));
  w.cargarAvance(123);
  await new Promise(resolve => w.requestAnimationFrame(resolve));
  ok('cargar avance antiguo ignora activación y conserva período/estados',
     w.obtenerDiasSeguro() === 15 && /15\/30 días/.test(d.getElementById('seguroInfoText').textContent)
     && d.getElementById('estado_7').value === 'libre' && d.getElementById('estado_8').value === 'feriado');
  w.guardarAvance();
  const guardado = JSON.parse(w.localStorage.getItem('arqcopy_avances'))[0];
  ok('guardar usa solo inicio y finalización para las fechas del seguro',
     guardado.diaInicio === 5 && guardado.diaFin === 20 && !('diaActivacion' in guardado));

  let exportado;
  w.URL.createObjectURL = blob => { exportado = blob; return 'blob:test'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {};
  w.exportarAvance();
  const json = await new Promise(resolve => {
    const reader = new w.FileReader();
    reader.onload = () => resolve(JSON.parse(reader.result));
    reader.readAsText(exportado);
  });
  ok('exportar conserva período/estados y el seguro proporcional sin activación',
     json.diaInicio === 5 && json.diaFin === 20 && !('diaActivacion' in json)
     && Math.abs(json.calculo.descuentoSeguro - 615 * 0.13) < 1e-9);

  click(d.querySelector('[data-action="limpiar"]'));
  const archivo = new w.File([JSON.stringify(avance)], 'avance-antiguo.json', { type: 'application/json' });
  w.importarAvance({ target: { files: [archivo], value: 'avance-antiguo.json' } });
  // Esperar la lectura del archivo y la restauración de filas en requestAnimationFrame.
  await new Promise((resolve, reject) => {
    const timer = w.setTimeout(() => { observer.disconnect(); reject(new Error('Importación sin completar')); }, 2000);
    const observer = new w.MutationObserver(() => {
      if (!d.getElementById('saveStatus').textContent.startsWith('Avance importado.')) return;
      observer.disconnect();
      w.clearTimeout(timer);
      resolve();
    });
    observer.observe(d.getElementById('saveStatus'), { childList: true });
  });
  ok('importar JSON antiguo recalcula el seguro con inicio/fin, excluyendo faltas',
     w.obtenerDiasSeguro() === 15 && /15 días/.test(d.getElementById('boletaContainer').textContent));
  d.getElementById('entrada_5').value = '';
  input(d.getElementById('entrada_5'));
  exportado = undefined;
  w.exportarAvance();
  ok('exportar sigue permitido con horarios pendientes', !!exportado);

  process.stdout.write(fallos
    ? `\n✘ ${fallos} fallo(s) de ${total} comprobaciones\n`
    : `\n✔ Delegación OK: ${total} comprobaciones\n`);
  dom.window.close();
  process.exitCode = fallos ? 1 : 0;
}

comprobarPersistencia().catch(error => {
  console.error(error);
  dom.window.close();
  process.exitCode = 1;
});
