<template>
  <div class="an" :class="{ 'an--pequeno': pequeno }">
    <div class="an__grafico" role="img" :aria-label="descripcion">
      <svg viewBox="0 0 120 120" class="an__svg">
        <circle class="an__pista" cx="60" cy="60" :r="RADIO" />
        <circle
          v-for="s in arcos"
          :key="s.clave"
          class="an__arco"
          cx="60" cy="60" :r="RADIO"
          :stroke="s.color"
          :stroke-dasharray="`${s.largo} ${LONGITUD - s.largo}`"
          :stroke-dashoffset="-s.inicio"
        >
          <title>{{ s.etiqueta }}</title>
        </circle>
      </svg>
      <div class="an__centro">
        <span class="an__valor">{{ centro }}</span>
        <span v-if="subtitulo" class="an__sub">{{ subtitulo }}</span>
      </div>
    </div>

    <ul class="an__leyenda">
      <li v-for="s in segmentos" :key="s.clave">
        <span class="an__punto" :style="{ background: s.color }"></span>
        <span class="an__nombre" :title="s.etiqueta">{{ s.etiqueta }}</span>
        <span class="an__dato">{{ s.texto }}<em v-if="s.porcentaje !== undefined">{{ s.porcentaje }} %</em></span>
      </li>
    </ul>
  </div>
</template>

<script>
const RADIO = 48
const LONGITUD = 2 * Math.PI * RADIO

export default {
  name: 'AnilloTiempo',
  props: {
    // [{ clave, etiqueta, valor, color, texto, porcentaje? }]
    segmentos: { type: Array, required: true },
    centro: { type: String, default: '' },
    subtitulo: { type: String, default: '' },
    pequeno: { type: Boolean, default: false }
  },
  data() {
    return { RADIO, LONGITUD }
  },
  computed: {
    total() {
      return this.segmentos.reduce((s, x) => s + (x.valor > 0 ? x.valor : 0), 0)
    },
    arcos() {
      if (this.total <= 0) return []
      let acumulado = 0
      return this.segmentos.filter(s => s.valor > 0).map(s => {
        const largo = (s.valor / this.total) * LONGITUD
        const arco = { clave: s.clave, etiqueta: `${s.etiqueta} · ${s.texto}`, color: s.color, largo, inicio: acumulado }
        acumulado += largo
        return arco
      })
    },
    descripcion() {
      return this.segmentos.map(s => `${s.etiqueta}: ${s.texto}`).join(', ')
    }
  }
}
</script>

<style scoped>
.an { display: flex; align-items: center; gap: 28px; min-width: 0; }
.an__grafico { position: relative; flex: 0 0 170px; width: 170px; height: 170px; }
.an--pequeno .an__grafico { flex-basis: 110px; width: 110px; height: 110px; }
.an__svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.an__pista, .an__arco { fill: none; stroke-width: 14; }
.an__pista { stroke: var(--color-surface-alt); }
.an__arco { transition: stroke-width 0.15s; }
.an__arco:hover { stroke-width: 17; }
.an__centro { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; pointer-events: none; }
.an__valor { font-size: 18px; font-weight: 700; line-height: 1.15; color: var(--color-text); font-variant-numeric: tabular-nums; }
.an--pequeno .an__valor { font-size: 22px; }
.an__sub { font-size: 11px; color: var(--color-text-secondary); }

.an__leyenda { flex: 1; min-width: 0; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.an__leyenda li { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; align-items: baseline; gap: 10px; font-size: 13px; }
.an__punto { width: 10px; height: 10px; border-radius: 3px; align-self: center; }
.an__nombre { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text); }
.an__dato { white-space: nowrap; text-align: right; font-weight: 600; color: var(--color-text); font-variant-numeric: tabular-nums; }
.an__dato em { display: inline-block; min-width: 44px; margin-left: 8px; font-style: normal; font-weight: 500; color: var(--color-text-secondary); }

@media (max-width: 520px) {
  .an { flex-direction: column; align-items: stretch; }
  .an__grafico { align-self: center; }
}
</style>
