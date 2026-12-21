import React from 'react'
import { StyleSheet } from 'react-native'
import { screen, userEvent, waitFor, within } from '@testing-library/react-native'
import CuentasCorrientesScreen from '../../../../app/(tabs)/cuentas/index'
import { api } from '@/core/api/client'
import { formatImporte as $ } from '@/core/ui/fw'
import { AVISO_DEBO_SIN_PERMISO } from '../../../../app/(tabs)/cuentas/index'
import { clienteDeLista, conPermisos, pagina, renderConQuery } from '@/features/clientes/__testing__/ayuda'
import { estadoDeCuenta, fichaConCuentas, paginaDeMovimientos } from '../__testing__/servidor'
import { onlineManager } from '@tanstack/react-query'
import { DeudasAProveedores } from '../components/DeudasAProveedores'

const mockPush = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({}))
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }), useLocalSearchParams: () => mockParams() }))
jest.mock('@/core/ui/fw/useMenuLeading', () => ({ useMenuLeading: () => undefined }))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn() }, API_URL: '' }))
const mockHorizontal = jest.fn(() => false)
jest.mock('@/libs/useResponsive', () => ({
  useResponsive: () => ({ width: mockHorizontal() ? 1194 : 390, isTablet: mockHorizontal(), isTabletLandscape: mockHorizontal() }),
}))

const get = api.get as jest.Mock
const ESPERA = { timeout: 5000 }
jest.setTimeout(15_000)

beforeEach(() => {
  jest.clearAllMocks()
  mockParams.mockReturnValue({})
  mockHorizontal.mockReturnValue(false)
  conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_CLIENTES', canRead: true }])
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/v1/socios-comerciales?')) return pagina([clienteDeLista()], 142)
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    if (url.includes('/movimientos')) return paginaDeMovimientos([])
    return fichaConCuentas()
  })
})

it('lista la cartera por dirección y en el teléfono tocar un cliente abre su cuenta', async () => {
  renderConQuery(<CuentasCorrientesScreen />)

  await userEvent.press(await screen.findByRole('button', { name: /^Av\. del Valle 89, Chela · Kiosco Chela/ }, ESPERA))

  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/[id]', params: { id: 'c1' } })
  expect(screen.getByText('Mostrando 1 de 142')).toBeTruthy()
})

it('el resumen de la lista no repite el saldo redondeado de la tarjeta de arriba', async () => {
  get.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/v1/socios-comerciales?')) return { ...pagina([clienteDeLista()], 4), saldoTotal: 34868.5 }
    if (url.endsWith('/estado-cuenta')) return estadoDeCuenta()
    if (url.includes('/movimientos')) return paginaDeMovimientos([])
    return fichaConCuentas()
  })
  renderConQuery(<CuentasCorrientesScreen />)
  expect(await screen.findByText('Mostrando 1 de 4', {}, ESPERA)).toBeTruthy()
})

it('la segunda pestaña se llama "Deudas"', async () => {
  conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_CLIENTES', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
  renderConQuery(<CuentasCorrientesScreen />)
  expect(await screen.findByRole('radio', { name: 'Deudas' }, ESPERA)).toBeTruthy()
})

it('en tablet horizontal la cuenta se abre al costado, sin salir de la lista', async () => {
  mockHorizontal.mockReturnValue(true)
  renderConQuery(<CuentasCorrientesScreen />)

  await userEvent.press(await screen.findByRole('button', { name: /^Av\. del Valle 89/ }, ESPERA))

  expect(await screen.findByLabelText(`Cuenta TST: ${$(132020)}`, {}, ESPERA)).toBeTruthy()
  expect(mockPush).not.toHaveBeenCalled()
})

