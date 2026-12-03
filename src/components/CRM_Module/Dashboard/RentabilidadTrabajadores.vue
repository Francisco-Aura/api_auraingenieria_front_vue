<template>
  <!-- Rentabilidad: horas, coste e ingreso (repartido por horas) de cada trabajador, con sus clientes -->
  <section class="rbt">
    <div class="rbt-cabecera">
      <h3>Rentabilidad por trabajador</h3>
      <div class="rbt-periodo">
        <label for="rbt-desde">Desde</label>
        <CampoFecha id="rbt-desde" v-model="desde" :max="hasta" :borrable="false" @change="cargar" />
        <label for="rbt-hasta">Hasta</label>
        <CampoFecha id="rbt-hasta" v-model="hasta" :min="desde" :borrable="false" @change="cargar" />
      </div>
    </div>

    <p v-if="error" class="rbt-error">{{ error }}</p>
    <p v-else-if="cargando && !rentabilidad" class="rbt-vacio"><i class="fas fa-spinner fa-spin"></i> Cargando…</p>
    <p v-else-if="rentabilidad && !filas.length" class="rbt-vacio">Sin horas registradas en estas fechas.</p>
    <div v-else-if="rentabilidad" class="rbt-scroll">
      <table class="rbt-tabla">
        <thead>
          <tr>
            <th>Trabajador</th>
            <th class="rbt-num">Horas</th>
            <th class="rbt-num">Ingreso</th>
            <th v-if="hayCoste" class="rbt-num">Coste</th>
            <th v-if="hayCoste" class="rbt-num">Margen</th>
            <th v-if="hayCoste" class="rbt-num">Margen por hora</th>
            <th class="rbt-num">Sin cliente</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="w in filas" :key="w.usuarioId">
            <tr class="rbt-abrible" @click="alternar(w.usuarioId)">
              <td class="rbt-nombre"><span :title="w.nombre"><i class="fas rbt-flecha" :class="abiertos[w.usuarioId] ? 'fa-chevron-down' : 'fa-chevron-right'"></i>{{ w.nombre }}</span></td>
              <td class="rbt-num">{{ horas(w.segundos) }}</td>
              <td class="rbt-num">{{ euros(w.ingresos) }}</td>
              <td v-if="hayCoste" class="rbt-num">{{ w.sinCoste ? '—' : euros(w.costeTotal) }}</td>
              <td v-if="hayCoste" class="rbt-num" :class="claseMargen(w)">{{ w.margen === null ? '—' : euros(w.margen) }}</td>
              <td v-if="hayCoste" class="rbt-num">{{ margenHora(w) }}</td>
              <td class="rbt-num rbt-apagado">{{ textoInterno(w.interno) }}</td>
            </tr>
            <template v-if="abiertos[w.usuarioId]">
              <tr v-for="c in w.clientes" :key="c.clienteId" class="rbt-hija">
                <td class="rbt-nombre"><span :title="c.nombre">{{ c.nombre }}</span></td>
                <td class="rbt-num">{{ horas(c.segundos) }}</td>
                <td class="rbt-num">{{ euros(c.ingresos) }}</td>
                <td v-if="hayCoste" class="rbt-num">{{ c.sinCoste ? '—' : euros(c.costeTotal) }}</td>
                <td v-if="hayCoste" class="rbt-num" :class="claseMargen(c)">{{ c.margen === null ? '—' : euros(c.margen) }}</td>
                <td v-if="hayCoste" class="rbt-num">{{ margenHora(c) }}</td>
                <td></td>
              </tr>
            </template>
          </template>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script>
import { tareasApi } from '@/services/tareasApi'
import CampoFecha from '@/components/comun/CampoFecha.vue'
import { fechaLocalISO } from '@/utils/fechas'

