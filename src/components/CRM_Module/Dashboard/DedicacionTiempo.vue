<template>
  <section class="dt">
    <div class="dt-cabecera">
      <h3>Dedicación por {{ agrupar === 'tipo' ? 'subcategoría' : 'cliente' }}</h3>
      <div class="dt-botones" role="group" aria-label="Agrupar por">
        <button v-for="m in modos" :key="m.valor" type="button" :class="{ 'dt-activo': agrupar === m.valor }"
          :aria-pressed="agrupar === m.valor" @click="cambiar(m.valor)">{{ m.nombre }}</button>
      </div>
      <input v-model="busqueda" type="search" class="dt-buscar" :placeholder="agrupar === 'tipo' ? 'Buscar subcategoría...' : 'Buscar cliente o CIF...'"
        :aria-label="agrupar === 'tipo' ? 'Buscar subcategoría' : 'Buscar cliente o CIF'">
    </div>

    <p v-if="!filas.length" class="dt-vacio">Sin tiempo registrado en estas fechas.</p>
    <p v-else-if="!grupos.length" class="dt-vacio">Nada coincide con la búsqueda.</p>
    <div v-else class="dt-tabla">
      <table>
        <thead>
          <tr>
            <th scope="col">{{ agrupar === 'tipo' ? 'Subcategoría' : 'Cliente' }}</th>
            <template v-if="varias">
              <th v-for="p in personas" :key="p.id" scope="col">{{ p.nombre }}</th>
            </template>
            <th scope="col">Total</th>
            <th v-if="!varias" scope="col" class="dt-pct">% del tiempo</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="g in visibles" :key="g.clave">
            <tr>
              <th scope="row">
                <button type="button" class="dt-abrir" :aria-expanded="abiertos[g.clave] ? 'true' : 'false'" @click="alternar(g.clave)">
                  <i class="fas" :class="abiertos[g.clave] ? 'fa-chevron-down' : 'fa-chevron-right'" aria-hidden="true"></i>
                  <span class="dt-nombre">{{ g.nombre }}</span>
                </button>
                <span v-if="g.nota" class="dt-nota">{{ g.nota }}</span>
              </th>
              <template v-if="varias">
                <td v-for="p in personas" :key="p.id" :class="{ 'dt-cero': !g.porPersona[p.id] }" :style="fondo(g.porPersona[p.id])"
                  :title="g.porPersona[p.id] ? `${p.nombre} · ${g.nombre}: ${porcentaje(g.porPersona[p.id], g.total)} % del total de la fila` : null">
                  {{ celda(g.porPersona[p.id]) }}
                </td>
              </template>
              <td class="dt-total">{{ celda(g.total) }}</td>
              <td v-if="!varias" class="dt-pct">
                <span class="dt-pista"><span class="dt-valor" :style="{ width: porcentaje(g.total, total.total) + '%' }"></span></span>
                <span>{{ porcentaje(g.total, total.total) }} %</span>
              </td>
            </tr>
            <template v-if="abiertos[g.clave]">
              <tr v-for="parte in detalle(g)" :key="g.clave + parte.clave" class="dt-detalle">
                <th scope="row">{{ parte.nombre }}<span v-if="parte.nota" class="dt-nota">{{ parte.nota }}</span></th>
                <template v-if="varias">
                  <td v-for="p in personas" :key="p.id" :class="{ 'dt-cero': !parte.porPersona[p.id] }">{{ celda(parte.porPersona[p.id]) }}</td>
                </template>
                <td>{{ celda(parte.total) }}</td>
                <td v-if="!varias" class="dt-pct"><span>{{ porcentaje(parte.total, g.total) }} %</span></td>
              </tr>
            </template>
          </template>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <template v-if="varias">
              <td v-for="p in personas" :key="p.id">{{ celda(total.porPersona[p.id]) }}</td>
            </template>
            <td class="dt-total">{{ celda(total.total) }}</td>
            <td v-if="!varias" class="dt-pct"></td>
          </tr>
        </tfoot>
      </table>
    </div>
    <button v-if="grupos.length > maximo" type="button" class="btn btn-outline dt-mas" @click="todas = !todas">
      {{ todas ? 'Ver menos' : `Ver las ${grupos.length} filas` }}
    </button>
  </section>
</template>

