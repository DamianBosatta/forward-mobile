import { plural } from '@/core/ui/plural'
import React from 'react'
import { useRouter } from 'expo-router'
import { useIsFocused } from 'expo-router/react-navigation'
import { conservaLoGuardado } from '@/core/api/errores'
import { Notice } from '@/core/ui/fw'
import { textoSinConexion } from '@/core/ui/fw/EstadoDePantalla'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { hasCapability } from '@/features/auth/lib/capabilities'
import { useDepositoSesionEfectivo } from '@/features/deposito-sesion/hooks/useDepositoDeSesion'
import { useConteosPreparacion } from '@/libs/api-client/logistica'
import { conteosDeColumnas } from '@/features/logistica/picking/tablero'
import { BloqueCargando, ErrorConReintentar, FilaDeInicio, ListaEnTarjeta, SeccionDeInicio } from './PiezasDeInicio'


/**
 * "Para preparar" del home de depósito (MV-13): los pedidos de hoy que esperan preparación, con el mismo conteo que las
 * pestañas del tablero (GET preparacion/conteos, solo lectura), y un toque lleva al tablero. Es un componente aparte porque
 * el padre solo lo monta con permiso de abrir el picking: sin permiso no se consulta nada.
 */
export function ParaPrepararInicio({ hoy }: { hoy: string }) {
  const router = useRouter()
  const activa = useIsFocused()
  const permisos = useAuthStore((s) => s.user?.permissions)
  const veTodos = hasCapability(permisos, 'CAP_VER_TODOS_LOS_DEPOSITOS')
  const depositoDeSesion = useDepositoSesionEfectivo()
  // Misma apertura que el tablero: hoy y, para quien ve todos los depósitos, el de la sesión.
  const q = useConteosPreparacion({ fechaDesde: hoy, fechaHasta: hoy, depositoId: veTodos ? (depositoDeSesion ?? undefined) : undefined }, { activa })
  const n = conteosDeColumnas(q.data)?.aPreparar ?? null

  const guardado = conservaLoGuardado(q.error, !!q.data)

  if (q.isError && !guardado) {
    return (
      <SeccionDeInicio titulo="Para preparar">
        <ErrorConReintentar texto="No se pudo cargar lo que hay para preparar." accessibilityLabel="Reintentar para preparar" onReintentar={() => q.refetch()} />
      </SeccionDeInicio>
    )
  }
  if (n == null) return <BloqueCargando accessibilityLabel="Cargando lo que hay para preparar" />
  return (
    <SeccionDeInicio titulo="Para preparar">
      {guardado ? <Notice tone="advertencia">{textoSinConexion(q.dataUpdatedAt)}</Notice> : null}
      <ListaEnTarjeta testID="deposito-preparar">
        <FilaDeInicio
          titulo={n === 0 ? 'Nada para preparar hoy' : plural(n, 'pedido para preparar hoy', 'pedidos para preparar hoy')}
          apoyo="Tablero de picking"
          punto={n ? 'atencion' : 'neutro'}
          onPress={() => router.push('/(tabs)/logistica/picking' as never)}
        />
      </ListaEnTarjeta>
    </SeccionDeInicio>
  )
}
