import { ApiError } from '@/core/api/client'
import { clasificarFalloEntrega } from '../entrega'

const rechazo = (status: number, mensaje: string, codigo?: string, data?: unknown) =>
  new ApiError(status, mensaje, [], codigo as never, data)

describe('clasificarFalloEntrega: decide por el código del servidor, no por el texto', () => {
  it('409 ParadaYaReportada: la parada ya estaba registrada, sea cual sea el texto', () => {
    expect(clasificarFalloEntrega(rechazo(409, 'Texto cualquiera.', 'ParadaYaReportada'))).toEqual({ tipo: 'yaRegistrada', mensaje: 'Texto cualquiera.' })
  })

  it('un 409 con otro código no es "ya registrada" aunque el texto diga "ya fue reportada"', () => {
    expect(clasificarFalloEntrega(rechazo(409, 'La parada ya fue reportada.', 'Duplicado')).tipo).toBe('error')
    expect(clasificarFalloEntrega(rechazo(409, 'La parada ya fue reportada.')).tipo).toBe('error')
  })

  it('409 ClaveIdempotenciaConOtroCuerpo con lo que quedó grabado (data): ya registrada, aunque el texto diga "otra entrega"', () => {
    const r = rechazo(409, 'Texto que nombra a otra entrega.', 'ClaveIdempotenciaConOtroCuerpo', { paradaId: 'p1' })
    expect(clasificarFalloEntrega(r)).toEqual({ tipo: 'yaRegistrada', mensaje: 'Texto que nombra a otra entrega.' })
  })

  it('409 ClaveIdempotenciaConOtroCuerpo sin nada grabado en esta parada (sin data): la clave es de otra parada, sea cual sea el texto', () => {
    expect(clasificarFalloEntrega(rechazo(409, 'Texto cualquiera.', 'ClaveIdempotenciaConOtroCuerpo')).tipo).toBe('claveUsada')
    expect(clasificarFalloEntrega(rechazo(409, 'Texto cualquiera.', 'ClaveIdempotenciaConOtroCuerpo', null)).tipo).toBe('claveUsada')
  })

  it('lo que no es un 409 sigue siendo un error con el mensaje del servidor', () => {
    expect(clasificarFalloEntrega(rechazo(400, 'Falta el receptor.', 'EntregaReceptorRequerido'))).toEqual({ tipo: 'error', mensaje: 'Falta el receptor.' })
  })
})
