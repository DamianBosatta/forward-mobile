import { AppState, type AppStateStatus } from 'react-native'
import { focusManager } from '@tanstack/react-query'

/**
 * react-query's focus follows AppState: the app is focused only while `active`. With the app in the
 * background no query with `refetchInterval` polls (A-09). `setEventListener` replaces any previous
 * listener, so calling this again never stacks subscriptions.
 *
 * react-query drops this subscription with its last listener, so when Android recreates the activity the
 * `active` change can fire with nobody listening: connecting reads the current state to recover the focus.
 * It never takes the focus away, because on a cold start the state can still be unknown.
 */
export function conectarFocoConAppState(): void {
  focusManager.setEventListener((alCambiarFoco) => {
    const sub = AppState.addEventListener('change', (estado: AppStateStatus) => alCambiarFoco(estado === 'active'))
    if (AppState.currentState === 'active') alCambiarFoco(true)
    return () => sub.remove()
  })
}
