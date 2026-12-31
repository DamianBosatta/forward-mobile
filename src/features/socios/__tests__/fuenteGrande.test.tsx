import React from 'react'
import { StyleSheet, Text } from 'react-native'
import { render, screen } from '@testing-library/react-native'
import { MapPin } from 'lucide-react-native'
import { TEMAS, conTema } from '@/core/ui/fw/__testing__/tema'
import { Fila } from '@/features/clientes/components/CreditoDelCliente'
import { conPermisos } from '@/features/clientes/__testing__/ayuda'
import { DatosDelProveedor } from '@/features/proveedores/components/DatosDelProveedor'
import { ProveedorCard } from '@/features/proveedores/components/ProveedorCard'
import { FilaBloqueada } from '../components/FilaBloqueada'
import { MenuDeSocio } from '../components/MenuDeSocio'
import { Accion, Seccion } from '../components/PiezasDeFicha'

// S12: with a large system font, text wraps between words or the block drops to the next line.
// jest does not lay out, so these assert the styles that let it happen; the look is checked on a device.

const mockDims = jest.fn()
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockDims() }))

const estiloDe = (nodo: { props: { style?: object } } | null) => StyleSheet.flatten(nodo?.props.style) as Record<string, unknown>
/** Nearest host ancestor of a text that lays its children in a row. */
function renglonDe(texto: string) {
  let nodo = screen.getByText(texto).parent
  while (nodo && !(typeof nodo.type === 'string' && estiloDe(nodo)?.flexDirection === 'row')) nodo = nodo.parent
  return estiloDe(nodo)
}
/** Outermost row above a text: the one that holds both sides. */
function renglonExterior(texto: string) {
  let nodo = screen.getByText(texto).parent
  let renglon: Record<string, unknown> | undefined
  while (nodo) {
    if (typeof nodo.type === 'string' && estiloDe(nodo)?.flexDirection === 'row') renglon = estiloDe(nodo)
    nodo = nodo.parent
  }
  return renglon
}
const conFuente = (fontScale: number) => mockDims.mockReturnValue({ width: 360, height: 800, scale: 2, fontScale })
const nada = () => {}

afterEach(() => conTema('light'))

describe.each(TEMAS)('letra grande en clientes y proveedores (%s)', (tema) => {
  beforeEach(() => { conTema(tema); conFuente(1) })

  it.each([[1, 72], [1.3, 93.6]])('con letra %s cada acción de la ficha reserva %s px y baja de renglón si no entra', (letra, minimo) => {
    conFuente(letra)
    render(<Accion icono={MapPin} label="Cómo llegar" onPress={nada} />)
    const accion = estiloDe(screen.getByRole('button'))
    expect(accion.minWidth).toBeCloseTo(minimo)
    // Basis equal to the minimum: with basis 0 the wrapped row was measured short and the balance card covered "Editar".
    expect(accion.flexGrow).toBe(1)
    expect(accion.flexBasis).toBeCloseTo(minimo)
  })

  it('el título de un bloque y su acción pasan a dos renglones', () => {
    render(<Seccion titulo="Condición de pago" accion={{ label: 'Pedir cambio', onPress: nada }}><Text>x</Text></Seccion>)
    expect(renglonExterior('Pedir cambio')).toBeTruthy()
    expect(renglonExterior('Condición de pago')).toMatchObject({ flexWrap: 'wrap' })
  })

  it('la fila bloqueada baja el valor', () => {
    render(<FilaBloqueada etiqueta="Condición frente al IVA" valor="Responsable Inscripto" />)
    expect(renglonExterior('Responsable Inscripto')).toMatchObject({ flexWrap: 'wrap' })
    expect(estiloDe(screen.getByText('Condición frente al IVA')).flexShrink).toBe(1)
  })

  it('la fila de crédito baja el importe', () => {
    render(<Fila etiqueta="Deuda vencida" valor="$ 1.234.567,00" />)
    expect(renglonDe('Deuda vencida')).toMatchObject({ flexWrap: 'wrap' })
  })

  it('en el menú, el detalle baja en vez de angostarse', () => {
    render(<MenuDeSocio visible onClose={nada} titulo="Kiosco" opciones={[{ clave: 'ver', label: 'Ver cuenta', detalle: 'Me debe $ 150.000', icono: MapPin, onPress: nada }]} />)
    expect(renglonDe('Me debe $ 150.000')).toMatchObject({ flexWrap: 'wrap' })
    expect(estiloDe(screen.getByText('Ver cuenta'))).toMatchObject({ flexShrink: 0, maxWidth: '100%' })
  })

  it('en la tarjeta para elegir proveedor el saldo baja', () => {
    conPermisos([{ module: 'MOD_CC', canRead: true }])
    render(<ProveedorCard proveedor={{ id: 'p', razonSocial: 'Insumos', puedeVerSaldo: true, saldoAmount: 1000 } as never} onPress={nada} />)
    expect(estiloDe(screen.getByTestId('saldo-proveedor')).flexWrap).toBe('wrap')
  })

  it('los horarios del proveedor bajan el chip', () => {
    render(<DatosDelProveedor proveedor={{ id: 'p', razonSocial: 'Insumos' } as never} puedeEditar={false} esAdmin={false} onEditar={nada} onPedirCambio={nada} />)
    expect(renglonDe('Horarios de entrega')).toMatchObject({ flexWrap: 'wrap' })
  })
})
