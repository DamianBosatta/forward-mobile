import { create } from 'zustand';

/** What the person just typed to sign in: needed once, to ask the server for the permission. */
export interface OfertaPendiente {
  username: string;
  password: string;
}

/**
 * The question "¿Querés entrar con huella la próxima vez?" waiting for an answer (audit tranche 1, S2). The login
 * screen leaves it here because it unmounts as soon as the session opens; `OfertaDeHuella` asks it. Memory only:
 * the password is never persisted here, it goes as soon as there is an answer, and logout drops it.
 */
interface OfertaDeHuellaState {
  pendiente: OfertaPendiente | null;
  /** Why the fingerprint was not activated after a "yes"; shown until the person closes it. */
  falla: string | null;
  ofrecer: (oferta: OfertaPendiente) => void;
  fallar: (motivo: string) => void;
  descartar: () => void;
}

export const useOfertaDeHuella = create<OfertaDeHuellaState>((set) => ({
  pendiente: null,
  falla: null,
  ofrecer: (oferta) => set({ pendiente: oferta, falla: null }),
  fallar: (motivo) => set({ pendiente: null, falla: motivo }),
  descartar: () => set({ pendiente: null, falla: null }),
}));
