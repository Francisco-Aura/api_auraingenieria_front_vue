// Rentabilidad: todos los clientes se pueden consultar, con lo que pide atención primero.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cargarComponente, crearContexto } = require('./helpers/sfc');

const componente = () => cargarComponente('src/components/CRM_Module/Dashboard/PresupuestoHoras.vue', { tareasApi: {} });
const fila = (clienteId, nombre, estado, consumido) => ({ clienteId, nombre, estado, consumido, categoriaId: 1 });

function pantalla(clientes) {
  const ctx = crearContexto(componente(), {});
  ctx.datos = { clientes };
  return ctx;
}

test('primero a pérdidas, poco margen y sin tarifa (de más a menos coste); los rentables al final', () => {
  const ctx = pantalla([fila(1, 'Rentable', 'OK', 0), fila(2, 'Barata', 'SIN_PRESUPUESTO', 10), fila(3, 'Justa', 'AJUSTADO', 5),
    fila(4, 'Cara', 'SIN_PRESUPUESTO', 90), fila(5, 'Pierde', 'EXCEDE', 7)]);
  assert.deepEqual(ctx.ordenados.map(c => c.nombre), ['Pierde', 'Justa', 'Cara', 'Barata', 'Rentable']);
  assert.deepEqual(ctx.filtros.map(f => f.cuantos), [5, 1, 1, 2, 1]);
  assert.deepEqual(ctx.sinTarifa, { filas: 2, coste: 100 });
});

test('se filtra por estado y nombre sin tildes, y se suma el coste de lo filtrado', () => {
  const ctx = pantalla([fila(1, 'Cerámicas', 'SIN_PRESUPUESTO', 30), fila(2, 'Cerámicas', 'OK', 4), fila(3, 'Hotel', 'SIN_PRESUPUESTO', 8)]);
  ctx.estado = 'SIN_PRESUPUESTO';
  ctx.busqueda = 'ceramicas';
  assert.deepEqual(ctx.filtrados.map(c => c.clienteId), [1]);
  assert.equal(ctx.costeFiltrado, 30);
});

test('se llega a todas las filas, de diez y luego de veinte en veinte', () => {
  const ctx = pantalla(Array.from({ length: 64 }, (_, i) => fila(i, `C${i}`, 'OK', 0)));
  assert.equal(ctx.clientesVisibles.length, 10);
  assert.equal(ctx.siguientes, 20);
  ctx.mostrarMas();
  ctx.mostrarMas();
  assert.equal(ctx.siguientes, 14);
  ctx.mostrarMas();
  assert.equal(ctx.clientesVisibles.length, 64);
  assert.equal(ctx.clientesOcultos, 0);
});
