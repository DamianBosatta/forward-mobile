import { create } from 'zustand'

interface ParadaPedida {
  hojaId: string
  paradaId: string
}

interface ParadaPedidaState {
  /** The stop the driver asked to open from the arrival notice; the console opens it once and clears it. In memory only. */
  pedida: ParadaPedida | null
  pedir: (pedida: ParadaPedida) => void
  olvidar: () => void
}

export const useParadaPedida = create<ParadaPedidaState>()((set) => ({
  pedida: null,
  pedir: (pedida) => set({ pedida }),
  olvidar: () => set({ pedida: null }),
}))
