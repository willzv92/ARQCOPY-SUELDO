# Textos y consulta secundaria

## Criterios

- Etiquetas concretas, verbos de acción y mayúscula inicial: «Generar días»,
  «Generar boleta», «Exportar», «Importar».
- Evitar instrucciones evidentes, lemas promocionales y explicaciones repetidas.
- Mantener visibles importes, conceptos, tasas, período y campos operativos.
- Conservar las aclaraciones necesarias para campos vacíos: sueldo mínimo y fin de mes.
- Mensajes de error con acción concreta: «Revisa el horario de los días: …».
- No abreviar ni modificar los conceptos escritos por el usuario.

## Dónde consultar la información

| Consulta | Contenido |
|---|---|
| Criterios de cálculo | Valor hora, base proporcional, período sin pago y AFP/ONP |
| Estados y horas | Días pagados, faltas, recargos y orden de compensación |
| Detalle de horas | Días de contrato, valor hora, extras netas y déficit pendiente |
| Ver cálculo | Desglose del concepto en la boleta |
| Detalle de asistencia | Extras brutas, jornadas incompletas, faltas y déficit bruto |

Los desplegables son elementos nativos `details`/`summary`, operables mediante
teclado y sin dependencia de hover. No se colocan campos de trabajo dentro de
las ayudas. Los errores de horario permanecen visibles fuera de ellas.

## Terminología contable

- **AFP/ONP / régimen pensionario:** presentación del campo interno `seguro`;
  sus valores y reglas no se modifican.
- **Extras netas:** horas disponibles para pago después de compensar el déficit.
- **Déficit bruto:** horas pendientes antes de compensar extras. Sustituye el
  rótulo «Horas a descontar», que podía confundirse con el descuento residual.
- **Faltas no compensadas / déficit pendiente:** horas residuales que sí generan
  el descuento monetario existente.
- **Fuera de período:** días anteriores al inicio o posteriores al fin del contrato;
  no se confunden con una falta.

## Pantalla e impresión

En pantalla, las fórmulas y la asistencia detallada quedan plegadas. Al imprimir,
se abren **solo en la copia del documento** para conservar toda la información
contable. El estado de los desplegables originales no se modifica.

Los ingresos y descuentos mantienen su tipografía destacada. Se compactan
encabezados, tarjetas de resumen, ayudas y estados vacíos; no los controles de
trabajo ni sus áreas de foco.

## Verificación

`npm run golden:capture:copy` permite renovar textos y presentación, pero bloquea
cambios en configuración, asistencia, sueldo, resumen y horas por fila de los
16 escenarios. `npm test` verifica además navegación, importación, consultas
y conservación del detalle en el documento impreso.
