'use strict';

/* ============================================================
   LLENAR EJEMPLO
   ============================================================ */
function llenarEjemplo() {
  const { mes, anio, diaInicio, diaFin, diaLibre, entradaDefecto, salidaDefecto, almuerzoDefecto } = readState();
  const total = getDiasEnMes(mes, anio);
  const diasFin = diaFin || total;

  // Horarios variados para días laborales
  const salidaOpciones = ['17:00','17:30','18:00','18:30','19:00','19:30','20:00','20:30'];

  for (let d = 1; d <= total; d++) {
    if (d < diaInicio || d > diasFin) continue; // skip días fuera de contrato

    const diaSem = new Date(anio, mes, d).getDay();
    const esLibre = diaSem === diaLibre;
    const esFinde = diaSem === 0 || diaSem === 6;

    const entEl = document.getElementById(`entrada_${d}`);
    const salEl = document.getElementById(`salida_${d}`);
    const almEl = document.getElementById(`almuerzo_${d}`);
    const estEl = document.getElementById(`estado_${d}`);
    if (!entEl) continue;

    // Día libre o fin de semana sin registro
    if (esLibre || esFinde) {
      estEl.value = esLibre ? ESTADO_LIBRE : ESTADO_TRABAJADO;
      entEl.value = '';
      salEl.value = '';
      almEl.value = '0';
      entEl.disabled = true;
      salEl.disabled = true;
      almEl.disabled = true;
    } else {
      estEl.value = ESTADO_TRABAJADO;
      entEl.disabled = false;
      salEl.disabled = false;
      almEl.disabled = false;
      entEl.value = entradaDefecto;
      salEl.value = salidaOpciones[d % salidaOpciones.length];
      almEl.value = almuerzoDefecto;
    }
    calcularFila(d);
    onEstadoChange(d);
  }

  if (!readState().nombre) {
    document.getElementById('nombreEmpleado').value = 'Juan Carlos Flores Ríos';
  }

  // Ejemplo de descuentos
  const lista = document.getElementById('listaDescuentos');
  if (lista && lista.children.length === 0) {
    agregarDescuento();
    setTimeout(() => {
      const firstId = descuentoIdCounter;
      const cEl = document.getElementById(`descConcepto_${firstId}`);
      const mEl = document.getElementById(`descMonto_${firstId}`);
      if (cEl) cEl.value = 'Adelanto de sueldo';
      if (mEl) { mEl.value = '150'; actualizarTotalDescuentos(); }
    }, 50);
  }
}

/* ============================================================
   LIMPIAR TODO
   ============================================================ */
function limpiarTodo() {
  if (!confirm('¿Limpiar el registro actual? Los cambios no exportados se perderán.')) return;
  reiniciarRegistrosPeriodo();
  firmaBoletaGenerada = null;

  document.getElementById('nombreEmpleado').value = '';
  document.getElementById('mes').value  = new Date().getMonth();
  document.getElementById('anio').value = 2026;
  document.getElementById('seguro').value = 'ninguno';
  const diaIniReset = document.getElementById('diaInicio');
  if (diaIniReset) diaIniReset.value = 1;
  actualizarInfoSeguro();
  actualizarInfoDiaInicio();

  document.getElementById('stepAsistencia').style.display  = 'none';
  document.getElementById('stepDescuentos').style.display  = 'none';
  document.getElementById('stepResumen').style.display     = 'none';
  document.getElementById('btnEjemplo').style.display      = 'none';

  document.getElementById('tbodyDias').innerHTML      = '';
  document.getElementById('listaDescuentos').innerHTML = '';
  document.getElementById('boletaContainer').innerHTML = '';
  document.getElementById('statsGrid').innerHTML       = '';

  const totalRow = document.getElementById('descuentoTotalRow');
  if (totalRow) totalRow.style.display = 'none';

  descuentoIdCounter = 0;
  mostrarErroresFormulario([]);
  actualizarEstadoBoleta();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}
