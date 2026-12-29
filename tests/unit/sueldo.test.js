'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp } = require('./helpers/app');

// Valor hora con redondeo hacia abajo a 2 decimales: floor(5.125 * 100) / 100 = 5.12
const V = Math.floor((1230 / 30 / 8) * 100) / 100;

// Signature: calcularSueldo(horasEfectivas, horasRegla, totalExtras_25, totalExtras_35, horasNoCubiertas,
//                            extrasUsadas_25, extrasUsadas_35, diasEnContrato)

// Escenario REGLA 1: 240h reglamentarias, sin extras, sin déficit, 30 días de contrato
const REGLA1 = [240, 240, 0, 0, 0, 0, 0, 30];

function sueldo(estado, args) {
  const { doc, app } = cargarApp({ seguro: 'ninguno', diaInicio: '1', diaActivacion: '1', ...estado });
  return { doc, r: app.calcularSueldo(...args) };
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
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 30 día(s) de contrato');
  assert.ok(Math.abs(r.neto - (1230 - 139.851)) < 1e-9);
});

test('ONP 13% sobre días de contrato (mes completo)', () => {
  const { r } = sueldo({ seguro: 'onp' }, REGLA1);
  assert.equal(r.tasaSeguro, 0.13);
  assert.equal(r.baseSeguro, 1230);
  assert.equal(r.descuentoSeguro, 1230 * 0.13);
  assert.equal(r.descuentoSeguro, 159.9);
  assert.equal(r.labelSeguro, 'ONP (13.00%) — 30 día(s) de contrato');
  assert.equal(r.neto, 1230 - 159.9);
});

test('seguro activado día 8 → base proporcional a días de contrato (÷30)', () => {
  const { r } = sueldo({ seguro: 'afp', diaActivacion: '8' }, REGLA1);
  const diasSeguro = 30 - 8 + 1; // 23 días
  const valorDia = 1230 / 30; // 41
  const base = valorDia * diasSeguro; // 41 × 23 = 943
  assert.equal(r.esProporcionado, true);
  assert.equal(r.diaActivacion, 8);
  assert.ok(Math.abs(r.baseSeguro - base) < 1e-9, `baseSeguro=${r.baseSeguro} base=${base}`);
  assert.ok(Math.abs(base - 943) < 1e-9);
  assert.ok(Math.abs(r.descuentoSeguro - base * 0.1137) < 1e-9, `descuento=${r.descuentoSeguro} esperado=${base * 0.1137}`);
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 23 día(s) de contrato');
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
  const { doc, app } = cargarApp({ seguro: 'afp', diaInicio: '1', diaActivacion: '1' });
  doc.descuento(1, 'Adelanto de sueldo', 150);
  const r = app.calcularSueldo(...REGLA1);
  assert.equal(r.bruto, 1230);
  assert.equal(r.totalDescAdicional, 150);
  assert.ok(Math.abs(r.neto - (1230 - 1230 * 0.1137 - 150)) < 1e-9);
});

test('INVARIANTE: neto = bruto − seguro − descuentos adicionales', () => {
  for (const seguro of ['ninguno', 'afp', 'onp']) {
    for (const diaActivacion of ['1', '8', '20']) {
      for (const diaInicio of ['1', '5', '20']) {
        const { doc, app } = cargarApp({ seguro, diaActivacion, diaInicio });
        doc.descuento(1, 'Adelanto', 200);
        doc.descuento(2, 'Consumo', 49.5);
        const r = app.calcularSueldo(198, 208, 60, 10, 6, 0, 0, 30);
        assert.equal(r.totalDescAdicional, 249.5);
        assert.ok(
          Math.abs(r.neto - (r.bruto - r.descuentoSeguro - r.totalDescAdicional)) < 1e-9,
          `neto incoherente: seguro=${seguro} act=${diaActivacion} ini=${diaInicio}`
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
  assert.equal(r.labelSeguro, 'AFP (11.37%) — 30 día(s) de contrato');
});

test('sueldo base vacío (default) sigue usando el mínimo vigente 1230 → valor hora 5.12', () => {
  const { r } = sueldo({ seguro: 'ninguno' }, REGLA1);
  assert.equal(r.valorHora, V);
  assert.equal(r.valorHora, 5.12);
  assert.equal(r.bruto, 1230);
});

test('mes de 28 días (febrero) → contrato días 5-28 = 24 días × (1230/30) = 984', () => {
  const { doc, app } = cargarApp({ mes: '1', anio: '2027', diaInicio: '5', diaFin: '28', seguro: 'ninguno' });
  // contrato días 5-28 → 24 días; valor día = 41; sueldo = 41 × 24 = 984
  const r = app.calcularSueldo(192, 192, 0, 0, 0, 0, 0, 24);
  const esperado = (1230 / 30) * 24; // 984
  assert.equal(r.sueldoBaseMax, esperado);
  assert.ok(Math.abs(r.sueldoBaseMax - 984) < 0.01, String(r.sueldoBaseMax));
});