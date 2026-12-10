import React, { useEffect, useRef, useState } from 'react'
import { Alert, ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Bell, Fingerprint, Lock, LogOut } from 'lucide-react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useThemeStore, useColors, radii, space, typeScale, type ThemeMode } from '../../../libs/theme'
import { ConfirmModal } from '@/core/ui'
import { iniciales } from '@/core/utils/texto'
import { BottomSheet, Button, FilaDeAjuste, FilaInterruptor, Notice, Segmented, TopBar, useMenuLeading, type SegmentedOption, useInsetInferior } from '@/core/ui/fw'
import { API_URL, setApiUrl, ENV_PROD, ENV_LOCAL } from '@/libs/api-client'
import { FilaDeUsuarios } from '@/features/perfil/components/FilaDeUsuarios'
import { lineasDeIdentidad } from '@/features/perfil/lib/identidad'
import { leerDatosDeVersion, lineasDeVersion } from '@/features/perfil/lib/version'
import { useCerrarSesion } from '@/features/cuenta/hooks/useCerrarSesion'
import { cerrarSesion as cerrarSesionEnElTelefono } from '@/features/auth/lib/cerrarSesion'
import { apagarHuella, type ResultadoDeApagar } from '@/features/auth/lib/permisoDeHuella'
import { isBiometricLoginEnabled, isBiometricsAvailable } from '@/features/auth/utils/biometrics'
import { HojaActivarHuella } from '@/features/cuenta/components/HojaActivarHuella'

const THEME_OPTIONS: SegmentedOption<ThemeMode>[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
  { value: 'system', label: 'Como el equipo' },
]
const ENTORNOS: SegmentedOption<string>[] = [
  { value: ENV_PROD, label: 'Producción' },
  { value: ENV_LOCAL, label: 'Local' },
]
const nombreEntorno = (url: string | null) => (url === ENV_LOCAL ? 'local (docker)' : 'producción')
const AVISO_HUELLA_PRENDIDA = 'Listo: la próxima vez podés entrar con tu huella.'
type AvisoHuella = { tono: 'info' | 'advertencia'; texto: string }
/** Según lo que hizo el servidor: solo se anuncia como anulado lo que anuló. */
const AVISO_HUELLA_APAGADA: Record<ResultadoDeApagar, AvisoHuella> = {
  // Al anular el permiso, el servidor corta en la próxima renovación la sesión que se abrió con él.
  anulada: { tono: 'info', texto: 'Huella apagada. Si entraste con tu huella, en un rato te vamos a pedir la contraseña.' },
  pendiente: {
    tono: 'advertencia',
    texto: 'Huella apagada en este teléfono, pero no pudimos anular el permiso en el servidor. Lo volvemos a intentar la próxima vez que entres.',
  },
  'solo-telefono': { tono: 'info', texto: 'Huella apagada en este teléfono.' },
}

/**
 * Mi cuenta reducida (bloque 12, T2: lienzo R15; reglas mobile §14): contraseña, huella, avisos en
 * el teléfono, tema y cerrar sesión. Las sesiones abiertas y la configuración quedan en la web; el
 * selector de servidor, solo en la build de desarrollo.
 */
