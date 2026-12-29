/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   js/constants.js
   ============================================================ */

'use strict';

/* ============================================================
   ARQ-COPY — PLANILLA DE SUELDOS
   CONSTANTES LEGALES Y DE CONFIGURACIÓN
   ============================================================ */

/* ---- CONSTANTES LEGALES ---- */
const SUELDO_BASE       = 1230;            // Sueldo mínimo vigente (S/) — referencia legal y valor por defecto
const SUELDO_BASE_TXT   = 'S/ ' + SUELDO_BASE.toLocaleString('es-PE'); // "S/ 1,230" para etiquetas fijas
const DIAS_MES_BASE     = 30;              // Base legal peruana: 30 días/mes
const HORAS_DIARIAS     = 8;              // Jornada laboral estándar
const VALOR_HORA        = SUELDO_BASE / DIAS_MES_BASE / HORAS_DIARIAS; // S/5.125 (valor hora del mínimo legal)

/**
 * Devuelve el valor hora derivado de un sueldo base arbitrario.
 * No altera las tasas ni las reglas de cálculo; solo adapta el divisor
 * cuando el sueldo base varía en el tiempo.
 * @param {number} [sueldoBase=SUELDO_BASE] - sueldo base del período
 * @returns {number} sueldoBase / 30 / 8
 */
function valorHoraPara(sueldoBase = SUELDO_BASE) {
  // Redondeo hacia abajo (floor) a 2 decimales: 5.125 → 5.12
  return Math.floor((sueldoBase / DIAS_MES_BASE / HORAS_DIARIAS) * 100) / 100;
}

const TASA_EXTRA_25     = 0.25;           // Primeras 2 h.e. del día
const TASA_EXTRA_35     = 0.35;           // A partir de la 3.ª h.e. del día
const TASA_AFP          = 0.1137;         // Descuento AFP (11.37%) — sobre días de contrato
const TASA_ONP          = 0.13;           // Descuento ONP (13%) — sobre días de contrato

const MESES = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
];

const DIAS_SEMANA = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

/* ---- CONFIGURACIÓN POR DEFECTO DEL PERÍODO ---- */
const ALMUERZO_DEFECTO    = 30;           // minutos de almuerzo por defecto
const HORARIO_DEFECTO     = { entrada: '08:30', salida: '17:00', almuerzo: 30 }; // 8.00 h exactas

/* ---- ESTADOS DE DÍA (tabla de asistencia) ---- */
const ESTADO_TRABAJADO = 'trabajado';
const ESTADO_FALTA     = 'falta';
const ESTADO_LIBRE     = 'libre';
const ESTADO_FERIADO   = 'feriado';
const ESTADO_FUERA     = 'fuera';        // antes de inicio / después de retiro
const ESTADOS          = [ESTADO_TRABAJADO, ESTADO_FALTA, ESTADO_LIBRE, ESTADO_FERIADO];