<script>
// Workmeter: a qué subcategorías y a qué clientes dedica el tiempo cada persona en las fechas elegidas. Cada fila se abre
// por la otra dimensión: una subcategoría, por clientes; un cliente, por subcategorías.
import { compararValores } from '@/utils/orden'
import { formatearDuracion } from '@/utils/tiempoTareas'

const MAXIMO = 12

const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const porTipo = f => ({ clave: `t${f.categoria}|${f.tipo}`, nombre: f.tipo, nota: f.categoria })

// Un cliente potencial se reconoce por su CIF; el que aún no lo tiene, por su nombre
const porCliente = f => {
  if (f.clienteId) return { clave: `c${f.clienteId}`, nombre: f.cliente, nota: '' }
  if (!f.cliente) return { clave: 'sin', nombre: 'Sin cliente', nota: '' }
  return {
    clave: f.cif ? `f${f.cif}` : `p${f.cliente.toLowerCase()}`,
    nombre: f.cliente,
    nota: f.cif ? `potencial · ${f.cif}` : 'potencial · sin CIF'
  }
}

// Agrupa por lo que diga «de», con lo de cada persona; primero lo que más tiempo lleva
function agruparFilas(filas, de) {
  const grupos = new Map()
  for (const f of filas) {
    const datos = de(f)
    if (!grupos.has(datos.clave)) grupos.set(datos.clave, { ...datos, porPersona: {}, total: 0, filas: [] })
    const grupo = grupos.get(datos.clave)
    grupo.porPersona[f.usuarioId] = (grupo.porPersona[f.usuarioId] || 0) + f.segundos
    grupo.total += f.segundos
    grupo.filas.push(f)
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || compararValores(a.nombre, b.nombre))
}

export default {
  name: 'DedicacionTiempo',
  props: {
    // Lo que cada persona ha dedicado en el periodo a cada subcategoría y cliente
    filas: { type: Array, required: true }
  },
  data() {
    return { agrupar: 'tipo', busqueda: '', abiertos: {}, todas: false }
  },
  computed: {
    modos: () => [{ valor: 'tipo', nombre: 'Subcategoría' }, { valor: 'cliente', nombre: 'Cliente' }],
    maximo: () => MAXIMO,
    // Columnas: quien más tiempo tiene en el periodo, primero. No cambian al buscar
    personas() {
      return agruparFilas(this.filas, f => ({ clave: f.usuarioId, nombre: f.persona })).map(p => ({ id: p.clave, nombre: p.nombre }))
    },
    // Con una sola persona sus horas ya son el total: se enseña qué parte de su tiempo es cada fila
    varias() {
      return this.personas.length > 1
    },
    grupos() {
      const palabras = sinTildes(this.busqueda).split(' ').filter(Boolean)
      return agruparFilas(this.filas, this.agrupar === 'tipo' ? porTipo : porCliente)
        .filter(g => palabras.every(p => sinTildes(`${g.nombre} ${g.nota}`).includes(p)))
    },
    visibles() {
      return this.todas ? this.grupos : this.grupos.slice(0, MAXIMO)
    },
    // Suma de todo lo que coincide, también de las filas que aún no se ven
    total() {
      const porPersona = {}
      let total = 0
      for (const g of this.grupos) {
        total += g.total
        for (const [id, segundos] of Object.entries(g.porPersona)) porPersona[id] = (porPersona[id] || 0) + segundos
      }
      return { porPersona, total }
    },
    mayorCelda() {
      return this.visibles.reduce((m, g) => Math.max(m, ...Object.values(g.porPersona)), 0)
    }
  },
  methods: {
    cambiar(modo) {
      this.agrupar = modo
      this.busqueda = ''
      this.abiertos = {}
      this.todas = false
    },
    alternar(clave) {
      this.abiertos = { ...this.abiertos, [clave]: !this.abiertos[clave] }
    },
    detalle(grupo) {
      return agruparFilas(grupo.filas, this.agrupar === 'tipo' ? porCliente : porTipo)
    },
    // Cuanto más tiempo, más color: un solo tono, para ver de un vistazo dónde se va
    fondo(segundos) {
      if (!segundos || !this.mayorCelda) return null
      const fuerza = Math.round(8 + 34 * (segundos / this.mayorCelda))
      return { background: `color-mix(in srgb, var(--color-brand-yellow) ${fuerza}%, var(--color-surface))` }
    },
    porcentaje(valor, total) {
      return total > 0 ? Math.round((valor / total) * 100) : 0
    },
    // Al minuto más próximo, como las cifras y las barras de la misma pestaña: si no, los totales bailan un minuto
    celda(segundos) {
      if (!segundos) return '—'
      return formatearDuracion(segundos < 60 ? segundos : Math.round(segundos / 60) * 60)
    }
  }
}
</script>

