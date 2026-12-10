import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { zustandStorage } from '@/core/utils/storage'
import type { OrdenLocal } from '../consola/hojaDeRuta'

/** Key of the dedicated persistence of the stops the driver left "for later" (the order is only of this phone; the office gets each visit through the console queue, `encolarPosponer`). */
export const CLAVE_PARADAS_POSPUESTAS = 'forward-paradas-pospuestas'
const VERSION_PARADAS_POSPUESTAS = 1

interface PospuestasState {
  /** Per trip (hojaDeRutaId): the stop ids postponed with the time they were, and the stop the driver chose to go to now. */
  porHoja: Record<string, OrdenLocal>
  /** "Volver más tarde": the stop leaves the sequence and goes to the end of the postponed group, stamped `ms`. */
  posponer: (hojaId: string, paradaId: string, ms: number) => void
  /** "Ir ahora": the stop leaves the postponed group and becomes the next one. */
  irAhora: (hojaId: string, paradaId: string) => void
  /** The trip ended or was left (same moments as the saved trip): forgets every postponement. */
  olvidarTodo: () => void
}

const vacia = (): OrdenLocal => ({ pospuestas: {}, irAhora: null })

/**
 * The local order of the driver console: which pending stops were postponed and which one was chosen "now". Its own
 * persisted store (own key and version) so the saved trip keeps its shape. Cleared with the saved trip
 * (`useLogisticaStore.clearActiveTrip` / `reset`: trip end, "Cambiar de ruta", logout).
 */
export const useParadasPospuestas = create<PospuestasState>()(
  persist(
    immer((set) => ({
      porHoja: {},
      posponer: (hojaId, paradaId, ms) => set((state) => {
        const orden = state.porHoja[hojaId] ?? (state.porHoja[hojaId] = vacia())
        // Postponing again goes to the end of the group: the entry is replaced with the new time.
        orden.pospuestas[paradaId] = ms
        if (orden.irAhora === paradaId) orden.irAhora = null
      }),
      irAhora: (hojaId, paradaId) => set((state) => {
        const orden = state.porHoja[hojaId] ?? (state.porHoja[hojaId] = vacia())
        delete orden.pospuestas[paradaId]
        orden.irAhora = paradaId
      }),
      olvidarTodo: () => set((state) => { state.porHoja = {} }),
    })),
    {
      name: CLAVE_PARADAS_POSPUESTAS,
      version: VERSION_PARADAS_POSPUESTAS,
      // Another version is a shape this build does not know: dropped (the stops simply go back to the server order).
      migrate: () => ({ porHoja: {} }),
      storage: createJSONStorage(() => zustandStorage),
      partialize: (state) => ({ porHoja: state.porHoja }),
    },
  ),
)
