<template>
  <div class="gt">
    <p v-if="!usuarioId" class="gt-vacio">Elige un trabajador para ver sus gráficas.</p>
    <p v-else-if="error" class="gt-error">{{ error }}</p>
    <p v-else-if="cargando && !analisis" class="gt-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>

    <!-- Cifras a la izquierda y reparto por categoría a la derecha, de igual altura -->
    <div v-if="usuarioId && !error && analisis" class="gt-cabeza">
      <div class="gt-cifras">
        <div class="gt-cifra gt-cifra--marca">
          <span class="gt-cifra__valor">{{ horas(analisis.segundosTotales) }}</span>
          <span class="gt-cifra__texto">Tiempo total</span>
        </div>
        <div class="gt-cifra">
          <span class="gt-cifra__valor">{{ tareasTotales.length }}</span>
          <span class="gt-cifra__texto">{{ tareasTotales.length === 1 ? 'Tarea trabajada' : 'Tareas trabajadas' }}</span>
        </div>
        <div class="gt-cifra">
          <span class="gt-cifra__valor">{{ horas(mediaDia) }}</span>
          <span class="gt-cifra__texto">Media por día con actividad</span>
        </div>
        <div class="gt-cifra">
          <span class="gt-cifra__valor">{{ pctATiempo !== null ? pctATiempo + ' %' : '—' }}</span>
          <span class="gt-cifra__texto">Completadas a tiempo</span>
        </div>
      </div>
      <section class="gt-bloque">
        <h3>Tiempo por categoría</h3>
        <p v-if="!analisis.categorias.length" class="gt-vacio">Sin tiempo registrado en estas fechas.</p>
        <AnilloTiempo v-else :segmentos="segmentosCategorias" :centro="horas(analisis.segundosTotales)" subtitulo="en total" />
      </section>
    </div>

    <div v-if="usuarioId && !error" class="gt-mosaico">
      <!-- A qué dedica su tiempo cada trabajador: un tramo de color por categoría -->
      <section v-if="analisis && usuarioId === 'todos'" class="gt-bloque">
        <h3>Categorías por trabajador</h3>
        <p v-if="!analisis.trabajadores.length" class="gt-vacio">Sin tiempo registrado en estas fechas.</p>
        <ul v-else class="gt-apilado">
          <li v-for="w in analisis.trabajadores" :key="w.usuarioId">
            <span class="gt-barras__nombre" :title="w.nombre">{{ w.nombre }}</span>
            <span class="gt-apilado__pista">
              <span class="gt-apilado__tramos" :style="{ width: ancho(w.segundos, analisis.trabajadores[0].segundos) + '%' }">
                <span
                  v-for="t in tramosTrabajador(w)"
                  :key="t.clave"
                  class="gt-apilado__tramo"
                  :style="{ flexGrow: t.segundos, background: t.color }"
                  @mouseenter="mostrarTip($event, t.etiqueta, `${horas(t.segundos)} · ${pct(t.segundos, w.segundos)} %`)"
                  @mousemove="moverTip($event)"
                  @mouseleave="tip = null"
                ></span>
              </span>
            </span>
            <span class="gt-barras__dato">{{ horas(w.segundos) }}</span>
          </li>
        </ul>
      </section>

      <section v-if="analisis" class="gt-bloque">
        <div class="gt-cabecera">
          <h3>Tareas</h3>
          <span v-if="tareasOcultas" class="gt-nota-bloque">{{ filasTareas.length }} de {{ totalFilasTareas }}</span>
        </div>
        <p v-if="!totalFilasTareas" class="gt-vacio">Sin tiempo registrado ni tareas vencidas en estas fechas.</p>
        <table v-else class="gt-tabla">
          <thead>
            <tr><th>Tarea</th><th class="gt-num">Horas</th><th class="gt-barra-col"></th><th class="gt-num">Estado</th></tr>
          </thead>
          <tbody>
            <tr v-for="t in filasTareas" :key="t.tareaId">
              <td class="gt-titulo"><span :title="t.titulo">{{ t.titulo }}</span></td>
              <td class="gt-num">{{ horas(t.segundos) }}</td>
              <td class="gt-barra-col"><span class="gt-barras__pista"><span class="gt-barras__valor" :style="{ width: ancho(t.segundos, maxTarea) + '%' }"></span></span></td>
              <td class="gt-num" :class="{ 'gt-neg': t.diasVencida }">{{ t.diasVencida ? `Vencida ${t.diasVencida} ${t.diasVencida === 1 ? 'día' : 'días'}` : '—' }}</td>
            </tr>
            <tr v-if="tareasOcultas" class="gt-barras__otras">
              <td>Otras {{ totalFilasTareas - filasTareas.length }} tareas</td>
              <td class="gt-num">{{ horas(segundosOtras) }}</td>
              <td class="gt-barra-col"></td>
              <td class="gt-num">—</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Rentabilidad: horas, coste e ingreso (repartido por horas) de cada trabajador, con sus clientes -->
      <section class="gt-bloque">
        <div class="gt-cabecera">
          <h3>Rentabilidad {{ usuarioId === 'todos' ? 'por trabajador' : 'por cliente' }}</h3>
        </div>
        <p v-if="errorRent" class="gt-error">{{ errorRent }}</p>
        <p v-else-if="cargandoRent && !rentabilidad" class="gt-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>
        <p v-else-if="rentabilidad && !filasRent.length" class="gt-vacio">Sin horas registradas en estas fechas.</p>
        <table v-else-if="rentabilidad" class="gt-tabla">
          <thead>
            <tr>
              <th>{{ usuarioId === 'todos' ? 'Trabajador' : 'Cliente' }}</th>
              <th class="gt-num">Horas</th>
              <th class="gt-num">Ingreso</th>
              <th v-if="hayCoste" class="gt-num">Coste</th>
              <th v-if="hayCoste" class="gt-num">Margen</th>
              <th v-if="hayCoste" class="gt-num">Margen por hora</th>
              <th class="gt-num">Sin cliente</th>
            </tr>
          </thead>
          <tbody v-if="usuarioId === 'todos'">
            <template v-for="w in filasRent" :key="w.usuarioId">
              <tr class="gt-fila-abrible" @click="alternar(w.usuarioId)">
                <td class="gt-titulo"><span :title="w.nombre"><i class="fas" :class="abiertos[w.usuarioId] ? 'fa-chevron-down' : 'fa-chevron-right'"></i>&nbsp;&nbsp;{{ w.nombre }}</span></td>
                <td class="gt-num">{{ horas(w.segundos) }}</td>
                <td class="gt-num">{{ euros(w.ingresos) }}</td>
                <td v-if="hayCoste" class="gt-num">{{ w.sinCoste ? '—' : euros(w.costeTotal) }}</td>
                <td v-if="hayCoste" class="gt-num" :class="w.margen === null ? '' : w.margen < 0 ? 'gt-neg' : 'gt-pos'">{{ w.margen === null ? '—' : euros(w.margen) }}</td>
                <td v-if="hayCoste" class="gt-num">{{ margenHora(w) }}</td>
                <td class="gt-num gt-apagado">{{ textoInterno(w.interno) }}</td>
              </tr>
              <template v-if="abiertos[w.usuarioId]">
                <tr v-for="c in w.clientes" :key="(c.clienteId || 0)" class="gt-fila-hija">
                  <td class="gt-titulo"><span :title="c.nombre">{{ c.nombre }}</span></td>
                  <td class="gt-num">{{ horas(c.segundos) }}</td>
                  <td class="gt-num">{{ euros(c.ingresos) }}</td>
                  <td v-if="hayCoste" class="gt-num">{{ c.sinCoste ? '—' : euros(c.costeTotal) }}</td>
                  <td v-if="hayCoste" class="gt-num" :class="c.margen === null ? '' : c.margen < 0 ? 'gt-neg' : 'gt-pos'">{{ c.margen === null ? '—' : euros(c.margen) }}</td>
                  <td v-if="hayCoste" class="gt-num">{{ margenHora(c) }}</td>
                  <td></td>
                </tr>
              </template>
            </template>
          </tbody>
          <tbody v-else>
            <tr v-for="c in filasRent[0].clientes" :key="c.clienteId || 0">
              <td class="gt-titulo"><span :title="c.nombre">{{ c.nombre }}</span></td>
              <td class="gt-num">{{ horas(c.segundos) }}</td>
              <td class="gt-num">{{ euros(c.ingresos) }}</td>
              <td v-if="hayCoste" class="gt-num">{{ c.sinCoste ? '—' : euros(c.costeTotal) }}</td>
              <td v-if="hayCoste" class="gt-num" :class="c.margen === null ? '' : c.margen < 0 ? 'gt-neg' : 'gt-pos'">{{ c.margen === null ? '—' : euros(c.margen) }}</td>
              <td v-if="hayCoste" class="gt-num">{{ margenHora(c) }}</td>
              <td></td>
            </tr>
            <tr class="gt-total">
              <td>Total</td>
              <td class="gt-num">{{ horas(filasRent[0].segundos) }}</td>
              <td class="gt-num">{{ euros(filasRent[0].ingresos) }}</td>
              <td v-if="hayCoste" class="gt-num">{{ filasRent[0].sinCoste ? '—' : euros(filasRent[0].costeTotal) }}</td>
              <td v-if="hayCoste" class="gt-num" :class="filasRent[0].margen === null ? '' : filasRent[0].margen < 0 ? 'gt-neg' : 'gt-pos'">{{ filasRent[0].margen === null ? '—' : euros(filasRent[0].margen) }}</td>
              <td v-if="hayCoste" class="gt-num">{{ margenHora(filasRent[0]) }}</td>
              <td class="gt-num gt-apagado">{{ textoInterno(filasRent[0].interno) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>

    <div v-if="tip" class="gt-tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">
      <strong>{{ tip.titulo }}</strong>
      <span>{{ tip.dato }}</span>
    </div>
  </div>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'
import AnilloTiempo from './AnilloTiempo.vue'

// Colores para repartos (categorías, trabajadores): distintos entre sí y legibles en claro y oscuro
const PALETA = ['var(--color-brand-yellow)', '#3b82f6', '#8b5cf6', '#14b8a6', '#ec4899', '#06b6d4']
const COLOR_OTROS = '#94a3b8'
const MAX_TAREAS = 10

export default {
  name: 'GraficasTiempo',
  components: { AnilloTiempo },
  props: {
    usuarioId: { type: [Number, String], default: null },
    desde: { type: String, required: true },
    hasta: { type: String, required: true }
  },
  data() {
    return {
      analisis: null,
      cargando: false,
      error: '',
      rentabilidad: null,
      cargandoRent: false,
      errorRent: '',
      abiertos: {},
      tip: null,
      peticion: 0,
      peticionRent: 0
    }
  },
  computed: {
    segmentosCategorias() {
      return this.repartir(this.analisis ? this.analisis.categorias.map(c => ({ clave: String(c.categoriaId), etiqueta: c.nombre, segundos: c.segundos })) : [])
    },
    // Porcentaje de tareas completadas en plazo sobre las completadas en el rango (nulo si no hubo ninguna)
    pctATiempo() {
      const v = this.analisis && this.analisis.vencidas
      if (!v) return null
      const total = v.completadasEnPlazo + v.completadasTarde
      return total ? Math.round((v.completadasEnPlazo / total) * 100) : null
    },
    // Una sola lista de tareas: las trabajadas (más horas primero) y las vencidas aunque no tengan horas en el rango
    filasTareasTodas() {
      if (!this.analisis) return []
      const mapa = new Map(this.tareasTotales.map(t => [t.tareaId, { ...t, diasVencida: 0 }]))
      for (const v of this.analisis.vencidas.pendientes) {
        const fila = mapa.get(v.tareaId) || { tareaId: v.tareaId, titulo: v.titulo, segundos: v.segundos || 0 }
        fila.diasVencida = v.diasVencida
        mapa.set(v.tareaId, fila)
      }
      return [...mapa.values()].sort((a, b) => (b.diasVencida > 0) - (a.diasVencida > 0) || b.segundos - a.segundos)
    },
    totalFilasTareas() {
      return this.filasTareasTodas.length
    },
    filasTareas() {
      return this.filasTareasTodas.slice(0, MAX_TAREAS)
    },
    tareasOcultas() {
      return this.totalFilasTareas > MAX_TAREAS
    },
    segundosOtras() {
      return this.filasTareasTodas.slice(MAX_TAREAS).reduce((s, t) => s + t.segundos, 0)
    },
    maxTarea() {
      return this.filasTareasTodas.reduce((m, t) => Math.max(m, t.segundos), 0)
    },
    // Media de los días con tiempo registrado
    mediaDia() {
      const activos = this.analisis && this.analisis.dias ? this.analisis.dias.filter(d => d.segundos > 0) : []
      return activos.length ? activos.reduce((s, d) => s + d.segundos, 0) / activos.length : 0
    },
    // Reparto total entre tareas: las mismas horas de todas las franjas
    tareasTotales() {
      if (!this.analisis) return []
      const mapa = new Map()
      for (const f of this.analisis.franjas) {
        for (const t of f.tareas) {
          const actual = mapa.get(t.tareaId) || { tareaId: t.tareaId, titulo: t.titulo, segundos: 0 }
          actual.segundos += t.segundos
          mapa.set(t.tareaId, actual)
        }
      }
      return [...mapa.values()].sort((a, b) => b.segundos - a.segundos)
    },
    // Cada trabajador con sus clientes. El coste es el real de quien lo tiene asignado más, para las horas sin coste, el valor por defecto.
    // Con un trabajador elegido solo queda él.
    filasRent() {
      if (!this.rentabilidad) return []
      const conMargen = f => {
        // Con horas sin coste asignado no hay margen fiable: se deja vacío en vez de contarlas a coste cero
        const sinCoste = (f.segundosSinCoste || 0) > 0
        const costeTotal = f.coste || 0
        return { ...f, costeTotal, sinCoste, margen: sinCoste ? null : f.ingresos - costeTotal }
      }
      const suma = (lista, campo) => lista.reduce((t, f) => t + (f[campo] || 0), 0)
      // El margen de un trabajador cuenta solo sus horas con cliente; las internas (proyectos, sin cliente) van aparte como coste
      const lista = this.rentabilidad.trabajadores
        .filter(w => this.usuarioId === 'todos' || w.usuarioId === this.usuarioId)
        .map(w => {
          const todas = w.clientes.map(conMargen)
          const clientes = todas.filter(c => c.clienteId !== null)
          const interno = todas.find(c => c.clienteId === null) || null
          return conMargen({
            usuarioId: w.usuarioId,
            nombre: w.nombre,
            segundos: suma(clientes, 'segundos'),
            ingresos: suma(clientes, 'ingresos'),
            coste: suma(clientes, 'coste'),
            segundosSinCoste: suma(clientes, 'segundosSinCoste'),
            clientes,
            interno
          })
        })
      const valor = f => (f.margen === null ? -Number.MAX_VALUE : f.margen)
      return lista.sort((a, b) => valor(b) - valor(a))
    },
    hayCostesAsignados() {
      return !!this.rentabilidad && this.rentabilidad.trabajadores.some(w => w.coste > 0)
    },
    hayCoste() {
      return this.hayCostesAsignados
    }
  },
  watch: {
    usuarioId() { this.cargar() },
    desde() { this.cargar() },
    hasta() { this.cargar() }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    mensajeError(e, porDefecto) {
      const d = e && e.response && e.response.data
      return (d && (d.error || d.message)) || porDefecto
    },
    cargar() {
      if (!this.usuarioId || !this.desde || !this.hasta) return
      this.cargarAnalisis()
      this.cargarRentabilidad()
    },
    async cargarAnalisis() {
      const n = ++this.peticion
      this.cargando = true
      this.error = ''
      try {
        const datos = await tareasApi.analisisTiempo(this.usuarioId, this.desde, this.hasta)
        if (n === this.peticion) this.analisis = datos
      } catch (e) {
        if (n !== this.peticion) return
        this.analisis = null
        this.error = this.mensajeError(e, 'No se pudieron cargar las gráficas.')
      } finally {
        if (n === this.peticion) this.cargando = false
      }
    },
    async cargarRentabilidad() {
      const n = ++this.peticionRent
      this.cargandoRent = true
      this.errorRent = ''
      try {
        const datos = await tareasApi.rentabilidadTrabajadores(this.desde, this.hasta)
        if (n === this.peticionRent) this.rentabilidad = datos
      } catch (e) {
        if (n !== this.peticionRent) return
        this.rentabilidad = null
        this.errorRent = this.mensajeError(e, 'No se pudo cargar la rentabilidad.')
      } finally {
        if (n === this.peticionRent) this.cargandoRent = false
      }
    },
    mostrarTip(e, titulo, dato) {
      this.tip = { titulo, dato, x: e.clientX + 14, y: e.clientY + 16 }
    },
    moverTip(e) {
      if (this.tip) this.tip = { ...this.tip, x: e.clientX + 14, y: e.clientY + 16 }
    },
    alternar(id) {
      this.abiertos = { ...this.abiertos, [id]: !this.abiertos[id] }
    },
    // Horas sin cliente de un trabajador y lo que cuestan (fuera del margen)
    textoInterno(i) {
      if (!i) return '—'
      return this.hayCoste && !i.sinCoste ? `${this.horas(i.segundos)} · ${this.euros(i.costeTotal)}` : this.horas(i.segundos)
    },
    margenHora(f) {
      return f.margen !== null && f.segundos > 0 ? this.euros(f.margen / (f.segundos / 3600)) : '—'
    },
    // Tramos de color de un trabajador: las categorías con color propio y el resto en gris, como en el anillo de categorías
    tramosTrabajador(w) {
      const color = new Map(this.segmentosCategorias.map(c => [c.clave, c.color]))
      const tramos = new Map()
      for (const c of w.categorias) {
        const clave = color.has(String(c.categoriaId)) ? String(c.categoriaId) : 'otros'
        const actual = tramos.get(clave) || { clave, etiqueta: clave === 'otros' ? 'Otros' : c.nombre, color: color.get(clave) || COLOR_OTROS, segundos: 0 }
        actual.segundos += c.segundos
        tramos.set(clave, actual)
      }
      // Mismo orden que la leyenda en todas las barras, no el de mayor a menor de cada persona
      return this.segmentosCategorias.map(c => tramos.get(c.clave)).filter(Boolean)
    },
    // Los cinco mayores con color propio y el resto agrupado en «Otros»
    repartir(lista) {
      const total = lista.reduce((s, x) => s + x.segundos, 0)
      const fila = (clave, etiqueta, segundos, color) => ({
        clave, etiqueta, valor: segundos, color, texto: this.horas(segundos), porcentaje: this.pct(segundos, total)
      })
      const grandes = lista.slice(0, PALETA.length - 1)
      const filas = grandes.map((x, i) => fila(x.clave, x.etiqueta, x.segundos, PALETA[i]))
      const resto = lista.slice(PALETA.length - 1)
      if (resto.length === 1) {
        filas.push(fila(resto[0].clave, resto[0].etiqueta, resto[0].segundos, PALETA[PALETA.length - 1]))
      } else if (resto.length > 1) {
        filas.push(fila('otros', `Otros (${resto.length})`, resto.reduce((s, x) => s + x.segundos, 0), COLOR_OTROS))
      }
      return filas
    },
    horas(segundos) {
      const min = Math.round(segundos / 60)
      return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
    },
    ancho(valor, maximo) {
      return maximo > 0 && valor > 0 ? Math.max(2, Math.round((valor / maximo) * 100)) : 0
    },
    pct(valor, total) {
      return total > 0 ? Math.round((valor / total) * 100) : 0
    },
    fecha(iso) {
      const [a, m, d] = String(iso).split('-').map(Number)
      return new Date(a, m - 1, d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
    },
    euros(n) {
      return Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
    }
  }
}
</script>

<style scoped>
.gt-vacio { color: var(--color-text-muted); text-align: center; padding: 24px 0; margin: 0; }
.gt-error { color: var(--color-danger); padding: 12px 0; margin: 0; }

/* Cifras clave */
.gt-cabeza { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 18px; margin-bottom: 18px; }
.gt-cabeza .gt-bloque { margin-bottom: 0; }
.gt-cifras { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 14px; }
.gt-cifras .gt-cifra { display: flex; flex-direction: column; justify-content: center; }
.gt-tip { position: fixed; z-index: 3000; display: flex; flex-direction: column; gap: 2px; padding: 7px 10px; font-size: 12px; color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm); box-shadow: var(--shadow-card); pointer-events: none; }
.gt-tip span { color: var(--color-text-secondary); font-variant-numeric: tabular-nums; }
.gt-cifra {
  display: flex; flex-direction: column; gap: 4px; padding: 14px 18px;
  background: var(--color-surface); border: 1px solid var(--color-border); border-left: 4px solid var(--color-border-strong);
  border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.gt-cifra__valor { font-size: 24px; font-weight: 700; line-height: 1.15; color: var(--color-text); font-variant-numeric: tabular-nums; }
.gt-cifra__texto { font-size: 12px; font-weight: 500; color: var(--color-text-secondary); }
.gt-cifra--marca { border-left-color: var(--color-brand-yellow); }

/* Bloques: de dos en dos cuando cabe */
.gt-mosaico .gt-bloque { display: block; margin-bottom: 18px; }
.gt-nota-bloque { font-size: 12px; color: var(--color-text-secondary); }
.gt-bloque {
  min-width: 0; padding: 16px 18px;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
}
.gt-bloque h3 { margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.gt-cabecera { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: 14px; }
.gt-cabecera h3 { margin: 0; }

/* Barras horizontales: nombre y dato en una línea, barra debajo */
.gt-barras { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
.gt-barras li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 16px; align-items: baseline; font-size: 13px; }
.gt-barras__nombre { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text); }
.gt-barras__dato { white-space: nowrap; text-align: right; font-weight: 600; color: var(--color-text); font-variant-numeric: tabular-nums; }
.gt-barras__dato em { display: inline-block; min-width: 44px; margin-left: 8px; font-style: normal; font-weight: 500; color: var(--color-text-secondary); }
.gt-barras__pista { grid-column: 1 / -1; display: block; height: 8px; background: var(--color-surface-alt); border-radius: 4px; overflow: hidden; }
.gt-barras__valor { display: block; height: 100%; background: var(--color-brand-yellow); border-radius: 4px; }

.gt-campo { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.gt-campo select, .gt-campo input {
  height: 36px; padding: 0 12px; min-width: 110px; font-size: 14px; font-weight: 400;
  color: var(--color-text); background: var(--color-surface);
  border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm);
}
.gt-campo select:focus, .gt-campo input:focus { outline: none; border-color: var(--color-brand-yellow); box-shadow: var(--focus-ring); }
.gt-campo--fila { flex-direction: row; align-items: center; gap: 12px; }
.gt-campo--fila input { min-width: 0; width: 100px; }
.gt-barras__otras .gt-barras__valor { background: #94a3b8; }
.gt-barras--ancho { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 14px 32px; }
/* Categorías por trabajador: una barra apilada por persona */
.gt-leyenda { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12px; color: var(--color-text-secondary); }
.gt-leyenda li { display: inline-flex; align-items: center; gap: 6px; }
.gt-leyenda__punto { width: 10px; height: 10px; border-radius: 3px; }
.gt-apilado { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.gt-apilado li { display: grid; grid-template-columns: minmax(110px, 200px) minmax(0, 1fr) 96px; align-items: center; gap: 16px; font-size: 13px; }
.gt-apilado__pista { display: block; height: 18px; background: var(--color-surface-alt); border-radius: 4px; overflow: hidden; }
.gt-apilado__tramos { display: flex; height: 100%; gap: 2px; }
.gt-apilado__tramo { display: block; height: 100%; min-width: 2px; }
.gt-apilado li > .gt-barras__dato { text-align: right; }

/* Tablas */
.gt-tabla { width: 100%; border-collapse: collapse; }
.gt-tabla th { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--color-border-strong); }
.gt-tabla td { padding: 9px 8px; border-bottom: 1px solid var(--color-border); font-size: 13px; color: var(--color-text); }
.gt-tabla tr:last-child td { border-bottom: 0; }
.gt-tabla .gt-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.gt-titulo { width: 100%; max-width: 0; }
.gt-titulo span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gt-barra-col { width: 28%; }
.gt-fila-abrible { cursor: pointer; }
.gt-fila-abrible:hover td { background: var(--color-surface-alt); }
.gt-fila-hija td { background: var(--color-surface-alt); }
.gt-fila-hija .gt-titulo span { padding-left: 26px; }
.gt-total td { font-weight: 700; border-top: 1px solid var(--color-border-strong); }
.gt-apagado { color: var(--color-text-secondary); }
.gt-pos { color: var(--color-success); font-weight: 600; }
.gt-neg { color: var(--color-danger); font-weight: 600; }

@media (max-width: 900px) {
  .gt-cabeza { grid-template-columns: minmax(0, 1fr); }
}
</style>