describe('R10 Cuentas corrientes: resumen y transferencia', () => {
  it('Te deben muestra el saldo total que da el servidor', async () => {
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales?') ? { ...pagina([clienteDeLista()], 142), saldoTotal: 640300 } : fichaConCuentas()))
    renderConQuery(<CuentasCorrientesScreen />)

    expect(await screen.findByLabelText(`Te deben: ${$(640300)}`, {}, ESPERA)).toBeTruthy()
  })

  it('sin saldo total no hay resumen: no se suma en el teléfono', async () => {
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    expect(screen.queryByLabelText(/^Te deben/)).toBeNull()
  })

  it('Transferencia en tablet, con MOD_PAGOS crear y leer, abre el movimiento entre cuentas propias desde la pastilla', async () => {
    mockHorizontal.mockReturnValue(true)
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }])
    renderConQuery(<CuentasCorrientesScreen />)

    await userEvent.press((await screen.findAllByRole('button', { name: 'Nueva transferencia' }, ESPERA))[0])

    expect(mockPush).toHaveBeenCalledWith('/(tabs)/tesoreria/transferencia', { dangerouslySingular: true })
    expect(screen.queryByRole('button', { name: 'Transferir' })).toBeNull()
  })

  it('Transferencia sin permiso: no hay pastilla ni botón en la barra superior (se esconde, sin motivo)', async () => {
    mockHorizontal.mockReturnValue(true)
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    expect(screen.queryByRole('button', { name: 'Nueva transferencia' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Transferir' })).toBeNull()
  })

  it('el filtro "Con deuda vencida" lo aplica el servidor', async () => {
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    await userEvent.press(screen.getByRole('button', { name: 'Con deuda vencida' }))

    await waitFor(() => expect(get.mock.calls.some(([u]) => String(u).includes('conDeudaVencida=true'))).toBe(true), ESPERA)
  })

  it('"Me deben" pide al servidor solo los clientes activos con deuda', async () => {
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    const pedidos = get.mock.calls.map(([u]) => String(u)).filter(u => u.startsWith('/api/v1/socios-comerciales?'))
    expect(pedidos.length).toBeGreaterThan(0)
    for (const u of pedidos) {
      expect(u).toContain('conDeuda=true')
      expect(u).toContain('activo=true')
    }
    expect(screen.getByText('Me deben · 142')).toBeTruthy()
  })

  it('"Me deben" sin deudores dice que nadie te debe', async () => {
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales?') ? pagina([], 0) : fichaConCuentas()))
    renderConQuery(<CuentasCorrientesScreen />)

    expect(await screen.findByText('Ningún cliente te debe.', {}, ESPERA)).toBeTruthy()
  })

  it('al cargar un cheque la lista ofrece toda la cartera, con o sin deuda', async () => {
    mockParams.mockReturnValue({ cobrar: 'cheque' })
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    const pedidos = get.mock.calls.map(([u]) => String(u)).filter(u => u.startsWith('/api/v1/socios-comerciales?'))
    expect(pedidos.length).toBeGreaterThan(0)
    expect(pedidos.some(u => u.includes('conDeuda=true'))).toBe(false)
  })
})

describe('TM9 cobro en el panel (tablet)', () => {
  it('Registrar cobro abre el cobro al costado, sin salir de la lista, y Cancelar vuelve a la cuenta', async () => {
    mockHorizontal.mockReturnValue(true)
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true, canCreate: true }])
    const anterior = get.getMockImplementation()!
    get.mockImplementation(async (url: string) => (url === '/api/v1/gastos/medios-pago' ? [{ id: 'm-tr', nombre: 'Transferencia', requiereCaja: false, esCheque: false, activo: true }] : anterior(url)))
    renderConQuery(<CuentasCorrientesScreen />)
    await userEvent.press(await screen.findByRole('button', { name: /^Av\. del Valle 89/ }, ESPERA))

    await userEvent.press(await screen.findByRole('button', { name: 'Cobrar' }, ESPERA))

    expect(await screen.findByLabelText('Monto', {}, ESPERA)).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /^Av\. del Valle 89/ })).toBeTruthy()

    await userEvent.press(screen.getByRole('button', { name: 'Volver a la cuenta' }))
    expect(await screen.findByLabelText(`Cuenta TST: ${$(132020)}`, {}, ESPERA)).toBeTruthy()
  })
})

it('en el teléfono la barra de abajo sigue a la vista en Cobros (lámina CalleMiDia)', async () => {
  renderConQuery(<CuentasCorrientesScreen />)

  expect(await screen.findByRole('button', { name: /^Av\. del Valle 89/ }, ESPERA)).toBeTruthy()
  expect(screen.getByText('Mi día')).toBeTruthy()
})

const RESUMEN_DEUDAS = { clientesConDeuda: 7, totalDeudaClientes: 640300, proveedoresConDeuda: 2, totalDeudaProveedores: 91000 }
const proveedor = (socioId: string, razonSocial: string, saldoDeuda: number, diasDeudaMasVieja: number | null = null) => ({
  socioId, razonSocial, cuit: '30-1-2', saldoDeuda, saldoTst: 0, saldoNormal: saldoDeuda, moneda: 'ARS', puedeVerCuentaCorriente: true, diasDeudaMasVieja,
})

