'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, llenarTabla } = require('./helpers/app');

// Valor hora con redondeo hacia abajo a 2 decimales: floor(5.125 * 100) / 100 = 5.12
const V = Math.floor((1230 / 30 / 8) * 100) / 100;

// Signature: calcularSueldo(horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
//                            extrasUsadas_25, extrasUsadas_35, diasEnContrato)

// Escenario REGLA 1: 240h reglamentarias, sin extras, sin déficit, 30 días de contrato
const REGLA1 = [240, 240, 0, 0, 0, 0, 0, 30];

function sueldo(estado, args) {
  const { doc, app } = cargarApp({ seguro: 'ninguno', diaInicio: '1', ...estado });
  return { doc, r: app.calcularSueldo(...args) };
}

function sueldoConAsistencia(estado, dias = {}) {
  const { doc, app } = cargarApp(estado);
  const { mes, anio } = app.readState();
  llenarTabla(doc, mes, anio, d => ({ entrada: '08:30', salida: '17:00', almuerzo: 30, ...dias[d] }));
  const acum = app.acumularAsistencia();
  const t = app.obtenerTotalesAsistencia(acum);
  const r = app.calcularSueldo(t.horasEfectivas, t.horasRegla, t.totalExtras_25, t.totalExtras_35,
    t.horasNoCubiertas, t.extrasUsadas_25, t.extrasUsadas_35, t.diasEnContrato, acum);
  return { doc, app, t, r };
}

test('valor hora = floor(S/ 1,230 / 30 / 8 × 100) / 100 = 5.12', () => {
  const { r } = sueldo({}, REGLA1);
  assert.equal(r.valorHora, V);
  assert.equal(V, 5.12);
});

test('mes completo sin extras → sueldo base íntegro, neto = base', () => {
  const { r } = sueldo({}, REGLA1);
  // valorDia = 1230/30 = 41; sueldoBaseMax = 41 × 30 = 1230
  assert.equal(r.sueldoBaseMax, 1230);
  assert.equal(r.sueldoBasePagado, 1230);
  assert.equal(r.descuentoFaltas, 0);
  assert.equal(r.bruto, 1230);
  assert.equal(r.pagoExtras, 0);
  assert.equal(r.neto, 1230);
});

test('mes calendario completo siempre paga sueldo base íntegro en meses de 28, 29, 30 y 31 días', () => {
  for (const [mes, anio, dias] of [['1', '2027', 28], ['1', '2028', 29], ['3', '2026', 30], ['0', '2026', 31]]) {
    const { r } = sueldoConAsistencia({ mes, anio, diaInicio: '1', diaFin: String(dias), seguro: 'ninguno' });
    assert.equal(r.diasEnContrato, dias);
    assert.equal(r.sueldoBaseMax, 1230, `${dias} días calendario: base mensual completa`);
    assert.equal(r.sueldoBasePagado, 1230);
    assert.equal(r.bruto, 1230);
  }
  const personalizado = sueldoConAsistencia({ mes: '1', anio: '2027', diaInicio: '1', diaFin: '28', sueldoBase: '1500', seguro: 'ninguno' });
  assert.equal(personalizado.r.sueldoBaseMax, 1500);
  assert.equal(personalizado.r.bruto, 1500);
});

test('mes completo: falta reduce por horas, libre y feriado son pagados, base sigue siendo 1230', () => {
  const { r, t } = sueldoConAsistencia({ mes: '3', anio: '2026', diaInicio: '1', diaFin: '30', seguro: 'ninguno' }, {
    3: { estado: 'falta' },
    4: { estado: 'libre', entrada: '', salida: '', almuerzo: 0 },
    5: { estado: 'feriado', entrada: '', salida: '', almuerzo: 0 },
  });
  assert.equal(r.diasEnContrato, 30);
  assert.equal(r.sueldoBaseMax, 1230);
  assert.equal(t.diasLibres, 2);
  assert.equal(t.horasTrabajadas, 29 * 8);
  assert.equal(r.descuentoFaltas, 8 * V);
  assert.equal(r.sueldoBasePagado, 1230 - 8 * V);
  assert.equal(r.bruto, 1230 - 8 * V);
});

test('período parcial deduce del sueldo mensual los días fuera del contrato', () => {
  const { r } = sueldoConAsistencia({ mes: '0', anio: '2026', diaInicio: '3', diaFin: '20', seguro: 'ninguno' });
  assert.equal(r.diasEnContrato, 18);
  assert.equal(r.sueldoBaseMax, 1230 - (1230 / 30) * 13);
  assert.equal(r.sueldoBaseMax, 697);
  assert.equal(r.sueldoBasePagado, 697);
});

