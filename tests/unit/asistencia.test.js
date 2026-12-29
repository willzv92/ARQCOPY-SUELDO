'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargarApp, llenarTabla } = require('./helpers/app');

const MES = 3;      // abril 2026 → 30 días
const ANIO = 2026;
const OK = { entrada: '08:30', salida: '17:00', almuerzo: 30 };  // 8h exactas con almuerzo 30
const VACIO = { entrada: '', salida: '', almuerzo: 0 };

/* Prepara la app con el estado por defecto y devuelve helpers */
function app(estado = {}) {
  const { doc, app: api } = cargarApp(estado);
  return {
    doc,
    api,
    llenar: (fn) => llenarTabla(doc, MES, ANIO, fn),
    totales: () => api.obtenerTotalesAsistencia(),
    resumen: () => api.obtenerResumenEmpleado(),
  };
}

test('mes completo 8h → Regla 1: sin extras, sin déficit', () => {
  const t = app();
  t.llenar(() => ({ ...OK }));

  const acum = t.api.acumularAsistencia();
  assert.equal(acum.diasRealesMes, 30);
  assert.equal(acum.diasEnContrato, 30);
  assert.equal(acum.horasRegla, 240);
  assert.equal(acum.detalle.length, 30);
  assert.ok(acum.detalle.every(d => d.estado === 'ok' && d.horas === 8));

  const tot = t.api.obtenerTotalesAsistencia(acum);
  assert.equal(tot.horasTrabajadas, 240);
  assert.equal(tot.horasBase, 240);
  assert.equal(tot.deficitBruto, 0);
  assert.equal(tot.horasNoCubiertas, 0);
  assert.equal(tot.totalExtras, 0);
  assert.equal(tot.horasEfectivas, 240);

  // INVARIANTE
  assert.equal(tot.horasBase + tot.deficitBruto, acum.horasRegla);

  const r = t.api.obtenerResumenEmpleado(acum);
  assert.equal(r.horasADescontar, 0);
  assert.equal(r.diasDebeList.length, 0);
});

test('día libre semanal se paga con 8h, sin déficit ni extras', () => {
  const t = app({ diaLibre: '0' }); // domingo
  t.llenar((d) => {
    const diaSem = new Date(ANIO, MES, d).getDay();
    return diaSem === 0 ? { ...OK, estado: 'libre' } : { ...OK };
  });

  const acum = t.api.acumularAsistencia();
  const libres = acum.detalle.filter(d => d.estado === 'libre');
  // abril 2026: domingos son 5, 12, 19, 26 → 4 días
  assert.equal(libres.length, 4);

  const tot = t.api.obtenerTotalesAsistencia(acum);
  // horasBase incluye 8h por cada día libre
  assert.equal(tot.diasLibres, 4);
  assert.equal(tot.deficitBruto, 0);
  assert.equal(tot.horasNoCubiertas, 0);

  // INVARIANTE: horasBase + déficit = horasRegla
  assert.equal(tot.horasBase + tot.deficitBruto, acum.horasRegla);
});

test('día feriado se paga con 8h, sin déficit ni extras', () => {
  const t = app({ diaLibre: '0' });
  t.llenar((d) => {
    const diaSem = new Date(ANIO, MES, d).getDay();
    return d === 10 ? { ...OK, estado: 'feriado' } : (diaSem === 0 ? { ...OK, estado: 'libre' } : { ...OK });
  });

  const acum = t.api.acumularAsistencia();
  const feriados = acum.detalle.filter(d => d.estado === 'feriado');
  assert.equal(feriados.length, 1);
  assert.equal(feriados[0].dia, 10);

  const tot = t.api.obtenerTotalesAsistencia(acum);
  assert.equal(tot.diasLibres, 5); // 4 domingos + 1 feriado
  assert.equal(tot.deficitBruto, 0);
});

