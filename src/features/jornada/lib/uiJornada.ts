import { create } from 'zustand'
import { diaArgentina } from '@/core/utils/fecha'

/** Lo que las pantallas de la jornada recuerdan solo mientras la app está abierta. */
interface UiJornada {
  /** Día en que eligió "solo consultar": al otro día se vuelve a ofrecer iniciar. */
  soloConsultarEl: string | null
  hojaVisible: boolean
  fallaGps: boolean
  /** Avanza al volver a la app y una vez por minuto: lo que depende de la hora se vuelve a calcular. */
  tic: number
  soloConsultar: () => void
  mostrarHoja: (visible: boolean) => void
  anotarFallaGps: (falla: boolean) => void
  avanzarHora: () => void
  limpiar: () => void
}

const INICIAL = { soloConsultarEl: null, hojaVisible: false, fallaGps: false }

export const useUiJornada = create<UiJornada>()((set) => ({
  ...INICIAL,
  tic: 0,
  soloConsultar: () => set({ soloConsultarEl: diaArgentina(Date.now()) }),
  mostrarHoja: (hojaVisible) => set({ hojaVisible }),
  anotarFallaGps: (fallaGps) => set({ fallaGps }),
  avanzarHora: () => set((s) => ({ tic: s.tic + 1 })),
  limpiar: () => set(INICIAL),
}))
