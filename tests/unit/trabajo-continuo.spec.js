// Pestaña «Trabajo continuo»: el trabajo sin fin se separa de la tabla de tareas y se busca por tipo y cliente.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cargarComponente, crearContexto } = require('./helpers/sfc');

const TAREAS = 'src/components/CRM_Module/Tareas/TareasComponent.vue';
const CONTINUO = 'src/components/CRM_Module/Tareas/TrabajoContinuoView.vue';

global.localStorage = { getItem: () => JSON.stringify({ id: 7, nombre: 'Ana', nivelAcceso: 1 }) };

const general = (id, cliente, segundos, extra = {}) => ({
  id, titulo: `Llamadas · ${cliente}`, tipoSubcategoria: 'GENERAL', categoriaId: 1, subcategoriaId: 2,
  categoriaNombre: 'Gestión', subcategoriaNombre: 'Llamadas', clienteRelacionadoNombre: cliente,
  usuarioAsignadoId: 7, usuarioAsignadoNombre: 'Ana', estadoNombre: 'PENDIENTE', estadoFinal: false,
  tiempoCronometroSegundos: segundos, tiempoCronometroMesSegundos: segundos, ...extra,
});
const eventual = { id: 90, titulo: 'Revisar factura', tipoSubcategoria: 'EVENTUAL', estadoNombre: 'PENDIENTE', estadoFinal: false };

function pantalla(workmeterActivo) {
  const componente = cargarComponente(TAREAS, { WORKMETER_ACTIVO: workmeterActivo, tareasApi: {} });
  const ctx = crearContexto(componente, { workmeterActivo });
  ctx.tareas = [general(1, 'Conservas', 100), eventual, general(2, 'Colegio', 50, { estadoNombre: 'COMPLETADA', estadoFinal: true })];
  ctx.aplicarFiltros();
  return ctx;
}

function lista(filas) {
  const componente = cargarComponente(CONTINUO);
  return crearContexto(componente, { filas, formatearTiempo: (s) => `${s} s` });
}

const filasDe = (tareas) => {
  const ctx = pantalla(true);
  ctx.tareas = tareas;
  return ctx.filasContinuas;
};

test('con el Workmeter, el trabajo continuo sale de la tabla de tareas y va a su pestaña', () => {
  const ctx = pantalla(true);
  assert.deepEqual(ctx.sortedTareas.map(t => t.id), [90]);
  assert.deepEqual(ctx.filasContinuas.map(f => f.id), [1]);
  ctx.mostrarCompletadas = true;
  ctx.aplicarFiltros();
  assert.deepEqual(ctx.sortedTareas.map(t => t.id), [2], 'las ya completadas se siguen consultando en la tabla');
});

test('sin el Workmeter la tabla queda como estaba', () => {
  const ctx = pantalla(false);
  assert.deepEqual(ctx.sortedTareas.map(t => t.id), [1, 90]);
  assert.deepEqual(ctx.filasContinuas, []);
});

test('la lista busca clientes sin tildes, filtra por tipo y suma el tiempo', () => {
  const filas = filasDe([
    general(1, 'Metalúrgica', 30),
    general(2, 'Conservas', 90),
    general(3, 'Conservas', 10, { subcategoriaId: 5, subcategoriaNombre: 'Incidencias', titulo: 'Incidencias · Conservas', usuarioAsignadoId: 8, usuarioAsignadoNombre: 'Luis' }),
  ]);
  const ctx = lista(filas);

  assert.deepEqual(ctx.filasOrdenadas.map(f => f.id), [2, 1, 3], 'primero lo que más tiempo lleva');
  assert.deepEqual(ctx.opcionesTipo.map(o => [o.nombre, o.resumen]),
    [['Todos', '2 clientes · 130 s este mes'], ['Incidencias', '1 cliente · 10 s este mes'], ['Llamadas', '2 clientes · 120 s este mes']]);

  ctx.busqueda = 'metalurgica';
  assert.deepEqual(ctx.filasOrdenadas.map(f => f.id), [1]);

  ctx.busqueda = '';
  ctx.elegirTipo('1:5');
  assert.deepEqual(ctx.filasOrdenadas.map(f => f.id), [3]);
  assert.deepEqual(ctx.columnasVisibles.map(c => c.nombre), ['Cliente', 'Este mes', 'Acumulado'], 'sin columna de persona');
});

test('los tipos se agrupan por categoría y elegir una enseña todo su trabajo', () => {
  const ctx = lista(filasDe([
    general(1, 'Conservas', 30),
    general(2, 'Colegio', 20, { subcategoriaId: 5, subcategoriaNombre: 'Incidencias' }),
    general(3, 'Hotel', 10, { categoriaId: 9, categoriaNombre: 'Telemedida' }),
  ]));
  assert.deepEqual(ctx.categorias.map(c => [c.nombre, c.segundosMes, c.tipos.map(t => t.nombre)]),
    [['Gestión', 50, ['Incidencias', 'Llamadas']], ['Telemedida', 10, ['Llamadas']]]);
  const gestion = ctx.categorias[0];
  assert.equal(ctx.abierta(gestion), false, 'al entrar se ven las categorías');

  ctx.$refs.lista = { scrollTop: 0 };
  ctx.elegirCategoria(gestion);
  assert.equal(ctx.abierta(gestion), true);
  assert.deepEqual(ctx.filasOrdenadas.map(f => f.id), [1, 2]);

  ctx.elegirCategoria(gestion);
  assert.equal(ctx.abierta(gestion), false);
});

