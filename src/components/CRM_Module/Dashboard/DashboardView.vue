<template>
  <div class="tareas-container fade-in">
    <div class="card table-panel">
      <!-- El título de la pantalla ya está en la barra de arriba: aquí van las pestañas -->
      <div class="table-header rt-cabecera">
        <div v-if="!diaAjuste" class="rt-pestanas" role="tablist">
          <button type="button" role="tab" class="rt-pestana" :class="{ 'rt-pestana--activa': pestana === 'equipo' }" :aria-selected="pestana === 'equipo'" @click="pestana = 'equipo'">
            <i class="fas fa-users"></i><span>Equipo</span>
          </button>
          <button type="button" role="tab" class="rt-pestana" :class="{ 'rt-pestana--activa': pestana === 'rentabilidad' }" :aria-selected="pestana === 'rentabilidad'" @click="pestana = 'rentabilidad'">
            <i class="fas fa-euro-sign"></i><span>Rentabilidad</span>
          </button>
          <button type="button" role="tab" class="rt-pestana" :class="{ 'rt-pestana--activa': pestana === 'meses' }" :aria-selected="pestana === 'meses'" @click="pestana = 'meses'">
            <i class="fas fa-calendar-alt"></i><span>Mes a mes</span>
          </button>
        </div>
        <div class="table-actions-horizontal">
          <button class="btn btn-refresh" @click="actualizar" :disabled="cargando || (pestana === 'equipo' && !diaAjuste && !usuarioId)" title="Actualizar datos">
            <i :class="cargando ? 'fas fa-spinner fa-spin' : 'fas fa-sync-alt'"></i>
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      <div class="rt-pagina">
        <template v-if="diaAjuste">
          <div class="rt-ajuste-cab">
            <button type="button" class="btn btn-outline" @click="cerrarAjuste">
              <i class="fas fa-arrow-left"></i> Volver
            </button>
            <div class="rt-total">
              <span class="rt-total__valor">{{ formatoHoras(ajuste ? ajuste.segundosTotales : 0) }}</span>
              <span class="rt-total__texto">{{ nombreUsuario }} · {{ fechaCorta(diaAjuste) }}</span>
            </div>
          </div>

          <p v-if="errorAjuste" class="rt-error">{{ errorAjuste }}</p>
          <p v-if="!ajuste && !errorAjuste" class="rt-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>

          <template v-if="ajuste">
            <section class="rt-bloque">
              <h3>Tramos del día</h3>
              <p v-if="!ajuste.tramos.length" class="rt-vacio">Sin tiempo registrado este día.</p>
              <table v-else class="rt-tabla">
                <tbody>
                  <tr v-for="t in ajuste.tramos" :key="t.id">
                    <td class="rt-hora">{{ horaCorta(t.inicio) }} – {{ t.fin ? horaCorta(t.fin) : 'en curso' }}</td>
                    <td class="rt-tarea"><span class="rt-titulo" :title="t.tareaTitulo">{{ t.tareaTitulo }}</span></td>
                    <td class="rt-etiqueta"><span v-if="t.anadido" class="rt-marca">Añadido</span><span v-else-if="t.cierre === 'AJUSTE'" class="rt-marca">Ajustado</span></td>
                    <td class="rt-tiempo">{{ formatoHoras(t.segundos) }}</td>
                    <td class="rt-accion">
                      <template v-if="t.anadido">
                        <button v-if="quitando !== t.id" type="button" class="btn btn-outline rt-boton-chico" @click="quitando = t.id">Quitar</button>
                        <template v-else>
                          <button type="button" class="btn btn-outline rt-boton-chico" :disabled="guardando" @click="quitar(t)">Confirmar</button>
                          <button type="button" class="btn btn-outline rt-boton-chico" @click="quitando = null">Cancelar</button>
                        </template>
                      </template>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            <form class="rt-bloque" @submit.prevent="pasarTiempo">
              <h3>Pasar tiempo a otra tarea</h3>
              <div class="rt-rejilla rt-rejilla--pasar">
                <label class="rt-campo">
                  <span>De</span>
                  <select v-model="pasar.origen" required>
                    <option :value="null" disabled>Tarea</option>
                    <option v-for="t in ajuste.tareas" :key="t.tareaId" :value="t.tareaId">{{ t.titulo }} ({{ formatoHoras(t.segundos) }})</option>
                  </select>
                </label>
                <label class="rt-campo">
                  <span>A</span>
                  <select v-model="pasar.destino" required>
                    <option :value="null" disabled>Tarea</option>
                    <option v-for="t in destinosPosibles" :key="t.tareaId" :value="t.tareaId">{{ t.titulo }}</option>
                  </select>
                </label>
                <label class="rt-campo">
                  <span>Minutos</span>
                  <input type="number" v-model.number="pasar.minutos" min="1" max="1440" required />
                </label>
                <label class="rt-campo">
                  <span>Motivo</span>
                  <input type="text" v-model="pasar.motivo" maxlength="250" />
                </label>
                <button type="submit" class="btn btn-outline" :disabled="guardando || ajuste.tareas.length < 2">Pasar</button>
              </div>
            </form>

            <form class="rt-bloque" @submit.prevent="anadirTiempo">
              <h3>Añadir tiempo a una tarea</h3>
              <div class="rt-rejilla rt-rejilla--anadir">
                <label class="rt-campo">
                  <span>Tarea</span>
                  <select v-model="anadir.tareaId" required>
                    <option :value="null" disabled>Tarea</option>
                    <option v-for="t in tareasParaAnadir" :key="t.id" :value="t.id">{{ t.titulo }}</option>
                  </select>
                </label>
                <label class="rt-campo">
                  <span>Desde</span>
                  <input type="time" v-model="anadir.desde" required />
                </label>
                <label class="rt-campo">
                  <span>Hasta</span>
                  <input type="time" v-model="anadir.hasta" required />
                </label>
                <label class="rt-campo">
                  <span>Motivo</span>
                  <input type="text" v-model="anadir.motivo" maxlength="250" />
                </label>
                <button type="submit" class="btn btn-outline" :disabled="guardando">Añadir</button>
              </div>
            </form>

            <section v-if="ajuste.ajustes.length" class="rt-bloque">
              <h3>Ajustes de este día</h3>
              <table class="rt-tabla">
                <tbody>
                  <tr v-for="a in ajuste.ajustes" :key="a.id">
                    <td class="rt-hora">{{ horaCorta(a.creadoEl) }}</td>
                    <td>{{ descripcionAjuste(a) }}</td>
                    <td class="rt-autor">{{ a.autorNombre || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </template>
        </template>

        <div v-if="!diaAjuste && pestana === 'equipo'" class="rt-filtros">
          <label class="rt-campo rt-campo--ancho">
            <span>Trabajador</span>
            <select v-model="usuarioId" @change="consultar">
              <option value="todos">Todos los trabajadores</option>
              <option v-for="u in usuariosOrdenados" :key="u.id" :value="u.id">{{ u.nombre }}</option>
            </select>
          </label>
          <div class="rt-campo">
            <label for="rt-desde">Desde</label>
            <CampoFecha id="rt-desde" v-model="desde" :max="hasta" :borrable="false" @change="consultar" />
          </div>
          <div class="rt-campo">
            <label for="rt-hasta">Hasta</label>
            <CampoFecha id="rt-hasta" v-model="hasta" :min="desde" :borrable="false" @change="consultar" />
          </div>
          <div class="vista-toggle rt-atajos" role="group" aria-label="Periodo">
            <button type="button" class="btn-view-toggle" :class="{ active: atajoActivo === 'hoy' }" @click="atajo('hoy')">Hoy</button>
            <button type="button" class="btn-view-toggle" :class="{ active: atajoActivo === 'semana' }" @click="atajo('semana')">Semana</button>
            <button type="button" class="btn-view-toggle" :class="{ active: atajoActivo === 'mes' }" @click="atajo('mes')">Mes</button>
            <button type="button" class="btn-view-toggle" :class="{ active: atajoActivo === 'anio' }" @click="atajo('anio')">Año</button>
          </div>
          <button v-if="usuarioId && usuarioId !== 'todos'" type="button" class="btn btn-outline rt-ajustar" @click="abrirAjuste(hasta)">
            <i class="fas fa-sliders-h"></i> Ajustar el día {{ fechaCorta(hasta) }}
          </button>
        </div>

        <template v-if="!diaAjuste && pestana === 'rentabilidad'">
          <PresupuestoHoras ref="vista" />
          <RentabilidadTrabajadores ref="segunda" />
        </template>

        <ClientesTiempoStats ref="vista" v-else-if="!diaAjuste && pestana === 'meses'" />

        <template v-else-if="!diaAjuste && pestana === 'equipo'">
          <GraficasTiempo ref="vista" :usuario-id="usuarioId" :desde="desde" :hasta="hasta" />
          <JornadaAnual ref="segunda" :usuario-id="usuarioId" />
        </template>
      </div>
    </div>
  </div>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'
import { fechaLocalISO } from '@/utils/fechas'
import CampoFecha from '@/components/comun/CampoFecha.vue'
import GraficasTiempo from './GraficasTiempo.vue'
import PresupuestoHoras from './PresupuestoHoras.vue'
import ClientesTiempoStats from './ClientesTiempoStats.vue'
import RentabilidadTrabajadores from './RentabilidadTrabajadores.vue'
import JornadaAnual from './JornadaAnual.vue'

export default {
  name: 'DashboardView',
  components: { GraficasTiempo, PresupuestoHoras, ClientesTiempoStats, RentabilidadTrabajadores, JornadaAnual, CampoFecha },
  data() {
    const hoy = new Date()
    return {
      usuarios: [],
      usuarioId: null,
      pestana: 'equipo',
      desde: fechaLocalISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)),
      hasta: fechaLocalISO(hoy),
      resumen: null,
      cargando: false,
      error: '',
      peticion: 0,
      // Ajuste de un día (solo nivel 1): el día abierto y lo que devuelve el servidor
      diaAjuste: null,
      ajuste: null,
      errorAjuste: '',
      guardando: false,
      quitando: null,
      tareasUsuario: [],
      pasar: { origen: null, destino: null, minutos: null, motivo: '' },
      anadir: { tareaId: null, desde: '', hasta: '', motivo: '' }
    }
  },
  computed: {
    usuariosOrdenados() {
      return [...this.usuarios].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
    },
    nombreUsuario() {
      const u = this.usuarios.find(x => x.id === this.usuarioId)
      return u ? u.nombre : ''
    },
    // El atajo cuyo periodo coincide con las fechas elegidas (para marcarlo)
    atajoActivo() {
      for (const tipo of ['hoy', 'semana', 'mes', 'anio']) {
        const { desde, hasta } = this.rangoAtajo(tipo)
        if (desde === this.desde && hasta === this.hasta) return tipo
      }
      return ''
    },
    destinosPosibles() {
      return this.ajuste ? this.ajuste.tareas.filter(t => t.tareaId !== this.pasar.origen) : []
    },
    // Las tareas del trabajador, más las del día por si ya no figuran entre las suyas
    tareasParaAnadir() {
      const lista = [...this.tareasUsuario]
      if (this.ajuste) {
        for (const t of this.ajuste.tareas) {
          if (!lista.some(x => x.id === t.tareaId)) lista.push({ id: t.tareaId, titulo: t.titulo })
        }
      }
      return lista.sort((a, b) => String(a.titulo).localeCompare(String(b.titulo), 'es'))
    }
  },
  async mounted() {
    const q = this.$route.query
    if (q.desde && q.hasta) { this.desde = String(q.desde); this.hasta = String(q.hasta) }
    try {
      this.usuarios = (await tareasApi.obtenerUsuarios()) || []
    } catch (e) {
      this.usuarios = []
    }
    // Sin trabajador en la dirección (o con uno que ya no está) se ven todos
    const id = Number(q.usuarioId)
    this.usuarioId = id && this.usuarios.some(u => u.id === id) ? id : 'todos'
    this.consultar()
  },
  methods: {
    mensajeError(e, porDefecto) {
      const d = e && e.response && e.response.data
      return (d && (d.error || d.message)) || porDefecto
    },
    async abrirAjuste(fecha) {
      this.diaAjuste = fecha
      this.ajuste = null
      this.errorAjuste = ''
      this.quitando = null
      this.pasar = { origen: null, destino: null, minutos: null, motivo: '' }
      this.anadir = { tareaId: null, desde: '', hasta: '', motivo: '' }
      this.cargarTareasUsuario()
      try {
        this.ajuste = await tareasApi.diaAjustesTiempo(this.usuarioId, fecha)
      } catch (e) {
        this.errorAjuste = this.mensajeError(e, 'No se pudo cargar el día.')
      }
    },
    async cargarTareasUsuario() {
      const usuario = this.usuarioId
      try {
        const tareas = await tareasApi.obtenerTareasPorUsuario(usuario)
        if (usuario === this.usuarioId) this.tareasUsuario = (tareas || []).map(t => ({ id: t.id, titulo: t.titulo }))
      } catch (e) {
        this.tareasUsuario = []
      }
    },
    cerrarAjuste() {
      this.diaAjuste = null
      this.ajuste = null
      this.errorAjuste = ''
    },
    // Aplica un ajuste y refresca el día y el resumen del rango
    async aplicar(accion, limpiar) {
      this.guardando = true
      this.errorAjuste = ''
      try {
        this.ajuste = await accion()
        this.quitando = null
        limpiar()
        this.consultar()
      } catch (e) {
        this.errorAjuste = this.mensajeError(e, 'No se pudo guardar el ajuste.')
      } finally {
        this.guardando = false
      }
    },
    pasarTiempo() {
      const { origen, destino, minutos, motivo } = this.pasar
      return this.aplicar(
        () => tareasApi.pasarTiempoEntreTareas({
          usuarioId: this.usuarioId, fecha: this.diaAjuste, origenTareaId: origen, destinoTareaId: destino, minutos, motivo
        }),
        () => { this.pasar = { origen: null, destino: null, minutos: null, motivo: '' } }
      )
    },
    anadirTiempo() {
      const { tareaId, desde, hasta, motivo } = this.anadir
      if (hasta <= desde) {
        this.errorAjuste = 'La hora de fin debe ser posterior a la de inicio.'
        return
      }
      return this.aplicar(
        () => tareasApi.anadirTiempoATarea({
          usuarioId: this.usuarioId, tareaId, inicio: `${this.diaAjuste}T${desde}:00`, fin: `${this.diaAjuste}T${hasta}:00`, motivo
        }),
        () => { this.anadir = { tareaId: null, desde: '', hasta: '', motivo: '' } }
      )
    },
    quitar(tramo) {
      return this.aplicar(() => tareasApi.quitarTiempoAnadido(tramo.id), () => {})
    },
    horaCorta(iso) {
      const f = new Date(iso)
      return Number.isNaN(f.getTime()) ? '' : f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    },
    descripcionAjuste(a) {
      const min = Math.round(a.segundos / 60)
      if (a.tipo === 'REDISTRIBUIR') {
        return `Pasó ${min} min de «${a.tareaOrigenTitulo || 'tarea borrada'}» a «${a.tareaDestinoTitulo || 'tarea borrada'}»${a.motivo ? ' · ' + a.motivo : ''}`
      }
      if (a.tipo === 'ANADIR') {
        return `Añadió ${min} min a «${a.tareaDestinoTitulo || 'tarea borrada'}» (${this.horaCorta(a.inicio)}–${this.horaCorta(a.fin)})${a.motivo ? ' · ' + a.motivo : ''}`
      }
      return `Quitó ${min} min añadidos a «${a.tareaOrigenTitulo || 'tarea borrada'}»`
    },
    // Deja el trabajador y las fechas en la URL, para poder guardar o compartir el enlace
    guardarEnUrl() {
      const query = { usuarioId: this.usuarioId, desde: this.desde, hasta: this.hasta }
      this.$router.replace({ query }).catch(() => {})
    },
    rangoAtajo(tipo) {
      const hoy = new Date()
      let inicio = hoy
      if (tipo === 'semana') inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7))
      if (tipo === 'mes') inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
      if (tipo === 'anio') inicio = new Date(hoy.getFullYear(), 0, 1)
      return { desde: fechaLocalISO(inicio), hasta: fechaLocalISO(hoy) }
    },
    atajo(tipo) {
      const { desde, hasta } = this.rangoAtajo(tipo)
      this.desde = desde
      this.hasta = hasta
      this.consultar()
    },
    // Recarga lo que se está viendo (cada pestaña trae sus datos), sin perder sus filtros
    actualizar() {
      if (this.diaAjuste) return this.abrirAjuste(this.diaAjuste)
      for (const vista of [this.$refs.vista, this.$refs.segunda]) if (vista) vista.cargar()
      if (this.pestana === 'equipo') this.consultar()
    },
    async consultar() {
      if (!this.usuarioId || !this.desde || !this.hasta) return
      this.guardarEnUrl()
      const n = ++this.peticion
      this.cargando = true
      this.error = ''
      try {
        const datos = await tareasApi.resumenTiempo(this.usuarioId, this.desde, this.hasta)
        if (n === this.peticion) this.resumen = datos
      } catch (e) {
        if (n !== this.peticion) return
        this.resumen = null
        const d = e && e.response && e.response.data
        this.error = (d && (d.error || d.message)) || 'No se pudo cargar el tiempo.'
      } finally {
        if (n === this.peticion) this.cargando = false
      }
    },
    formatoHoras(segundos) {
      const min = Math.round(segundos / 60)
      return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
    },
    fechaCorta(iso) {
      const [a, m, d] = String(iso).split('-').map(Number)
      return new Date(a, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
    }
  }
}
</script>

