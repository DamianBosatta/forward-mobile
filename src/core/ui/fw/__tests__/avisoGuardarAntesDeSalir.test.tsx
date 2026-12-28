/**
 * «¿Querés guardar antes de salir?» como hoja inferior de Forward (reemplaza al Alert nativo): el resumen de lo que se
 * guarda, los tres botones con el contrato de `preguntarGuardarAntesDeSalir` y la caída al Alert si no hay anfitrión.
 */
import React from 'react'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { preguntarGuardarAntesDeSalir, type AccionesDeBorrador } from '@/core/borradores/salidaConTrabajo'
import { AvisoGuardarAntesDeSalirHost } from '..'
import { radii, themeColors } from '@/libs/theme'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

const mockResp = jest.fn()
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => mockResp() }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 34, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))

const TITULO = '¿Querés guardar antes de salir?'
const RESUMEN = { etiqueta: 'Venta · Pedido', principal: 'Calle Falsa 123, Salta', detalle: '1 producto', monto: 750, retomaEn: 'Ventas' }

const acciones = (extra: Partial<AccionesDeBorrador> = {}) => ({
  guardar: jest.fn().mockResolvedValue(undefined),
  descartar: jest.fn().mockResolvedValue(undefined),
  ...extra,
})

/** Abre el aviso y deja anotado cuándo resolvió y con qué. */
function preguntar(a: AccionesDeBorrador) {
  const r: { valor?: boolean } = {}
  let p!: Promise<boolean>
  act(() => { p = preguntarGuardarAntesDeSalir(a); void p.then((v) => { r.valor = v }) })
  return { r, p }
}
const tocar = async (label: string) => { await act(async () => { fireEvent.press(screen.getByLabelText(label)) }) }

