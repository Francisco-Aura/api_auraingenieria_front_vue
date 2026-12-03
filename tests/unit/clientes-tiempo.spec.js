// Dashboard: cuánto tiempo se lleva cada cliente, mes a mes, y quién o en qué.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cargarComponente, crearContexto } = require('./helpers/sfc');

const COMPONENTE = 'src/components/CRM_Module/Dashboard/ClientesTiempoStats.vue';
const fila = (clienteId, cliente, categoria, tipo, usuarioId, persona, mes, segundos) =>
  ({ clienteId, cliente, categoria, tipo, usuarioId, persona, mes, segundos });

test('los clientes se ordenan por tiempo, se filtran y al abrirlos se ve quién o en qué', () => {
  const ctx = crearContexto(cargarComponente(COMPONENTE, { tareasApi: {} }), {});
  ctx.mesFinal = '2026-12';
  ctx.filas = [
    fila(1, 'Metalúrgica', 'Telemedida', 'Incidencias', 7, 'Ana', '2026-12', 600),
    fila(1, 'Metalúrgica', 'Gestión', 'Switching', 8, 'Luis', '2026-11', 100),
    fila(2, 'Colegio', 'Gestión', 'Switching', 7, 'Ana', '2026-12', 3000),
    fila(null, 'Futuro', 'Gestión', 'Switching', 7, 'Ana', '2026-12', 50),
  ];
  assert.deepEqual(ctx.clientes.map(c => [c.nombre, c.total, c.potencial]),
    [['Colegio', 3000, false], ['Metalúrgica', 700, false], ['Futuro', 50, true]]);
  assert.deepEqual(ctx.total, { meses: [0, 0, 0, 0, 100, 3650], total: 3750 });

  ctx.busqueda = 'metalurgica';
  const metalurgica = ctx.clientes[0];
  assert.deepEqual(ctx.detalle(metalurgica).map(p => [p.nombre, p.total]), [['Ana', 600], ['Luis', 100]]);
  ctx.desglose = 'tipo';
  assert.deepEqual(ctx.detalle(metalurgica).map(p => p.nombre), ['Incidencias · Telemedida', 'Switching · Gestión']);

  ctx.busqueda = '';
  ctx.categoria = 'Telemedida';
  assert.deepEqual(ctx.clientes.map(c => [c.nombre, c.total]), [['Metalúrgica', 600]]);
});

test('las actividades internas van aparte: no suman en clientes y cada una dice quién participa', () => {
  const ctx = crearContexto(cargarComponente(COMPONENTE, { tareasApi: {} }), {});
  const interna = (actividad, usuarioId, persona, mes, segundos) => ({ actividad, usuarioId, persona, mes, segundos });
  ctx.mesFinal = '2027-02';
  ctx.filas = [fila(1, 'Metalúrgica', 'Telemedida', 'Incidencias', 7, 'Ana', '2027-02', 50)];
  ctx.internas = [
    interna('Reuniones', 1, 'Ana', '2027-02', 600), interna('Reuniones', 1, 'Ana', '2026-12', 60),
    interna('Reuniones', 2, 'Luis', '2027-02', 1200), interna('Bancos', 1, 'Ana', '2027-01', 3000),
  ];
  assert.deepEqual(ctx.actividadesInternas.map(a => [a.nombre, a.total]), [['Bancos', 3000], ['Reuniones', 1860]]);
  assert.deepEqual(ctx.interno, { meses: [0, 0, 0, 60, 3000, 1800], total: 4860 });
  assert.equal(ctx.total.total, 50, 'el total de clientes no las incluye');
  assert.deepEqual(ctx.participantes(ctx.actividadesInternas[1]).map(p => [p.nombre, p.total]), [['Luis', 1200], ['Ana', 660]]);

  assert.equal(ctx.verInternas, true);
  ctx.busqueda = 'metal';
  assert.equal(ctx.verInternas, false);
  ctx.busqueda = '';
  ctx.categoria = 'Telemedida';
  assert.equal(ctx.verInternas, false);
});
