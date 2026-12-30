'use strict';

/* Validación de entradas. No modifica fórmulas, tasas ni importes calculados. */
function numeroConDefecto(valor, defecto) {
  return valor == null || String(valor).trim() === '' ? defecto : Number(valor);
}

function clavePeriodo(st) {
  return `${st.anio}-${String(st.mes + 1).padStart(2, '0')}`;
}

function fechaDeDia(st, dia) {
  return `${clavePeriodo(st)}-${String(dia).padStart(2, '0')}`;
}

function esHoraValida(valor) {
  return typeof valor === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(valor);
}

function erroresCabecera(st) {
  const errores = [];
  const agregar = (campo, mensaje) => errores.push({ campo, mensaje });
  if (!Number.isInteger(st.mes) || st.mes < 0 || st.mes > 11) agregar('mes', 'Selecciona un mes válido.');
  if (!Number.isInteger(st.anio) || st.anio < 2026 || st.anio > 2126) agregar('anio', 'Selecciona un año válido.');
  const total = errores.length ? 0 : getDiasEnMes(st.mes, st.anio);
  if (!Number.isInteger(st.diaInicio) || st.diaInicio < 1 || st.diaInicio > total) agregar('diaInicio', 'El día de inicio no pertenece al mes seleccionado.');
  if (!Number.isInteger(st.diaFin) || st.diaFin < 1 || st.diaFin > total) agregar('diaFin', 'El día de fin no pertenece al mes seleccionado.');
  if (st.diaInicio > st.diaFin) agregar('diaFin', 'El día de fin debe ser igual o posterior al inicio.');
  if (!Number.isFinite(st.sueldoBase) || st.sueldoBase <= 0 || st.sueldoBase > Number.MAX_SAFE_INTEGER / 100) agregar('sueldoBase', 'Ingresa un sueldo base positivo y válido.');
  if (!['ninguno', 'afp', 'onp'].includes(st.seguro)) agregar('seguro', 'Selecciona un régimen pensionario válido.');
  if (!Number.isInteger(st.almuerzoDefecto) || st.almuerzoDefecto < 0 || st.almuerzoDefecto > 240) agregar('almuerzoDefecto', 'El almuerzo debe estar entre 0 y 240 minutos.');
  if (!esHoraValida(st.entradaDefecto)) agregar('entradaDefecto', 'Ingresa una hora de entrada válida.');
  if (!esHoraValida(st.salidaDefecto) || (esHoraValida(st.entradaDefecto) && st.entradaDefecto >= st.salidaDefecto)) agregar('salidaDefecto', 'La salida debe ser posterior a la entrada.');
  return errores;
}

function erroresRegistroDia(registro, dia) {
  if (registro.estado !== ESTADO_TRABAJADO) return [];
  const errores = [];
  if (!registro.entrada) errores.push({ campo: `entrada_${dia}`, mensaje: `Completa la entrada del día ${dia}.` });
  else if (!esHoraValida(registro.entrada)) errores.push({ campo: `entrada_${dia}`, mensaje: `Revisa la entrada del día ${dia}.` });
  if (!registro.salida) errores.push({ campo: `salida_${dia}`, mensaje: `Completa la salida del día ${dia}.` });
  else if (!esHoraValida(registro.salida) || (esHoraValida(registro.entrada) && registro.entrada >= registro.salida)) errores.push({ campo: `salida_${dia}`, mensaje: `La salida del día ${dia} debe ser posterior a la entrada.` });
  const almuerzo = numeroConDefecto(registro.almuerzo, 0);
  if (!Number.isInteger(almuerzo) || almuerzo < 0 || almuerzo > 240) errores.push({ campo: `almuerzo_${dia}`, mensaje: `El almuerzo del día ${dia} debe estar entre 0 y 240 minutos.` });
  return errores;
}

function obtenerErroresFormulario({ incluirDias = true, exigirPeriodo = true } = {}) {
  const st = readState();
  const errores = erroresCabecera(st);
  if (errores.length) return errores;
  const tbody = document.getElementById('tbodyDias');
  if (exigirPeriodo && (!tbody?.children.length || tbody.dataset.periodo !== clavePeriodo(st))) {
    return [{ campo: 'mes', mensaje: 'Genera los días del período seleccionado.' }];
  }
  if (exigirPeriodo && (Number(tbody.dataset.inicio) !== st.diaInicio || Number(tbody.dataset.fin) !== st.diaFin)) {
    return [{ campo: 'diaInicio', mensaje: 'Genera la asistencia para aplicar el nuevo rango de contrato.' }];
  }
  if (incluirDias) {
    for (let dia = st.diaInicio; dia <= st.diaFin; dia++) {
      const entrada = document.getElementById(`entrada_${dia}`);
      if (!entrada) {
        errores.push({ campo: 'diaInicio', mensaje: 'Genera los días para aplicar el nuevo período de contrato.' });
        break;
      }
      errores.push(...erroresRegistroDia({
        estado: document.getElementById(`estado_${dia}`)?.value,
        entrada: entrada.value,
        salida: document.getElementById(`salida_${dia}`)?.value || '',
        almuerzo: document.getElementById(`almuerzo_${dia}`)?.value ?? '',
      }, dia));
    }
  }
  document.querySelectorAll('.descuento-item').forEach(item => {
    const id = item.id.replace('descItem_', '');
    const monto = numeroConDefecto(document.getElementById(`descMonto_${id}`)?.value, 0);
    if (!Number.isFinite(monto) || monto < 0 || monto > Number.MAX_SAFE_INTEGER / 100) errores.push({ campo: `descMonto_${id}`, mensaje: 'El descuento debe ser un importe no negativo y válido.' });
  });
  return errores;
}