<style scoped>
.dt {
  min-width: 0; padding: 16px 18px; margin-bottom: 18px;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.dt-cabecera { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; margin-bottom: 14px; }
.dt-cabecera h3 { margin: 0; font-size: 14px; font-weight: 600; color: var(--color-text); }
.dt-botones { display: inline-flex; overflow: hidden; border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm); }
.dt-botones button { height: 32px; padding: 0 14px; font: inherit; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); background: transparent; border: 0; cursor: pointer; }
.dt-botones button.dt-activo { color: #1b2633; background: var(--color-brand-yellow); }
.dt-botones button:focus-visible { outline: 2px solid var(--color-brand-yellow); outline-offset: -4px; }
.dt-buscar {
  flex: 0 1 240px; margin-left: auto; height: 34px; padding: 0 12px; font-size: 13px;
  color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm);
}
.dt-buscar:focus { outline: none; border-color: var(--color-brand-yellow); box-shadow: var(--focus-ring); }
.dt-vacio { margin: 0; padding: 20px 0; text-align: center; color: var(--color-text-muted); }

/* La primera columna se queda quieta si hay tantas personas que la tabla se desplaza */
.dt-tabla { overflow-x: auto; }
.dt-tabla table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; font-variant-numeric: tabular-nums; }
.dt-tabla th, .dt-tabla td { padding: 8px 10px; text-align: right; white-space: nowrap; color: var(--color-text); border-bottom: 1px solid var(--color-border); }
.dt-tabla td { box-shadow: inset 2px 0 0 var(--color-surface); }
/* Sin filas alternas: aquí el color de una celda es cuánto tiempo hay en ella */
.dt-tabla tbody tr, .dt-tabla tbody tr:nth-child(even), .dt-tabla tbody tr > td { background-color: var(--color-surface); }
.dt-tabla tbody tr:hover > th:first-child, .dt-tabla tbody tr:hover > td,
.dt-tabla tbody tr.dt-detalle > th:first-child, .dt-tabla tbody tr.dt-detalle > td { background-color: var(--color-surface-alt); }
.dt-tabla th:first-child { position: sticky; left: 0; z-index: 1; width: 100%; min-width: 220px; text-align: left; white-space: normal; background: var(--color-surface); }
.dt-tabla thead th { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); border-bottom-color: var(--color-border-strong); }
.dt-tabla tbody th { font-weight: 600; }
.dt-tabla td.dt-cero { color: var(--color-text-muted); }
.dt-tabla .dt-total { font-weight: 700; }
.dt-tabla tfoot th, .dt-tabla tfoot td { font-weight: 700; border-bottom: 0; border-top: 1px solid var(--color-border-strong); }
.dt-abrir { display: inline-flex; align-items: center; gap: 8px; padding: 0; font: inherit; font-weight: 600; text-align: left; color: inherit; background: none; border: 0; cursor: pointer; }
.dt-abrir i { width: 12px; font-size: 10px; color: var(--color-text-secondary); }
.dt-abrir:focus-visible { outline: 2px solid var(--color-brand-yellow); outline-offset: 2px; }
.dt-nota { margin-left: 8px; font-size: 12px; font-weight: 400; color: var(--color-text-secondary); }
.dt-tabla tbody tr.dt-detalle th { padding-left: 30px; font-weight: 400; color: var(--color-text-secondary); }
.dt-tabla tbody tr.dt-detalle td { color: var(--color-text-secondary); }
.dt-tabla .dt-pct { min-width: 170px; }
.dt-pct .dt-pista { display: inline-block; width: 100px; height: 8px; margin-right: 10px; overflow: hidden; vertical-align: middle; background: var(--color-surface-alt); border-radius: 4px; }
.dt-pct .dt-valor { display: block; height: 100%; background: var(--color-brand-yellow); border-radius: 4px; }
.dt-mas { margin-top: 12px; padding: 5px 12px; font-size: 12px; }
</style>
