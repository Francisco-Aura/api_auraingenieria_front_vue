<template>
  <div class="ph">
    <p v-if="error" class="ph-error">{{ error }}</p>
    <p v-else-if="cargando && !datos" class="ph-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>

    <template v-else-if="datos">
      <p v-if="segundosSinCoste" class="ph-aviso" role="status">
        <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
        <span>Hay {{ horasDeSegundos(segundosSinCoste) }} trabajadas sin coste por hora: el coste sale más bajo de lo real.</span>
        <router-link :to="{ path: '/dashboard/administracion', query: { vista: 'coste-hora' } }">Poner costes</router-link>
      </p>

      <div v-if="datos.clientes.length" class="ph-totales">
        <div class="ph-total"><span>Tarifa del año</span><strong>{{ euros(total.tarifa) }}</strong></div>
        <div class="ph-total"><span>Coste hasta hoy</span><strong>{{ euros(total.coste) }}</strong></div>
        <div class="ph-total"><span>Coste previsto a fin de año</span><strong>{{ euros(total.prevision) }}</strong></div>
        <div class="ph-total">
          <span>Resultado previsto</span>
          <strong :class="total.resultado < 0 ? 'ph-neg' : 'ph-pos'">{{ resultado(total.resultado) }}</strong>
        </div>
        <!-- Lo trabajado a quien no paga tarifa no entra en el resultado: va aparte, para que no pase desapercibido -->
        <button v-if="sinTarifa.filas" type="button" class="ph-total ph-total--aviso" @click="elegirEstado('SIN_PRESUPUESTO')">
          <span>Coste sin tarifa</span>
          <strong>{{ euros(sinTarifa.coste) }}</strong>
          <small>{{ sinTarifa.filas }} {{ sinTarifa.filas === 1 ? 'fila' : 'filas' }}, fuera del resultado · Ver</small>
        </button>
      </div>

      <section ref="clientes" class="ph-bloque">
        <div class="ph-cabecera">
          <h3>Clientes · {{ datos.anio }}</h3>
          <template v-if="datos.clientes.length">
            <div class="ph-filtros" role="group" aria-label="Estado">
              <button v-for="f in filtros" :key="f.estado" type="button" class="ph-filtro"
                :class="{ 'ph-filtro--activo': estado === f.estado }" :aria-pressed="estado === f.estado" @click="elegirEstado(f.estado)">
                {{ f.nombre }} <strong>{{ f.cuantos }}</strong>
              </button>
            </div>
            <input v-model="busqueda" type="search" class="ph-buscar" placeholder="Buscar cliente..." aria-label="Buscar cliente">
          </template>
        </div>
        <p v-if="!datos.clientes.length" class="ph-vacio">Sin servicios ni horas de clientes este año.</p>
        <p v-else-if="!filtrados.length" class="ph-vacio">Ningún cliente coincide.</p>
        <div v-else class="ph-scroll">
          <table class="ph-tabla">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Grupo</th>
                <th class="ph-num">Tarifa</th>
                <th class="ph-num">Coste</th>
                <th class="ph-num">Coste previsto</th>
                <th class="ph-num">Resultado previsto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="c in clientesVisibles" :key="clave(c)">
                <tr class="ph-fila" :class="{ 'ph-fila--abierta': abierta === clave(c) }" @click="alternar(clave(c))">
                  <td class="ph-nombre">
                    <span :title="c.nombre"><i class="fas ph-flecha" :class="abierta === clave(c) ? 'fa-chevron-down' : 'fa-chevron-right'"></i>{{ c.nombre }}</span>
                  </td>
                  <td>{{ c.grupo }}</td>
                  <td class="ph-num">{{ c.estado === 'SIN_PRESUPUESTO' && !c.presupuestoAnual ? '—' : euros(c.presupuestoAnual) }}</td>
                  <td class="ph-num">{{ euros(c.consumido) }}</td>
                  <td class="ph-num">{{ c.proyeccion === null ? '—' : euros(c.proyeccion) }}</td>
                  <td class="ph-num" :class="resultadoCliente(c) !== null && resultadoCliente(c) < 0 ? 'ph-neg' : 'ph-pos'">
                    {{ resultadoCliente(c) === null ? '—' : resultado(resultadoCliente(c)) }}
                  </td>
                  <td><span class="ph-estado" :class="'ph-estado--' + c.estado">{{ etiquetaCliente(c.estado) }}</span></td>
                </tr>
                <tr v-if="abierta === clave(c)" class="ph-detalle">
                  <td colspan="7">
                    <span>Gastado de lo que toca hasta hoy <strong>{{ c.porcentaje === null ? '—' : porcentaje(c.porcentaje) }}</strong></span>
                    <span>Horas <strong>{{ horasDeSegundos(c.segundos) }}<template v-if="c.horasPresupuesto !== null"> de {{ horas(c.horasPresupuesto) }}</template></strong></span>
                    <span>Disponible al día <strong>{{ c.horasDiaSostenible === null ? '—' : horas(c.horasDiaSostenible) }}</strong></span>
                    <span>Disponible a la semana <strong>{{ c.horasSemanaSostenible === null ? '—' : horas(c.horasSemanaSostenible) }}</strong></span>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
        <div v-if="filtrados.length" class="ph-pie">
          <span>
            {{ clientesVisibles.length }} de {{ filtrados.length }}
            <template v-if="filtrando"> · Coste de lo filtrado: <strong>{{ euros(costeFiltrado) }}</strong></template>
          </span>
          <button v-if="clientesOcultos" type="button" class="ph-mas" @click="mostrarMas">Mostrar {{ siguientes }} más</button>
        </div>
      </section>
    </template>
  </div>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'

