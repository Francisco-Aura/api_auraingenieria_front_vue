// CIF / NIF como se compara en toda la intranet: en mayúsculas y sin espacios, puntos ni guiones
export function normalizarCif(texto) {
  return String(texto || '').replace(/[\s.-]/g, '').toUpperCase()
}

/** Vale cualquier identificador de entre 8 y 20 letras y números (también los extranjeros). Recibe el ya normalizado. */
export function cifValido(cif) {
  return /^[A-Z0-9]{8,20}$/.test(cif)
}
