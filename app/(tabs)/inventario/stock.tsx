import React, { useEffect } from 'react'
import { router } from 'expo-router'
import { useFiltroPersistente } from '@/core/hooks/useFiltroPersistente'
import { View } from 'react-native'
import { opcionDeRuta, textoDeRuta, useParametrosDeRuta } from '@/core/navigation/parametrosDeRuta'
import { useColors } from '@/libs/theme'
import { useResponsive } from '@/libs/useResponsive'
import { TopBar, useMenuLeading } from '@/core/ui/fw'
import { RequirePermission } from '@/core/ui'
import { BusquedaBajoBarra } from '@/features/inventario/components/BusquedaBajoBarra'
import { StockPorDeposito } from '@/features/inventario/components/StockPorDeposito'
import { usePuedeFiltrarNegativos } from '@/features/inventario/hooks/useStockPorDeposito'
import { useRefrescarAlEnfocar } from '@/core/hooks/useRefrescarAlEnfocar'

/** Desde acá las Tarjetas van de a cuatro y la Lista se ve como tabla. */
const ANCHO_TABLET = 600

/** Stock, solo ver, con la estructura de "Inventario & Stock" de la web (S16). Se abre buscando `?busqueda=` si viene de la ficha, o filtrado con `?negativos=true` desde Inicio. */
export default function StockScreen() {
  useRefrescarAlEnfocar()
  const menu = useMenuLeading()
  const c = useColors()
  const { width } = useResponsive()
  const { busqueda: inicial, negativos } = useParametrosDeRuta({ busqueda: textoDeRuta(100), negativos: opcionDeRuta(['true']) })
  const [busqueda, setBusqueda] = useFiltroPersistente('stock.busqueda', inicial ?? '')
  const pedirNegativos = usePuedeFiltrarNegativos() && negativos === 'true'
  // La fila de Inicio cuenta todos los negativos: se borra la búsqueda guardada. El parámetro se saca una vez leído,
  // o la misma fila no volvería a poner el filtro (como `filtroDeRuta` en Ventas y Compras).
  useEffect(() => {
    if (!pedirNegativos) return
    setBusqueda('')
    router.setParams({ negativos: undefined })
  }, [pedirNegativos, setBusqueda])

  return (
    <RequirePermission module="MOD_STOCK" action="read" mode="screen">
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <TopBar
          title="Stock"
          subtitle="Solo consulta"
          leading={menu}
        />
        <BusquedaBajoBarra value={busqueda} onChangeText={setBusqueda} />
        <StockPorDeposito busqueda={pedirNegativos ? '' : busqueda} tablet={width >= ANCHO_TABLET} pedirNegativos={pedirNegativos} />
      </View>
    </RequirePermission>
  )
}
