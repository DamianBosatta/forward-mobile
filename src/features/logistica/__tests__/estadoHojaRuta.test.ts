// L-33: las etiquetas de hoja de ruta de mobile no cambian al resolver por la tabla compartida; el chip sale del tono.
jest.mock('expo-router', () => ({ useRouter: jest.fn(), useNavigation: jest.fn(), useFocusEffect: jest.fn() }))
jest.mock('@/libs/api-client/logistica', () => ({}))
jest.mock('@/features/auth/store/auth.store', () => ({ useAuthStore: jest.fn() }))
jest.mock('@/core/ui', () => ({}))
jest.mock('moti', () => ({ MotiView: 'MotiView' }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({}) }))
jest.mock('@/core/utils/haptics', () => ({ safeHaptics: {} }))

import { chipDeHojaRuta, estatoLabel } from '../components/RouteSelector'

describe('hoja de ruta: RouteSelector', () => {
  it.each([[1, 'PROGRAMADA'], [5, 'DOCUMENTADA'], [2, 'EN RUTA'], [3, 'FINALIZADA'], [4, 'CANCELADA'], [6, 'RENDIDA'], [99, 'DESCONOCIDO'], [undefined, 'DESCONOCIDO']])(
    'etiqueta %s -> %s',
    (estado, label) => expect(estatoLabel(estado)).toBe(label),
  )
  it.each([[1, 'pendiente'], [5, 'pendiente'], [2, 'enCurso'], [3, 'entregado'], [4, 'anulado'], [6, 'entregado'], [99, 'pendiente']])('chip %s -> %s', (estado, chip) =>
    expect(chipDeHojaRuta(estado)).toBe(chip),
  )
})
