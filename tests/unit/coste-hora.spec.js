// El coste por hora se mantiene en Administración, dentro de Usuarios; el Presupuesto avisa cuando faltan costes y lleva allí.
const assert = require('node:assert/strict');
const test = require('node:test');
const { plantilla, cargarComponente, crearContexto } = require('./helpers/sfc');

const ADMINISTRACION = 'src/components/CRM_Module/Administracion/AdministracionComponent.vue';
const DASHBOARD = 'src/components/CRM_Module/Dashboard/DashboardView.vue';
const PRESUPUESTO = 'src/components/CRM_Module/Dashboard/PresupuestoHoras.vue';

test('el coste por hora es una pestaña de Usuarios, solo con el Workmeter', async () => {
  const html = plantilla(ADMINISTRACION);
  assert.doesNotMatch(html, /<h3>Coste por hora<\/h3>/);
  assert.match(html, /v-if="conPestanaCoste" class="pestanas-usuarios"[\s\S]{0,600}@click="abrirCostesHora"/);

  const rutas = [];
  const ctx = crearContexto(cargarComponente(ADMINISTRACION, { axios: {}, WORKMETER_ACTIVO: true }), {});
  ctx.$router = { push: ruta => rutas.push(ruta), replace: ruta => rutas.push(ruta) };
  ctx.abrirCostesHora();
  assert.deepEqual(rutas, [{ path: '/dashboard/administracion', query: { vista: 'coste-hora' } }]);
  ctx.$route = { query: { vista: 'coste-hora' } };
  assert.equal(ctx.verCostesHora, true);

  // Entrando por el enlace, «Datos de usuario» carga la tabla antes de cambiar de vista
  const pedidas = [];
  ctx.seleccionarTabla = async tabla => { pedidas.push(tabla.nombre); ctx.tablaSeleccionada = tabla; };
  await ctx.abrirDatosUsuarios();
  assert.deepEqual(pedidas, ['Usuarios']);
  assert.equal(rutas.at(-1), '/dashboard/administracion');
  assert.equal(ctx.conPestanaCoste, true);

  // Buscar «coste» lleva a Usuarios
  ctx.tablaSeleccionada = null;
  ctx.globalFilter = 'coste';
  assert.deepEqual(ctx.tablasFiltradas.map(t => t.nombre), ['Usuarios']);

  const apagado = crearContexto(cargarComponente(ADMINISTRACION, { axios: {}, WORKMETER_ACTIVO: false }), {});
  apagado.$route = { query: { vista: 'coste-hora' } };
  apagado.tablaSeleccionada = { nombre: 'Usuarios' };
  apagado.globalFilter = 'coste';
  assert.equal(apagado.conPestanaCoste, false);
  assert.equal(apagado.verCostesHora, false);
  assert.deepEqual(apagado.tablasFiltradas, []);
});

test('el Dashboard queda en Equipo, Rentabilidad y Mes a mes', () => {
  const html = plantilla(DASHBOARD);
  assert.deepEqual([...html.matchAll(/@click="pestana = '(\w+)'"/g)].map(m => m[1]), ['equipo', 'rentabilidad', 'meses']);
});

test('el Presupuesto suma las horas sin coste y enlaza a ponerlo', () => {
  assert.match(plantilla(PRESUPUESTO), /v-if="segundosSinCoste"[\s\S]{0,500}vista: 'coste-hora'/);
  const ctx = crearContexto(cargarComponente(PRESUPUESTO, { tareasApi: {} }), {});
  ctx.datos = { clientes: [{ segundosSinCoste: 3600 }, { segundosSinCoste: 0 }, { segundosSinCoste: 1800 }] };
  assert.equal(ctx.segundosSinCoste, 5400);
});

test('la tarjeta de Usuarios avisa de cuántos trabajadores siguen sin coste', async () => {
  const lista = [{ costeActual: 22 }, { costeActual: 0 }, { costeActual: null }];
  const ctx = crearContexto(cargarComponente(ADMINISTRACION, { axios: {}, WORKMETER_ACTIVO: true, tareasApi: { costesTrabajadores: async () => lista } }), {});
  assert.equal(ctx.textoCostesHora, '');
  await ctx.cargarCostesHora();
  assert.equal(ctx.textoCostesHora, '1 sin coste');
});
