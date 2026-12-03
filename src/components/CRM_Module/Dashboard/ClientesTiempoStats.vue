<template>
  <section class="tmes">
    <div class="tmes-cabecera">
      <h3><i class="fas fa-building" aria-hidden="true"></i> Tiempo por cliente</h3>
      <label class="tmes-periodo">
        <span>Seis meses hasta</span>
        <select v-model="mesFinal" class="column-filter">
          <option v-for="mes in mesesElegibles" :key="mes.clave" :value="mes.clave">{{ mes.nombre }}</option>
        </select>
      </label>
    </div>
    <div class="tmes-cabecera">
      <input v-model="busqueda" type="search" class="column-filter tmes-buscar" placeholder="Buscar cliente..." aria-label="Buscar cliente">
      <select v-model="categoria" class="column-filter tmes-filtro" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        <option v-for="nombre in categorias" :key="nombre" :value="nombre">{{ nombre }}</option>
      </select>
      <div class="tmes-desglose" role="group" aria-labelledby="tmes-desglose-rotulo">
        <span id="tmes-desglose-rotulo">Desglosar cada cliente por</span>
        <div class="tmes-botones">
          <button v-for="d in desgloses" :key="d.valor" type="button" :class="{ 'tmes-activo': desglose === d.valor }"
            :aria-pressed="desglose === d.valor" @click="desglose = d.valor">{{ d.nombre }}</button>
        </div>
      </div>
    </div>

    <p v-if="error" class="tmes-aviso" role="alert">No se ha podido cargar el tiempo por cliente.</p>
    <p v-else-if="cargando" class="tmes-aviso">Cargando…</p>
    <p v-else-if="clientes.length === 0 && !verInternas" class="tmes-aviso">{{ busqueda ? 'Ningún cliente coincide con la búsqueda.' : 'No hay tiempo dedicado a clientes en estos meses.' }}</p>
    <div v-else class="tmes-tabla">
      <table>
        <thead>
          <tr>
            <th scope="col">Cliente</th>
            <th v-for="mes in meses" :key="mes.clave" scope="col" :title="mes.nombre">{{ mes.corto }}</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="cliente in clientes" :key="cliente.clave">
            <tr>
              <th scope="row">
                <button type="button" class="tmes-abrir" :aria-expanded="abiertos[cliente.clave] ? 'true' : 'false'" @click="alternar(cliente)">
                  <i class="fas" :class="abiertos[cliente.clave] ? 'fa-chevron-down' : 'fa-chevron-right'" aria-hidden="true"></i>
                  {{ cliente.nombre }}
                </button>
                <span v-if="cliente.potencial" class="tmes-potencial">potencial<template v-if="cliente.cif"> · {{ cliente.cif }}</template></span>
              </th>
              <td v-for="(segundos, i) in cliente.meses" :key="meses[i].clave" :class="{ 'tmes-vacio': !segundos }">{{ celda(segundos) }}</td>
              <td class="tmes-total">{{ celda(cliente.total) }}</td>
            </tr>
            <template v-if="abiertos[cliente.clave]">
              <tr v-for="parte in detalle(cliente)" :key="cliente.clave + parte.clave" class="tmes-detalle">
                <th scope="row">{{ parte.nombre }}</th>
                <td v-for="(segundos, i) in parte.meses" :key="meses[i].clave">{{ celda(segundos) }}</td>
                <td>{{ celda(parte.total) }}</td>
              </tr>
            </template>
          </template>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total ({{ clientes.length }} {{ clientes.length === 1 ? 'cliente' : 'clientes' }})</th>
            <td v-for="(segundos, i) in total.meses" :key="meses[i].clave">{{ celda(segundos) }}</td>
            <td class="tmes-total">{{ celda(total.total) }}</td>
          </tr>
          <!-- El trabajo propio (reuniones, bancos…) va aparte: no suma en el total de clientes. Se abre por actividad y, en cada una, quién -->
          <template v-if="verInternas">
            <tr class="tmes-internas">
              <th scope="row">
                <button type="button" class="tmes-abrir" :aria-expanded="internasAbiertas ? 'true' : 'false'" @click="internasAbiertas = !internasAbiertas">
                  <i class="fas" :class="internasAbiertas ? 'fa-chevron-down' : 'fa-chevron-right'" aria-hidden="true"></i>
                  Aura · actividades internas
                </button>
              </th>
              <td v-for="(segundos, i) in interno.meses" :key="meses[i].clave" :class="{ 'tmes-vacio': !segundos }">{{ celda(segundos) }}</td>
              <td class="tmes-total">{{ celda(interno.total) }}</td>
            </tr>
            <template v-if="internasAbiertas">
              <template v-for="actividad in actividadesInternas" :key="actividad.clave">
                <tr class="tmes-actividad">
                  <th scope="row">
                    <button type="button" class="tmes-abrir" :aria-expanded="abiertos[actividad.clave] ? 'true' : 'false'" @click="alternar(actividad)">
                      <i class="fas" :class="abiertos[actividad.clave] ? 'fa-chevron-down' : 'fa-chevron-right'" aria-hidden="true"></i>
                      {{ actividad.nombre }}
                    </button>
                  </th>
                  <td v-for="(segundos, i) in actividad.meses" :key="meses[i].clave" :class="{ 'tmes-vacio': !segundos }">{{ celda(segundos) }}</td>
                  <td>{{ celda(actividad.total) }}</td>
                </tr>
                <template v-if="abiertos[actividad.clave]">
                  <tr v-for="persona in participantes(actividad)" :key="actividad.clave + persona.clave" class="tmes-persona">
                    <th scope="row">{{ persona.nombre }}</th>
                    <td v-for="(segundos, i) in persona.meses" :key="meses[i].clave">{{ celda(segundos) }}</td>
                    <td>{{ celda(persona.total) }}</td>
                  </tr>
                </template>
              </template>
            </template>
          </template>
        </tfoot>
      </table>
    </div>
  </section>