<style scoped src="../Tareas/TareasComponent.css"></style>
<style scoped>
.rt-pagina { padding: 16px 20px 20px; }
.rt-vacio { color: var(--color-text-muted); text-align: center; padding: 32px 0; }
.rt-error { color: var(--color-danger); padding: 12px 0; }

/* Filtros: una sola barra, campos alineados por abajo */
.rt-filtros {
  display: flex; flex-wrap: wrap; align-items: flex-end; gap: 16px;
  padding: 14px 16px; margin-bottom: 16px;
  background: var(--color-surface-alt); border: 1px solid var(--color-border); border-radius: var(--radius-md);
}
.rt-campo { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.rt-campo select, .rt-campo input {
  height: 38px; padding: 0 12px; min-width: 150px; font-size: 14px; font-weight: 400;
  color: var(--color-text); background: var(--color-surface);
  border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm);
}
.rt-campo select:focus, .rt-campo input:focus { outline: none; border-color: var(--color-brand-yellow); box-shadow: var(--focus-ring); }
.rt-campo--ancho select { min-width: 240px; }
.rt-campo > label { margin: 0; font: inherit; color: inherit; }
.rt-campo .campo-fecha { width: 170px; --campo-fecha-alto: 38px; --campo-fecha-letra: 14px; --campo-fecha-borde: var(--color-border-strong); --campo-fecha-fondo: var(--color-surface); --campo-fecha-texto: var(--color-text); }
.rt-atajos { margin-left: auto; }

