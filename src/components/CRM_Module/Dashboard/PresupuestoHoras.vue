<template>
  <div class="ph">
    <p v-if="error" class="ph-error">{{ error }}</p>
    <p v-else-if="cargando && !datos" class="ph-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>

    <template v-else-if="datos">
      <div v-if="datos.clientes.length" class="ph-totales">
        <div class="ph-total"><span>Tarifa del año</span><strong>{{ euros(total.tarifa) }}</strong></div>
        <div class="ph-total"><span>Coste hasta hoy</span><strong>{{ euros(total.coste) }}</strong></div>
        <div class="ph-total"><span>Coste previsto a fin de año</span><strong>{{ euros(total.prevision) }}</strong></div>
        <div class="ph-total">
          <span>Resultado previsto</span>
          <strong :class="total.resultado < 0 ? 'ph-neg' : 'ph-pos'">{{ resultado(total.resultado) }}</strong>
        </div>
      </div>

      <section class="ph-bloque">
        <h3>Clientes</h3>
        <p v-if="!datos.clientes.length" class="ph-vacio">Sin servicios ni horas de clientes este año.</p>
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
                  <td class="ph-num">{{ euros(c.presupuestoAnual) }}</td>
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
              <tr v-if="clientesOcultos" class="ph-otros">
                <td colspan="2">Otros {{ clientesOcultos }} clientes</td>
                <td class="ph-num">{{ euros(otros.tarifa) }}</td>
                <td class="ph-num">{{ euros(otros.coste) }}</td>
                <td class="ph-num">{{ euros(otros.prevision) }}</td>
                <td class="ph-num">—</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="ph-bloque">
        <h3>Trabajadores</h3>
        <p v-if="!datos.trabajadores.length" class="ph-vacio">Sin horas cronometradas este año.</p>
        <div v-else class="ph-scroll">
          <table class="ph-tabla">
            <thead>
              <tr>
                <th>Trabajador</th>
                <th class="ph-num">Horas</th>
                <th class="ph-num">Cuota hasta hoy</th>
                <th class="ph-num">Hecho</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="t in datos.trabajadores" :key="'t' + t.usuarioId">
                <tr class="ph-fila" :class="{ 'ph-fila--abierta': abierta === 't' + t.usuarioId }" @click="alternar('t' + t.usuarioId)">
                  <td class="ph-nombre">
                    <span :title="t.nombre"><i class="fas ph-flecha" :class="abierta === 't' + t.usuarioId ? 'fa-chevron-down' : 'fa-chevron-right'"></i>{{ t.nombre }}</span>
                  </td>
                  <td class="ph-num">{{ horasDeSegundos(t.segundosAnio) }}</td>
                  <td class="ph-num">{{ horas(t.capacidadHastaHoy) }}</td>
                  <td class="ph-num">{{ porcentaje(t.porcentaje) }}</td>
                  <td><span class="ph-estado" :class="'ph-estado--' + t.estado">{{ etiqueta(t.estado) }}</span></td>
                </tr>
                <tr v-if="abierta === 't' + t.usuarioId" class="ph-detalle">
                  <td colspan="5">
                    <span>Proyección del año <strong>{{ horas(t.proyeccionHoras) }} de {{ horas(t.capacidadAnio) }}</strong></span>
                    <span>Media al día <strong>{{ horas(t.horasDiaMedia) }} de {{ horas(t.jornadaDia) }}</strong></span>
                    <span>Esta semana <strong>{{ horasDeSegundos(t.segundosSemana) }} de {{ horas(t.jornadaSemana) }}</strong></span>
                    <span>Semana <strong>{{ etiqueta(t.estadoSemana) }}</strong></span>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'

const MAX_FILAS = 10
const ETIQUETAS = { OK: 'En ritmo', AJUSTADO: 'Justo', EXCEDE: 'Se pasa', SIN_PRESUPUESTO: 'Sin tarifa' }
const ETIQUETAS_CLIENTE = { OK: 'Rentable', AJUSTADO: 'Poco margen', EXCEDE: 'A pérdidas', SIN_PRESUPUESTO: 'Sin tarifa' }

export default {
  name: 'PresupuestoHoras',
  data() {
    return { datos: null, cargando: false, error: '', abierta: '' }
  },
  computed: {
    clientesVisibles() {
      return this.datos.clientes.slice(0, MAX_FILAS)
    },
    clientesOcultos() {
      return Math.max(0, this.datos.clientes.length - MAX_FILAS)
    },
    otros() {
      const resto = this.datos.clientes.slice(MAX_FILAS)
      return {
        tarifa: resto.reduce((a, c) => a + (c.presupuestoAnual || 0), 0),
        coste: resto.reduce((a, c) => a + (c.consumido || 0), 0),
        prevision: resto.reduce((a, c) => a + (c.proyeccion || 0), 0)
      }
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
  mounted() {
    this.cargar()
  },
  methods: {
    clave(c) {
      return c.clienteId + '-' + c.categoriaId + '-' + c.nombre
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
    etiqueta(estado) {
      return ETIQUETAS[estado] || estado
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
.ph-bloque h3 { margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--color-text); }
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
.ph-tabla .ph-otros td { color: var(--color-text-muted); font-style: italic; }
.ph-detalle span { display: inline-block; margin-right: 28px; font-size: 12px; color: var(--color-text-secondary); }
.ph-detalle strong { margin-left: 6px; font-size: 13px; color: var(--color-text); font-variant-numeric: tabular-nums; }

.ph-estado { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; border: 1px solid transparent; }
.ph-estado--OK { color: var(--color-success); border-color: var(--color-success); }
.ph-estado--AJUSTADO { color: var(--color-brand-yellow); border-color: var(--color-brand-yellow); }
.ph-estado--EXCEDE { color: var(--color-danger); border-color: var(--color-danger); }
.ph-estado--SIN_PRESUPUESTO { color: var(--color-text-muted); border-color: var(--color-text-muted); }
</style>