test('mismo contrato 5–20 deduce 15 días fuera en mes de 31 días', () => {
  const { r } = sueldoConAsistencia({ mes: '0', anio: '2026', diaInicio: '5', diaFin: '20', seguro: 'ninguno' });
  assert.equal(r.diasEnContrato, 16);
  assert.equal(r.sueldoBaseMax, 1230 - (1230 / 30) * 15);
  assert.equal(r.sueldoBaseMax, 615);
});

test('inicio día 5 → sueldo base = (1230/30) × 26 = 1066', () => {
  const { r } = sueldo({ diaInicio: '5' }, REGLA1);
  const valorDia = 1230 / 30; // 41
  const esperado = valorDia * 26; // 1066
  assert.equal(r.sueldoBaseMax, esperado);
  assert.equal(r.sueldoBasePagado, esperado);
  assert.equal(r.bruto, esperado);
  assert.equal(r.neto, esperado);
});

test('inicio día 5, retiro día 20 → sueldo base = (1230/30) × 16 = 656', () => {
  const { r } = sueldo({ diaInicio: '5', diaFin: '20' }, REGLA1);
  const valorDia = 1230 / 30; // 41
  const esperado = valorDia * 16; // 656
  assert.equal(r.sueldoBaseMax, esperado);
  assert.equal(r.sueldoBasePagado, esperado);
  assert.equal(r.bruto, esperado);
});

test('faltas residuales se descuentan a valor de la hora (5.12)', () => {
  // 6 horas de déficit sin cobertura → descuento = 6 × 5.12 = 30.72
  const { r } = sueldo({}, [234, 240, 0, 0, 6, 0, 0, 30]);
  assert.equal(r.descuentoFaltas, 6 * V);
  assert.equal(r.sueldoBasePagado, 1230 - 6 * V);
  assert.equal(r.bruto, 1230 - 6 * V);
  assert.equal(r.neto, 1230 - 6 * V);
});

test('pago de horas extras netas: 25% y 35% sobre el valor hora 5.12', () => {
  // 60h @25% + 10h @35%, sin déficit
  const { r } = sueldo({}, [240, 240, 60, 10, 0, 0, 0, 30]);
  const esperado = 60 * V * 1.25 + 10 * V * 1.35;
  assert.ok(Math.abs(r.pagoExtras - esperado) < 1e-9);
  assert.equal(r.bruto, 1230 + esperado);
  assert.equal(r.extras_25, 60);
  assert.equal(r.extras_35, 10);
});

test('extras usadas para cubrir déficit no se pagan', () => {
  // 4h de déficit, 3h @35% y 2h @25% brutas → se usan 3@35 y 1@25, sobra 1@25
  const { r } = sueldo({}, [240, 240, 1, 0, 0, 1, 3, 30]);
  assert.equal(r.extrasUsadas_25, 1);
  assert.equal(r.extrasUsadas_35, 3);
  assert.equal(r.extras_25, 1);   // sobrante neto
  assert.equal(r.extras_35, 0);
  assert.equal(r.pagoExtras, 1 * V * 1.25 + 0 * V * 1.35);
  assert.equal(r.horasNoCubiertas, 0);
});

test('seguro "ninguno" no descuenta nada', () => {
  const { r } = sueldo({ seguro: 'ninguno' }, REGLA1);
  assert.equal(r.descuentoSeguro, 0);
  assert.equal(r.tasaSeguro, 0);
  assert.equal(r.labelSeguro, 'No Inscrito');
  assert.equal(r.neto, 1230);
});

test('AFP 11.37% sobre días de contrato (mes completo, base = 1230 × 30/30)', () => {
  const { r } = sueldo({ seguro: 'afp' }, REGLA1);
  assert.equal(r.tasaSeguro, 0.1137);
  assert.equal(r.baseSeguro, 1230);
  assert.equal(r.descuentoSeguro, 1230 * 0.1137);
  assert.ok(Math.abs(r.descuentoSeguro - 139.851) < 1e-9);
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 30 día(s) para seguro');
  assert.ok(Math.abs(r.neto - (1230 - 139.851)) < 1e-9);
});

test('ONP 13% sobre días de contrato (mes completo)', () => {
  const { r } = sueldo({ seguro: 'onp' }, REGLA1);
  assert.equal(r.tasaSeguro, 0.13);
  assert.equal(r.baseSeguro, 1230);
  assert.equal(r.descuentoSeguro, 1230 * 0.13);
  assert.equal(r.descuentoSeguro, 159.9);
  assert.equal(r.labelSeguro, 'ONP (13.00%) — 30 día(s) para seguro');
  assert.equal(r.neto, 1230 - 159.9);
});