function mostrarErroresFormulario(errores) {
  document.querySelectorAll('[data-error-validacion]').forEach(el => {
    el.classList.remove('input-error');
    el.removeAttribute('aria-invalid');
    el.removeAttribute('data-error-validacion');
  });
  const aviso = document.getElementById('bannerValidacion');
  if (aviso) {
    aviso.textContent = errores[0]?.mensaje || '';
    aviso.hidden = errores.length === 0;
  }
  errores.forEach(({ campo }) => {
    const el = document.getElementById(campo);
    if (!el) return;
    el.classList.add('input-error');
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('data-error-validacion', 'true');
  });
}

/* Acepta el formato de avances existente y sus campos opcionales antiguos.
   La validación completa termina antes de tocar cualquier control de la app. */
function validarAvance(datos) {
  const fallo = mensaje => { throw new Error(`Avance no válido: ${mensaje}`); };
  const objeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
  const texto = (valor, defecto, nombre) => {
    if (valor == null) return defecto;
    if (typeof valor !== 'string') fallo(`${nombre} debe ser texto.`);
    return valor;
  };
  const numero = (valor, defecto, nombre) => {
    if (valor == null || valor === '') return defecto;
    if (!['string', 'number'].includes(typeof valor) || !Number.isFinite(Number(valor))) fallo(`${nombre} no es un número válido.`);
    return Number(valor);
  };
  if (!objeto(datos)) fallo('se esperaba un objeto.');
  const mes = numero(datos.mes, NaN, 'Mes');
  const anio = numero(datos.anio, NaN, 'Año');
  const st = {
    mes, anio,
    sueldoBase: numero(datos.sueldoBase, SUELDO_BASE, 'Sueldo base'),
    diaInicio: numero(datos.diaInicio, 1, 'Inicio'),
    diaFin: numero(datos.diaFin, getDiasEnMes(mes, anio), 'Fin'),
    seguro: texto(datos.seguro, 'ninguno', 'Régimen'),
    almuerzoDefecto: numero(datos.almuerzoDefecto, ALMUERZO_DEFECTO, 'Almuerzo base'),
    entradaDefecto: texto(datos.entradaDefecto, HORARIO_DEFECTO.entrada, 'Entrada base'),
    salidaDefecto: texto(datos.salidaDefecto, HORARIO_DEFECTO.salida, 'Salida base'),
  };
  const errores = erroresCabecera(st);
  if (errores.length) fallo(errores[0].mensaje);
  if (!Array.isArray(datos.dias)) fallo('la asistencia debe ser una lista.');
  const total = getDiasEnMes(mes, anio);
  if (datos.dias.length > total) fallo('hay más registros que días en el mes.');
  const vistos = new Set();
  const dias = datos.dias.map(item => {
    if (!objeto(item)) fallo('registro de asistencia incorrecto.');
    const dia = numero(item.dia, NaN, 'Día');
    if (!Number.isInteger(dia) || dia < 1 || dia > total || vistos.has(dia)) fallo('día fuera de mes o duplicado.');
    vistos.add(dia);
    const estado = texto(item.estado, ESTADO_TRABAJADO, 'Estado') || ESTADO_TRABAJADO;
    if (!ESTADOS.includes(estado)) fallo('estado de asistencia desconocido.');
    const entrada = texto(item.entrada, '', 'Entrada');
    const salida = texto(item.salida, '', 'Salida');
    if ((entrada && !esHoraValida(entrada)) || (salida && !esHoraValida(salida))) fallo(`horario no válido en el día ${dia}.`);
    const almuerzo = item.almuerzo == null ? '0' : item.almuerzo;
    const minutos = numero(almuerzo, 0, 'Almuerzo');
    if (!Number.isInteger(minutos) || minutos < 0 || minutos > 240) fallo(`almuerzo no válido en el día ${dia}.`);
    return { dia, estado, entrada, salida, almuerzo: almuerzo === '' ? '' : String(minutos) };
  });
  if (datos.descuentos != null && !Array.isArray(datos.descuentos)) fallo('los descuentos deben ser una lista.');
  const descuentos = (datos.descuentos || []).map(item => {
    if (!objeto(item)) fallo('descuento incorrecto.');
    const concepto = texto(item.concepto, '', 'Concepto');
    const monto = numero(item.monto, 0, 'Importe');
    if (monto < 0 || monto > Number.MAX_SAFE_INTEGER / 100) fallo('importe de descuento no válido.');
    return { concepto, monto: item.monto === '' ? '' : String(monto) };
  });
  return { ...st, nombre: texto(datos.nombre, '', 'Nombre'), dias, descuentos };
}