/* Pestañas, en la cabecera de la tarjeta: el subrayado de la activa cae sobre su línea */
.table-header.rt-cabecera { align-items: stretch; flex-wrap: wrap; padding-top: 0; padding-bottom: 0; }
.rt-pestanas { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px; margin-bottom: -1px; }
.rt-cabecera .table-actions-horizontal { padding: 12px 0; }
.rt-pestana {
  display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; margin-bottom: -1px;
  border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: transparent;
  font-size: 14px; font-weight: 500; color: var(--color-text-secondary); cursor: pointer;
  transition: var(--aura-transicion);
}
.rt-pestana:hover { color: var(--color-text); }
.rt-pestana--activa { color: var(--color-text); border-bottom-color: var(--color-brand-yellow); font-weight: 600; }

/* Paneles */
.rt-panel, .rt-bloque {
  padding: 16px 18px; margin-bottom: 18px;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
}
.rt-panel h3, .rt-bloque h3 { margin: 0 0 14px; font-size: 14px; font-weight: 600; color: var(--color-text); }

.rt-titulo { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text); }
.rt-tiempo { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; color: var(--color-text); }

.rt-ajustar { align-self: flex-end; margin-left: 8px; }
.rt-boton-chico { padding: 5px 12px; font-size: 12px; }

