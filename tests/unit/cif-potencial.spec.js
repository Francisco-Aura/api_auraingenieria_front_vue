// Workmeter: un cliente potencial se identifica por su CIF.
const assert = require('node:assert/strict');
const test = require('node:test');
const { cargarComponente, crearContexto, plantilla } = require('./helpers/sfc');

const MODAL = 'src/components/CRM_Module/Tareas/TareaModalCorporativo.vue';

global.localStorage = { getItem: () => JSON.stringify({ id: 7 }), setItem() {}, removeItem() {} };

function formulario({ activo = true, tarea = null, nombre = 'Futuro SL', cif = null, deProyecto = false } = {}) {
  const componente = cargarComponente(MODAL, { tareasApi: {}, fechaLocalISO: () => '2026-12-03', WORKMETER_ACTIVO: activo });
  const ctx = crearContexto({ ...componente, computed: {} }, { tarea, estados: [], usuarios: [], categorias: [], esEdicion: !!tarea, deProyecto });
  ctx.esPotencial = true;
  ctx.formulario = { ...ctx.formulario, titulo: 'Oferta', clientePotencialNombre: nombre, clientePotencialCif: cif };
  return ctx;
}

function guardado(ctx) {
  ctx.guardar();
  const emitido = ctx.emitidos.at(-1);
  return emitido && emitido[1];
}

test('una tarea nueva de cliente potencial pide el CIF y lo manda sin separadores', () => {
  const sin = formulario();
  assert.equal(guardado(sin), undefined);
  assert.equal(sin.errores.clientePotencialCif, 'Escribe el CIF del cliente potencial');

  const corto = formulario({ cif: 'B12' });
  assert.equal(guardado(corto), undefined);
  assert.match(corto.errores.clientePotencialCif, /entre 8 y 20/);

  assert.equal(guardado(formulario({ cif: ' b-12.345 678 ' })).clientePotencialCif, 'B12345678');
});

test('una tarea que ya estaba sin CIF se puede seguir editando mientras sea el mismo potencial', () => {
  const tarea = { id: 4, clientePotencialNombre: 'Futuro SL' };
  assert.equal(guardado(formulario({ tarea })).clientePotencialCif, '');

  const otro = formulario({ tarea, nombre: 'Otro SA' });
  assert.equal(guardado(otro), undefined);
  assert.equal(otro.errores.clientePotencialCif, 'Escribe el CIF del cliente potencial');

  // Quitar el que ya tenía no vale
  const quitado = formulario({ tarea: { ...tarea, clientePotencialCif: 'B12345678' }, cif: '' });
  assert.equal(guardado(quitado), undefined);
});

test('en las tareas del Planificador y sin Workmeter el CIF ni se pide ni se manda', () => {
  assert.equal(guardado(formulario({ deProyecto: true })).clientePotencialCif, null);
  assert.equal(guardado(formulario({ activo: false })).clientePotencialCif, null);
  assert.match(plantilla(MODAL), /v-if="workmeterActivo"[\s\S]{0,200}formulario\.clientePotencialCif/);
});