export default {
  name: 'RentabilidadTrabajadores',
  components: { CampoFecha },
  data() {
    const hoy = new Date()
    // De entrada, lo que va de año: el mismo periodo que la tabla de clientes de encima
    return {
      desde: fechaLocalISO(new Date(hoy.getFullYear(), 0, 1)),
      hasta: fechaLocalISO(hoy),
      rentabilidad: null,
      cargando: false,
      error: '',
      abiertos: {},
      peticion: 0
    }
  },
  computed: {
    // Cada trabajador con sus clientes; el margen cuenta solo las horas con cliente y las internas van aparte como coste
    filas() {
      if (!this.rentabilidad) return []
      const conMargen = f => {
        // Con horas sin coste asignado no hay margen fiable: se deja vacío en vez de contarlas a coste cero
        const sinCoste = (f.segundosSinCoste || 0) > 0
        const costeTotal = f.coste || 0
        return { ...f, costeTotal, sinCoste, margen: sinCoste ? null : f.ingresos - costeTotal }
      }
      const suma = (lista, campo) => lista.reduce((t, f) => t + (f[campo] || 0), 0)
      const lista = this.rentabilidad.trabajadores.map(w => {
        const todas = w.clientes.map(conMargen)
        const clientes = todas.filter(c => c.clienteId !== null)
        return conMargen({
          usuarioId: w.usuarioId,
          nombre: w.nombre,
          segundos: suma(clientes, 'segundos'),
          ingresos: suma(clientes, 'ingresos'),
          coste: suma(clientes, 'coste'),
          segundosSinCoste: suma(clientes, 'segundosSinCoste'),
          clientes,
          interno: todas.find(c => c.clienteId === null) || null
        })
      })
      const valor = f => (f.margen === null ? -Number.MAX_VALUE : f.margen)
      return lista.sort((a, b) => valor(b) - valor(a))
    },
    hayCoste() {
      return !!this.rentabilidad && this.rentabilidad.trabajadores.some(w => w.coste > 0)
    }
  },
  mounted() {
    this.cargar()
  },
  methods: {
    async cargar() {
      if (!this.desde || !this.hasta) return
      const n = ++this.peticion
      this.cargando = true
      this.error = ''
      try {
        const datos = await tareasApi.rentabilidadTrabajadores(this.desde, this.hasta)
        if (n === this.peticion) this.rentabilidad = datos
      } catch (e) {
        if (n !== this.peticion) return
        const d = e && e.response && e.response.data
        this.rentabilidad = null
        this.error = (d && (d.error || d.message)) || 'No se pudo cargar la rentabilidad.'
      } finally {
        if (n === this.peticion) this.cargando = false
      }
    },
    alternar(id) {
      this.abiertos = { ...this.abiertos, [id]: !this.abiertos[id] }
    },
    claseMargen(f) {
      if (f.margen === null) return ''
      return f.margen < 0 ? 'rbt-neg' : 'rbt-pos'
    },
    // Horas sin cliente de un trabajador y lo que cuestan (fuera del margen)
    textoInterno(i) {
      if (!i) return '—'
      return this.hayCoste && !i.sinCoste ? `${this.horas(i.segundos)} · ${this.euros(i.costeTotal)}` : this.horas(i.segundos)
    },
    margenHora(f) {
      return f.margen !== null && f.segundos > 0 ? this.euros(f.margen / (f.segundos / 3600)) : '—'
    },
    horas(segundos) {
      const min = Math.round(segundos / 60)
      return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
    },
    euros(n) {
      return Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
    }
  }
}
</script>

<style scoped>
.rbt {
  margin-bottom: 18px; padding: 16px 18px; min-width: 0;
  background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-card);
}
.rbt-cabecera { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-bottom: 14px; }
.rbt-cabecera h3 { margin: 0; font-size: 14px; font-weight: 600; color: var(--color-text); }
.rbt-periodo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.rbt-periodo label { margin: 0; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.rbt-periodo .campo-fecha { width: 150px; --campo-fecha-alto: 34px; --campo-fecha-letra: 13px; }
.rbt-vacio { color: var(--color-text-muted); text-align: center; padding: 24px 0; margin: 0; }
.rbt-error { color: var(--color-danger); padding: 12px 0; margin: 0; }
.rbt-scroll { overflow-x: auto; }
.rbt-tabla { width: 100%; border-collapse: collapse; }
.rbt-tabla th { padding: 6px 8px; font-size: 12px; font-weight: 600; text-align: left; white-space: nowrap; color: var(--color-text-secondary); border-bottom: 1px solid var(--color-border-strong); }
.rbt-tabla td { padding: 9px 8px; font-size: 13px; white-space: nowrap; color: var(--color-text); border-bottom: 1px solid var(--color-border); }
.rbt-tabla tr:last-child td { border-bottom: 0; }
.rbt-tabla .rbt-num { text-align: right; font-variant-numeric: tabular-nums; }
.rbt-nombre { width: 100%; max-width: 0; min-width: 160px; }
.rbt-nombre span { display: block; overflow: hidden; text-overflow: ellipsis; }
.rbt-flecha { display: inline-block; width: 18px; font-size: 10px; color: var(--color-text-secondary); }
.rbt-abrible { cursor: pointer; }
.rbt-abrible:hover td { background: var(--color-surface-alt); }
.rbt-hija td { background: var(--color-surface-alt); }
.rbt-hija .rbt-nombre span { padding-left: 26px; }
.rbt-tabla .rbt-apagado { color: var(--color-text-secondary); }
.rbt-tabla .rbt-pos { color: var(--color-success); font-weight: 600; }
.rbt-tabla .rbt-neg { color: var(--color-danger); font-weight: 600; }
</style>