test('se ordena y suma por lo trabajado este mes, y el acumulado se conserva', () => {
  const ctx = lista(filasDe([
    general(1, 'Antiguo', 9000, { tiempoCronometroMesSegundos: 0 }),
    general(2, 'Reciente', 60, { tiempoCronometroMesSegundos: 60 }),
  ]));
  assert.deepEqual(ctx.filasOrdenadas.map(f => [f.id, f.segundosMes, f.segundos]), [[2, 60, 60], [1, 0, 9000]]);
  assert.equal(ctx.totalMes, 60);
});

test('al cambiar de mes, el contador del mes empieza de cero aunque los datos sean de antes', () => {
  const ctx = pantalla(true);
  const cambio = new Date(2026, 11, 1).getTime();
  const tarea = general(1, 'Conservas', 5000);
  ctx.tareasRecibidasEn = cambio - 60000;
  ctx.ahoraMs = cambio + 30000;
  assert.equal(ctx.segundosMesTarea(tarea), 0);
  assert.equal(ctx.segundosMesTarea({ ...tarea, cronometroActivo: true }), 30, 'solo lo corrido desde el día 1');
  assert.equal(ctx.segundosTarea({ ...tarea, cronometroActivo: true }), 5090, 'el acumulado no se reinicia');
});

test('lo fijado va arriba y todos los clientes están en la misma lista', () => {
  const ctx = lista(filasDe(Array.from({ length: 40 }, (_, i) => general(i + 1, `Cliente ${i}`, i, { fijada: i === 0 }))));
  assert.equal(ctx.filasOrdenadas[0].id, 1);
  assert.equal(ctx.filasOrdenadas.length, 40);
});

test('la lista mide lo que queda de ventana, con un mínimo, y vuelve arriba al cambiar de tipo', () => {
  const ctx = lista([]);
  global.window = { innerHeight: 900 };
  ctx.$el = { offsetTop: 50, offsetParent: { offsetTop: 200, offsetParent: null } };
  ctx.ajustarAlto();
  assert.equal(ctx.alto, 628);
  global.window.innerHeight = 400;
  ctx.ajustarAlto();
  assert.equal(ctx.alto, 360);
  delete global.window;

  ctx.$refs.lista = { scrollTop: 300 };
  ctx.elegirTipo('1:2');
  assert.equal(ctx.$refs.lista.scrollTop, 0);
});

test('las repetitivas compartidas solo las elimina un administrador', () => {
  const compartida = general(5, 'Hotel', 10, { usuarioAsignadoId: null, usuarioAsignadoNombre: null });

  const noAdmin = crearContexto(cargarComponente(TAREAS, { WORKMETER_ACTIVO: true, tareasApi: {} }), { workmeterActivo: true });
  Object.defineProperty(noAdmin, 'esAdmin', { get: () => false });
  assert.equal(noAdmin.puedeEliminarTarea(compartida), false);
  assert.equal(noAdmin.puedeEliminarTarea(general(6, 'Bahía', 20)), true);
});

test('una categoría interna no se despliega: se ve como lista de actividades, sin cliente', () => {
  const actividad = (id, tipo, segundos) => general(id, tipo, segundos, {
    titulo: `${tipo} · General`, clienteRelacionadoNombre: null, usuarioAsignadoId: null, usuarioAsignadoNombre: null,
    categoriaId: 4, categoriaNombre: 'Generales', subcategoriaId: id, subcategoriaNombre: tipo, actividadInterna: true,
  });
  const ctx = lista(filasDe([actividad(11, 'Reuniones', 20), actividad(12, 'Bancos', 5), general(1, 'Conservas', 30)]));
  const [generales, gestion] = ctx.categorias;
  assert.deepEqual([gestion.interna, generales.interna], [false, true]);
  assert.equal(ctx.vistaActividades, false);

  ctx.$refs.lista = { scrollTop: 0 };
  ctx.elegirCategoria(generales);
  assert.equal(ctx.vistaActividades, true);
  assert.deepEqual(ctx.columnasVisibles.map(c => c.nombre), ['Actividad', 'Este mes', 'Acumulado']);
  assert.deepEqual(ctx.filasOrdenadas.map(f => [ctx.nombreFila(f), ctx.detalleFila(f)]), [['Reuniones', ''], ['Bancos', '']]);

  ctx.elegirTipo('');
  assert.deepEqual(ctx.columnasVisibles.map(c => c.nombre), ['Cliente', 'Este mes', 'Acumulado']);
  assert.equal(ctx.detalleFila(ctx.filasOrdenadas.find(f => f.id === 11)), 'Generales');
});

test('exportar en «Trabajo continuo» saca lo que se ve allí', () => {
  const ctx = pantalla(true);
  ctx.vistaActual = 'continuo';
  ctx.$refs.continuo = { filasOrdenadas: ctx.filasContinuas };
  assert.deepEqual(ctx.tareasAExportar().map(t => t.id), [1]);
});
