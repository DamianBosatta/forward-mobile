import { Alert } from 'react-native'
import { preguntarGuardarAntesDeSalir, registrarAnfitrionDeAviso, type AccionesDeBorrador } from '../salidaConTrabajo'

const acciones = (extra: Partial<AccionesDeBorrador> = {}): AccionesDeBorrador => ({ guardar: jest.fn(), descartar: jest.fn(), ...extra })

describe('salir sin preguntar: la pantalla dice que no hay nada que guardar (borradores en cero, S5)', () => {
  let alerta: jest.SpyInstance
  let soltar: () => void = () => undefined
  beforeEach(() => { alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined) })
  afterEach(() => { soltar(); soltar = () => undefined; jest.restoreAllMocks() })

  it.each([['con la hoja de la app', true], ['con el Alert nativo', false]])('%s: si la pantalla lo resuelve, se sale sin aviso', async (_, conAnfitrion) => {
    const anfitrion = jest.fn()
    if (conAnfitrion) soltar = registrarAnfitrionDeAviso(anfitrion)
    const a = acciones({ salirSinPreguntar: jest.fn(() => true) })
    await expect(preguntarGuardarAntesDeSalir(a)).resolves.toBe(true)
    expect(anfitrion).not.toHaveBeenCalled()
    expect(alerta).not.toHaveBeenCalled()
    expect(a.guardar).not.toHaveBeenCalled()
    expect(a.descartar).not.toHaveBeenCalled()
  })

  it.each([['dice que no', { salirSinPreguntar: () => false }], ['no lo declara (compras, cobros, transferencias)', {}]])('si la pantalla %s, pregunta como siempre', (_, extra) => {
    void preguntarGuardarAntesDeSalir(acciones(extra))
    expect(alerta).toHaveBeenCalledTimes(1)
  })
})
