<template>
  <div class="continuo" :style="alto ? { height: alto + 'px' } : null">
    <nav class="continuo-tipos" aria-label="Categorías y tipos de trabajo">
      <div class="continuo-leyenda">Horas de este mes</div>
      <button type="button" class="continuo-categoria continuo-categoria--todos" :class="{ 'continuo-activo': !tipoActivo }"
              :aria-pressed="!tipoActivo ? 'true' : 'false'" :title="opcionesTipo[0].resumen" @click="elegirTipo('')">
        <span class="continuo-nombre">Todos</span>
        <span v-if="opcionesTipo[0].enCurso" class="tiempo-punto" title="Hay un cronómetro en marcha"></span>
        <span class="continuo-dato">{{ formatearTiempo(totalMes) }}</span>
      </button>

      <div v-for="cat in categorias" :key="cat.clave" class="continuo-grupo">
        <button type="button" class="continuo-categoria" :class="{ 'continuo-activo': tipoActivo === cat.clave }"
                :aria-expanded="cat.interna ? null : (abierta(cat) ? 'true' : 'false')" :aria-pressed="cat.interna ? (tipoActivo === cat.clave ? 'true' : 'false') : null"
                :title="cat.resumen" @click="elegirCategoria(cat)">
          <!-- Las internas no se despliegan: sus actividades son la propia lista -->
          <i class="continuo-flecha" :class="cat.interna ? null : ['fas', abierta(cat) ? 'fa-chevron-down' : 'fa-chevron-right']" aria-hidden="true"></i>
          <span class="continuo-nombre">{{ cat.nombre }}</span>
          <span v-if="cat.enCurso" class="tiempo-punto" title="Hay un cronómetro en marcha"></span>
          <span class="continuo-dato">{{ formatearTiempo(cat.segundosMes) }}</span>
        </button>
        <template v-if="!cat.interna && abierta(cat)">
          <button v-for="tipo in cat.tipos" :key="tipo.clave" type="button" class="continuo-tipo"
                  :class="{ 'continuo-activo': tipoActivo === tipo.clave }"
                  :aria-pressed="tipoActivo === tipo.clave ? 'true' : 'false'" :title="tipo.resumen" @click="elegirTipo(tipo.clave)">
            <span class="continuo-nombre">{{ tipo.nombre }}</span>
            <span v-if="tipo.enCurso" class="tiempo-punto" title="Hay un cronómetro en marcha"></span>
            <span v-if="tipo.clientes" class="continuo-dato">{{ tipo.clientes }}</span>
          </button>
        </template>
      </div>
    </nav>

    <div class="continuo-lista">
      <div class="continuo-filtros">
        <input v-model="busqueda" type="search" class="column-filter continuo-buscar"
               :placeholder="vistaActividades ? 'Buscar actividad...' : 'Buscar cliente o CUPS...'"
               :aria-label="vistaActividades ? 'Buscar actividad' : 'Buscar cliente o CUPS'" @input="subirLista">
      </div>

      <div ref="lista" class="table-responsive" v-desborde-tabla>
        <table class="data-table data-table--acciones-fijas data-table--compacta tabla-continuo" :class="{ 'tabla-continuo--actividades': vistaActividades }">
          <thead>
            <tr>
              <th v-for="col in columnasVisibles" :key="col.clave" class="sortable" :class="'continuo-col-' + col.clave">
                <div class="column-header">
                  <div class="column-title" tabindex="0" role="button" @click="sortBy(col.clave)"
                       @keydown.enter.prevent="sortBy(col.clave)" @keydown.space.prevent="sortBy(col.clave)">
                    <i :class="col.icono" class="mr-2"></i>{{ col.nombre }}
                    <i :class="getSortIcon(col.clave)"></i>
                  </div>
                </div>
              </th>
              <th class="th-col-acciones">
                <div class="column-header">
                  <div class="column-title column-title--sin-orden">
                    <i class="fas fa-cogs mr-2"></i>Acciones
                  </div>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-if="cargando">
              <tr v-for="n in 5" :key="'skeleton-' + n" class="skeleton-row">
                <td v-for="col in columnasVisibles.length + 1" :key="col"><div class="skeleton-line skeleton-line--md"></div></td>
              </tr>
            </template>
            <template v-else>
              <tr v-for="fila in filasOrdenadas" :key="fila.id" :class="{ 'tarea-fijada': fila.tarea.fijada }">
                <td class="text-truncate" :title="fila.tarea.titulo">
                  <span class="titulo-container">
                    <button type="button" class="btn-pin" :title="fila.tarea.fijada ? 'Quitar fijado' : 'Fijar arriba'"
                            :aria-label="fila.tarea.fijada ? 'Quitar fijado' : 'Fijar arriba'" @click="$emit('fijar', fila.tarea)">
                      <i class="fas fa-thumbtack" :class="{ 'pin-activo': fila.tarea.fijada }"></i>
                    </button>
                    <span class="continuo-cliente">
                      <span class="continuo-cliente__nombre">{{ nombreFila(fila) }}</span>
                      <small v-if="detalleFila(fila)" class="continuo-cliente__detalle">{{ detalleFila(fila) }}</small>
                    </span>
                    <span v-if="fila.tarea.cups" class="cups-badge" :title="fila.tarea.cups">
                      <i class="fas fa-bolt"></i> {{ fila.tarea.cups }}
                    </span>
                    <span v-if="fila.bloqueada" class="continuo-bloqueada" :title="fila.tarea.motivoBloqueo || 'Bloqueada'">
                      <i class="fas fa-ban"></i> Bloqueada
                    </span>
                  </span>
                </td>
                <td class="celda-tiempo" :class="{ 'celda-tiempo--en-curso': fila.enCurso }"
                    :title="fila.enCurso ? 'Cronómetro en marcha' : 'Tiempo activo este mes'">
                  <span class="tiempo-valor">
                    <span v-if="fila.enCurso" class="tiempo-punto" aria-hidden="true"></span>
                    {{ formatearTiempo(fila.segundosMes) }}
                  </span>
                </td>
                <td class="celda-tiempo" title="Tiempo activo desde el principio">{{ formatearTiempo(fila.segundos) }}</td>
                <td>
                  <div class="action-buttons">
                    <button type="button" class="btn-icon btn-view" title="Ver detalle" aria-label="Ver detalle de tarea"
                            @click="$emit('ver-detalle', fila.tarea)">
                      <i class="fas fa-eye"></i>
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="filasOrdenadas.length === 0">
                <td :colspan="columnasVisibles.length + 1" class="text-center py-4">
                  <div class="empty-state">
                    <i class="fas fa-search fa-3x text-muted"></i>
                    <p class="mt-3">{{ filas.length === 0 ? 'No hay trabajo continuo todavía' : vistaActividades ? 'Ninguna actividad coincide con la búsqueda' : 'Ningún cliente coincide con la búsqueda' }}</p>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div class="continuo-pie">{{ filasOrdenadas.length }} {{ vistaActividades ? (filasOrdenadas.length === 1 ? 'actividad' : 'actividades') : (filasOrdenadas.length === 1 ? 'registro' : 'registros') }}</div>
    </div>
  </div>
