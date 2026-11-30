import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react-native'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { AvisosEnVivo } from '../AvisosEnVivo'

const mockRefresh = jest.fn().mockResolvedValue(true)
jest.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ refreshPermissions: mockRefresh }) }))
let mockOyente: { alAvisos: (a: unknown) => void; alReconectar: () => void } | undefined
jest.mock('../stockEnVivo', () => ({
  gestorStock: { suscribirAvisos: (o: never) => { mockOyente = o; return () => undefined } },
}))

// F300: el servidor corta el hub al cambiar los permisos o el depósito propio; al volver, la app pide de nuevo el perfil.
describe('AvisosEnVivo (F300)', () => {
  it('con sesión, al reconectar vuelve a pedir el perfil y los permisos (y un aviso suelto no)', () => {
    useAuthStore.setState({ isAuthenticated: true, accessToken: 't' } as never)
    const qc = new QueryClient()
    render(<QueryClientProvider client={qc}><AvisosEnVivo /></QueryClientProvider>)
    expect(mockOyente).toBeDefined()
    mockOyente!.alAvisos([{ tipo: 'venta', id: 'v1' }])
    expect(mockRefresh).not.toHaveBeenCalled()
    mockOyente!.alReconectar()
    expect(mockRefresh).toHaveBeenCalledTimes(1)
    qc.clear()
  })
})
