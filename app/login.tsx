import { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputInstance } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNetworkStatus } from '@/core/utils/useNetworkStatus'
import { useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, Fingerprint } from 'lucide-react-native'
import { radii, useColors, space, typeScale } from '../libs/theme'
import { useResponsive } from '../libs/useResponsive'
import { Button, Notice, PieFijo, Segmented, type SegmentedOption } from '@/core/ui/fw'
import { safeHaptics } from '@/core/utils/haptics'
import { useAuth } from '@/core/auth/hooks/useAuth'
import { LogoForward } from '@/core/ui/fw/LogoForward'
import { pesoRegular, pesoSemibold } from '@/core/ui/fw/tipografia'
import { useTecladoVisible } from '@/core/utils/useTecladoVisible'
import {
  deleteStoredPassword,
  forgetBiometricLogin,
  getBiometricChoiceFor,
  isBiometricLoginEnabled,
  isBiometricsAvailable,
  readPermission,
  takeReactivateNotice,
} from '@/core/auth/utils/biometrics'
import { servidorSinHuella } from '@/core/auth/lib/permisoDeHuella'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { useOfertaDeHuella } from '@/core/auth/store/ofertaDeHuella.store'
import { logger } from '@/core/utils/logger'
import { API_URL, setApiUrl, ENV_PROD, ENV_LOCAL } from '@/libs/api-client'

/** El mismo tope que aplica `useAuth` antes de bloquear el ingreso. */
const INTENTOS_ANTES_DEL_BLOQUEO = 5

const ENTORNOS: SegmentedOption<string>[] = [
  { value: ENV_PROD, label: 'Producción' },
  { value: ENV_LOCAL, label: 'Local' },
]

/** Una sola vez, al actualizar desde una versión que guardaba la contraseña en el teléfono. */
const AVISO_REACTIVAR = 'Por seguridad, la huella se activa de nuevo: entrá una vez con tu contraseña y te la ofrecemos.'
const TELEFONO_SIN_HUELLA = 'Este teléfono ya no tiene una huella cargada. Entrá con tu contraseña.'
const HUELLAS_CAMBIADAS = 'Las huellas de este teléfono cambiaron. Entrá con tu contraseña y activala de nuevo.'
const HUELLA_DE_OTRO = 'La huella guardada en este teléfono es de otra persona. Entrá con tu contraseña y activala de nuevo.'
const HUELLA_ILEGIBLE = 'No pudimos leer tu huella guardada. Probá de nuevo o entrá con tu contraseña.'

// The token's 34 is tight for the 28 px title: Android clipped the descender of the "g".
const LINEA_DEL_TITULO = 40

/**
 * Ingreso (variante A de la maqueta del login; reglas mobile §15): usuario y contraseña o huella.
 * Sigue el tema del sistema; en teléfono el botón queda fijo sobre el teclado (`PieFijo`).
 * Las builds que van a los teléfonos entran siempre a producción; el selector de servidor queda
 * solo en la build de desarrollo.
 */