</template>

<script>
// Trabajo que no tiene fin (llamadas, incidencias…): no se completa, solo se le imputa tiempo.
// Se mira por tipo de trabajo y se busca por cliente, sin estado, prioridad ni vencimiento.
// Lo puede hacer cualquiera: no hay persona asignada. Las categorías internas (reuniones, bancos…) tampoco van por
// clientes y se ven como lista de actividades.
import { ordenTabla } from '@/mixins/ordenTabla'
import { compararValores } from '@/utils/orden'

const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default {
  name: 'TrabajoContinuoView',
  mixins: [ordenTabla],
  props: {
    // { id, tarea, cliente, tipoClave, tipo, categoria, interna, segundos (acumulado), segundosMes, enCurso, bloqueada }
    filas: { type: Array, default: () => [] },
    formatearTiempo: { type: Function, required: true },
    cargando: { type: Boolean, default: false }
  },
  emits: ['ver-detalle', 'fijar'],
  data() {
    return {
      tipoElegido: '',
      abiertas: {}, // categoría → desplegada o no, según se haya pulsado
      busqueda: '',
      sortKey: null,
      sortOrder: null,
      alto: null,
      columnas: [
        { clave: 'cliente', nombre: 'Cliente', icono: 'fas fa-building' },
        { clave: 'segundosMes', nombre: 'Este mes', icono: 'fas fa-stopwatch' },
        { clave: 'segundos', nombre: 'Acumulado', icono: 'fas fa-history' }
      ]
    }
  },
  computed: {
    tipos() {
      const porClave = new Map()
      for (const f of this.filas) {
        if (!porClave.has(f.tipoClave)) porClave.set(f.tipoClave, { clave: f.tipoClave, nombre: f.tipo, categoria: f.categoria, filas: [] })
        porClave.get(f.tipoClave).filas.push(f)
      }
      return [...porClave.values()].sort((a, b) => compararValores(a.nombre, b.nombre) || compararValores(a.categoria, b.categoria))
    },
    opcionesTipo() {
      const opcion = (clave, nombre, categoria, filas) => ({
        clave, nombre, categoria, enCurso: filas.some(f => f.enCurso), resumen: this.resumen(filas)
      })
      return [
        opcion('', 'Todos', '', this.filas),
        ...this.tipos.map(t => opcion(t.clave, t.nombre, t.categoria, t.filas))
      ]
    },
    totalMes() {
      return this.sumaMes(this.filas)
    },
    // Las categorías, cada una con sus tipos de trabajo
    categorias() {
      const porNombre = new Map()
      for (const tipo of this.tipos) {
        const nombre = tipo.categoria || 'Sin categoría'
        if (!porNombre.has(nombre)) porNombre.set(nombre, { clave: `cat:${nombre}`, nombre, tipos: [], filas: [] })
        const cat = porNombre.get(nombre)
        cat.tipos.push({
          clave: tipo.clave, nombre: tipo.nombre, resumen: this.resumen(tipo.filas),
          enCurso: tipo.filas.some(f => f.enCurso), clientes: this.contarClientes(tipo.filas)
        })
        cat.filas.push(...tipo.filas)
      }
      return [...porNombre.values()].sort((a, b) => compararValores(a.nombre, b.nombre)).map(({ filas, ...cat }) => ({
        ...cat, resumen: this.resumen(filas), enCurso: filas.some(f => f.enCurso),
        segundosMes: this.sumaMes(filas), interna: filas.every(f => f.interna)
      }))
    },
    // Un tipo de trabajo o una categoría entera; si ya no tiene filas, se ve todo
    tipoActivo() {
      const existe = this.tipos.some(t => t.clave === this.tipoElegido) || this.categorias.some(c => c.clave === this.tipoElegido)
      return existe ? this.tipoElegido : ''
    },
    categoriaActiva() {
      return this.categorias.find(c => c.clave === this.tipoActivo) || null
    },
    // Dentro de una categoría interna la lista es de actividades: sin columna de cliente
    vistaActividades() {
      return !!this.categoriaActiva?.interna
    },
    columnasVisibles() {
      if (!this.vistaActividades) return this.columnas
      return [{ clave: 'tipo', nombre: 'Actividad', icono: 'fas fa-list-ul' },
        ...this.columnas.filter(c => c.clave !== 'cliente')]
    },
    filasOrdenadas() {
      const palabras = sinTildes(this.busqueda).split(/\s+/).filter(Boolean)
      const visibles = this.filas.filter(f => {
        if (this.categoriaActiva) {
          if ((f.categoria || 'Sin categoría') !== this.categoriaActiva.nombre) return false
        } else if (this.tipoActivo && f.tipoClave !== this.tipoActivo) return false
        const texto = sinTildes(`${f.cliente} ${f.tarea.cups || ''} ${f.tarea.titulo || ''}`)
        return palabras.every(p => texto.includes(p))
      })
      if (this.sortKey && this.sortOrder) {
        const signo = this.sortOrder === 'asc' ? 1 : -1
        return visibles.sort((a, b) => compararValores(a[this.sortKey], b[this.sortKey]) * signo)
      }
      // Sin orden elegido: lo fijado arriba y después lo que más tiempo lleva este mes (y, a igualdad, desde el principio)
      return visibles.sort((a, b) => (b.tarea.fijada ? 1 : 0) - (a.tarea.fijada ? 1 : 0)
        || b.segundosMes - a.segundosMes || b.segundos - a.segundos || compararValores(a.cliente, b.cliente))
    }
  },
  mounted() {
    this.ajustarAlto()
    window.addEventListener('resize', this.ajustarAlto)
    // Lo de encima (las estadísticas, al desplegarse) cambia dónde empieza la lista
    if (typeof ResizeObserver !== 'undefined') {
      this.observadorAlto = new ResizeObserver(this.ajustarAlto)
      this.observadorAlto.observe(document.body)
    }
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.ajustarAlto)
    this.observadorAlto?.disconnect()
  },
  methods: {
    // La lista ocupa lo que queda de ventana y se desplaza por dentro: la página no se alarga con los clientes.
    // Se mide con offsetTop para que el fundido de entrada no altere la cuenta.
    ajustarAlto() {
      let arriba = 0
      for (let nodo = this.$el; nodo; nodo = nodo.offsetParent) arriba += nodo.offsetTop
      this.alto = Math.max(360, Math.floor(window.innerHeight - arriba - 22))
    },
    subirLista() {
      if (this.$refs.lista) this.$refs.lista.scrollTop = 0
    },
    elegirTipo(clave) {
      this.tipoElegido = clave
      this.subirLista()
    },
    // Con una sola categoría no hay nada que plegar
    abierta(cat) {
      return this.abiertas[cat.nombre] ?? this.categorias.length === 1
    },
    // Pulsar una categoría enseña todo su trabajo y despliega sus tipos; pulsarla otra vez la pliega
    elegirCategoria(cat) {
      if (cat.interna) return this.elegirTipo(cat.clave)
      const plegar = this.tipoActivo === cat.clave && this.abierta(cat)
      this.abiertas = { ...this.abiertas, [cat.nombre]: !plegar }
      this.elegirTipo(cat.clave)
    },
    contarClientes(filas) {
      return new Set(filas.map(f => f.cliente).filter(Boolean)).size
    },
    sumaMes(filas) {
      return filas.reduce((suma, f) => suma + f.segundosMes, 0)
    },
    resumen(filas) {
      const clientes = this.contarClientes(filas)
      const tiempo = `${this.formatearTiempo(this.sumaMes(filas))} este mes`
      // El trabajo interno (reuniones, bancos…) no va por clientes: no se anuncian «0 clientes»
      return clientes ? `${clientes} ${clientes === 1 ? 'cliente' : 'clientes'} · ${tiempo}` : tiempo
    },
    // Una actividad interna se llama como su tipo de trabajo; lo demás, por su cliente
    nombreFila(fila) {
      return fila.interna ? fila.tipo : fila.cliente || fila.tarea.titulo
    },
    // Segunda línea: el tipo cuando se ven todos, y el título solo si dice algo más que «Tipo · Cliente».
    // En una interna, la categoría cuando se ven todos
    detalleFila(fila) {
      if (fila.interna) return this.vistaActividades ? '' : fila.categoria
      const partes = []
      if (!this.tipoActivo || this.categoriaActiva) partes.push(fila.tipo)
      if (fila.cliente && !sinTildes(fila.tarea.titulo).startsWith(sinTildes(fila.tipo))) partes.push(fila.tarea.titulo)
      return partes.join(' · ')
    }
  }
}
</script>

<style scoped src="./TareasComponent.css"></style>
<style scoped src="./TrabajoContinuoView.css"></style>
