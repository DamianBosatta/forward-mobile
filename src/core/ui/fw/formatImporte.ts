import { formatearMonto } from '@/libs/reglas'

/**
 * Pesos argentinos: `$ 12.345,67`. La cifra la escribe `formatearMonto` (la regla de dinero compartida con el
 * backend: redondeo del medio hacia afuera del cero, punto de miles, coma decimal, sin Intl); acá solo se agrega
 * lo propio de la pantalla. El espacio es duro (no corta la línea entre el signo y la cifra). Sin dato muestra un
 * guion: un importe que no llegó del servidor no es $ 0.
 * `moneda`: otra que ARS va con su código en lugar del signo (`USD 1.200,00`).
 * `centavos: false` redondea a la unidad, para los totales de un vistazo (Inicio).
 */
export function formatImporte(
  valor: number | null | undefined,
  { moneda, centavos = true }: { moneda?: string | null; centavos?: boolean } = {},
): string {
  if (valor == null || !Number.isFinite(valor)) return '—'
  const aUnidad = centavos ? valor : Math.sign(valor) * Math.round(Math.abs(valor))
  const monto = formatearMonto(aUnidad)
  const negativo = monto.startsWith('-')
  const conCentavos = negativo ? monto.slice(1) : monto
  const cifra = centavos ? conCentavos : conCentavos.replace(/,00$/, '')
  const simbolo = !moneda || moneda === 'ARS' ? '$' : moneda
  return `${negativo ? '-' : ''}${simbolo} ${cifra}`
}