test('día marcado como falta → 8h de déficit, 0 horas', () => {
  const t = app();
  t.llenar((d) => (d === 5 ? { ...VACIO, estado: 'falta' } : { ...OK }));

  const acum = t.api.acumularAsistencia();
  assert.equal(acum.detalle[4].estado, 'falta');
  assert.equal(acum.detalle[4].horas, 0);

  const tot = t.api.obtenerTotalesAsistencia(acum);
  assert.equal(tot.deficitBruto, 8);
  assert.equal(tot.horasBase, 232); // 29 días × 8h
  assert.equal(tot.horasNoCubiertas, 8); // sin extras para cubrir

  // INVARIANTE
  assert.equal(tot.horasBase + tot.deficitBruto, 240);
});

test('extras del día: primeras 2h al 25%, resto al 35%', () => {
  const t = app();
  // Día 5: 08:30–20:00 − 30min = 11h → 3 extras (2 al 25% + 1 al 35%)
  t.llenar((d) => (d === 5 ? { entrada: '08:30', salida: '20:00', almuerzo: 30 } : { ...OK }));

  const tot = t.totales();
  assert.equal(tot.totalExtras_25, 2);
  assert.equal(tot.totalExtras_35, 1);
  assert.equal(tot.totalExtras, 3);
  assert.equal(tot.deficitBruto, 0);
});

test('corte diario de extras: el 35% se reinicia cada día', () => {
  const t = app();
  t.llenar((d) => (d === 5 || d === 12
    ? { entrada: '08:30', salida: '20:00', almuerzo: 30 }
    : { ...OK }));

  const tot = t.totales();
  assert.equal(tot.totalExtras_25, 4);
  assert.equal(tot.totalExtras_35, 2);
  assert.equal(tot.totalExtras, 6);
});

test('extras cubren el déficit (35% primero, luego 25%)', () => {
  const t = app();
  // Día 5:  08:30–23:00 − 30min = 14h → extras 6 (2@25 + 4@35)
  // Día 10: 08:30–13:00 − 30min = 4h  → déficit 4
  t.llenar((d) => {
    if (d === 5) return { entrada: '08:30', salida: '23:00', almuerzo: 30 };
    if (d === 10) return { entrada: '08:30', salida: '13:00', almuerzo: 30 };
    return { ...OK };
  });

  const tot = t.totales();
  assert.equal(tot.deficitBruto, 4);
  assert.equal(tot.horasNoCubiertas, 0);
  // Día 5 aporta 2@25 y 4@35 → se gastan 4@35 y 0@25 → sobra 2@25
  assert.equal(tot.totalExtras_35, 0);
  assert.equal(tot.totalExtras_25, 2);
  assert.equal(tot.horasEfectivas, 240); // sin déficit residual → fijo en horasRegla
});

test('extras insuficientes → déficit residual positivo', () => {
  const t = app();
  // Día 5:  08:30–20:00 − 30min = 11h → extras 3 (2@25 + 1@35)
  // Día 10: 08:30–13:00 − 30min = 4h  → déficit 4 → solo se cubren 3
  t.llenar((d) => {
    if (d === 5) return { entrada: '08:30', salida: '20:00', almuerzo: 30 };
    if (d === 10) return { entrada: '08:30', salida: '13:00', almuerzo: 30 };
    return { ...OK };
  });

  const tot = t.totales();
  assert.equal(tot.deficitBruto, 4);
  assert.equal(tot.horasNoCubiertas, 1);
  assert.equal(tot.totalExtras_25, 0);
  assert.equal(tot.totalExtras_35, 0);
  // horasBase = 28 días × 8 = 224 (día 10 tiene 4h → 4h base, no 8)
  // wait: día 10 tiene 4h de trabajo, así que horasBase += 4, no 8
  // días con 8h: 29 días (excepto día 10) → 29 × 8 = 232, pero día 10 tiene 4h
  // horasBase = 28×8 + 4 = 228? No, día 5 tiene 11h → base 8h
  // 28 días con 8h = 224, día 10 con 4h = 4 → total 228
  // Pero el test original decía 236... let me recalculate
  // 30 días total. Día 5: 11h → base 8. Día 10: 4h → base 4. Otros 28 días: 8h cada uno = 224.
  // horasBase = 224 + 8 + 4 = 236
  assert.equal(tot.horasBase, 236);
  assert.equal(tot.horasEfectivas, 236 + 3); // horasBase + extras usadas (3)
});