test('inicio día 8 → el seguro usa el mismo inicio del contrato (÷30)', () => {
  const { r } = sueldo({ seguro: 'afp', diaInicio: '8' }, REGLA1);
  const diasSeguro = 30 - 8 + 1; // 23 días
  const valorDia = 1230 / 30; // 41
  const base = valorDia * diasSeguro; // 41 × 23 = 943
  assert.equal(r.esProporcionado, true);
  assert.ok(Math.abs(r.baseSeguro - base) < 1e-9, `baseSeguro=${r.baseSeguro} base=${base}`);
  assert.ok(Math.abs(base - 943) < 1e-9);
  assert.ok(Math.abs(r.descuentoSeguro - base * 0.1137) < 1e-9, `descuento=${r.descuentoSeguro} esperado=${base * 0.1137}`);
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 23 día(s) para seguro');
});

test('AFP y ONP usan exactamente el período 5–20: 16 días, base S/ 656', () => {
  for (const seguro of ['afp', 'onp']) {
    const { r } = sueldoConAsistencia({ seguro, diaInicio: '5', diaFin: '20' });
    assert.equal(r.diasSeguro, 16);
    assert.equal(r.baseSeguro, 656);
    assert.equal(r.bruto, 656);
    assert.ok(Math.abs(r.descuentoSeguro - 656 * (seguro === 'afp' ? 0.1137 : 0.13)) < 1e-9);
  }
});

test('seguro excluye faltas dentro del período, incluidas las fechas de inicio y fin', () => {
  const { r } = sueldoConAsistencia({ seguro: 'onp', diaInicio: '5', diaFin: '20' }, {
    4: { estado: 'falta' }, 5: { estado: 'falta' }, 10: { estado: 'falta' },
    20: { estado: 'falta' }, 21: { estado: 'falta' },
  });
  assert.equal(r.diasEnContrato, 16);
  assert.equal(r.diasSeguro, 13);
  assert.equal(r.baseSeguro, (1230 / 30) * 13);
  assert.equal(r.descuentoSeguro, r.baseSeguro * 0.13);
  assert.equal(r.sueldoBaseMax, 656);
  assert.equal(r.descuentoFaltas, 24 * V);
});

test('libres y feriados siguen incluidos en el seguro, aunque sus horarios estén vacíos', () => {
  const { r } = sueldoConAsistencia({ seguro: 'afp', diaInicio: '5', diaFin: '20' }, {
    5: { estado: 'libre', entrada: '', salida: '' },
    20: { estado: 'feriado', entrada: '', salida: '' },
    10: { estado: 'falta' },
  });
  assert.equal(r.diasSeguro, 15);
  assert.equal(r.baseSeguro, 615);
  assert.equal(r.descuentoSeguro, 615 * 0.1137);
});

test('extras que compensan una falta no vuelven a incluir ese día en el seguro', () => {
  const { r, t } = sueldoConAsistencia({ seguro: 'afp' }, {
    1: { estado: 'falta' },
    2: { entrada: '08:00', salida: '20:30' },
    3: { entrada: '08:00', salida: '20:30' },
  });
  assert.equal(t.horasNoCubiertas, 0);
  assert.equal(t.extrasUsadas_25 + t.extrasUsadas_35, 8);
  assert.equal(r.bruto, 1230);
  assert.equal(r.diasSeguro, 29);
  assert.equal(r.baseSeguro, 1230 * (29 / 30));
});

test('jornada parcial no se convierte en fracción de día para el seguro', () => {
  const { r } = sueldoConAsistencia({ seguro: 'onp' }, { 1: { salida: '13:00' } });
  assert.equal(r.diasSeguro, 30);
  assert.equal(r.baseSeguro, 1230);
  assert.equal(r.descuentoFaltas, 4 * V);
});

test('todas las filas como Falta → cero días y cero descuento de seguro', () => {
  const dias = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, { estado: 'falta' }]));
  for (const seguro of ['afp', 'onp']) {
    const { r } = sueldoConAsistencia({ seguro }, dias);
    assert.equal(r.diasSeguro, 0);
    assert.equal(r.baseSeguro, 0);
    assert.equal(r.descuentoSeguro, 0);
  }
});

