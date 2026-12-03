<template>
  <div class="ct">
    <p v-if="error" class="ct-error">{{ error }}</p>
    <p v-else-if="cargando && !trabajadores.length" class="ct-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>

    <section v-else class="ct-bloque">
      <table class="ct-tabla">
        <thead>
          <tr>
            <th>Trabajador</th>
            <th class="ct-num">Coste por hora</th>
            <th>Vigente desde</th>
            <th class="ct-accion"></th>
          </tr>
        </thead>
        <tbody>
          <template v-for="t in trabajadores" :key="t.usuarioId">
            <tr :class="{ 'ct-fila--abierta': abierto === t.usuarioId }">
              <td class="ct-nombre">{{ t.nombre }}</td>
              <td class="ct-num">
                <span v-if="t.costeActual !== null && t.costeActual !== undefined" class="ct-coste">{{ euros(t.costeActual) }}</span>
                <span v-else class="ct-sin">Sin asignar</span>
              </td>
              <td class="ct-desde">{{ vigenteDesde(t) }}</td>
              <td class="ct-accion">
                <button type="button" class="btn btn-outline rt-boton-chico" @click="abrir(t)">
                  {{ abierto === t.usuarioId ? 'Cerrar' : (t.historial.length ? 'Editar' : 'Asignar') }}
                </button>
              </td>
            </tr>
            <tr v-if="abierto === t.usuarioId" class="ct-detalle">
              <td colspan="4">
                <div class="ct-detalle__cuerpo">
                  <form class="ct-form" @submit.prevent="guardar(t)">
                    <div class="ct-campo">
                      <label for="ct-desde">Desde</label>
                      <CampoFecha id="ct-desde" v-model="nuevo.desde" :borrable="false" required />
                    </div>
                    <label class="ct-campo">
                      <span>Coste por hora (€)</span>
                      <input type="number" v-model.number="nuevo.eurosHora" min="0" max="1000" step="0.01" required />
                    </label>
                    <button type="submit" class="btn btn-outline" :disabled="guardando">Guardar</button>
                  </form>

                  <ul v-if="t.historial.length" class="ct-historial">
                    <li class="ct-historial__cabecera" aria-hidden="true">
                      <span>Desde</span>
                      <span>Coste</span>
                      <span>Registrado por</span>
                      <span></span>
                    </li>
                    <li v-for="h in t.historial" :key="h.id">
                      <span class="ct-historial__fecha">{{ fecha(h.desde) }}</span>
                      <span class="ct-historial__euros">{{ euros(h.eurosHora) }}</span>
                      <span class="ct-historial__autor">{{ h.autorNombre || '—' }}</span>
                      <span class="ct-historial__accion">
                        <button v-if="quitando !== h.id" type="button" class="btn btn-outline rt-boton-chico" @click="quitando = h.id">Quitar</button>
                        <template v-else>
                          <button type="button" class="btn btn-outline rt-boton-chico" :disabled="guardando" @click="quitar(h)">Confirmar</button>
                          <button type="button" class="btn btn-outline rt-boton-chico" @click="quitando = null">Cancelar</button>
                        </template>
                      </span>
                    </li>
                  </ul>
                </div>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'
import { fechaLocalISO } from '@/utils/fechas'
import CampoFecha from '@/components/comun/CampoFecha.vue'

export default {
  name: 'CostesTrabajadores',
  components: { CampoFecha },
  data() {
    return {
      trabajadores: [],
      cargando: false,
      guardando: false,
      error: '',
      abierto: null,
      quitando: null,
      nuevo: { desde: fechaLocalISO(new Date()), eurosHora: null }
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    mensajeError(e, porDefecto) {
      const d = e && e.response && e.response.data
      return (d && (d.error || d.message)) || porDefecto
    },
    async cargar() {
      this.cargando = true
      this.error = ''
      try {
        this.trabajadores = (await tareasApi.costesTrabajadores()) || []
      } catch (e) {
        this.error = this.mensajeError(e, 'No se pudieron cargar los costes.')
      } finally {
        this.cargando = false
      }
    },
    abrir(t) {
      this.quitando = null
      this.error = ''
      if (this.abierto === t.usuarioId) {
        this.abierto = null
        return
      }
      this.abierto = t.usuarioId
      this.nuevo = { desde: fechaLocalISO(new Date()), eurosHora: t.costeActual !== null && t.costeActual !== undefined ? t.costeActual : null }
    },
    async aplicar(accion) {
      this.guardando = true
      this.error = ''
      try {
        this.trabajadores = (await accion()) || []
        this.quitando = null
      } catch (e) {
        this.error = this.mensajeError(e, 'No se pudo guardar el coste.')
      } finally {
        this.guardando = false
      }
    },
    guardar(t) {
      return this.aplicar(() => tareasApi.guardarCosteTrabajador({
        usuarioId: t.usuarioId, desde: this.nuevo.desde, eurosHora: this.nuevo.eurosHora
      }))
    },
    quitar(h) {
      return this.aplicar(() => tareasApi.eliminarCosteTrabajador(h.id))
    },
    // Desde cuándo rige el coste de hoy: el registro más reciente que ya ha empezado (el historial viene del más reciente al más antiguo)
    vigenteDesde(t) {
      const hoy = fechaLocalISO(new Date())
      const h = t.historial.find(x => x.desde <= hoy)
      return h ? this.fecha(h.desde) : '—'
    },
    fecha(iso) {
      const [a, m, d] = String(iso).split('-').map(Number)
      return new Date(a, m - 1, d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
    },
    euros(n) {
      return Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }) + ' / h'
    }
  }
}
</script>