describe('Cuentas: deudas con proveedores y clientes con deuda (MOD_PAGOS:Read)', () => {
  function servidorConDeudas(extra: Record<string, unknown> = {}) {
    const base = get.getMockImplementation()!
    get.mockImplementation(async (url: string) => {
      if (url.includes('/deudas/resumen')) return extra.resumen ?? RESUMEN_DEUDAS
      if (url.includes('/deudas/proveedores')) {
        if (extra.proveedores instanceof Error) throw extra.proveedores
        return extra.proveedores ?? {
          pagina: { page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasNextPage: false, items: [proveedor('p1', 'Molinos SA', 61000, 49), proveedor('p2', 'Lácteos SRL', 30000, 27), proveedor('p3', 'Sin fecha SA', 5, null)] },
          deudaTotal: 91000,
        }
      }
      return base(url)
    })
  }

  describe('columna de 640 en tablet (P17 A)', () => {
    const PERMISOS = [{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }]

    it.each(['Deudas', 'Debo'])('en tablet horizontal el lado "%s" pone el selector y la lista en la columna de 640', async lado => {
      mockHorizontal.mockReturnValue(true)
      conPermisos(PERMISOS)
      servidorConDeudas()
      renderConQuery(<CuentasCorrientesScreen />)
      await userEvent.press(await screen.findByRole('radio', { name: lado }, ESPERA))

      const columna = await screen.findByTestId('columna-lado-cuentas', {}, ESPERA)
      const estilo = StyleSheet.flatten(columna.props.style)
      expect(estilo.maxWidth).toBe(640)
      expect(estilo.alignSelf).toBe('center')
      expect(within(columna).getByRole('radio', { name: lado })).toBeTruthy()
    })

    it('en el teléfono no hay columna: sin ancho máximo', async () => {
      conPermisos(PERMISOS)
      servidorConDeudas()
      renderConQuery(<CuentasCorrientesScreen />)
      await userEvent.press(await screen.findByRole('radio', { name: 'Debo' }, ESPERA))

      const columna = await screen.findByTestId('columna-lado-cuentas', {}, ESPERA)
      expect(StyleSheet.flatten(columna.props.style).maxWidth).toBeUndefined()
    })

    it('en el teléfono el selector no se remonta al pasar de "Me deben" a "Deudas" (mantiene el foco de TalkBack)', async () => {
      conPermisos(PERMISOS)
      servidorConDeudas()
      renderConQuery(<CuentasCorrientesScreen />)
      const antes = await screen.findByLabelText('Lado de las cuentas', {}, ESPERA)

      await userEvent.press(screen.getByRole('radio', { name: 'Deudas' }))
      await screen.findByTestId('columna-lado-cuentas', {}, ESPERA)

      expect(screen.getByLabelText('Lado de las cuentas')).toBe(antes)
    })

    it('"Me deben" en tablet horizontal no cambia: el selector sigue en la columna de la lista, sin ancho máximo', async () => {
      mockHorizontal.mockReturnValue(true)
      conPermisos(PERMISOS)
      servidorConDeudas()
      renderConQuery(<CuentasCorrientesScreen />)

      expect(await screen.findByRole('radio', { name: 'Me deben · 142' }, ESPERA)).toBeTruthy()
      expect(StyleSheet.flatten(screen.getByTestId('columna-lado-cuentas').props.style).maxWidth).toBeUndefined()
    })
  })

  it('con MOD_PAGOS:Read el lado "Debo" lista las deudas con proveedores y el total del servidor', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas()
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    await userEvent.press(screen.getByRole('radio', { name: 'Debo' }))

    expect(await screen.findByLabelText(`Molinos SA, le debés ${$(61000)}, Vencida · 49 días`, {}, ESPERA)).toBeTruthy()
    expect(screen.getByLabelText(`Lácteos SRL, le debés ${$(30000)}, Deuda de 27 días`)).toBeTruthy()
    expect(screen.getByLabelText(`Debés: ${$(91000)}`)).toBeTruthy()
    expect(screen.queryByText('Mostrando 1 de 142')).toBeNull()
  })

  it('cada proveedor dice la antigüedad de su deuda más vieja: vencida (>30) o deuda de N días; sin dato, sin chip', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas()
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    await userEvent.press(screen.getByRole('radio', { name: 'Debo' }))

    expect(await screen.findByText('Vencida · 49 días', {}, ESPERA)).toBeTruthy()
    expect(screen.getByText('Deuda de 27 días')).toBeTruthy()
    expect(screen.queryByText(/Sin fecha SA.*días/)).toBeNull()
    expect(screen.getAllByText(/días/)).toHaveLength(2)
  })

  it('sin proveedores con deuda dice que no se le debe a nadie', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas({ proveedores: { pagina: { page: 1, totalCount: 0, totalPages: 0, hasNextPage: false, items: [] }, deudaTotal: 0 } })
    renderConQuery(<CuentasCorrientesScreen />)
    await userEvent.press(await screen.findByRole('radio', { name: 'Debo' }, ESPERA))

    expect(await screen.findByText('No le debés a ningún proveedor.', {}, ESPERA)).toBeTruthy()
  })

  it('sin conexión y sin nada guardado no dice que no se le debe a nadie: muestra "sin conexión" con Reintentar', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas({ proveedores: { pagina: { page: 1, totalCount: 0, totalPages: 0, hasNextPage: false, items: [] }, deudaTotal: 0 } })
    onlineManager.setOnline(false)
    try {
      renderConQuery(<DeudasAProveedores />)

      expect(await screen.findByText('No pudimos cargar las deudas', {}, ESPERA)).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
      expect(screen.queryByText('No le debés a ningún proveedor.')).toBeNull()
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('si el servidor falla muestra el error, no una lista vacía', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas({ proveedores: new Error('El servidor no respondió.') })
    renderConQuery(<CuentasCorrientesScreen />)
    await userEvent.press(await screen.findByRole('radio', { name: 'Debo' }, ESPERA))

    expect(await screen.findByText('El servidor no respondió.', {}, ESPERA)).toBeTruthy()
  })

  it('sin MOD_PAGOS:Read avisa y no pide las deudas', async () => {
    servidorConDeudas()
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', {}, ESPERA)

    await userEvent.press(screen.getByRole('radio', { name: 'Debo' }))

    expect(screen.getByText(AVISO_DEBO_SIN_PERMISO)).toBeTruthy()
    expect(get.mock.calls.some(([u]) => String(u).includes('/deudas/'))).toBe(false)
  })

  it('Te deben suma la cantidad de clientes con deuda del resumen', async () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }, { module: 'MOD_PAGOS', canRead: true }])
    servidorConDeudas()
    const base = get.getMockImplementation()!
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales?') ? { ...pagina([clienteDeLista()], 142), saldoTotal: 640300 } : base(url)))
    renderConQuery(<CuentasCorrientesScreen />)

    expect(await screen.findByLabelText(`Te deben: ${$(640300)}, 7 clientes con deuda`, {}, ESPERA)).toBeTruthy()
  })

  it('sin MOD_PAGOS:Read Te deben no muestra clientes con deuda', async () => {
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales?') ? { ...pagina([clienteDeLista()], 142), saldoTotal: 640300 } : fichaConCuentas()))
    renderConQuery(<CuentasCorrientesScreen />)

    expect(await screen.findByLabelText(`Te deben: ${$(640300)}`, {}, ESPERA)).toBeTruthy()
  })
})

