import { storage } from '@/core/utils/storage'
import { logger } from '@/core/utils/logger'
import { encolarAccion, leerCola, type DatosAccion } from '../colaConsola'

/**
 * MF-02 = MR-05 (audit 11): an entry of the driver's queue that this version cannot read (saved by another version,
 * before or after an OTA) is not dropped in silence on the next write: it is backed up aside and a warning is logged.
 */
const USUARIO = 'u1'
const COLA = `consola-sin-senal:${USUARIO}`
const ROTAS = `${COLA}:rotas`
const entrega: DatosAccion = {
  tipo: 'entrega', clave: 'k-1', hojaDeRutaId: 'h1', paradaId: 'p1', clienteNombre: 'Almacén Don Pepe',
  cuerpo: { claveIdempotencia: 'k-1', nombreReceptor: 'Marta' }, cobrado: 160000, conDevolucion: false,
} as DatosAccion

let aviso: jest.SpyInstance
beforeEach(() => {
  storage.remove(COLA)
  storage.remove(ROTAS)
  aviso = jest.spyOn(logger, 'warn').mockImplementation(() => {})
})
afterEach(() => aviso.mockRestore())

describe('console queue: what it cannot read is backed up, not lost', () => {
  it('an entry of an unknown type is kept aside with a warning; the valid ones keep going', () => {
    const deOtraVersion = { tipo: 'entregaParcial', clave: 'k-9', hojaDeRutaId: 'h1', paradaId: 'p9', encoladaEn: 1, cuerpo: {}, estado: { tipo: 'esperando', intentos: 0 } }
    storage.set(COLA, JSON.stringify([deOtraVersion]))
    encolarAccion(USUARIO, entrega, 2)
    expect(leerCola(USUARIO).map((a) => a.clave)).toEqual(['k-1'])
    expect(JSON.parse(storage.getString(ROTAS) ?? '[]')).toEqual([deOtraVersion])
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('consola'), { cantidad: 1 })
  })

  it('a queue text that is not JSON is backed up whole', () => {
    storage.set(COLA, '{no es json')
    encolarAccion(USUARIO, entrega, 2)
    expect(JSON.parse(storage.getString(ROTAS) ?? '[]')).toEqual(['{no es json'])
    expect(leerCola(USUARIO)).toHaveLength(1)
  })

  it('earlier backups are kept when more broken entries appear', () => {
    storage.set(ROTAS, JSON.stringify(['vieja']))
    storage.set(COLA, JSON.stringify([42]))
    encolarAccion(USUARIO, entrega, 2)
    expect(JSON.parse(storage.getString(ROTAS) ?? '[]')).toEqual(['vieja', 42])
  })

  it('a readable queue backs up nothing and warns nothing', () => {
    encolarAccion(USUARIO, entrega, 2)
    encolarAccion(USUARIO, { ...entrega, clave: 'k-2', paradaId: 'p2' } as DatosAccion, 3)
    expect(storage.getString(ROTAS)).toBeUndefined()
    expect(aviso).not.toHaveBeenCalled()
  })
})