describe.each(TEMAS)('aviso de guardar antes de salir (%s)', (tema) => {
  beforeEach(() => {
    conTema(tema)
    mockResp.mockReturnValue({ width: 360, height: 800, isSmall: false, isMedium: true, isLarge: false, scale: (n: number) => n })
  })
  afterEach(() => jest.restoreAllMocks())

  it('muestra el título, desde dónde se retoma y el resumen con el monto formateado', () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones({ resumen: () => RESUMEN }))
    expect(screen.getByText(TITULO)).toBeTruthy()
    expect(screen.getByLabelText(TITULO)).toBeTruthy()
    expect(screen.getByText('Queda como borrador y lo retomás desde Ventas.')).toBeTruthy()
    expect(screen.getByText('Venta · Pedido')).toBeTruthy()
    expect(screen.getByText('Calle Falsa 123, Salta')).toBeTruthy()
    expect(screen.getByText('1 producto')).toBeTruthy()
    expect(screen.getByText('$ 750,00')).toBeTruthy()
    expect(screen.getByLabelText('Guardar borrador')).toBeTruthy()
    expect(screen.getByLabelText('Seguir editando')).toBeTruthy()
    expect(screen.getByLabelText('Descartar')).toBeTruthy()
  })

  it('el resumen es un bloque neutro sobre la hoja, con radio 12, y el cuadro del ícono también es neutro', () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones({ resumen: () => RESUMEN }))
    expect(estilo(screen.getByTestId('aviso-salida-resumen'))).toMatchObject({ backgroundColor: themeColors[tema].surfaceAlt, borderRadius: radii.tarjetaPlana })
    expect(estilo(screen.getByTestId('aviso-salida-icono')).backgroundColor).toBe(themeColors[tema].surfaceAlt)
  })

  it('«Guardar borrador» es un botón más (teal), no la marca de algo ya hecho', () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones())
    expect(estilo(screen.getByRole('button', { name: 'Guardar borrador' }))).toMatchObject({ backgroundColor: themeColors[tema].primaryBg })
  })

  it('las líneas que faltan no se muestran, y sin resumen no hay tarjeta y el subtítulo es el de siempre', () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones({ resumen: () => ({ etiqueta: 'Compra', retomaEn: 'Compras' }) }))
    expect(screen.getByText('Compra')).toBeTruthy()
    expect(screen.queryByText('$ 750,00')).toBeNull()
    expect(screen.queryByText('—')).toBeNull()
  })

  it('sin resumen: sin tarjeta y con el mensaje de siempre', () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones())
    expect(screen.queryByTestId('aviso-salida-resumen')).toBeNull()
    expect(screen.getByText('Guardamos lo que cargaste como borrador y lo retomás cuando vuelvas.')).toBeTruthy()
  })

  it('Guardar borrador: guarda y resuelve true', async () => {
    const a = acciones()
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(a)
    await tocar('Guardar borrador')
    expect(a.guardar).toHaveBeenCalledTimes(1)
    expect(a.descartar).not.toHaveBeenCalled()
    expect(r.valor).toBe(true)
    expect(screen.queryByText(TITULO)).toBeNull()
  })

  it('Descartar: descarta y resuelve true', async () => {
    const a = acciones()
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(a)
    await tocar('Descartar')
    expect(a.descartar).toHaveBeenCalledTimes(1)
    expect(a.guardar).not.toHaveBeenCalled()
    expect(r.valor).toBe(true)
  })

  it('Seguir editando y el velo: resuelven false sin tocar nada', async () => {
    const a = acciones()
    render(<AvisoGuardarAntesDeSalirHost />)
    const uno = preguntar(a)
    await tocar('Seguir editando')
    expect(uno.r.valor).toBe(false)
    const dos = preguntar(a)
    expect(screen.getByText(TITULO)).toBeTruthy()
    await act(async () => { fireEvent.press(screen.getByLabelText('Cerrar', { includeHiddenElements: true })) })
    expect(dos.r.valor).toBe(false)
    expect(a.guardar).not.toHaveBeenCalled()
    expect(a.descartar).not.toHaveBeenCalled()
  })

  it('el atrás de Android (onRequestClose) resuelve false', async () => {
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(acciones())
    await act(async () => { screen.UNSAFE_getByType(require('react-native').Modal).props.onRequestClose() })
    expect(r.valor).toBe(false)
  })

  it('si guardar falla: la hoja queda abierta con el error, sin resolver, y se puede reintentar', async () => {
    const a = acciones({ guardar: jest.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue(undefined) })
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(a)
    await tocar('Guardar borrador')
    expect(screen.getByText('No pudimos guardar el borrador. Revisá la conexión y probá de nuevo.')).toBeTruthy()
    expect(screen.getByText(TITULO)).toBeTruthy()
    expect(r.valor).toBeUndefined()
    await tocar('Guardar borrador')
    expect(a.guardar).toHaveBeenCalledTimes(2)
    expect(r.valor).toBe(true)
  })

  it('si descartar falla: error y Seguir editando resuelve false', async () => {
    const a = acciones({ descartar: jest.fn().mockRejectedValue(new Error('x')) })
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(a)
    await tocar('Descartar')
    expect(screen.getByText('No pudimos descartar el borrador. Probá de nuevo.')).toBeTruthy()
    expect(r.valor).toBeUndefined()
    await tocar('Seguir editando')
    expect(r.valor).toBe(false)
  })

  it('mientras corre una acción los botones no responden (sin doble toque)', async () => {
    let termina!: () => void
    const a = acciones({ guardar: jest.fn(() => new Promise<void>((res) => { termina = res })) })
    render(<AvisoGuardarAntesDeSalirHost />)
    const { r } = preguntar(a)
    await tocar('Guardar borrador')
    await tocar('Guardar borrador')
    await tocar('Descartar')
    expect(a.guardar).toHaveBeenCalledTimes(1)
    expect(a.descartar).not.toHaveBeenCalled()
    await act(async () => { termina() })
    expect(r.valor).toBe(true)
  })

  it('en tablet es el mismo aviso, como diálogo centrado', () => {
    mockResp.mockReturnValue({ width: 834, height: 1100, isSmall: false, isMedium: false, isLarge: true, scale: (n: number) => n })
    render(<AvisoGuardarAntesDeSalirHost />)
    preguntar(acciones({ resumen: () => RESUMEN }))
    expect(screen.getByText(TITULO)).toBeTruthy()
    expect(screen.queryByTestId('hoja-manija')).toBeNull()
  })

  it('sin anfitrión montado cae al Alert nativo', () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    void preguntarGuardarAntesDeSalir(acciones())
    expect(alerta).toHaveBeenCalledWith(TITULO, expect.any(String), expect.any(Array), expect.any(Object))
  })

  it('al desmontar el anfitrión vuelve el Alert nativo', () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    render(<AvisoGuardarAntesDeSalirHost />).unmount()
    void preguntarGuardarAntesDeSalir(acciones())
    expect(alerta).toHaveBeenCalledTimes(1)
  })
})