it('llegando desde Tesorería con "Cargar un cheque", tocar un cliente abre su cobro con el cheque como medio', async () => {
  mockParams.mockReturnValue({ cobrar: 'cheque' })
  renderConQuery(<CuentasCorrientesScreen />)

  expect(await screen.findByText('Elegí el cliente que te dio el cheque.', {}, ESPERA)).toBeTruthy()
  await userEvent.press(await screen.findByRole('button', { name: /^Av\. del Valle 89, Chela · Kiosco Chela/ }, ESPERA))

  expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/cuentas/cobro', params: { socioId: 'c1', medio: 'cheque' } })
})

describe('Me deben: antigüedad de la deuda más vieja', () => {
  const conDias = (diasDeudaMasVieja: number | null) =>
    get.mockImplementation(async (url: string) => (url.startsWith('/api/v1/socios-comerciales?') ? pagina([clienteDeLista({ diasDeudaMasVieja })], 1) : fichaConCuentas()))

  it('un cliente con deuda de 49 días muestra "Vencida · 49 días" y la dice en la etiqueta de la fila', async () => {
    conDias(49)
    renderConQuery(<CuentasCorrientesScreen />)

    expect(await screen.findByText('Vencida · 49 días', {}, ESPERA)).toBeTruthy()
    expect(await screen.findByRole('button', { name: /, Vencida · 49 días$/ }, ESPERA)).toBeTruthy()
  })

  it('un cliente sin días de deuda (null) no muestra chip', async () => {
    conDias(null)
    renderConQuery(<CuentasCorrientesScreen />)

    await screen.findByRole('button', { name: /^Av\. del Valle 89/ }, ESPERA)
    expect(screen.queryByText(/Vencida ·|Deuda de/)).toBeNull()
  })
})

describe('encabezado de Cuentas en tablet horizontal (P17 A, MP-29)', () => {
  it('el selector, el resumen y el buscador van dentro de la columna de la lista', async () => {
    mockHorizontal.mockReturnValue(true)
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', undefined, ESPERA)
    const lista = within(screen.getByTestId('two-pane-list'))
    expect(lista.getByRole('radio', { name: /Me deben/ })).toBeTruthy()
    expect(lista.getByText('Con deuda vencida')).toBeTruthy()
  })

  it('en el teléfono el encabezado sigue arriba de la lista, fuera de ella', async () => {
    renderConQuery(<CuentasCorrientesScreen />)
    await screen.findByText('Mostrando 1 de 142', undefined, ESPERA)
    expect(screen.getByRole('radio', { name: /Me deben/ })).toBeTruthy()
    expect(within(screen.getByTestId('two-pane-list')).queryByRole('radio', { name: /Me deben/ })).toBeNull()
  })
})