export default function LoginScreen() {
  const router = useRouter()
  const c = useColors()
  const { isTablet } = useResponsive()
  const teclado = useTecladoVisible()
  const insets = useSafeAreaInsets()
  // Con el teclado abierto la barra del sistema queda tapada: no se suma.
  const insetInferior = teclado ? 0 : insets.bottom
  const queryClient = useQueryClient()
  const { login, entrarConPermiso, isLoading, error, isLocked, failedAttempts } = useAuth()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [verContrasena, setVerContrasena] = useState(false)
  const [faltanDatos, setFaltanDatos] = useState(false)
  const [ofrecerHuella, setOfrecerHuella] = useState(false)
  // Aparte de `error`: lo que pasa con la huella no es una contraseña mal escrita, no marca los campos.
  const [avisoHuella, setAvisoHuella] = useState<{ tono: 'info' | 'advertencia'; texto: string } | null>(null)
  const [currentUrl, setCurrentUrl] = useState(API_URL)
  const [foco, setFoco] = useState<'usuario' | 'contrasena' | null>(null)
  const contrasenaRef = useRef<TextInputInstance>(null)
  const entrando = useRef(false)
  // Alcanzabilidad desconocida no apaga el ingreso: solo "sin red" afirmado.
  const sinConexion = !useNetworkStatus({ desconocidoCuentaComoSinRed: false }).isConnected

  const entrar = () => {
    safeHaptics.notification('success')
    router.replace('/(tabs)')
  }

  /** El permiso ya no sirve: se borra del teléfono y el próximo ingreso con contraseña ofrece activarla de nuevo. */
  const olvidarHuella = async (texto: string) => {
    setOfrecerHuella(false)
    setAvisoHuella({ tono: 'advertencia', texto })
    await forgetBiometricLogin()
  }

  /**
   * Un ingreso por vez, sea con huella o con contraseña: dos a la par dejan la sesión de uno con los datos del otro, o una
   * sesión abierta en el servidor que nadie usa. Va en un ref porque el estado llega recién en el próximo render.
   */
  const deAUno = async (ingreso: () => Promise<void>) => {
    const { isAuthenticated, accessToken } = useAuthStore.getState()
    // Con la sesión ya abierta, la pantalla se está yendo.
    if (entrando.current || (isAuthenticated && accessToken)) return
    entrando.current = true
    try {
      await ingreso()
    } finally {
      entrando.current = false
    }
  }

  const entrarConHuella = () => deAUno(async () => {
    safeHaptics.impact('medium')
    setAvisoHuella(null)
    const lectura = await readPermission()
    if (lectura.status === 'cancelled') return
    if (lectura.status === 'unavailable') {
      setOfrecerHuella(false)
      return setAvisoHuella({ tono: 'advertencia', texto: TELEFONO_SIN_HUELLA })
    }
    if (lectura.status === 'unreadable') return setAvisoHuella({ tono: 'advertencia', texto: HUELLA_ILEGIBLE })
    if (lectura.status === 'lost') return olvidarHuella(HUELLAS_CAMBIADAS)
    if (lectura.status === 'someone-else') return olvidarHuella(HUELLA_DE_OTRO)
    const r = await entrarConPermiso(lectura.permission)
    if (r.entro) return entrar()
    safeHaptics.notification('error')
    if (r.permisoInvalido) return olvidarHuella(r.mensaje)
    setAvisoHuella({ tono: 'advertencia', texto: r.mensaje })
  })

  useEffect(() => {
    let vivo = true
    void (async () => {
      await deleteStoredPassword()
      const [disponible, prendida] = await Promise.all([isBiometricsAvailable(), isBiometricLoginEnabled()])
      if (!vivo) return
      // Only the button: the fingerprint is asked when it is pressed, never on its own (S2).
      setOfrecerHuella(disponible && prendida)
      if (disponible && (await takeReactivateNotice()) && vivo) setAvisoHuella({ tono: 'info', texto: AVISO_REACTIVAR })
    })()
    return () => { vivo = false }
  }, [])

  useEffect(() => {
    if (error) safeHaptics.notification('error')
  }, [error])

  const ingresar = () => deAUno(async () => {
    safeHaptics.impact('heavy')
    if (!username.trim() || !password.trim()) {
      setFaltanDatos(true)
      return
    }
    setAvisoHuella(null)
    if (!(await login(username, password))) return
    await ofrecerLaHuella({ username: username.trim(), password: password.trim() })
    entrar()
  })

  /** Opt-in: se pregunta con la sesión ya abierta (`OfertaDeHuella`). Nunca frena el ingreso. */
  const ofrecerLaHuella = async (oferta: { username: string; password: string }) => {
    try {
      const perfil = useAuthStore.getState().user
      // Bound to the person: if someone else had decided, their decision and permission are deleted first.
      const [eleccion, disponible] = await Promise.all([
        getBiometricChoiceFor(oferta.username, perfil?.username, perfil?.email),
        isBiometricsAvailable(),
      ])
      if (eleccion === null && disponible && !servidorSinHuella()) useOfertaDeHuella.getState().ofrecer(oferta)
    } catch (e) {
      logger.warn('No se pudo leer la elección de huella', e)
    }
  }

  const cambiarEntorno = async (url: string) => {
    if (url === currentUrl) return
    safeHaptics.impact('medium')
    setCurrentUrl(url)
    await setApiUrl(url)
    // setApiUrl ya borró la copia guardada; esto vacía la de memoria para no mezclar servidores.
    queryClient.clear()
  }

  const quedan = INTENTOS_ANTES_DEL_BLOQUEO - failedAttempts
  const lineaIntentos =
    !isLocked && failedAttempts > 0 && quedan > 0 ? `Te quedan ${quedan} ${quedan === 1 ? 'intento' : 'intentos'} antes del bloqueo.` : null
  const etiqueta = [typeScale.secundario, pesoSemibold, { color: c.text }]
  // Los dos campos se marcan en error: el servidor no distingue cuál falló.
  const conError = !!error && !faltanDatos
  const campo = (enfocado: boolean) => ({
    // Campo de 56 de alto con borde de control en reposo; el foco lo marca con el texto y el error con danger.
    height: 56,
    borderRadius: radii.campo,
    borderWidth: 2,
    borderColor: conError ? c.dangerFill : enfocado ? c.text : c.borderStrong,
    backgroundColor: c.surface,
    paddingHorizontal: space[5] - 2,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    opacity: isLoading ? 0.55 : 1,
  })
  const textoCampo = { flex: 1, minWidth: 0, ...typeScale.cuerpo, color: c.text, paddingVertical: 0 }

  const botones = (
    <>
      <Button
        size="lg"
        label={isLocked ? 'Acceso bloqueado' : 'Ingresar'}
        onPress={() => { void ingresar() }}
        loading={isLoading}
        disabled={isLocked || sinConexion}
      />
      {ofrecerHuella ? (
        <Button
          size="lg"
          variant="secundario"
          icon={Fingerprint}
          label="Entrar con huella"
          disabled={sinConexion || isLoading}
          onPress={() => { void entrarConHuella() }}
        />
      ) : null}
    </>
  )

  const formulario = (
    <View style={{ gap: space[3] + 2 }}>
      {isTablet ? (
        <Text accessibilityRole="header" style={{ ...typeScale.tituloPantalla, lineHeight: LINEA_DEL_TITULO, color: c.text, marginBottom: space[2] }}>
          Ingresá
        </Text>
      ) : null}

      <View style={{ gap: 6 }}>
        <Text style={etiqueta}>Usuario o email</Text>
        <View style={campo(foco === 'usuario')}>
          <TextInput
            accessibilityLabel="Usuario o email"
            value={username}
            onChangeText={(t) => { setUsername(t); setFaltanDatos(false) }}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => contrasenaRef.current?.focus()}
            onFocus={() => setFoco('usuario')}
            onBlur={() => setFoco(null)}
            style={textoCampo}
          />
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={etiqueta}>Contraseña</Text>
        <View style={[campo(foco === 'contrasena'), { paddingRight: space[1] }]}>
          <TextInput
            ref={contrasenaRef}
            accessibilityLabel="Contraseña"
            value={password}
            onChangeText={(t) => { setPassword(t); setFaltanDatos(false) }}
            secureTextEntry={!verContrasena}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => { void ingresar() }}
            onFocus={() => setFoco('contrasena')}
            onBlur={() => setFoco(null)}
            style={textoCampo}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            onPress={() => setVerContrasena((v) => !v)}
            android_ripple={{ color: c.border, borderless: true }}
            style={{ width: 44, height: 44, borderRadius: radii.pastilla, alignItems: 'center', justifyContent: 'center' }}
          >
            {verContrasena ? <EyeOff size={22} color={c.textSecondary} /> : <Eye size={22} color={c.textSecondary} />}
          </Pressable>
        </View>
      </View>

      {/* PROPUESTA de la lámina: sin red el ingreso y la huella quedan apagados (ambos necesitan al servidor). */}
      {sinConexion ? <Notice tone="advertencia">Sin conexión. Conectate a internet para ingresar; se reintenta solo.</Notice> : null}
      {avisoHuella ? <Notice tone={avisoHuella.tono} testID="login-aviso-huella">{avisoHuella.texto}</Notice> : null}
      {faltanDatos ? <Notice tone="advertencia">Completá tu usuario y tu contraseña.</Notice> : null}
      {/* Un solo aviso: el texto del servidor y, adentro, los intentos que quedan. */}
      {error && !faltanDatos ? (
        <Notice tone="peligro" testID="login-aviso-error" title={lineaIntentos ? error : undefined}>{lineaIntentos ?? error}</Notice>
      ) : lineaIntentos && !faltanDatos ? (
        <Notice tone="advertencia" testID="login-aviso-error">{lineaIntentos}</Notice>
      ) : null}

      {__DEV__ ? (
        <View style={{ gap: 6 }}>
          <Text style={etiqueta}>Servidor (solo en desarrollo)</Text>
          <Segmented accessibilityLabel="Servidor" options={ENTORNOS} value={currentUrl} onChange={(url) => { void cambiarEntorno(url) }} />
        </View>
      ) : null}

      {/* En tablet los botones van en el formulario; en teléfono quedan en el pie fijo sobre el teclado. */}
      {isTablet ? <View style={{ marginTop: space[2], gap: space[3] }}>{botones}</View> : null}

      {/* MV-03: con el teclado abierto el pie fijo tapa media línea de esta ayuda; se oculta mientras dure. */}
      {teclado ? null : (
        <Text style={[typeScale.secundario, { color: c.textSecondary, textAlign: 'center', marginTop: space[3] }]}>
          ¿Olvidaste la contraseña? Pedila a tu administrador.
        </Text>
      )}
    </View>
  )

  // El logo FWD real (el de la web); el nombre "Forward" va al lado en texto, así que el logo es decorativo.
  const logo = (alto: number) => (
    <View testID="login-marca" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'flex-start' }}>
      <LogoForward alto={alto} />
    </View>
  )

  if (isTablet) {
    return (
      <KeyboardAvoidingView testID="login-raiz" behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        <View testID="login-panel" style={{ flex: 1, padding: 64, paddingTop: 64 + insets.top, paddingBottom: 64 + insetInferior, justifyContent: 'space-between', backgroundColor: c.surface, borderRightWidth: 1, borderRightColor: c.border }}>
          {logo(72)}
          <View style={{ gap: space[3] }}>
            <Text accessibilityRole="header" style={{ ...typeScale.hero, color: c.text }}>Forward</Text>
            <Text style={{ ...typeScale.titulo, ...pesoRegular, lineHeight: 30, color: c.textSecondary, maxWidth: 420 }}>
              Vendé, cobrá y seguí tus pedidos desde la calle, con los mismos datos que la web.
            </Text>
          </View>
          <Text style={[typeScale.secundario, { color: c.textSecondary }]}>Forward Distribuidora</Text>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: 64 + insets.top, paddingBottom: 64 + insetInferior, paddingHorizontal: 80 }} keyboardShouldPersistTaps="handled">
          {formulario}
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  return (
    <View testID="login-raiz" style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        // Mismo margen lateral que el pie fijo (PieFijo: space[4]): campos y botón quedan del mismo ancho (MV-07).
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space[4], paddingTop: insets.top + (teclado ? space[4] : space[8]), paddingBottom: space[6], width: '100%', maxWidth: 480, alignSelf: 'center', gap: space[6] }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            {logo(teclado ? 40 : 56)}
            <Text maxFontSizeMultiplier={1.3} style={{ ...typeScale.tituloPantalla, color: c.text }}>Forward</Text>
          </View>
          {teclado ? null : (
            <View style={{ gap: space[1], marginTop: space[4] }}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[typeScale.tituloPantalla, { color: c.text, lineHeight: LINEA_DEL_TITULO }]}>Ingresá a tu cuenta</Text>
              <Text style={[typeScale.cuerpo, { color: c.textSecondary }]}>Usá el mismo usuario y contraseña de la web.</Text>
            </View>
          )}
        </View>
        {formulario}
      </ScrollView>
      <PieFijo fondo="bg" testID="login-pie">{botones}</PieFijo>
    </View>
  )
}
