/**
 * Bloque 9A, fase 4.6 — Mi cuenta (lámina MiCuenta). Reemplaza a "Sesiones y accesos"
 * (app/security.tsx), que mostraba estados de seguridad inventados y no tenía cómo volver.
 */
import React from 'react'
import fs from 'fs'
import path from 'path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Alert } from 'react-native'
import { act, fireEvent, render, screen, userEvent, waitFor, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { cerrarSesion as cerrarSesionEnElTelefono } from '@/features/auth/lib/cerrarSesion'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { themeColors } from '@/libs/theme'
import PerfilScreen from '../../../../app/(tabs)/perfil'

const mockPost = jest.fn()
const mockGet = jest.fn()
const mockDelete = jest.fn()
jest.mock('@/core/api/client', () => ({
  API_URL: 'https://api.forward-gestion.com.ar',
  ENV_PROD: 'https://api.forward-gestion.com.ar', ENV_LOCAL: 'http://local',
  setApiUrl: jest.fn(),
  api: {
    post: (url: string, body: unknown) => mockPost(url, body),
    get: (url: string) => mockGet(url),
    delete: (url: string) => mockDelete(url),
  },
}))
const mockBajaPush = jest.fn()
jest.mock('@/features/notificaciones', () => ({
  ...jest.requireActual('@/features/notificaciones'),
  darDeBajaPushAntesDeSalir: () => mockBajaPush(),
}))
const mockReplace = jest.fn()
const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace }) }))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.4.0' } } }))
const mockBuild: { nativeBuildVersion: string | null } = { nativeBuildVersion: '12' }
jest.mock('expo-application', () => ({ get nativeBuildVersion() { return mockBuild.nativeBuildVersion } }))
const mockUpdates: { isEnabled: boolean; isEmbeddedLaunch: boolean; updateId: string | null; createdAt: Date | null } = {
  isEnabled: false, isEmbeddedLaunch: true, updateId: null, createdAt: null,
}
jest.mock('expo-updates', () => ({
  get isEnabled() { return mockUpdates.isEnabled },
  get isEmbeddedLaunch() { return mockUpdates.isEmbeddedLaunch },
  get updateId() { return mockUpdates.updateId },
  get createdAt() { return mockUpdates.createdAt },
}))
const mockHuella = { disponible: true, prendida: true }
const mockApagar = jest.fn()
const mockActivar = jest.fn()
jest.mock('@/features/auth/utils/biometrics', () => ({
  isBiometricsAvailable: async () => mockHuella.disponible,
  isBiometricLoginEnabled: async () => mockHuella.prendida,
  forgetBiometricLogin: async () => {},
}))
jest.mock('@/features/auth/lib/permisoDeHuella', () => ({
  apagarHuella: (u: string) => mockApagar(u),
  activarHuella: (c: unknown) => mockActivar(c),
}))
jest.mock('expo-router/react-navigation', () => ({ useNavigation: () => ({ dispatch: jest.fn() }), DrawerActions: { openDrawer: jest.fn() } }))
jest.mock('@/libs/useResponsive', () => ({ useResponsive: () => ({ width: 390, isTablet: false, isTabletLandscape: false, isLarge: false }) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: { impact: jest.fn(), notification: jest.fn() } }))
jest.mock('@/core/ui', () => {
  const { Pressable, Text } = require('react-native')
  return {
    ConfirmModal: ({ visible, confirmLabel, onConfirm }: { visible: boolean; confirmLabel: string; onConfirm: () => void }) =>
      visible ? <Pressable accessibilityRole="button" accessibilityLabel={`Confirmar: ${confirmLabel}`} onPress={onConfirm}><Text>{confirmLabel}</Text></Pressable> : null,
  }
})

function usuario(extra: object = {}) {
  useAuthStore.setState({
    isAuthenticated: true,
    user: { id: 'u1', username: 'eparraquini', email: 'ep@forward.com.ar', nombre: 'Emanuel', apellido: 'Parraquini', roles: ['Vendedor'], permissions: [], ...extra },
  } as never)
}

function pintar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={qc}><PerfilScreen /></QueryClientProvider>)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPost.mockResolvedValue(true)
  mockGet.mockReset().mockResolvedValue([])
  mockDelete.mockResolvedValue(undefined)
  mockBajaPush.mockResolvedValue(undefined)
  mockApagar.mockResolvedValue(undefined)
  mockActivar.mockResolvedValue({ activada: true })
  mockHuella.disponible = true
  mockHuella.prendida = true
  mockBuild.nativeBuildVersion = '12'
  Object.assign(mockUpdates, { isEnabled: false, isEmbeddedLaunch: true, updateId: null, createdAt: null })
  ;(globalThis as { __DEV__?: boolean }).__DEV__ = true
})

