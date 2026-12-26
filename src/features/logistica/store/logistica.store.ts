import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { immer } from 'zustand/middleware/immer';
import { registrarLimpiezaDeSesion } from '@/core/auth/lib/limpiezasDeSesion';
import { zustandStorageMudadoDesde } from '@/core/utils/storage';

import { useHojaRutaGuardada, type ActiveHojaRuta } from './hojaRutaGuardada.store';
import { useParadasPospuestas } from './paradasPospuestas.store';

/**
 * Client-only pointer of the driver console: which trip is open. The trip itself (stops, clients, addresses) is in
 * `useHojaRutaGuardada`, its own persistence (ARQ-05, S4).
 */
interface LogisticaState {
  activeTripId: string | null;

  setActiveTripId: (id: string | null) => void;
  /** The trip ended or was left: forgets the id and the saved copy. */
  clearActiveTrip: () => void;

  reset: () => void;
}

export const useLogisticaStore = create<LogisticaState>()(
  persist(
    immer((set) => ({
      activeTripId: null,

      setActiveTripId: (id) => set((state) => {
        state.activeTripId = id;
      }),

      clearActiveTrip: () => {
        useHojaRutaGuardada.getState().borrar();
        useParadasPospuestas.getState().olvidarTodo();
        set((state) => { state.activeTripId = null; });
      },

      reset: () => {
        // Logout cleanup: each step runs even if the one before it throws; the first error is the one rethrown.
        // Synchronous on purpose (callers do not await it), unlike the async runner of `cerrarSesion.ts`.
        const fallos: unknown[] = [];
        for (const paso of [
          () => useHojaRutaGuardada.getState().borrar(),
          () => useParadasPospuestas.getState().olvidarTodo(),
          () => set((state) => { state.activeTripId = null; }),
        ]) {
          try {
            paso();
          } catch (error) {
            fallos.push(error);
          }
        }
        if (fallos.length) throw fallos[0];
      },
    })),
    {
      name: 'forward-logistica-store',
      version: 1,
      // v0 persisted the whole trip (`activeTrip`). Only its id stays here; the copy seeds the dedicated persistence,
      // so a driver mid-trip who gets this update keeps the trip offline.
      migrate: (persisted) => {
        const viejo = persisted as { activeTrip?: ActiveHojaRuta | null } | null;
        const viaje = viejo?.activeTrip ?? null;
        if (viaje) useHojaRutaGuardada.getState().guardar(viaje);
        return { activeTripId: viaje?.id ?? null };
      },
      // SEG-10: el viaje (paradas, clientes, direcciones) va cifrado; un viaje guardado por un build viejo en
      // AsyncStorage se muda en la primera lectura.
      storage: createJSONStorage(() => zustandStorageMudadoDesde(AsyncStorage)),
      partialize: (state) => ({
        activeTripId: state.activeTripId,
      }),
    }
  )
);

// Logout deletes the trip: the open one in memory, its saved id and the saved sheet, in that order. `app/_layout.tsx`
// imports this file so it is registered on every start, not only when the console opens.
// One registration per step: a step that fails must not skip the next one.
registrarLimpiezaDeSesion(() => useLogisticaStore.getState().reset());
registrarLimpiezaDeSesion(() => useLogisticaStore.persist.clearStorage());
registrarLimpiezaDeSesion(() => useHojaRutaGuardada.persist.clearStorage());
