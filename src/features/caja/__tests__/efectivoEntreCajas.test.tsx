import React from 'react'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, userEvent } from '@testing-library/react-native'
import { api, ApiError } from '@/core/api/client'
import { conTema } from '@/core/ui/fw/__testing__/tema'
import { conPermisos, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { EnviarEfectivo } from '../components/EnviarEfectivo'
import { EfectivoEntreCajas } from '../components/EfectivoEntreCajas'
import { FilaDeTransferencia } from '../components/FilaDeTransferencia'

jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }))
jest.mock('@/core/api/client', () => ({ ...jest.requireActual('@/core/api/client'), api: { get: jest.fn(), post: jest.fn() }, API_URL: '' }))
jest.mock('@/features/deposito-sesion', () => ({ ...jest.requireActual('@/features/deposito-sesion'), useDepositoParaRegistrar: () => 'dep-a' }))

const get = api.get as jest.Mock
const post = api.post as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

const enTransito = (extra = {}) => ({
  id: 't1', estado: 'EnTransito', cuenta: 'Normal', montoAmount: 5000, moneda: 'ARS',
  depositoOrigenId: 'dep-b', depositoOrigenNombre: 'Central', depositoDestinoId: 'dep-a', depositoDestinoNombre: 'Sucursal',
  enviadaPorNombre: 'Ema', enviadaEn: '2026-12-20T10:00:00Z', ...extra,
})
const cajaCerrada = () => new ApiError(409, 'cerrada', undefined, 'CajaCerrada')

const MODULOS = [{ module: 'MOD_PAGOS', canRead: true, canCreate: true, canUpdate: true }]
const OPERA = [...MODULOS, { module: 'CAP_OPERAR_CAJA', canRead: true }]
const conUsuario = (permisos: Parameters<typeof conPermisos>[0] = OPERA) => conPermisos(permisos)

describe.each(['light', 'dark'] as const)('Efectivo entre cajas (%s)', (tema) => {
  beforeEach(() => {
    conTema(tema)
    jest.clearAllMocks()
    get.mockImplementation(async (url: string) => {
      if (url.includes('/transferencias/destinos')) return [{ depositoId: 'dep-b', nombre: 'Central' }]
      if (url.includes('/transferencias')) return [enTransito()]
      return null
    })
  })

  it('sin CAP_OPERAR_CAJA no pide nada y muestra "sin permiso"', async () => {
    conUsuario(MODULOS)
    renderConQuery(<EfectivoEntreCajas />)
    expect(await screen.findByText('No podés operar la caja')).toBeTruthy()
    expect(get).not.toHaveBeenCalled()
  })

  it('con datos lista el envío en tránsito con Recibir y Rechazar', async () => {
    conUsuario()
    renderConQuery(<EfectivoEntreCajas />)
    expect(await screen.findByText('Central → Sucursal', {}, ESPERA)).toBeTruthy()
    expect(screen.getByLabelText('Recibir')).toBeTruthy()
    expect(screen.getByLabelText('Rechazar')).toBeTruthy()
  })

  it('vacío: avisa que no hay efectivo en tránsito', async () => {
    conUsuario()
    get.mockImplementation(async () => [])
    renderConQuery(<EfectivoEntreCajas />)
    expect(await screen.findByText('No hay efectivo en tránsito desde ni hacia tu depósito.', {}, ESPERA)).toBeTruthy()
  })

  it('error: ofrece Reintentar', async () => {
    conUsuario()
    get.mockRejectedValue(new Error('boom'))
    renderConQuery(<EfectivoEntreCajas />)
    expect(await screen.findByText('Reintentar', {}, ESPERA)).toBeTruthy()
  })

  it('recibir con la caja cerrada (409 CajaCerrada) explica que sigue en tránsito', async () => {
    conUsuario()
    post.mockRejectedValue(cajaCerrada())
    renderConQuery(<EfectivoEntreCajas />)
    await userEvent.press(await screen.findByLabelText('Recibir', {}, ESPERA))
    expect(await screen.findByText(/caja de tu depósito tiene que estar abierta para recibir/, {}, ESPERA)).toBeTruthy()
    expect(screen.getByText(/Sigue en tránsito/)).toBeTruthy()
  })

  it('rechazar pide un motivo y con la caja cerrada explica que el efectivo sigue en tránsito', async () => {
    conUsuario()
    post.mockRejectedValue(cajaCerrada())
    renderConQuery(<EfectivoEntreCajas />)
    await userEvent.press(await screen.findByLabelText('Rechazar', {}, ESPERA))
    await userEvent.press(screen.getByLabelText('Confirmar rechazo'))
    expect(await screen.findByText('Contá por qué lo rechazás.')).toBeTruthy()
    expect(post).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Motivo del rechazo'), 'No lo esperaba')
    await userEvent.press(screen.getByLabelText('Confirmar rechazo'))
    expect(await screen.findByText(/caja del depósito de origen tiene que estar abierta/, {}, ESPERA)).toBeTruthy()
    expect(post.mock.calls[0][1]).toMatchObject({ motivo: 'No lo esperaba' })
  })
})