test('mesa de inicio > 1 acorta el período (no genera déficit)', () => {
  const t = app({ diaInicio: '10' });
  t.llenar((d) => (d < 10 ? { ...VACIO, estado: 'fuera' } : { ...OK }));

  const acum = t.api.acumularAsistencia();
  assert.equal(acum.diasRealesMes, 30);
  assert.equal(acum.diasEnContrato, 21);          // 30 − 9
  assert.equal(acum.horasRegla, 168);
  assert.equal(acum.detalle.length, 21);

  const tot = t.api.obtenerTotalesAsistencia(acum);
  assert.equal(tot.deficitBruto, 0);
  assert.equal(tot.horasNoCubiertas, 0);
  assert.equal(tot.horasBase, 168);
  assert.equal(tot.horasBase + tot.deficitBruto, acum.horasRegla);
});

test('INVARIANTE: horasBase + deficitBruto === horasRegla', () => {
  const patrones = [
    () => ({ ...OK }),
    () => ({ ...VACIO, estado: 'falta' }),
    (d) => (d % 3 === 0 ? { ...VACIO, estado: 'falta' } : { ...OK }),
    (d) => (d % 5 === 0 ? { entrada: '08:30', salida: '20:00', almuerzo: 30 } : { ...OK }),
    (d) => (d % 7 === 0 ? { entrada: '09:00', salida: '14:30', almuerzo: 30 } : { ...VACIO, estado: 'falta' }),
    (d) => (d % 4 === 0 ? { entrada: '00:00', salida: '08:00', almuerzo: 0, estado: 'feriado' } : { entrada: '07:00', salida: '19:00', almuerzo: 30 }),
    (d) => (d <= 15 ? { entrada: '08:00', salida: '16:00', almuerzo: 30 } : { ...OK }),
  ];

  for (const diaInicio of ['1', '5', '15']) {
    for (const [i, fn] of patrones.entries()) {
      const t = app({ diaInicio });
      t.llenar(fn);
      const acum = t.api.acumularAsistencia();
      const tot = t.api.obtenerTotalesAsistencia(acum);
      assert.equal(
        Math.round((tot.horasBase + tot.deficitBruto) * 10000) / 10000,
        acum.horasRegla,
        `patrón ${i}, diaInicio=${diaInicio}: ${tot.horasBase} + ${tot.deficitBruto} ≠ ${acum.horasRegla}`
      );
      assert.ok(tot.horasNoCubiertas >= 0);
      assert.ok(tot.totalExtras >= 0);
    }
  }
});

test('la proyección de la tabla y el resumen provienen del mismo barrido', () => {
  const t = app();
  t.llenar((d) => {
    if (d === 3 || d === 17) return { ...VACIO, estado: 'falta' };
    if (d === 8) return { entrada: '08:30', salida: '20:00', almuerzo: 30 };
    if (d === 12) return { entrada: '08:30', salida: '13:00', almuerzo: 30 };
    return { ...OK };
  });

  const acum = t.api.acumularAsistencia();
  const tot = t.api.obtenerTotalesAsistencia(acum);
  const r = t.api.obtenerResumenEmpleado(acum);

  // 2 días falta (2×8h) + 1 día corto (4h → 4h de déficit)
  assert.equal(r.diasDebeList.length, 2);
  assert.equal(r.horasDebe, 4);
  assert.equal(r.horasADescontar, 16 + 4);
  assert.equal(tot.deficitBruto, 2 * 8 + 4);

  // Extras brutas del día 8: 11h → 3 extras (2@25 + 1@35)
  assert.equal(r.extrasPool_25, 2);
  assert.equal(r.extrasPool_35, 1);
});

test('días fuera de contrato no aparecen ni generan nada', () => {
  const t = app({ diaInicio: '10', diaFin: '20' });
  t.llenar((d) => (d >= 10 && d <= 20 ? { ...OK } : { ...VACIO }));

  const acum = t.api.acumularAsistencia();
  assert.equal(acum.diasEnContrato, 11);
  assert.equal(acum.horasRegla, 88);
  // detalle solo tiene días 10-20
  assert.equal(acum.detalle.length, 11);
  assert.ok(acum.detalle.every(d => d.dia >= 10 && d.dia <= 20));
});