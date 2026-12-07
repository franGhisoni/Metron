# Revisión de utilidad de Metron

Esta revisión incorpora mejoras funcionales en las siete secciones. La prioridad
es conectar registros, capacidad de ahorro y decisiones sin presentar una
proyección como dinero ya ganado.

## Metas

Implementado:

- Aporte mensual y rendimiento anual efectivo estimado (TEA), ambos en la moneda
  de la meta. La TEA se convierte con `(1 + TEA / 100)^(1/12) - 1`.
- Proyección con aportes al cierre de cada mes. La fecha límite cuenta los cierres
  disponibles: si cae antes del último día del mes, ese cierre no se incluye.
- Aporte necesario para llegar, mes estimado de llegada, saldo esperado al plazo
  y diferencia respecto del objetivo. Se contempla tasa cero y tasas negativas.
- Gráfico con rendimiento vs. solo aportes (hasta 60 meses) y búsqueda del mes de
  llegada hasta 30 años. Son hipótesis nominales, sin ajuste por inflación,
  impuestos o comisiones. No se acreditan intereses automáticamente.
- Registro manual del saldo total del mes, corregible sin duplicarlo. Incluye
  aportes, retiros y rendimiento real que el usuario haya observado.
- Historial de los últimos doce meses: cumplido, por debajo, en curso o sin
  registro. Los meses sin datos no se consideran incumplidos automáticamente.
- Cambiar el aporte o la tasa, o reactivar una meta, inicia una nueva base desde
  el saldo actual. Se conservan los saldos y referencias mensuales ya guardados.
- Moneda fija después de crear la meta para no reinterpretar importes históricos.
- Ediciones y registros mensuales se serializan con un bloqueo de fila dentro de
  una transacción PostgreSQL. El saldo actual y el registro mensual se guardan
  juntos. Las consultas verifican pertenencia al usuario autenticado.

Los objetivos existentes empiezan a planificarse desde su saldo al aplicar la
migración; no se inventan rendimientos ni registros históricos.

El saldo registrado durante el mes se trata como cierre provisional. La
proyección continúa desde el próximo mes; se puede corregir antes de que cierre.
Los registros no mueven dinero entre cuentas ni aumentan el patrimonio.

## Panel

Se agrega una lectura de capacidad de ahorro basada en hasta seis meses cerrados
desde el primer mes observado. Solo considera ingresos y gastos pagados; excluye
transferencias y el mes actual. Los huecos dentro del período cuentan como cero.
Muestra ingreso y gasto promedio, capacidad de ahorro y aportes de todas las metas
activas. Señala déficit o sobreasignación y permite abrir Metas. No se muestra en
la vista filtrada por grupo para evitar mezclar alcances.

## Reportes

Además de la comparación mensual, incorpora los mismos promedios y compromisos
de ahorro. El mes actual se identifica como parcial para que una baja frente al
mes completo anterior no se interprete automáticamente como mejora. La capacidad
se calcula siempre sobre meses cerrados, independientemente del mes comparado.

## Movimientos

Búsqueda por descripción desde el servidor, sin distinguir mayúsculas, y filtro
por pagado, pendiente o programado. Se combinan con los filtros existentes. La
búsqueda tiene una espera de 300 ms al escribir y longitud máxima de 120 caracteres.
Los resultados mantienen el control de acceso existente. Se informa cuando el
límite de resultados deja movimientos fuera de la página, y cuando falla la carga.
Guardar, editar o eliminar movimientos invalida también la capacidad de ahorro.

## Cuentas

Resumen del saldo líquido separado en ARS y USD. Incluye efectivo, cuentas
corrientes y cajas de ahorro; excluye inversión, cripto y límites de tarjetas.
El resumen no implica que todo esté libre de compromisos pendientes. Se agregó
un estado de error con reintento para la consulta de cuentas.

## Inversiones

Distribución del valor de la cartera por tipo de activo y porcentaje del total.
Se explicita cuántas posiciones se siguen valuando al costo por falta de precio
actual. El campo de tipo de cambio de compra indica ARS por USD. La consulta de
cartera tiene un estado de error con reintento. Continúa el acceso a Yahoo Finance
implementado previamente.

## Ajustes

Cobertura de datos: cantidad de cuentas, meses cerrados disponibles para promedios
y umbral de liquidez configurado. Enlaces a cuentas y movimientos para completar
los datos que alimentan las proyecciones. Tener meses en el período no demuestra
que todos sus movimientos estén registrados; esto se explica en pantalla.

## Siguientes mejoras, fuera de esta implementación

1. Presupuestos por categoría: límite mensual, gasto real y alertas de desvío;
   reutilizar clasificación y proyecciones existentes. Cierre: límites persistidos
   por usuario/moneda/mes, consumos sin duplicar transferencias y pruebas de permisos.
2. Asignación de cuentas o movimientos a metas: permitir aportes trazables y evitar
   que una misma suma financie varios objetivos. Cierre: reglas explícitas de
   asignación, reversión y conciliación; conservar registros manuales históricos.
3. Rendimiento real: escenario de inflación configurable y comparación nominal vs.
   poder de compra. Cierre: fuente y fecha de inflación visibles, moneda consistente
   y escenarios claramente separados de saldos reales.
4. Reportes: separar ejecución pagada de compromisos pendientes/programados en los
   informes existentes, y paginar/exportar todos los movimientos. Cierre: totales
   reproducibles para ambos criterios y para rangos con más de una página.
5. Inversiones: separar ticker visible del ticker del proveedor, búsqueda asistida y
   un historial de precios con origen/timestamp. Cierre: distinguir CEDEAR local de
   subyacente y evitar duplicar posiciones con cuentas de inversión en el patrimonio.

## Validación y despliegue

- `backend`: `pnpm prisma generate`, `pnpm build`, `pnpm test:goals`.
- Integración real: definir `METRON_TEST_DATABASE_URL` con una base local cuyo
  nombre termine en `_test`, aplicar migraciones allí y ejecutar `pnpm test:goals`.
  Sin esa variable solo se ejecutan los casos unitarios; integración queda omitida.
- `frontend`: `pnpm build`.
- Se verificó la migración en PostgreSQL 16 temporal, persistencia real, aislamiento
  entre usuarios, correcciones del mismo mes, solicitudes concurrentes, presupuestos
  de metas en distintas monedas, búsqueda y filtro de movimientos.
- También se aplicó la migración sobre el esquema anterior con una meta existente:
  se conservaron sus 325,50 de saldo, usados como base inicial, sin inventar historial.
- Se revisó la interfaz con datos ficticios y se comprobó registro de saldo,
  actualización del gráfico, edición del aporte y conservación del historial.
- Producción requiere la migración `20261018020000_goal_planning`. El Dockerfile
  del backend ya ejecuta `prisma migrate deploy` antes de iniciar. Publicar backend
  y frontend juntos evita que el frontend nuevo consulte endpoints aún inexistentes.

Referencia conceptual para capital inicial, aportes y rendimiento estimado:
[Investor.gov](https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator).