export default function PerfilScreen() {
  const insetInferior = useInsetInferior()
  const c = useColors()
  const router = useRouter()
  const leading = useMenuLeading()
  const { user, canDo } = useAuthStore()
  const { mode, setMode } = useThemeStore()
  const { cerrarSesion, revocarEnElServidor } = useCerrarSesion()
  const [saliendo, setSaliendo] = useState(false)
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const [entornoPendiente, setEntornoPendiente] = useState<string | null>(null)
  const [huella, setHuella] = useState<{ disponible: boolean; prendida: boolean } | null>(null)
  const [avisoHuella, setAvisoHuella] = useState<AvisoHuella | null>(null)
  // El servidor puede tardar: su respuesta no pisa lo que se hizo después.
  const pasoHuella = useRef(0)
  const [activandoHuella, setActivandoHuella] = useState(false)

  useEffect(() => {
    let vivo = true
    void Promise.all([isBiometricsAvailable(), isBiometricLoginEnabled()]).then(([disponible, prendida]) => {
      if (vivo) setHuella({ disponible, prendida })
    })
    return () => { vivo = false }
  }, [])

  const nombre = [user?.nombre, user?.apellido].filter(Boolean).join(' ') || user?.username || 'Usuario'
  const letras = iniciales([user?.nombre, user?.apellido].filter(Boolean).join(' ')) || '·'
  const { rol: quien, email } = lineasDeIdentidad(user)
  const [version] = useState(() => lineasDeVersion(leerDatosDeVersion()))
  // Tarjetas por tono, sin borde (propuesta Cuenta, frame 1).
  const tarjeta = { borderRadius: radii.tarjetaGrande, backgroundColor: c.surface, overflow: 'hidden' as const }
  // FWD lote 6: cada fila es su propia píldora `surface`, sin divisores.
  const pastilla = { borderRadius: radii.fila, backgroundColor: c.surface, overflow: 'hidden' as const }
  const secundario = [typeScale.secundario, { color: c.textSecondary }]
  const titulo = (t: string) => <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>{t}</Text>

  const seccion = (t: string) => (
    <Text accessibilityRole="header" style={[typeScale.etiqueta, { color: c.textSecondary, textTransform: 'uppercase', paddingHorizontal: space[1] }]}>{t}</Text>
  )
  const cambiarHuella = async () => {
    if (!huella || !user?.username) return
    const paso = ++pasoHuella.current
    setAvisoHuella(null)
    if (!huella.prendida) {
      setActivandoHuella(true)
      return
    }
    const mostrar = (prendida: boolean) => setHuella((h) => (h ? { ...h, prendida } : h))
    mostrar(false)
    try {
      const resultado = await apagarHuella(user.username)
      if (paso === pasoHuella.current) setAvisoHuella(AVISO_HUELLA_APAGADA[resultado])
    } catch {
      mostrar(true)
      setAvisoHuella({ tono: 'advertencia', texto: 'No pudimos apagar la huella. Probá de nuevo.' })
    }
  }

  const huellaActivada = () => {
    pasoHuella.current++
    setActivandoHuella(false)
    setHuella((h) => (h ? { ...h, prendida: true } : h))
    setAvisoHuella({ tono: 'info', texto: AVISO_HUELLA_PRENDIDA })
  }

  const salir = async () => {
    setSaliendo(true)
    await cerrarSesion()
  }

  const cambiandoEntorno = useRef(false)
  const cambiarEntorno = async () => {
    if (!entornoPendiente || cambiandoEntorno.current) return
    cambiandoEntorno.current = true
    const destino = entornoPendiente
    // La hoja se cierra antes de esperar al servidor: Cancelar no puede quedar vivo a mitad de camino
    // y el aviso de falla (Alert) no sale encima de un Modal visible.
    setEntornoPendiente(null)
    try {
      // Antes de cambiar la URL: el logout tiene que ir al servidor donde está la sesión.
      await revocarEnElServidor()
      await setApiUrl(destino)
      await cerrarSesionEnElTelefono()
      router.replace('/login')
    } catch (e) {
      Alert.alert('No se pudo cambiar de servidor', e instanceof Error && e.message ? e.message : 'Probá de nuevo.')
    } finally {
      cambiandoEntorno.current = false
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Mi cuenta" leading={leading} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] + insetInferior, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        {/* Propuesta Cuenta, frame 1: la identidad sale de la franja oscura a una tarjeta sin borde con las iniciales en grande. */}
        <View testID="tarjeta-identidad" style={[tarjeta, { backgroundColor: c.lime, flexDirection: 'row', alignItems: 'center', gap: space[4], padding: space[5] }]}>
          <View testID="iniciales-identidad" style={{ width: 64, height: 64, borderRadius: radii.pastilla, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[typeScale.titulo, { color: c.lime }]}>{letras}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[typeScale.titulo, { color: c.ink }]}>{nombre}</Text>
            {quien ? <Text style={[typeScale.secundario, { color: c.ink }]}>{quien}</Text> : null}
            {email ? <Text style={[typeScale.secundario, { color: c.ink }]}>{email}</Text> : null}
          </View>
        </View>

        {seccion('Seguridad')}
        <View testID="tarjeta-seguridad" style={{ gap: space[2] }}>
          {huella?.disponible ? (
            <View style={pastilla}>
              <FilaInterruptor icono={Fingerprint} titulo="Entrar con huella" apoyo={huella.prendida ? 'Prendida' : 'Apagada'} prendido={huella.prendida} onChange={() => { void cambiarHuella() }} />
            </View>
          ) : null}
          <View style={pastilla}>
            <FilaDeAjuste icono={Lock} titulo="Cambiar contraseña" apoyo="Pide la actual y una nueva" onPress={() => router.push('/perfil/clave')} />
          </View>
        </View>
        {avisoHuella ? <Notice tone={avisoHuella.tono}>{avisoHuella.texto}</Notice> : null}

        {seccion('En este equipo')}
        <View testID="tarjeta-telefono" style={{ gap: space[2] }}>
          <View style={pastilla}>
            <FilaDeAjuste icono={Bell} titulo="Avisos en este equipo" apoyo="Cuáles saltan apenas llegan" onPress={() => router.push('/avisos/preferencias')} />
          </View>
          <View style={[pastilla, { padding: space[4], paddingTop: space[3], gap: space[2] }]}>
            <Text style={[typeScale.cuerpoDestacado, { color: c.text }]}>Tema</Text>
            <Segmented accessibilityLabel="Tema" options={THEME_OPTIONS} value={mode} onChange={setMode} />
          </View>
        </View>

        {canDo('MOD_USUARIOS', 'read') ? (
          <>
            {seccion('Equipo')}
            <View testID="tarjeta-equipo" style={pastilla}>
              <FilaDeUsuarios onPress={() => router.push('/perfil/usuarios')} />
            </View>
          </>
        ) : null}

        <View style={{ gap: space[1] }}>
          <Text style={[secundario, { textAlign: 'center' }]}>
            {`${version.version} · conectado a ${nombreEntorno(API_URL)}`}
          </Text>
          {version.actualizacion ? <Text style={[secundario, { textAlign: 'center' }]}>{version.actualizacion}</Text> : null}
        </View>

        <View style={{ gap: space[2] }}>
          {/* Decisión del dueño (L12): "Cerrar sesión" en texto normal; el aviso de peligro lo da el contorno. */}
          <Button label="Cerrar sesión" variant="peligroContornoNeutro" size="lg" icon={LogOut} loading={saliendo} onPress={() => setConfirmarSalida(true)} />
          <Text style={secundario}>Cierra tu sesión aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos. Para volver a entrar vas a necesitar tu usuario y tu contraseña.</Text>
        </View>

        {__DEV__ ? (
          <View style={[tarjeta, { padding: space[4], gap: space[3] }]}>
            {titulo('Servidor (solo en desarrollo)')}
            <Segmented accessibilityLabel="Servidor" options={ENTORNOS} value={API_URL} onChange={(url) => { if (url !== API_URL) setEntornoPendiente(url) }} />
          </View>
        ) : null}
      </ScrollView>

      <HojaActivarHuella
        visible={activandoHuella}
        usuario={user?.username ?? ''}
        onCerrar={() => setActivandoHuella(false)}
        onActivada={huellaActivada}
      />
      {/* Propuesta Cuenta, frame 3: la confirmación pasa a hoja desde abajo, con el mismo texto. */}
      <BottomSheet visible={confirmarSalida} onClose={() => setConfirmarSalida(false)} accessibilityLabel="Cerrar sesión">
        <Text accessibilityRole="header" style={[typeScale.seccion, { color: c.text }]}>Cerrar sesión</Text>
        <Text style={[typeScale.cuerpo, { color: c.text }]}>Se cierra aquí y en los demás dispositivos; en la web puede seguir abierta unos minutos.</Text>
        <Button testID="confirmar-cerrar-sesion" size="lg" label="Cerrar sesión" variant="peligro" icon={LogOut} onPress={() => { setConfirmarSalida(false); void salir() }} />
        <Button label="Cancelar" variant="secundario" size="lg" onPress={() => setConfirmarSalida(false)} />
      </BottomSheet>
      <ConfirmModal
        visible={entornoPendiente !== null}
        title="Cambiar de servidor"
        message={`Vas a pasar al servidor de ${nombreEntorno(entornoPendiente)}. Se cierra tu sesión para no mezclar datos.`}
        variant="warning"
        confirmLabel="Cambiar y salir"
        cancelLabel="Cancelar"
        onConfirm={() => { void cambiarEntorno() }}
        onCancel={() => setEntornoPendiente(null)}
      />
    </View>
  )
}
