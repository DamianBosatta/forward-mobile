import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { CircleCheck, FileText, Search, Tag } from 'lucide-react-native'
import { themeColors, typeScale } from '@/libs/theme'
import { BottomBar, Notice, TopBar } from '../index'
import { TEMAS, conTema, estilo } from '../__testing__/tema'

afterEach(() => conTema('light'))

describe('TopBar', () => {
  it('el botón de atrás, las acciones y las pestañas responden', async () => {
    const volver = jest.fn()
    const buscar = jest.fn()
    const cabecera = jest.fn()
    render(
      <TopBar
        title="Nuevo pedido"
        subtitle="Tarantino 1898"
        leading={{ kind: 'atras', onPress: volver }}
        actions={[{ icon: Search, accessibilityLabel: 'Buscar', onPress: buscar }]}
        syncLabel="Guardado"
        tabs={[
          { label: 'Líneas (2)', selected: true, onPress: jest.fn() },
          { label: 'Cabecera', selected: false, onPress: cabecera },
        ]}
      />,
    )
    await userEvent.press(screen.getByRole('button', { name: 'Volver' }))
    await userEvent.press(screen.getByRole('button', { name: 'Buscar' }))
    await userEvent.press(screen.getByRole('tab', { name: 'Cabecera' }))
    expect([volver, buscar, cabecera].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
    expect(screen.getByRole('tab', { name: 'Líneas (2)' })).toBeSelected()
    expect(screen.getByLabelText('Guardado')).toBeTruthy()
  })

  it('lineasMultiples deja el título y el subtítulo en hasta 2 líneas; por defecto, 1', () => {
    const { rerender } = render(<TopBar title="Av. Rivadavia 4521, piso 3 depto B" subtitle="Cuenta corriente · Panadería" />)
    expect(screen.getByText('Av. Rivadavia 4521, piso 3 depto B').props.numberOfLines).toBe(1)
    expect(screen.getByText('Cuenta corriente · Panadería').props.numberOfLines).toBe(1)
    rerender(<TopBar lineasMultiples title="Av. Rivadavia 4521, piso 3 depto B" subtitle="Cuenta corriente · Panadería" />)
    expect(screen.getByText('Av. Rivadavia 4521, piso 3 depto B').props.numberOfLines).toBe(2)
    expect(screen.getByText('Cuenta corriente · Panadería').props.numberOfLines).toBe(2)
  })

  it('una acción con label muestra el texto y responde; sin label no hay texto', async () => {
    const transferir = jest.fn()
    const { rerender } = render(<TopBar title="Cuentas" actions={[{ icon: Search, accessibilityLabel: 'Transferir', onPress: transferir }]} />)
    expect(screen.queryByText('Transferir')).toBeNull()
    rerender(<TopBar title="Cuentas" actions={[{ icon: Search, accessibilityLabel: 'Transferir', label: 'Transferir', onPress: transferir }]} />)
    expect(screen.getByText('Transferir')).toBeTruthy()
    await userEvent.press(screen.getByRole('button', { name: 'Transferir' }))
    expect(transferir).toHaveBeenCalledTimes(1)
  })

  it.each(TEMAS)('tema %s: barra, título y punto de sincronizado con los tokens', (tema) => {
    conTema(tema)
    const c = themeColors[tema]
    render(<TopBar title="Inicio" leading={{ kind: 'menu', onPress: jest.fn() }} syncLabel="Guardado" />)
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeTruthy()
    expect(estilo(screen.getByRole('header')).color).toBe(c.onTopBarStrong)
    expect(estilo(screen.getByTestId('topbar-sync-dot')).backgroundColor).toBe(c.success)
  })
})

describe('BottomBar', () => {
  const items = (presupuesto = jest.fn()) => [
    { key: 'presupuesto', label: 'Presupuesto', icon: FileText, onPress: presupuesto },
    { key: 'pedido', label: 'Pedido', icon: Tag, onPress: jest.fn() },
  ]

  it('marca el activo y llama al ítem tocado', async () => {
    const presupuesto = jest.fn()
    render(<BottomBar items={items(presupuesto)} activeKey="pedido" />)
    expect(screen.getByRole('button', { name: 'Pedido' })).toBeSelected()
    expect(screen.getByRole('button', { name: 'Presupuesto' })).not.toBeSelected()
    await userEvent.press(screen.getByRole('button', { name: 'Presupuesto' }))
    expect(presupuesto).toHaveBeenCalledTimes(1)
  })

  it.each(TEMAS)('tema %s: el activo lleva raya accentText y el rótulo en text', (tema) => {
    conTema(tema)
    const c = themeColors[tema]
    render(<BottomBar items={items()} activeKey="pedido" />)
    expect(estilo(screen.getByText('Pedido')).color).toBe(c.text)
    expect(estilo(screen.getByText('Presupuesto')).color).toBe(c.textMuted)
    expect(estilo(screen.getByTestId('barra-raya-activa')).backgroundColor).toBe(c.accentText)
  })

  it.each(TEMAS)('tema %s: la raya es un trazo corto en el activo; ni un solo ítem ni los inactivos llevan franja de borde (F720)', (tema) => {
    conTema(tema)
    const { rerender } = render(<BottomBar items={items().slice(0, 1)} activeKey="presupuesto" />)
    const boton = estilo(screen.getByRole('button', { name: 'Presupuesto' }))
    expect(boton.borderTopWidth).toBeUndefined()
    const raya = estilo(screen.getByTestId('barra-raya-activa'))
    expect(raya).toMatchObject({ width: 24, height: 3, alignSelf: 'center', position: 'absolute', top: 0 })
    rerender(<BottomBar items={items()} activeKey="pedido" />)
    expect(screen.getAllByTestId('barra-raya-activa')).toHaveLength(1)
  })
})

describe('Notice', () => {
  it('el de peligro se anuncia como alerta; los demás no', () => {
    render(
      <>
        <Notice tone="peligro">El precio está por debajo del costo.</Notice>
        <Notice tone="advertencia" title="Tu tope es 10 %.">Va a quedar por autorizar.</Notice>
      </>,
    )
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent('El precio está por debajo del costo.')
    expect(screen.getByText(/Va a quedar por autorizar/)).toHaveTextContent('Tu tope es 10 %. Va a quedar por autorizar.')
  })

  it.each(TEMAS)('tema %s: texto en tinta e ícono del estado sobre el relleno suave', (tema) => {
    conTema(tema)
    const c = themeColors[tema]
    render(<Notice tone="exito" testID="aviso">Pedido guardado.</Notice>)
    expect(estilo(screen.getByTestId('aviso')).backgroundColor).toBe(c.aviso.exito.fondo)
    expect(estilo(screen.getByText('Pedido guardado.')).color).toBe(c.aviso.exito.texto)
    expect(screen.UNSAFE_getByType(CircleCheck).props.color).toBe(c.aviso.exito.icono)
  })
})

describe.each(TEMAS)('TopBar: the save dot and the title (%s)', (tema) => {
  beforeEach(() => conTema(tema))

  const punto = (syncLabel: string) => {
    render(<TopBar title="Nueva venta" syncLabel={syncLabel} />)
    return estilo(screen.getByTestId('topbar-sync-dot')).backgroundColor
  }

  it.each(['Guardado', 'Borrador guardado'])('"%s" is green', (texto) => {
    expect(punto(texto)).toBe(themeColors[tema].success)
  })

  it.each(['Sin guardar', 'Sin autoguardado'])('"%s" is not green: it is the error colour', (texto) => {
    expect(punto(texto)).toBe(themeColors[tema].dangerFill)
  })

  it.each(['Guardando…', 'Creando borrador…'])('"%s" is not saved yet: in-progress colour', (texto) => {
    expect(punto(texto)).toBe(themeColors[tema].info)
  })

  it('the title has no fixed line height, so a large font does not clip its descenders', () => {
    render(<TopBar title="Hola, Diego" />)
    const estiloTitulo = estilo(screen.getByRole('header', { name: 'Hola, Diego' }))
    expect(estiloTitulo.lineHeight).toBeUndefined()
    expect(estiloTitulo.fontSize).toBe(typeScale.titulo.fontSize)
  })
})