describe('Mi cuenta reducida (bloque 12, T2: R15 y reglas mobile §14)', () => {
  it('la cabecera muestra el nombre, el rol y el usuario', () => {
    usuario()
    pintar()
    expect(screen.getByText('Emanuel Parraquini')).toBeTruthy()
    expect(screen.getByText('Vendedor · eparraquini')).toBeTruthy()
  })

  it('la franja de identidad suma el correo en su propia línea', () => {
    usuario()
    pintar()
    expect(screen.getByText('ep@forward.com.ar')).toBeTruthy()
  })

  it('la huella dice su estado en palabras debajo del nombre', async () => {
    usuario()
    pintar()
    expect(await screen.findByText('Prendida')).toBeTruthy()
    await userEvent.press(screen.getByRole('switch', { name: 'Entrar con huella' }))
    expect(await screen.findByText('Apagada')).toBeTruthy()
  })

  it('debajo de "Cerrar sesión" dice con qué se vuelve a entrar: con la huella prendida, también con ella', async () => {
    usuario()
    pintar()
    expect(await screen.findByText(/Para volver a entrar vas a poder usar tu huella o tu contraseña\.$/)).toBeTruthy()
    await userEvent.press(screen.getByRole('switch', { name: 'Entrar con huella' }))
    expect(await screen.findByText(/Para volver a entrar vas a necesitar tu usuario y tu contraseña\.$/)).toBeTruthy()
  })

  it('agrupa las filas con encabezados: Seguridad, En este equipo y Equipo (solo con permiso)', () => {
    usuario({ permissions: [{ module: 'MOD_USUARIOS', canRead: true }] })
    pintar()
    for (const t of ['Seguridad', 'En este equipo', 'Equipo']) expect(screen.getByRole('header', { name: t })).toBeTruthy()
  })

  it('apagar "Entrar con huella" borra el permiso y avisa que puede pedir la contraseña', async () => {
    mockApagar.mockResolvedValue('anulada')
    usuario()
    pintar()
    const huella = await screen.findByRole('switch', { name: 'Entrar con huella' })
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Entrar con huella' }).props.accessibilityState.checked).toBe(true))
    await userEvent.press(huella)
    expect(mockApagar).toHaveBeenCalledWith('eparraquini')
    expect(await screen.findByText('Huella apagada. Si entraste con tu huella, en un rato te vamos a pedir la contraseña.')).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Entrar con huella' }).props.accessibilityState.checked).toBe(false))
  })

  describe('prender la huella', () => {
    const interruptor = () => screen.getByRole('switch', { name: 'Entrar con huella' })
    const abrirHoja = async () => {
      mockHuella.prendida = false
      usuario()
      pintar()
      await waitFor(() => expect(interruptor().props.accessibilityState.checked).toBe(false))
      await userEvent.press(interruptor())
    }
    const activar = () => screen.getByRole('button', { name: 'Activar huella' })

    it('pide la contraseña, la activa en el momento y lo dice', async () => {
      await abrirHoja()
      expect(mockActivar).not.toHaveBeenCalled()
      expect(activar()).toBeDisabled()
      fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secreta123')
      await userEvent.press(activar())
      expect(mockActivar).toHaveBeenCalledWith({ usuario: 'eparraquini', password: 'secreta123' })
      expect(await screen.findByText('Listo: la próxima vez podés entrar con tu huella.')).toBeTruthy()
      expect(interruptor().props.accessibilityState.checked).toBe(true)
      expect(screen.queryByLabelText('Contraseña')).toBeNull()
    })

    it('si el servidor no da el permiso, dice por qué y queda apagada', async () => {
      mockActivar.mockResolvedValue({ activada: false, motivo: 'La contraseña no es correcta o la cuenta está bloqueada.' })
      await abrirHoja()
      fireEvent.changeText(screen.getByLabelText('Contraseña'), 'otra')
      await userEvent.press(activar())
      expect(await screen.findByText('La contraseña no es correcta o la cuenta está bloqueada.')).toBeTruthy()
      await userEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
      expect(interruptor().props.accessibilityState.checked).toBe(false)
    })

    it('cancelar olvida la contraseña escrita y no pide nada al servidor', async () => {
      await abrirHoja()
      fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secreta123')
      await userEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
      expect(mockActivar).not.toHaveBeenCalled()
      await userEvent.press(interruptor())
      expect(screen.getByLabelText('Contraseña').props.value).toBe('')
    })
  })

  it('sin huella en el teléfono no ofrece el interruptor', async () => {
    mockHuella.disponible = false
    usuario()
    pintar()
    await waitFor(() => expect(screen.queryByRole('switch', { name: 'Entrar con huella' })).toBeNull())
  })

  it('"Avisos en este equipo" lleva a las preferencias de avisos', async () => {
    usuario()
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Avisos en este equipo' }))
    expect(mockPush).toHaveBeenCalledWith('/avisos/preferencias')
  })

  it('"Cambiar contraseña" lleva a su propia pantalla y el formulario ya no está acá', async () => {
    usuario()
    pintar()
    expect(screen.queryByLabelText('Contraseña actual')).toBeNull()
    await userEvent.press(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(mockPush).toHaveBeenCalledWith('/perfil/clave')
  })

  it('"Usuarios" (solo consulta) aparece solo con MOD_USUARIOS:Read y lleva a la lista', async () => {
    usuario({ permissions: [{ module: 'MOD_USUARIOS', canRead: true }] })
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Usuarios' }))
    expect(mockPush).toHaveBeenCalledWith('/perfil/usuarios')
  })

  it('sin MOD_USUARIOS:Read no se ofrece "Usuarios"', () => {
    usuario({ permissions: [{ module: 'MOD_VENTAS', canRead: true }] })
    pintar()
    expect(screen.queryByRole('button', { name: 'Usuarios' })).toBeNull()
  })

  it('no muestra las sesiones abiertas (quedan en la web)', () => {
    usuario()
    pintar()
    expect(screen.queryByText(/Sesiones abiertas/i)).toBeNull()
    expect(mockGet).not.toHaveBeenCalledWith('/api/v1/Sessions')
  })

  it('dice la versión, el build y a qué servidor está conectada (expo-updates apagado, como en Expo Go)', () => {
    usuario()
    pintar()
    expect(screen.getByText('Forward Mobile 1.4.0 (build 12) · conectado a producción')).toBeTruthy()
    expect(screen.queryByText(/^Actualización /)).toBeNull()
  })

  it('sin número de build muestra solo la versión', () => {
    mockBuild.nativeBuildVersion = null
    usuario()
    pintar()
    expect(screen.getByText('Forward Mobile 1.4.0 · conectado a producción')).toBeTruthy()
  })

  it('con una actualización OTA corriendo muestra su id corto y su día', () => {
    Object.assign(mockUpdates, {
      isEnabled: true, isEmbeddedLaunch: false,
      updateId: 'a1b2c3d4-e5f6-7890-abcd-ef0123456789', createdAt: new Date('2026-11-02T15:00:00Z'),
    })
    usuario()
    pintar()
    expect(screen.getByText('Forward Mobile 1.4.0 (build 12) · conectado a producción')).toBeTruthy()
    expect(screen.getByText('Actualización a1b2c3d4 del 02/11/2026')).toBeTruthy()
  })

  it('con el bundle que vino en el build no muestra línea de actualización', () => {
    Object.assign(mockUpdates, { isEnabled: true, isEmbeddedLaunch: true, updateId: 'e0e0e0e0-0000', createdAt: new Date('2026-11-02T15:00:00Z') })
    usuario()
    pintar()
    expect(screen.queryByText(/^Actualización /)).toBeNull()
  })

  it('en las builds que van a los teléfonos no hay selector de servidor', () => {
    ;(globalThis as { __DEV__?: boolean }).__DEV__ = false
    usuario()
    pintar()
    expect(screen.queryByLabelText('Servidor')).toBeNull()
  })
})

describe('Mi cuenta', () => {
  it('muestra los datos del usuario, conserva el tema y siempre hay forma de salir de la pantalla', () => {
    usuario()
    pintar()
    expect(screen.getByText('Emanuel Parraquini')).toBeTruthy()
    expect(screen.getByLabelText('Tema')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeTruthy()
  })

  it('no muestra el puesto, aunque llegara (decisión del dueño del 16-10: "Sacarlo de la pantalla")', () => {
    usuario({ puesto: 'Depósito' })
    pintar()
    expect(screen.queryByText(/Puesto|Depósito/)).toBeNull()
  })

  it('no muestra estados de seguridad inventados y la pantalla vieja ya no existe', () => {
    usuario()
    pintar()
    expect(screen.queryByText(/MFA|Biométrica|meses|Alertas de Inicio/i)).toBeNull()
    expect(fs.existsSync(path.join(__dirname, '../../../../app/security.tsx'))).toBe(false)
  })

  it('cerrar sesión revoca las sesiones en el servidor y sale, aunque el servidor no responda', async () => {
    usuario()
    mockPost.mockRejectedValueOnce(new Error('sin señal'))
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Sessions/logout', {})
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it('si el servidor no pudo cerrar las demás sesiones, sale igual pero lo dice', async () => {
    usuario()
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockPost.mockRejectedValueOnce(new Error('sin señal'))
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(alerta).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('no se pudo cerrar en los demás dispositivos'))
  })

  it('si el servidor cerró las sesiones, no hay aviso de falla', async () => {
    usuario()
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockPost.mockResolvedValueOnce(true)
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(alerta).not.toHaveBeenCalled()
  })

  it('cerrar sesión da de baja el celular para push antes de revocar la sesión en el servidor', async () => {
    usuario()
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockBajaPush).toHaveBeenCalledTimes(1)
    expect(mockBajaPush.mock.invocationCallOrder[0]).toBeLessThan(mockPost.mock.invocationCallOrder[0])
  })

  it('cambiar de servidor también da de baja el push antes de revocar la sesión', async () => {
    usuario()
    pintar()
    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockBajaPush.mock.invocationCallOrder[0]).toBeLessThan(mockPost.mock.invocationCallOrder[0])
  })

  // Un 401 de fondo mientras el servidor revoca cerraría la sesión como forzada: sin permiso de origen, la huella queda.
  it('cambiar de servidor suelta el permiso de huella de la sesión antes de revocar', async () => {
    usuario()
    useAuthStore.setState({ permisoDeOrigen: 'p-1' })
    const alRevocar: (string | null)[] = []
    mockPost.mockImplementationOnce(async () => { alRevocar.push(useAuthStore.getState().permisoDeOrigen); return true })
    pintar()
    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(alRevocar).toEqual([null])
  })

  describe('si la sesión se cierra sola mientras sale y otra persona entra', () => {
    const CAMINOS: [string, () => Promise<void>][] = [
      ['cerrar sesión', async () => {
        await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
        await userEvent.press(screen.getByTestId('confirmar-cerrar-sesion'))
      }],
      ['cambiar de servidor', async () => {
        await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
        await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))
      }],
    ]
    const entraOtraPersona = async () => {
      await act(async () => { await cerrarSesionEnElTelefono() })
      act(() => { useAuthStore.setState({ isAuthenticated: true, accessToken: 'tokB', user: { id: 'u2', username: 'beto', permissions: [] } } as never) })
    }
    const sigueLaOtra = () => {
      expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, accessToken: 'tokB', user: { id: 'u2' } })
      expect(jest.requireMock('@/core/api/client').setApiUrl).not.toHaveBeenCalled()
      expect(mockReplace).not.toHaveBeenCalled()
    }

    it.each(CAMINOS)('%s, esperando al servidor: no cierra la sesión nueva ni le cambia el servidor', async (_camino, salir) => {
      usuario()
      let terminar: (v: boolean) => void = () => {}
      mockPost.mockReturnValueOnce(new Promise<boolean>((r) => { terminar = r }))
      pintar()
      await salir()
      await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1))
      await entraOtraPersona()
      await act(async () => { terminar(true) })
      sigueLaOtra()
      // Lo que quedó a medias no deja trabado el botón de la sesión nueva.
      expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeEnabled()
    })

    it.each(CAMINOS)('%s, esperando la baja del push: tampoco la revoca en el servidor', async (_camino, salir) => {
      usuario()
      let terminar: () => void = () => {}
      mockBajaPush.mockReturnValueOnce(new Promise<void>((r) => { terminar = r }))
      pintar()
      await salir()
      await waitFor(() => expect(mockBajaPush).toHaveBeenCalledTimes(1))
      await entraOtraPersona()
      await act(async () => { terminar() })
      expect(mockPost).not.toHaveBeenCalled()
      sigueLaOtra()
    })
  })

  it('el texto no promete cerrar la web al instante', () => {
    usuario()
    pintar()
    expect(screen.queryByText(/la web incluida/)).toBeNull()
    expect(screen.getByText(/en la web puede seguir abierta unos minutos/)).toBeTruthy()
  })

  it('cambiar de servidor también revoca las sesiones en el servidor de origen antes de salir', async () => {
    usuario()
    mockPost.mockResolvedValueOnce(true)
    pintar()
    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockPost).toHaveBeenCalledWith('/api/v1/Sessions/logout', {})
  })

  it('cambiar de servidor cierra la confirmación antes de esperar al servidor y un segundo toque no repite el logout', async () => {
    usuario()
    let terminar: (v: boolean) => void = () => {}
    mockPost.mockReturnValueOnce(new Promise<boolean>((r) => { terminar = r }))
    pintar()
    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    const confirmar = screen.getByLabelText('Confirmar: Cambiar y salir')
    fireEvent.press(confirmar)
    fireEvent.press(confirmar) // segundo toque sobre la misma confirmación

    // El logout todavía no terminó y la confirmación ya no está.
    expect(screen.queryByLabelText('Confirmar: Cambiar y salir')).toBeNull()
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1))
    terminar(true)
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    expect(mockPost).toHaveBeenCalledTimes(1)
  })

  it('si cambiar la URL falla, avisa y libera el cerrojo: se puede volver a intentar', async () => {
    usuario()
    const setApiUrl = jest.requireMock('@/core/api/client').setApiUrl as jest.Mock
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    mockPost.mockResolvedValue(true)
    setApiUrl.mockRejectedValueOnce(new Error('disco lleno'))
    pintar()

    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))
    await waitFor(() => expect(alerta).toHaveBeenCalledWith('No se pudo cambiar de servidor', expect.stringContaining('disco lleno')))
    expect(mockReplace).not.toHaveBeenCalled()

    setApiUrl.mockResolvedValueOnce(undefined)
    await userEvent.press(screen.getByRole('radio', { name: 'Local' }))
    await userEvent.press(screen.getByLabelText('Confirmar: Cambiar y salir'))
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'))
    alerta.mockRestore()
  })
})

