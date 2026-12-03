// Dashboard: a qué subcategorías y clientes dedica el tiempo cada persona.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cargarComponente, crearContexto } = require('./helpers/sfc');

const COMPONENTE = 'src/components/CRM_Module/Dashboard/DedicacionTiempo.vue';
const fila = (categoria, tipo, clienteId, cliente, cif, usuarioId, persona, segundos) =>
  ({ categoria, tipo, clienteId, cliente, cif, usuarioId, persona, segundos });

const FILAS = [
  fila('Telemedida', 'Incidencias', 1, 'Metalúrgica', null, 7, 'Ana', 600),
  fila('Telemedida', 'Incidencias', null, 'Futuro SL', 'B12345678', 8, 'Luis', 900),
  fila('Gestión', 'Switching', 1, 'Metalúrgica', null, 8, 'Luis', 3000),
  fila('Gestión', 'Switching', null, 'Sin papeles', null, 7, 'Ana', 60),
  fila('Gestión', 'Reuniones', null, null, null, 7, 'Ana', 120),
];

const tabla = (filas) => crearContexto(cargarComponente(COMPONENTE), { filas });

test('por subcategoría y por cliente, con lo de cada persona y lo que más lleva primero', () => {
  const ctx = tabla(FILAS);
  assert.deepEqual(ctx.personas.map(p => p.nombre), ['Luis', 'Ana']);
  assert.deepEqual(ctx.grupos.map(g => [g.nombre, g.nota, g.total]),
    [['Switching', 'Gestión', 3060], ['Incidencias', 'Telemedida', 1500], ['Reuniones', 'Gestión', 120]]);
  assert.deepEqual(ctx.grupos[1].porPersona, { 7: 600, 8: 900 });
  assert.deepEqual(ctx.total, { porPersona: { 7: 780, 8: 3900 }, total: 4680 });
  assert.deepEqual(ctx.detalle(ctx.grupos[1]).map(p => [p.nombre, p.total]), [['Futuro SL', 900], ['Metalúrgica', 600]]);

  ctx.cambiar('cliente');
  assert.deepEqual(ctx.grupos.map(g => [g.nombre, g.nota, g.total]), [
    ['Metalúrgica', '', 3600], ['Futuro SL', 'potencial · B12345678', 900], ['Sin cliente', '', 120], ['Sin papeles', 'potencial · sin CIF', 60],
  ]);
  assert.deepEqual(ctx.detalle(ctx.grupos[0]).map(p => [p.nombre, p.total]), [['Switching', 3000], ['Incidencias', 600]]);
});

test('se busca por nombre o CIF y los totales son de lo que se ve; las columnas no cambian', () => {
  const ctx = tabla(FILAS);
  ctx.cambiar('cliente');
  ctx.busqueda = 'b1234';
  assert.deepEqual(ctx.grupos.map(g => g.nombre), ['Futuro SL']);
  assert.equal(ctx.total.total, 900);
  assert.equal(ctx.personas.length, 2);
  ctx.busqueda = 'metalurgica';
  assert.deepEqual(ctx.grupos.map(g => g.nombre), ['Metalúrgica']);
});

test('las horas se redondean al minuto como en el resto de la pestaña', () => {
  const ctx = tabla(FILAS);
  assert.equal(ctx.celda(2779737), '772 h 09 min');
  assert.equal(ctx.celda(40), '< 1 min');
  assert.equal(ctx.celda(0), '—');
});

test('con una sola persona se enseña el porcentaje, y las listas largas se recortan', () => {
  const muchas = Array.from({ length: 15 }, (_, i) => fila('Gestión', `Tipo ${i}`, null, null, null, 7, 'Ana', 100 + i));
  const ctx = tabla(muchas);
  assert.equal(ctx.varias, false);
  assert.equal(ctx.visibles.length, 12);
  assert.equal(ctx.total.total, muchas.reduce((s, f) => s + f.segundos, 0), 'el total cuenta también las que no se ven');
  ctx.todas = true;
  assert.equal(ctx.visibles.length, 15);
});
