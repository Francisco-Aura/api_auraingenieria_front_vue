// Tiempo del cronómetro de las tareas (Workmeter)

export function formatearDuracion(segundos) {
  const s = Math.max(0, Math.floor(segundos))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (s === 0) return '0 min'
  if (s < 60) return '< 1 min'
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

/** Milisegundos del primer instante del mes de «ms». */
export function inicioDeMes(ms) {
  const fecha = new Date(ms)
  return new Date(fecha.getFullYear(), fecha.getMonth(), 1).getTime()
}

/** «2026-12» → «Diciembre 2026» */
export function nombreMes(mes) {
  const [anio, numero] = String(mes).split('-').map(Number)
  const nombre = new Date(anio, numero - 1, 1).toLocaleDateString('es-ES', { month: 'long' })
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${anio}`
}

/** El mes de una fecha: «2026-12». */
export function claveMes(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

/** Los «cuantos» meses que acaban en «mesFinal» («2026-12»), del más antiguo al más reciente. */
export function mesesHasta(mesFinal, cuantos) {
  const [anio, mes] = mesFinal.split('-').map(Number)
  return Array.from({ length: cuantos }, (_, i) => {
    const clave = claveMes(new Date(anio, mes - cuantos + i, 1))
    const nombre = nombreMes(clave)
    return { clave, nombre, corto: `${nombre.slice(0, 3)} ${clave.slice(2, 4)}` }
  })
}

/** Los últimos «cuantos» meses hasta hoy, del más reciente al más antiguo. */
export function mesesRecientes(cuantos) {
  const hoy = new Date()
  return Array.from({ length: cuantos }, (_, i) => {
    const clave = claveMes(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1))
    return { clave, nombre: nombreMes(clave) }
  })
}
