/**
 * Teléfono argentino para mostrar: "11 4658-2210" (área 11, 4+4) o "223 455-1020" (área de tres
 * dígitos, 3+4). Es solo presentación: el valor guardado no cambia (texto libre en el backend).
 *
 * Se reconoce el número nacional de diez dígitos (área + abonado), con o sin "+54", "9" de móvil
 * o "0" de larga distancia. Lo que no encaja (sin área, con "15", largo raro) vuelve como vino,
 * recortado: mejor mostrar lo que cargaron que adivinar. Sin tabla de áreas, solo se distingue
 * el área 11 (dos dígitos) de las demás (tres dígitos).
 */
export function formatearTelefono(valor: string | null | undefined): string | null {
  const texto = valor?.trim()
  if (!texto) return null

  let digitos = texto.replace(/\D/g, '')
  if (digitos.startsWith('54')) {
    digitos = digitos.slice(2)
    if (digitos.startsWith('9')) digitos = digitos.slice(1)
  }
  if (digitos.startsWith('0')) digitos = digitos.slice(1)
  if (digitos.length !== 10) return texto

  return digitos.startsWith('11')
    ? `11 ${digitos.slice(2, 6)}-${digitos.slice(6)}`
    : `${digitos.slice(0, 3)} ${digitos.slice(3, 6)}-${digitos.slice(6)}`
}