/* Ajuste de un día */
.rt-ajuste-cab { display: flex; align-items: center; gap: 24px; margin-bottom: 18px; }
.rt-total { display: flex; align-items: baseline; gap: 12px; }
.rt-total__valor { font-size: 26px; font-weight: 700; color: var(--color-text); }
.rt-total__texto { font-size: 13px; color: var(--color-text-secondary); }
.rt-tabla { width: 100%; border-collapse: collapse; }
.rt-tabla td { padding: 9px 8px; border-bottom: 1px solid var(--color-border); font-size: 13px; vertical-align: middle; }
.rt-tabla tr:last-child td { border-bottom: 0; }
.rt-tarea { width: 100%; max-width: 0; }
.rt-hora { white-space: nowrap; color: var(--color-text-secondary); font-variant-numeric: tabular-nums; }
.rt-etiqueta { white-space: nowrap; }
.rt-marca { font-size: 11px; font-weight: 600; padding: 2px 10px; border-radius: 10px; background: rgba(var(--color-brand-yellow-rgb), 0.25); color: var(--color-text); }
.rt-accion { white-space: nowrap; text-align: right; }
.rt-accion .rt-boton-chico + .rt-boton-chico { margin-left: 8px; }
.rt-autor { color: var(--color-text-secondary); white-space: nowrap; text-align: right; }

.rt-rejilla { display: grid; gap: 14px 16px; align-items: end; }
.rt-rejilla--pasar { grid-template-columns: minmax(0, 2fr) minmax(0, 2fr) 110px minmax(0, 2fr) auto; }
.rt-rejilla--anadir { grid-template-columns: minmax(0, 2fr) 130px 130px minmax(0, 2fr) auto; }
.rt-rejilla .rt-campo select, .rt-rejilla .rt-campo input { width: 100%; min-width: 0; }

@media (max-width: 900px) {
  .rt-rejilla--pasar, .rt-rejilla--anadir { grid-template-columns: 1fr 1fr; }
  .rt-atajos { margin-left: 0; }
}
</style>