describe.each(['light', 'dark'] as const)('Fila de transferencia: cancelar (%s)', (tema) => {
  beforeEach(() => { conTema(tema); jest.clearAllMocks(); conUsuario() })

  it('cancelar con la caja de origen cerrada muestra el mensaje claro', async () => {
    post.mockRejectedValue(cajaCerrada())
    renderConQuery(<FilaDeTransferencia transferencia={enTransito({ depositoOrigenId: 'dep-a', depositoDestinoId: 'dep-b' }) as never} esOrigen esDestino={false} />)
    await userEvent.press(screen.getByLabelText('Cancelar envío'))
    expect(await screen.findByText(/caja del depósito de origen tiene que estar abierta/, {}, ESPERA)).toBeTruthy()
  })
})

describe.each(['light', 'dark'] as const)('Fila de transferencia: quien envía no recibe (%s)', (tema) => {
  beforeEach(() => { conTema(tema); jest.clearAllMocks(); conUsuario() })

  it('si el usuario de la sesión la envió, no ofrece Recibir pero sí Rechazar', () => {
    renderConQuery(<FilaDeTransferencia transferencia={enTransito({ enviadaPorUsuarioId: 'u1' }) as never} esDestino esOrigen={false} />)
    expect(screen.queryByLabelText('Recibir')).toBeNull()
    expect(screen.getByLabelText('Rechazar')).toBeTruthy()
  })

  it('si la envió otra persona, ofrece Recibir', () => {
    renderConQuery(<FilaDeTransferencia transferencia={enTransito({ enviadaPorUsuarioId: 'u2' }) as never} esDestino esOrigen={false} />)
    expect(screen.getByLabelText('Recibir')).toBeTruthy()
  })

  it('si el servidor devuelve TransferenciaEfectivoMismoUsuario, muestra su mensaje', async () => {
    post.mockRejectedValue(new ApiError(400, 'No podés recibir una transferencia que mandaste vos.', undefined, 'TransferenciaEfectivoMismoUsuario'))
    renderConQuery(<FilaDeTransferencia transferencia={enTransito({ enviadaPorUsuarioId: 'u2' }) as never} esDestino esOrigen={false} />)
    await userEvent.press(screen.getByLabelText('Recibir'))
    expect(await screen.findByText('No podés recibir una transferencia que mandaste vos.', {}, ESPERA)).toBeTruthy()
  })
})

describe('Efectivo entre cajas sin señal', () => {
  const NO_HAY_SENAL = /no hay señal|sin conexión/i
  beforeEach(() => {
    conTema('light')
    jest.clearAllMocks()
    conUsuario()
    get.mockImplementation(async () => [])
    act(() => onlineManager.setOnline(false))
  })
  afterEach(() => { act(() => onlineManager.setOnline(true)) })

  it('sin nada guardado lo dice: ni "no hay efectivo" ni "abrí la caja", y carga solo al volver', async () => {
    renderConQuery(<EfectivoEntreCajas />)
    expect((await screen.findAllByText(NO_HAY_SENAL, {}, ESPERA)).length).toBeGreaterThan(0)
    expect(screen.getByText('Reintentar')).toBeTruthy()
    expect(screen.queryByText('No hay efectivo en tránsito desde ni hacia tu depósito.')).toBeNull()
    expect(screen.queryByText('Abrí la caja de tu depósito para enviar efectivo a otro.')).toBeNull()
    await act(async () => { onlineManager.setOnline(true) })
    expect(await screen.findByText('No hay efectivo en tránsito desde ni hacia tu depósito.', {}, ESPERA)).toBeTruthy()
  })

  it('con un error del servidor los destinos muestran el mismo texto de siempre', async () => {
    act(() => onlineManager.setOnline(true))
    get.mockRejectedValue(new ApiError(500, 'boom'))
    renderConQuery(<EnviarEfectivo cajaId="c1" depositoOrigenId="dep-a" />)
    expect(await screen.findByText('No se pudieron cargar los depósitos. Tirá para actualizar e intentá de nuevo.', {}, ESPERA)).toBeTruthy()
  })

  it('los depósitos de destino dicen que no hay señal', async () => {
    renderConQuery(<EnviarEfectivo cajaId="c1" depositoOrigenId="dep-a" />)
    expect(await screen.findByText(NO_HAY_SENAL, {}, ESPERA)).toBeTruthy()
  })
})