</template>

<script>
// Workmeter: cuánto tiempo se lleva cada cliente, mes a mes; al abrirlo, quién lo ha dedicado o en qué tipo de trabajo.
// Debajo, las actividades internas (una sola tarea por actividad, para todos): cuánto se va en cada una y quién participa.
import { tareasApi } from '@/services/tareasApi'
import { compararValores } from '@/utils/orden'
import { claveMes, formatearDuracion, mesesHasta, mesesRecientes } from '@/utils/tiempoTareas'

const MESES = 6
const ELEGIBLES = 24

const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Agrupa las filas por lo que diga «de», con el tiempo de cada mes; primero lo que más lleva
function agrupar(filas, meses, de) {
  const grupos = new Map()
  for (const f of filas) {
    const i = meses.findIndex(m => m.clave === f.mes)
    if (i < 0) continue
    const { clave, ...datos } = de(f)
    if (!grupos.has(clave)) grupos.set(clave, { clave, ...datos, meses: Array(meses.length).fill(0), total: 0, filas: [] })
    const grupo = grupos.get(clave)
    grupo.meses[i] += f.segundos
    grupo.total += f.segundos
    grupo.filas.push(f)
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || compararValores(a.nombre, b.nombre))
}

export default {
  name: 'ClientesTiempoStats',
  data() {
    // mesFinal («2026-12»): se enseñan los seis meses que acaban en él
    return { mesFinal: claveMes(new Date()), filas: [], internas: [], internasAbiertas: false, categoria: '', busqueda: '', desglose: 'persona', abiertos: {}, cargando: false, error: false }
  },
  computed: {
    desgloses: () => [{ valor: 'persona', nombre: 'Persona' }, { valor: 'tipo', nombre: 'Tipo de trabajo' }],
    mesesElegibles() {
      return mesesRecientes(ELEGIBLES)
    },
    meses() {
      return mesesHasta(this.mesFinal, MESES)
    },
    categorias() {
      return [...new Set(this.filas.map(f => f.categoria))].sort(compararValores)
    },
    clientes() {
      const palabras = sinTildes(this.busqueda).split(/\s+/).filter(Boolean)
      const filas = this.filas.filter(f => (!this.categoria || f.categoria === this.categoria)
        && palabras.every(p => sinTildes(`${f.cliente} ${f.cif || ''}`).includes(p)))
      return agrupar(filas, this.meses, f => ({
        clave: f.clienteId ? `c${f.clienteId}` : `p${f.cif || f.cliente}`, nombre: f.cliente, potencial: !f.clienteId, cif: f.cif || ''
      }))
    },
    actividadesInternas() {
      return agrupar(this.internas, this.meses, f => ({ clave: `a${f.actividad}`, nombre: f.actividad }))
    },
    interno() {
      return {
        meses: this.meses.map((_, i) => this.actividadesInternas.reduce((suma, a) => suma + a.meses[i], 0)),
        total: this.actividadesInternas.reduce((suma, a) => suma + a.total, 0)
      }
    },
    // Buscando un cliente o filtrando por categoría de clientes, no pintan nada
    verInternas() {
      return !this.busqueda.trim() && !this.categoria && this.actividadesInternas.length > 0
    },
    total() {
      return {
        meses: this.meses.map((_, i) => this.clientes.reduce((suma, c) => suma + c.meses[i], 0)),
        total: this.clientes.reduce((suma, c) => suma + c.total, 0)
      }
    }
  },
  watch: {
    mesFinal() {
      this.cargar()
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    async cargar() {
      const pedido = this.mesFinal
      this.cargando = true
      this.error = false
      try {
        const [filas, internas] = await Promise.all([tareasApi.tiempoClientes(`${pedido}-01`), tareasApi.tiempoInternas(`${pedido}-01`)])
        // Si mientras tanto se ha elegido otro periodo, manda la respuesta de ese
        if (pedido !== this.mesFinal) return
        this.filas = filas || []
        this.internas = internas || []
        if (this.categoria && !this.categorias.includes(this.categoria)) this.categoria = ''
      } catch (e) {
        if (pedido !== this.mesFinal) return
        console.error('Error cargando el tiempo por cliente:', e)
        this.filas = []
        this.internas = []
        this.error = true
      }
      this.cargando = false
    },
    alternar(cliente) {
      this.abiertos = { ...this.abiertos, [cliente.clave]: !this.abiertos[cliente.clave] }
    },
    // Un cliente abierto: por persona o por tipo de trabajo (con su categoría, que dos pueden llamarse igual)
    detalle(cliente) {
      return agrupar(cliente.filas, this.meses, this.desglose === 'persona'
        ? f => ({ clave: `u${f.usuarioId}`, nombre: f.persona })
        : f => ({ clave: `t${f.categoria}|${f.tipo}`, nombre: `${f.tipo} · ${f.categoria}` }))
    },
    participantes(actividad) {
      return agrupar(actividad.filas, this.meses, f => ({ clave: `u${f.usuarioId}`, nombre: f.persona }))
    },
    celda(segundos) {
      return segundos ? formatearDuracion(segundos) : '—'
    }
  }
}
</script>

<style scoped src="./TiempoPorMes.css"></style>
