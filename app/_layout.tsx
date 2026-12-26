import { useEffect, useState } from 'react'
import { Stack } from 'expo-router'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { asyncStoragePersister } from '@/core/query/persistConfig'
import { crearQueryClient, opcionesDePersistencia } from '@/core/query/queryClient'
import { versionDeCache } from '@/core/query/versionDeCache'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { useAuthGuard } from '../hooks/useAuthGuard'
import { useGuardDeRuta } from '@/core/auth/useGuardDeRuta'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { conectarCierreDeSesion } from '@/core/auth/lib/cerrarSesion'
// Registers what logout deletes of the trip. It goes here because every logout starts from this layout or below it.
import '@/features/logistica/store/logistica.store'
import { deleteStoredPassword } from '@/core/auth/utils/biometrics'
import { limpiarEvento, limpiarMigaDePan, limpiarTransaccion, vincularUsuarioASentry } from '@/core/utils/sentryPrivacidad'
import { integracionDeRutas, iniciarMedicionDeConexion } from '@/core/observability/medicionPantallas'
import { OfertaDeHuella } from '@/core/auth/components/OfertaDeHuella'
import { Appearance, View } from 'react-native'
import { useFonts } from 'expo-font'
// By subpath: the package root requires its seven weights and Metro ships them all.
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular'
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium'
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold'
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold'
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold'
import { useColors, useIsDark, useThemeStore } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { useOrientacionDePantalla } from '@/core/orientacion/orientacion'
import * as SplashScreen from 'expo-splash-screen'
import { OfflineBanner } from '@/core/ui/OfflineBanner'
import { ActualizacionObligatoria } from '@/core/ui/ActualizacionObligatoria'
import { AlmacenBloqueado } from '@/core/ui/AlmacenBloqueado'
import { GuardiaDeVersion } from '@/features/version/GuardiaDeVersion'
import { estadoDelAlmacen } from '@/core/utils/storage'
import { loadSavedApiUrl } from '@/core/api/client'
import { AvisosAlVolver, PushDeAvisos } from '@/features/notificaciones'
import { AvisosEnVivo } from '@/core/realtime/AvisosEnVivo'
import { EnvioVentasSinSenal } from '@/features/venta-sin-senal'
import { EnvioConsolaSinSenal } from '@/features/logistica/cola'
import { EnvioJornada, HojaIniciarJornada } from '@/features/jornada'

SplashScreen.preventAutoHideAsync()

/**
 * Íconos de la barra de estado según lo que hay pintado debajo. En teléfono, el fondo de la pantalla (oscuros en
 * claro, claros en oscuro). En tablet, el menú fijo y el panel izquierdo del login son oscuros en cualquier tema,
 * así que los íconos van claros (MB-19).
 */
export function estiloDeBarraDeEstado(isDark: boolean, isTablet: boolean): 'light' | 'dark' {
  return isDark || isTablet ? 'light' : 'dark'
}

const queryClient = crearQueryClient()
conectarCierreDeSesion(queryClient, asyncStoragePersister)
// The password an older build stored for the fingerprint is deleted on the first start, not only when the login screen shows.
void deleteStoredPassword()

function AuthGuardHandler() {
  useAuthGuard()
  // ARQ-04: cada pantalla pide lo mismo que su ruta en la web (también si llega por enlace o por push).
  useGuardDeRuta()
  return null
}

