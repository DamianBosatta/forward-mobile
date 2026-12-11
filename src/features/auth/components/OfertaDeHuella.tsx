import { useState } from 'react'
import { ConfirmModal } from '@/core/ui/ConfirmModal'
import { Button } from '@/core/ui/fw'
import { safeHaptics } from '@/core/utils/haptics'
import { activarHuella } from '../lib/permisoDeHuella'
import { useAuthStore } from '../store/auth.store'
import { useOfertaDeHuella } from '../store/ofertaDeHuella.store'
import { declineBiometricLogin } from '../utils/biometrics'

/**
 * After the first password login, asks whether to enter with the fingerprint next time (audit tranche 1, S2).
 * Mounted once in `app/_layout.tsx`; only shows while the session is open and an offer, or the reason it could not
 * be activated, is pending.
 */
export function OfertaDeHuella() {
  const pendiente = useOfertaDeHuella((s) => s.pendiente)
  const falla = useOfertaDeHuella((s) => s.falla)
  const descartar = useOfertaDeHuella((s) => s.descartar)
  const fallar = useOfertaDeHuella((s) => s.fallar)
  const conSesion = useAuthStore((s) => s.isAuthenticated)
  const [activando, setActivando] = useState(false)

  const aceptar = async () => {
    if (!pendiente || activando) return
    setActivando(true)
    const r = await activarHuella({ usuario: pendiente.username, password: pendiente.password })
    setActivando(false)
    // A logout dropped this offer while it was being activated: its result is not for the next session.
    if (useOfertaDeHuella.getState().pendiente !== pendiente) return
    safeHaptics.notification(r.activada ? 'success' : 'error')
    if (r.activada) descartar()
    else fallar(r.motivo)
  }

  const rechazar = async () => {
    // Android's back button also lands here: while it is being activated there is nothing to decline.
    if (!pendiente || activando) return
    descartar()
    await declineBiometricLogin(pendiente.username)
  }

  if (falla !== null) {
    return (
      <ConfirmModal
        visible={conSesion}
        variant="warning"
        title="No se activó la huella"
        message={`${falla} Tu sesión sigue abierta. Podés activarla después en Mi cuenta.`}
        footer={<Button label="Entendido" onPress={descartar} />}
        onConfirm={descartar}
        onCancel={descartar}
      />
    )
  }

  return (
    <ConfirmModal
      visible={conSesion && pendiente !== null}
      variant="primary"
      title="¿Querés entrar con huella la próxima vez?"
      message="Este teléfono no guarda tu contraseña: guarda un permiso para entrar, protegido con tu huella o el bloqueo del teléfono. Dura 90 días. Si la sesión que abriste con tu huella se vence o te la cierran, la activás de nuevo."
      confirmLabel="Sí, usar huella"
      cancelLabel="Ahora no"
      loading={activando}
      onConfirm={() => { void aceptar() }}
      onCancel={() => { void rechazar() }}
    />
  )
}
