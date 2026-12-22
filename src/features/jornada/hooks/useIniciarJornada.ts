import { useState } from 'react'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { iniciarJornada } from '../lib/acciones'

/** "Iniciar jornada": espera mientras el teléfono pregunta los permisos. */
export function useIniciarJornada() {
  const usuarioId = useAuthStore((s) => s.user?.id)
  const [iniciando, setIniciando] = useState(false)
  const iniciar = async () => {
    if (!usuarioId || iniciando) return
    setIniciando(true)
    try {
      await iniciarJornada(usuarioId)
    } finally {
      setIniciando(false)
    }
  }
  return { iniciar, iniciando }
}