function RootLayoutNav() {
  const isHydrated = useAuthStore(state => state.isHydrated)
  const [isApiUrlLoaded, setIsApiUrlLoaded] = useState(false)
  // El tema elegido en "Mi cuenta" vive en SecureStore: se lee antes de pintar
  // para no mostrar un frame con "Como el teléfono" si el usuario eligió otro.
  const isThemeHydrated = useThemeStore(state => state.isHydrated)
  useEffect(() => {
    useThemeStore.getState().hydrate()
  }, [])

  // Manrope 600/700/800 (spec FWD §3), una familia por peso vía FONT en libs/theme.ts.
  // Solo se cargan los pesos con uso verificado: REN-06.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  })
  const colors = useColors()
  const isDark = useIsDark()
  const { isTablet } = useResponsive()
  const orientation = useOrientacionDePantalla()
  const modoTema = useThemeStore((state) => state.mode)

  // Lo que pinta el sistema (diálogos, selectores, teclado) sigue el tema de la app. Con un modo fijo se le pasa el
  // del store. Con "Como el teléfono" se suelta con 'unspecified': fijarle 'dark' o 'light' congela el esquema de la
  // app y un cambio del teléfono con la app abierta no la repinta hasta reiniciar.
  useEffect(() => {
    Appearance.setColorScheme(modoTema === 'system' ? 'unspecified' : isDark ? 'dark' : 'light')
  }, [modoTema, isDark])

  useEffect(() => {
    loadSavedApiUrl().finally(() => {
      setIsApiUrlLoaded(true)
    })
  }, [])

  useEffect(() => {
    if ((fontsLoaded || fontError) && isHydrated && isThemeHydrated && isApiUrlLoaded) {
      SplashScreen.hideAsync()
    }
  }, [fontsLoaded, fontError, isHydrated, isThemeHydrated, isApiUrlLoaded])

  if (!isHydrated || !isThemeHydrated || (!fontsLoaded && !fontError) || !isApiUrlLoaded) {
    return null; // Prevent ActivityIndicator from unmounting Splash Screen prematurely
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* La barra superior va sobre el fondo de la pantalla: íconos del sistema oscuros en claro y claros en oscuro. */}
      <StatusBar style={estiloDeBarraDeEstado(isDark, isTablet)} />
      <AuthGuardHandler />
      <AvisosAlVolver />
      <PushDeAvisos />
      <AvisosEnVivo />
      <EnvioVentasSinSenal />
      <EnvioConsolaSinSenal />
      <EnvioJornada />
      {/* Sin señal, cada barra superior pinta el aviso debajo de ella (propuesta de Inicio, frame 10). */}
      <OfflineBanner>
        <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.bg }, orientation }}>
          <Stack.Screen name="login" options={{ gestureEnabled: false }} />
          <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
        </Stack>
      </OfflineBanner>
      <ActualizacionObligatoria />
      <OfertaDeHuella />
    </View>
  )
}

import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet'
import { GlobalErrorBoundary, ToastProvider } from '@/core/ui'
import { AvisoGuardarAntesDeSalirHost } from '@/core/ui/fw'

export function ErrorBoundary(props: any) {
  return <GlobalErrorBoundary {...props} />
}

import * as Sentry from '@sentry/react-native'

Sentry.init({
  // Set per build profile in eas.json. Absent in local dev, which disables Sentry.
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  // Separates dev/preview/production traffic inside the same Sentry project.
  environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? 'development',
  // Performance tracing: sample 10% of transactions to get perf data without
  // overwhelming the Sentry quota. Defaults to 0 (no perf) when omitted.
  tracesSampleRate: 0.1,
  // S4: same default Expo Router integration, with time to initial display on (OTA-safe, no new native code).
  integrations: (defaults) => [...defaults.filter((i) => i.name !== 'ExpoRouter'), integracionDeRutas()],
  // SEG-06: no query string (search terms) in breadcrumbs or events.
  beforeBreadcrumb: limpiarMigaDePan,
  beforeSend: limpiarEvento,
  // beforeSend does not run on transactions: their spans carry the request URL (search text included).
  beforeSendTransaction: limpiarTransaccion,
})
// OPS-05: only the opaque user id is attached to events; logout clears it.
vincularUsuarioASentry(useAuthStore)
// S4: wifi / mobile data / none as a tag on every transaction; no-op without a DSN.
iniciarMedicionDeConexion(process.env.EXPO_PUBLIC_SENTRY_DSN)

function RootLayout() {
  const almacen = estadoDelAlmacen()
  if (almacen.bloqueado) {
    // SEG-01: without the encrypted storage nothing of the app runs, so no queue is sent or overwritten.
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AlmacenBloqueado motivo={almacen.motivo} />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    )
  }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider 
        client={queryClient} 
        persistOptions={{ 
          persister: asyncStoragePersister,
          buster: versionDeCache(),
          dehydrateOptions: opcionesDePersistencia,
        }}
      >
        <SafeAreaProvider>
          <ToastProvider>
            <BottomSheetModalProvider>
              <GuardiaDeVersion>
                <RootLayoutNav />
              </GuardiaDeVersion>
              <AvisoGuardarAntesDeSalirHost />
              <HojaIniciarJornada />
            </BottomSheetModalProvider>
          </ToastProvider>
        </SafeAreaProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  )
}

export default Sentry.wrap(RootLayout)
