import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { zustandStorage } from '@/core/utils/storage'
import type { AppRole, AppModule, ModulePermission } from '@/libs/api-client/types'
import { hasCapability, type AppCapability } from '../lib/capabilities'
import { permisosDesde } from '../lib/permisos'

// ─────────────────────────────────────────────────────────────────────────────
// Auth Store — JWT tokens + user profile + permisos RCUD del token
// ─────────────────────────────────────────────────────────────────────────────

interface UserProfile {
  id:                       string
  username:                 string
  email?:                   string
  nombre?:                  string
  apellido?:                string
  depositoId?:              string
  /** Nombre del depósito propio (viene de GET /Users/me); el perfil lo muestra. */
  depositoNombre?:          string | null
  vendedorId?:              string
  maxDescuentoPorcentaje?:  number
  /** De GET /Users/me: comisión configurada del vendedor (0 sin perfil) y si está activa. */
  porcentajeComision?:      number
  comisionActiva?:          boolean
  puedeVenderSinStock?:     boolean
  roles:                    AppRole[]
  permissions:              ModulePermission[]
}

interface TokenResponse {
  accessToken:  string
  refreshToken: string
}

interface AuthState {
  accessToken:     string | null
  refreshToken:    string | null
  user:            UserProfile | null
  isAuthenticated: boolean
  isHydrated:      boolean
  /** Id of the fingerprint permission that opened this session; null if it was the password. Survives token refreshes. */
  permisoDeOrigen: string | null

  // Actions
  setTokens:   (tokens: TokenResponse) => void
  setUser:     (user: UserProfile) => void
  setPermisoDeOrigen: (id: string | null) => void
  logout:      () => void
  setHydrated: () => void
  getToken:    () => string | null

  // Permission helpers
  canDo:    (module: AppModule, action: 'read' | 'create' | 'update' | 'delete') => boolean
  isAdmin:  () => boolean
  isSuperAdmin: () => boolean
  /** Capacidad otorgable (CAP_*) leída de user.permissions — nunca del rol. */
  hasCapability: (capability: AppCapability) => boolean
  /** CAP_VER_COSTOS: sin ella no se dibuja ningún costo ni margen. */
  canSeeCosts:   () => boolean
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken:     null,
      refreshToken:    null,
      user:            null,
      isAuthenticated: false,
      isHydrated:      false,
      permisoDeOrigen: null,

      setTokens: (tokens) => set({
        accessToken:     tokens.accessToken,
        refreshToken:    tokens.refreshToken,
        isAuthenticated: true,
      }),

      setUser: (user) => set({ user }),
      setPermisoDeOrigen: (permisoDeOrigen) => set({ permisoDeOrigen }),

      logout: () => set({
        accessToken:     null,
        refreshToken:    null,
        user:            null,
        isAuthenticated: false,
        permisoDeOrigen: null,
      }),

      setHydrated: () => set({ isHydrated: true }),
      getToken:    () => get().accessToken,

      isSuperAdmin: () => get().user?.roles.includes('AdministradorSistemas') ?? false,

      isAdmin: () => {
        const roles = get().user?.roles ?? []
        return roles.includes('AdministradorSistemas') || roles.includes('Administrador')
      },

      hasCapability: (capability) => hasCapability(get().user?.permissions, capability),

      canSeeCosts: () => get().hasCapability('CAP_VER_COSTOS'),

      // Sin atajo por rol: el catálogo de AdministradorSistemas llega como filas (C-004, L-12).
      canDo: (module, action) => permisosDesde(get().user?.permissions).puede(module, action),
    }),
    {
      name:    'forward-auth-secure-v2', // Incrementamos versión por cambio de storage
      storage: createJSONStorage(() => zustandStorage),
      partialize: (state) => ({
        accessToken:     state.accessToken,
        refreshToken:    state.refreshToken,
        isAuthenticated: state.isAuthenticated,
        user:            state.user,
        permisoDeOrigen: state.permisoDeOrigen,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated()
      },
    },
  ),
)

export function parsePermissionsFromArray(permissionsArray: (string | ModulePermission)[]): ModulePermission[] {
  const map = new Map<AppModule, ModulePermission>()

  for (const item of permissionsArray) {
    if (typeof item !== 'string') {
      // Si ya es un objeto (nueva API de permisos V2)
      if (!item.module) continue
      map.set(item.module as AppModule, { ...item })
      continue
    }

    const [rawModule, rawAction] = item.split(':')
    if (!rawModule || !rawAction) continue

    const module = rawModule.trim() as AppModule
    const action = rawAction.trim().toLowerCase()
    if (!map.has(module)) {
      map.set(module, {
        module,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
      })
    }

    const modPerm = map.get(module)!
    if (action === 'read')   modPerm.canRead = true
    if (action === 'create') modPerm.canCreate = true
    if (action === 'update') modPerm.canUpdate = true
    if (action === 'delete') modPerm.canDelete = true
  }

  return Array.from(map.values())
}