const FILAS_INICIALES = 10
const FILAS_MAS = 20
// Primero lo que pide atención; dentro de «sin tarifa», lo que más cuesta
const ORDEN_ESTADOS = { EXCEDE: 0, AJUSTADO: 1, SIN_PRESUPUESTO: 2, OK: 3 }
const sinTildes = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const ETIQUETAS_CLIENTE = { OK: 'Rentable', AJUSTADO: 'Poco margen', EXCEDE: 'A pérdidas', SIN_PRESUPUESTO: 'Sin tarifa' }

export default {
  name: 'PresupuestoHoras',
  data() {
    return { datos: null, cargando: false, error: '', abierta: '', estado: '', busqueda: '', visibles: FILAS_INICIALES }
  },
  computed: {
    // Horas de clientes de alguien que ese día no tenía coste asignado
    segundosSinCoste() {
      return (this.datos ? this.datos.clientes : []).reduce((a, c) => a + (c.segundosSinCoste || 0), 0)
    },
    ordenados() {
      return [...(this.datos ? this.datos.clientes : [])].sort((a, b) => ORDEN_ESTADOS[a.estado] - ORDEN_ESTADOS[b.estado]
        || (a.estado === 'SIN_PRESUPUESTO' ? (b.consumido || 0) - (a.consumido || 0) : 0))
    },
    filtros() {
      const estados = [['', 'Todos'], ...Object.keys(ORDEN_ESTADOS).map(e => [e, ETIQUETAS_CLIENTE[e]])]
      return estados.map(([estado, nombre]) => ({ estado, nombre, cuantos: this.ordenados.filter(c => !estado || c.estado === estado).length }))
    },
    filtrados() {
      const palabras = sinTildes(this.busqueda).split(/\s+/).filter(Boolean)
      return this.ordenados.filter(c => (!this.estado || c.estado === this.estado) && palabras.every(p => sinTildes(c.nombre).includes(p)))
    },
    filtrando() {
      return !!(this.estado || this.busqueda.trim())
    },
    costeFiltrado() {
      return this.filtrados.reduce((a, c) => a + (c.consumido || 0), 0)
    },
    clientesVisibles() {
      return this.filtrados.slice(0, this.visibles)
    },
    clientesOcultos() {
      return Math.max(0, this.filtrados.length - this.visibles)
    },
    siguientes() {
      return Math.min(FILAS_MAS, this.clientesOcultos)
    },
    sinTarifa() {
      const filas = this.ordenados.filter(c => c.estado === 'SIN_PRESUPUESTO')
      return { filas: filas.length, coste: filas.reduce((a, c) => a + (c.consumido || 0), 0) }
    },
    total() {
      // Los proyectos (sin cliente de la intranet) no tienen tarifa anual sino un contrato: no se mezclan con las tarifas del año
      const filas = (this.datos ? this.datos.clientes : []).filter(c => c.clienteId !== null && c.proyeccion !== null)
      const tarifa = filas.reduce((a, c) => a + (c.presupuestoAnual || 0), 0)
      const coste = filas.reduce((a, c) => a + (c.consumido || 0), 0)
      const prevision = filas.reduce((a, c) => a + (c.proyeccion || 0), 0)
      return { tarifa, coste, prevision, resultado: tarifa - prevision }
    }
  },
  watch: {
    // Al buscar o cambiar de estado se empieza otra vez por arriba
    estado() {
      this.visibles = FILAS_INICIALES
    },
    busqueda() {
      this.visibles = FILAS_INICIALES
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    clave(c) {
      return c.clienteId + '-' + c.categoriaId + '-' + c.nombre
    },
    elegirEstado(estado) {
      this.estado = estado
      if (this.$refs.clientes) this.$refs.clientes.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    },
    mostrarMas() {
      this.visibles += FILAS_MAS
    },
    alternar(k) {
      this.abierta = this.abierta === k ? '' : k
    },
    async cargar() {
      this.cargando = true
      this.error = ''
      try {
        this.datos = await tareasApi.presupuestoTiempo()
      } catch (e) {
        const d = e && e.response && e.response.data
        this.datos = null
        this.error = (d && (d.error || d.message)) || 'No se pudo cargar el presupuesto de horas.'
      } finally {
        this.cargando = false
      }
    },
    etiquetaCliente(estado) {
      return ETIQUETAS_CLIENTE[estado] || estado
    },
    resultadoCliente(c) {
      return c.proyeccion === null ? null : c.presupuestoAnual - c.proyeccion
    },
    resultado(n) {
      return (n > 0 ? '+' : '') + this.euros(n)
    },
    euros(n) {
      return Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
    },
    porcentaje(n) {
      return Math.round(Number(n || 0) * 100) + ' %'
    },
    horas(n) {
      return Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' h'
    },
    horasDeSegundos(s) {
      return this.horas((s || 0) / 3600)
    }
  }
}
</script>

<style scoped>
.ph-aviso {
  display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 16px; padding: 12px 16px; font-size: 13px;
  color: var(--color-text); background: rgba(var(--color-brand-yellow-rgb), 0.14);
  border: 1px solid rgba(var(--color-brand-yellow-rgb), 0.55); border-radius: var(--radius-sm);
}
.ph-aviso a { margin-left: auto; font-weight: 600; color: var(--color-text); text-decoration: underline; }
.ph-vacio { color: var(--color-text-muted); text-align: center; padding: 24px 0; margin: 0; }
.ph-error { color: var(--color-danger); padding: 12px 0; }

.ph-totales { display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 18px; }
.ph-total {
  display: flex; flex-direction: column; gap: 4px; min-width: 160px; padding: 12px 18px;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.ph-total span { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.ph-total strong { font-size: 20px; font-variant-numeric: tabular-nums; color: var(--color-text); }

.ph-bloque {
  margin-bottom: 18px; padding: 16px 18px; min-width: 0;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.ph-cabecera { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 20px; margin-bottom: 14px; }
.ph-bloque h3 { margin: 0; font-size: 14px; font-weight: 600; color: var(--color-text); }
.ph-filtros { display: flex; flex-wrap: wrap; gap: 8px; }
.ph-filtro {
  padding: 4px 13px; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer; border-radius: 99px;
  color: var(--color-text-secondary); background: transparent; border: 1px solid var(--color-border-strong);
}
.ph-filtro strong { margin-left: 5px; color: var(--color-text); }
.ph-filtro--activo, .ph-filtro--activo strong { color: #1b2633; }
.ph-filtro--activo { background: var(--color-brand-yellow); border-color: var(--color-brand-yellow); }
.ph-buscar {
  margin-left: auto; width: 260px; max-width: 100%; height: 34px; padding: 0 12px; font: inherit; font-size: 13px;
  color: var(--color-text); background: transparent; border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm);
}
.ph-filtro:focus-visible, .ph-buscar:focus-visible, .ph-mas:focus-visible, .ph-total--aviso:focus-visible { outline: 2px solid var(--color-brand-yellow); outline-offset: 2px; }
.ph-pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 12px 0; font-size: 12px; color: var(--color-text-secondary); border-top: 1px solid var(--color-border); }
.ph-pie strong { color: var(--color-text); font-variant-numeric: tabular-nums; }
.ph-mas { padding: 6px 16px; font: inherit; font-weight: 600; cursor: pointer; color: var(--color-text); background: transparent; border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm); }
.ph-total--aviso { margin-left: 12px; font: inherit; text-align: left; cursor: pointer; background: rgba(var(--color-brand-yellow-rgb), 0.1); border-color: rgba(var(--color-brand-yellow-rgb), 0.6); }
.ph-total--aviso small { font-size: 11px; color: var(--color-text-secondary); }
.ph-scroll { overflow-x: auto; }
.ph-tabla { width: 100%; border-collapse: collapse; }
.ph-tabla th { padding: 8px 12px; font-size: 12px; font-weight: 600; text-align: left; white-space: nowrap; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-strong); }
.ph-tabla td { padding: 10px 12px; font-size: 13px; white-space: nowrap; color: var(--color-text); border-bottom: 1px solid var(--color-border); }
.ph-tabla tr:last-child td { border-bottom: 0; }
.ph-tabla .ph-num { text-align: right; font-variant-numeric: tabular-nums; }
.ph-nombre { width: 100%; max-width: 0; min-width: 160px; font-weight: 500; }
.ph-nombre span { display: block; overflow: hidden; text-overflow: ellipsis; }

.ph-pos { color: var(--color-success); }
.ph-neg { color: var(--color-danger); }
.ph-flecha { display: inline-block; width: 18px; font-size: 10px; color: var(--color-text-secondary); }

.ph-fila { cursor: pointer; }
.ph-fila:hover td { background: rgba(128, 128, 128, 0.08); }
/* Fila abierta y su detalle forman un solo bloque, con una marca amarilla a la izquierda */
.ph-fila--abierta td { background: rgba(255, 200, 0, 0.1); border-bottom-color: transparent; }
.ph-fila--abierta td:first-child, .ph-tabla .ph-detalle td { box-shadow: inset 3px 0 0 var(--color-brand-yellow); }
.ph-tabla .ph-detalle td { padding: 11px 12px 11px 30px; white-space: normal; background: rgba(255, 200, 0, 0.1); }
.ph-detalle span { display: inline-block; margin-right: 28px; font-size: 12px; color: var(--color-text-secondary); }
.ph-detalle strong { margin-left: 6px; font-size: 13px; color: var(--color-text); font-variant-numeric: tabular-nums; }

.ph-estado { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; border: 1px solid transparent; }
.ph-estado--OK { color: var(--color-success); border-color: var(--color-success); }
.ph-estado--AJUSTADO { color: var(--color-brand-yellow); border-color: var(--color-brand-yellow); }
.ph-estado--EXCEDE { color: var(--color-danger); border-color: var(--color-danger); }
.ph-estado--SIN_PRESUPUESTO { color: var(--color-text-secondary); border: 1px dashed var(--color-text-muted); }
</style>
