import { useState } from 'react'
import { saleDetras } from './enviarConsola'

/** `saleDetras` for a screen: `ordenando` while what the stop had waiting goes out first, so its button looks busy. */
export function useSaleDetras(usuarioId: string) {
  const [ordenando, setOrdenando] = useState(false)
  const vaDetras = async (paradaId: string): Promise<boolean> => {
    setOrdenando(true)
    try {
      return await saleDetras(usuarioId, paradaId)
    } finally {
      setOrdenando(false)
    }
  }
  return { ordenando, vaDetras }
}