describe('Mi cuenta como venta (propuesta Cuenta, frames 1 a 3)', () => {
  const estilo = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style)

  it('la identidad va en la tarjeta lime sin borde con las iniciales en grande, no en la franja oscura', () => {
    usuario()
    pintar()
    const tarjeta = screen.getByTestId('tarjeta-identidad')
    expect(within(tarjeta).getByText('EP')).toBeTruthy()
    expect(within(tarjeta).getByText('Emanuel Parraquini')).toBeTruthy()
    expect(within(tarjeta).getByText('Vendedor · eparraquini')).toBeTruthy()
    expect(within(tarjeta).getByText('ep@forward.com.ar')).toBeTruthy()
    expect(estilo('tarjeta-identidad').backgroundColor).toBe(themeColors.light.lime)
    expect(estilo('tarjeta-identidad').borderWidth ?? 0).toBe(0)
    expect(StyleSheet.flatten(screen.getByTestId('iniciales-identidad').props.style)).toEqual(expect.objectContaining({ width: 64, height: 64 }))
  })

  it('las tarjetas de ajustes no llevan borde', () => {
    usuario({ permissions: [{ module: 'MOD_USUARIOS', canRead: true }] })
    pintar()
    for (const t of ['tarjeta-seguridad', 'tarjeta-telefono', 'tarjeta-equipo']) expect(estilo(t).borderWidth ?? 0).toBe(0)
  })

  it('la huella dice "Prendida" o "Apagada" en su fila', async () => {
    mockHuella.prendida = false
    usuario()
    pintar()
    const fila = await screen.findByRole('switch', { name: 'Entrar con huella' })
    expect(await within(fila).findByText('Apagada')).toBeTruthy()
  })

  it('sin permiso de leer usuarios no hay encabezado "Equipo"', () => {
    usuario({ permissions: [{ module: 'MOD_VENTAS', canRead: true }] })
    pintar()
    expect(screen.queryByRole('header', { name: 'Equipo' })).toBeNull()
    expect(screen.queryByTestId('tarjeta-equipo')).toBeNull()
  })

  it('"Cerrar sesión" pide confirmar en una hoja desde abajo con el texto de siempre; Cancelar no sale', async () => {
    usuario()
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.getByTestId('hoja-manija')).toBeTruthy()
    expect(screen.getByText('Se cierra aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos.')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByTestId('hoja-manija')).toBeNull()
    expect(mockPost).not.toHaveBeenCalled()
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
