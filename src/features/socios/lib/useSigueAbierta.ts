import { useEffect, useRef } from 'react'

/** Falso cuando la hoja ya se cerró: un guardado que esperaba señal termina después. */
export function useSigueAbierta() {
  const abierta = useRef(true)
  useEffect(() => {
    abierta.current = true
    return () => { abierta.current = false }
  }, [])
  return abierta
}
