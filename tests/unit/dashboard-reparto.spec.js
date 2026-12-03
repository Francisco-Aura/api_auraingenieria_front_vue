// Dashboard: la rentabilidad por trabajador va con el dinero y la jornada del año con el equipo.
const assert = require('node:assert/strict');
const test = require('node:test');
const { plantilla, cargarComponente, crearContexto } = require('./helpers/sfc');

const BASE = 'src/components/CRM_Module/Dashboard/';

test('cada tabla está en su pestaña', () => {
  const dash = plantilla(BASE + 'DashboardView.vue');
  assert.match(dash, /pestana === 'rentabilidad'">\s*<PresupuestoHoras[^>]*\/>\s*<RentabilidadTrabajadores/);
  assert.match(dash, /<GraficasTiempo[^>]*\/>\s*<JornadaAnual/);
  assert.doesNotMatch(plantilla(BASE + 'GraficasTiempo.vue'), /Rentabilidad/);
  assert.doesNotMatch(plantilla(BASE + 'PresupuestoHoras.vue'), /Trabajadores/);
});

test('la rentabilidad por trabajador empieza en el año y no da margen si faltan costes', () => {
  const ctx = crearContexto(cargarComponente(BASE + 'RentabilidadTrabajadores.vue', { tareasApi: {} }), {});
  assert.equal(ctx.desde, `${new Date().getFullYear()}-01-01`);
  const cliente = (clienteId, ingresos, coste, segundosSinCoste = 0) => ({ clienteId, nombre: 'C', segundos: 3600, ingresos, coste, segundosSinCoste });
  ctx.rentabilidad = { trabajadores: [
    { usuarioId: 1, nombre: 'Ana', coste: 20, clientes: [cliente(5, 100, 20), cliente(null, 0, 10)] },
    { usuarioId: 2, nombre: 'Luis', coste: 0, clientes: [cliente(6, 300, 0, 3600)] },
  ] };
  assert.deepEqual(ctx.filas.map(f => [f.nombre, f.margen, !!f.interno]), [['Ana', 80, true], ['Luis', null, false]]);
});

test('la jornada del año sigue al trabajador elegido', () => {
  const ctx = crearContexto(cargarComponente(BASE + 'JornadaAnual.vue', { tareasApi: {} }), {});
  ctx.datos = { anio: 2026, trabajadores: [{ usuarioId: 1 }, { usuarioId: 2 }] };
  ctx.usuarioId = 'todos';
  assert.equal(ctx.filas.length, 2);
  ctx.usuarioId = 2;
  assert.deepEqual(ctx.filas.map(f => f.usuarioId), [2]);
});
