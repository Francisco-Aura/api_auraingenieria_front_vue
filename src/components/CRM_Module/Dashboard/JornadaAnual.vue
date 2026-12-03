<template>
  <!-- Horas del año de cada trabajador frente a su jornada; no depende de las fechas del filtro -->
  <section class="ja">
    <h3>Jornada del año {{ datos ? datos.anio : '' }}</h3>
    <p v-if="error" class="ja-error">{{ error }}</p>
    <p v-else-if="cargando && !datos" class="ja-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>
    <p v-else-if="datos && !filas.length" class="ja-vacio">Sin horas cronometradas este año.</p>
    <div v-else-if="datos" class="ja-scroll">
      <table class="ja-tabla">
        <thead>
          <tr>
            <th>Trabajador</th>
            <th class="ja-num">Horas</th>
            <th class="ja-num">Cuota hasta hoy</th>
            <th class="ja-num">Hecho</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="t in filas" :key="t.usuarioId">
            <tr class="ja-fila" :class="{ 'ja-fila--abierta': abierta === t.usuarioId }" @click="alternar(t.usuarioId)">
              <td class="ja-nombre"><span :title="t.nombre"><i class="fas ja-flecha" :class="abierta === t.usuarioId ? 'fa-chevron-down' : 'fa-chevron-right'"></i>{{ t.nombre }}</span></td>
              <td class="ja-num">{{ horasDeSegundos(t.segundosAnio) }}</td>
              <td class="ja-num">{{ horas(t.capacidadHastaHoy) }}</td>
              <td class="ja-num">{{ porcentaje(t.porcentaje) }}</td>
              <td><span class="ja-estado" :class="'ja-estado--' + t.estado">{{ etiqueta(t.estado) }}</span></td>
            </tr>
            <tr v-if="abierta === t.usuarioId" class="ja-detalle">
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

<script>
import { tareasApi } from '@/services/tareasApi'

const ETIQUETAS = { OK: 'En ritmo', AJUSTADO: 'Justo', EXCEDE: 'Se pasa', SIN_PRESUPUESTO: 'Sin tarifa' }

export default {
  name: 'JornadaAnual',
  props: {
    // Un trabajador, o «todos»
    usuarioId: { type: [Number, String], default: 'todos' }
  },
  data() {
    return { datos: null, cargando: false, error: '', abierta: null }
  },
  computed: {
    filas() {
      const todos = this.datos ? this.datos.trabajadores : []
      return typeof this.usuarioId === 'number' ? todos.filter(t => t.usuarioId === this.usuarioId) : todos
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    async cargar() {
      this.cargando = true
      this.error = ''
      try {
        this.datos = await tareasApi.presupuestoTiempo()
      } catch (e) {
        const d = e && e.response && e.response.data
        this.datos = null
        this.error = (d && (d.error || d.message)) || 'No se pudo cargar la jornada del año.'
      } finally {
        this.cargando = false
      }
    },
    alternar(id) {
      this.abierta = this.abierta === id ? null : id
    },
    etiqueta(estado) {
      return ETIQUETAS[estado] || estado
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
.ja {
  margin-bottom: 18px; padding: 16px 18px; min-width: 0;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.ja h3 { margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--color-text); }
.ja-vacio { color: var(--color-text-muted); text-align: center; padding: 24px 0; margin: 0; }
.ja-error { color: var(--color-danger); padding: 12px 0; margin: 0; }
.ja-scroll { overflow-x: auto; }
.ja-tabla { width: 100%; border-collapse: collapse; }
.ja-tabla th { padding: 8px 12px; font-size: 12px; font-weight: 600; text-align: left; white-space: nowrap; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-strong); }
.ja-tabla td { padding: 10px 12px; font-size: 13px; white-space: nowrap; color: var(--color-text); border-bottom: 1px solid var(--color-border); }
.ja-tabla tr:last-child td { border-bottom: 0; }
.ja-tabla .ja-num { text-align: right; font-variant-numeric: tabular-nums; }
.ja-nombre { width: 100%; max-width: 0; min-width: 160px; font-weight: 500; }
.ja-nombre span { display: block; overflow: hidden; text-overflow: ellipsis; }
.ja-flecha { display: inline-block; width: 18px; font-size: 10px; color: var(--color-text-secondary); }
.ja-fila { cursor: pointer; }
.ja-fila:hover td { background: rgba(128, 128, 128, 0.08); }
/* Fila abierta y su detalle forman un solo bloque, con una marca amarilla a la izquierda */
.ja-fila--abierta td { background: rgba(255, 200, 0, 0.1); border-bottom-color: transparent; }
.ja-fila--abierta td:first-child, .ja-tabla .ja-detalle td { box-shadow: inset 3px 0 0 var(--color-brand-yellow); }
.ja-tabla .ja-detalle td { padding: 11px 12px 11px 30px; white-space: normal; background: rgba(255, 200, 0, 0.1); }
.ja-detalle span { display: inline-block; margin-right: 28px; font-size: 12px; color: var(--color-text-secondary); }
.ja-detalle strong { margin-left: 6px; font-size: 13px; color: var(--color-text); font-variant-numeric: tabular-nums; }
.ja-estado { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; border: 1px solid transparent; }
.ja-estado--OK { color: var(--color-success); border-color: var(--color-success); }
.ja-estado--AJUSTADO { color: var(--color-brand-yellow); border-color: var(--color-brand-yellow); }
.ja-estado--EXCEDE { color: var(--color-danger); border-color: var(--color-danger); }
.ja-estado--SIN_PRESUPUESTO { color: var(--color-text-muted); border-color: var(--color-text-muted); }
</style>