<style scoped src="../Tareas/TareasComponent.css"></style>
<style scoped>
.ct-vacio { color: var(--color-text-muted); text-align: center; padding: 32px 0; }
.ct-error { color: var(--color-danger); padding: 12px 0; }

.ct-bloque {
  padding: 8px 18px 12px; background: var(--color-surface);
  border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.ct-tabla { width: 100%; border-collapse: collapse; }
.ct-tabla th { white-space: nowrap; padding: 10px 8px; font-size: 12px; font-weight: 600; text-align: left; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-strong); }
.ct-tabla td { padding: 10px 8px; font-size: 13px; color: var(--color-text); border-bottom: 1px solid var(--color-border); vertical-align: middle; }
.ct-tabla tr:last-child td { border-bottom: 0; }
.ct-num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ct-tabla th.ct-num { text-align: right; }
.ct-nombre { width: 100%; font-weight: 500; }
.ct-coste { font-weight: 700; }
.ct-sin { color: var(--color-text-muted); }
.ct-desde { white-space: nowrap; color: var(--color-text-secondary); }
.ct-accion { white-space: nowrap; text-align: right; }
.rt-boton-chico { padding: 5px 12px; font-size: 12px; }
.ct-accion .rt-boton-chico + .rt-boton-chico { margin-left: 8px; }
.ct-fila--abierta td { border-bottom-color: transparent; }

.ct-detalle td { padding: 0 8px 14px; }
.ct-detalle__cuerpo {
  display: flex; flex-direction: column; gap: 18px;
  padding: 16px 18px; background: var(--color-surface-alt); border: 1px solid var(--color-border); border-radius: var(--radius-sm);
}
/* Las dos primeras columnas del formulario y del historial miden lo mismo, así fecha e importe quedan bajo sus casillas */
.ct-form { display: grid; grid-template-columns: 180px 180px auto; justify-content: start; align-items: end; gap: 14px 16px; }
.ct-campo { display: flex; flex-direction: column; gap: 6px; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.ct-campo input {
  height: 38px; padding: 0 12px; width: 100%; box-sizing: border-box; font-size: 14px; font-weight: 400;
  color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border-strong); border-radius: var(--radius-sm);
}
.ct-campo > label { margin: 0; font: inherit; color: inherit; }
.ct-campo .campo-fecha { --campo-fecha-alto: 38px; --campo-fecha-letra: 14px; --campo-fecha-borde: var(--color-border-strong); --campo-fecha-fondo: var(--color-surface); --campo-fecha-texto: var(--color-text); }
.ct-campo input:focus { outline: none; border-color: var(--color-brand-yellow); box-shadow: var(--focus-ring); }

.ct-historial { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.ct-historial { padding-top: 14px; border-top: 1px solid var(--color-border); }
.ct-historial li { display: grid; grid-template-columns: 180px 180px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 8px 0; font-size: 13px; border-bottom: 1px solid var(--color-border); }
.ct-historial li:last-child { border-bottom: 0; }
.ct-historial li > span:nth-child(-n+2) { padding-left: 12px; }
.ct-historial__cabecera { padding: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.ct-historial__accion .rt-boton-chico + .rt-boton-chico { margin-left: 8px; }
.ct-historial__fecha { color: var(--color-text-secondary); font-variant-numeric: tabular-nums; }
.ct-historial__euros { font-weight: 600; font-variant-numeric: tabular-nums; }
.ct-historial__autor { color: var(--color-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ct-historial__accion { white-space: nowrap; text-align: right; }

@media (max-width: 700px) {
  .ct-form { grid-template-columns: 1fr 1fr; }
  .ct-form .btn { grid-column: 1 / -1; justify-self: start; }
  .ct-historial li { grid-template-columns: 1fr 1fr; }
  .ct-historial__accion { grid-column: 1 / -1; text-align: left; }
  .ct-historial__cabecera span:last-child { display: none; }
}
</style>