test('seguro mantiene el divisor 30 en febrero y meses de 31 días', () => {
  for (const [mes, anio, dias] of [['1', '2027', 28], ['0', '2026', 31]]) {
    const { r } = sueldoConAsistencia({ mes, anio, seguro: 'onp' });
    assert.equal(r.diasSeguro, dias);
    assert.equal(r.baseSeguro, 1230 * (dias / 30));
  }
});

test('un día de activación antiguo se ignora: inicio y finalización son la única referencia', () => {
  const { r } = sueldo({ seguro: 'afp', diaInicio: '5', diaFin: '20', diaActivacion: '15' }, REGLA1);
  assert.equal(r.diasSeguro, 16);
  assert.equal(r.baseSeguro, 656);
  assert.ok(!('diaActivacion' in r));
});

test('día de inicio > 1 acorta el período de contrato', () => {
  const { r } = sueldo({ diaInicio: '10' }, REGLA1);
  const valorDia = 1230 / 30; // 41
  const esperado = valorDia * 21; // 861
  assert.equal(r.sueldoBaseMax, esperado);
  assert.equal(r.bruto, esperado);
  assert.equal(r.neto, esperado);
});

test('los descuentos adicionales restan del neto y no tocan el bruto', () => {
  const { doc, app } = cargarApp({ seguro: 'afp', diaInicio: '1' });
  doc.descuento(1, 'Adelanto de sueldo', 150);
  const r = app.calcularSueldo(...REGLA1);
  assert.equal(r.bruto, 1230);
  assert.equal(r.totalDescAdicional, 150);
  assert.ok(Math.abs(r.neto - (1230 - 1230 * 0.1137 - 150)) < 1e-9);
});

test('INVARIANTE: neto = bruto − seguro − descuentos adicionales', () => {
  for (const seguro of ['ninguno', 'afp', 'onp']) {
    for (const diaFin of ['20', '25', '30']) {
      for (const diaInicio of ['1', '5', '20']) {
        const { doc, app } = cargarApp({ seguro, diaFin, diaInicio });
        doc.descuento(1, 'Adelanto', 200);
        doc.descuento(2, 'Consumo', 49.5);
        const r = app.calcularSueldo(198, 208, 60, 10, 6, 0, 0, 30);
        assert.equal(r.totalDescAdicional, 249.5);
        assert.ok(
          Math.abs(r.neto - (r.bruto - r.descuentoSeguro - r.totalDescAdicional)) < 1e-9,
          `neto incoherente: seguro=${seguro} fin=${diaFin} ini=${diaInicio}`
        );
      }
    }
  }
});

/* ── Sueldo base variable en el tiempo ────────────────────────── */

test('sueldo base 1500 → valor hora = floor(1500 / 30 / 8 × 100) / 100 = 6.25', () => {
  const { r } = sueldo({ sueldoBase: '1500', seguro: 'ninguno' }, REGLA1);
  assert.equal(r.valorHora, Math.floor((1500 / 30 / 8) * 100) / 100);
  assert.equal(r.valorHora, 6.25);
});

test('Regla 1 con sueldo base 1500 → bruto = 1500', () => {
  const { r } = sueldo({ sueldoBase: '1500', seguro: 'ninguno' }, REGLA1);
  assert.equal(r.sueldoBasePagado, 1500);
  assert.equal(r.bruto, 1500);
  assert.equal(r.pagoExtras, 0);
  assert.equal(r.neto, 1500);
});

test('AFP 11.37% sobre sueldo base 1500 (días de contrato)', () => {
  const { r } = sueldo({ sueldoBase: '1500', seguro: 'afp' }, REGLA1);
  assert.equal(r.baseSeguro, 1500);
  assert.equal(r.descuentoSeguro, 1500 * 0.1137);
  assert.ok(Math.abs(r.descuentoSeguro - 170.55) < 1e-9);
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 30 día(s) para seguro');
});

test('sueldo base vacío (default) sigue usando el mínimo vigente 1230 → valor hora 5.12', () => {
  const { r } = sueldo({ seguro: 'ninguno' }, REGLA1);
  assert.equal(r.valorHora, V);
  assert.equal(r.valorHora, 5.12);
  assert.equal(r.bruto, 1230);
});

test('febrero de 28 días: contrato 5–28 descuenta los 4 días fuera = 1,066', () => {
  const { doc, app } = cargarApp({ mes: '1', anio: '2027', diaInicio: '5', diaFin: '28', seguro: 'ninguno' });
  const r = app.calcularSueldo(192, 192, 0, 0, 0, 0, 0, 24);
  const esperado = 1230 - (1230 / 30) * 4;
  assert.equal(r.sueldoBaseMax, esperado);
  assert.equal(r.sueldoBaseMax, 1066);
});
