# Demo · Sistema de gestión de inversiones

Demo navegable (solo frontend, datos ficticios en memoria) con tres vistas: sitio público con alta y firma online, portal del cliente y panel de socios. Se cambia de vista con el selector "Ver como" abajo a la derecha; "Reiniciar demo" vuelve a los datos iniciales.

## Correr

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # build normal en dist/
npm run build:single # un solo index.html autocontenido en dist-single/
```

`?lite=1` en la URL fuerza la versión liviana de la escena 3D (la que se usa en celulares).

## Dónde está cada cosa

- `src/config.ts`: nombre del grupo, datos de contacto y la fecha de la demo (29/11/2026, día de cierre).
- `src/data/mockData.ts`: socios, clientes, contratos, tasas mensuales, solicitudes, altas y bitácora. Los saldos no se cargan: se generan movimientos y se calculan.
- `src/lib/ledger.ts`: cálculo de saldos, compromisos a 30/60/90 días y reportes mensuales. Es la lógica que pasa casi igual al producto.
- `src/store/store.tsx`: estado en memoria y acciones (aprobar, realizar, publicar cierre, altas).
- `src/views/public`, `src/views/client`, `src/views/partner`: las tres vistas.
- `src/components/ui`: componentes base al estilo shadcn/ui.

## Recorrido sugerido (5 minutos)

1. Visitante: hero, "Cómo funciona", "Iniciar contrato".
2. Alta completa y firma con cualquier código de 6 dígitos.
3. "Ver el alta como socio": aprobar el alta, mostrar fondos y la alerta de cobertura a 90 días.
4. Cierre mensual: subir planilla, corregir la tasa fuera de rango, excluir al cliente inexistente, publicar.
5. Cliente: reporte nuevo, gráficos, pedir un retiro mayor al disponible.
6. Socio: aprobar el retiro, marcarlo como realizado con comprobante y ver cómo baja el saldo.
