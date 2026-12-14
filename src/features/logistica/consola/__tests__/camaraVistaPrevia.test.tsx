import React from 'react'
import { render, screen, userEvent } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { CamaraChofer } from '../CamaraChofer'
import { dispararFoto, reiniciarCamara, tomarFoto } from '../../__testing__/camara'

jest.mock('expo-camera', () => require('@/features/logistica/__testing__/camara').expoCameraSimulada)

describe.each(TEMAS)('cámara del chofer: paso "¿Se lee bien?" (%s)', (tema) => {
  const onFoto = jest.fn()
  const onCerrar = jest.fn()
  const pintar = () => render(<CamaraChofer visible titulo="Foto del remito" onCerrar={onCerrar} onFoto={onFoto} />)

  beforeEach(() => {
    jest.clearAllMocks()
    conTema(tema)
    reiniciarCamara()
  })

  it('al sacar la foto no la entrega todavía: muestra la vista previa con la ayuda y los dos botones', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    expect(await screen.findByText('¿Se lee bien?')).toBeTruthy()
    expect(screen.getByText('Fijate que se vean el número, la firma y la fecha. Podés hacer zoom.')).toBeTruthy()
    expect(screen.getByText('Repetir')).toBeTruthy()
    expect(screen.getByText('Se ve bien, usar')).toBeTruthy()
    expect(onFoto).not.toHaveBeenCalled()
  })

  it('advierte al chofer que revise que la foto se lea antes de usarla', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    expect(await screen.findByText(/Revisá que la foto se vea nítida: el número de remito, la firma y los importes tienen que leerse/)).toBeTruthy()
    expect(screen.getByText(/tocá Repetir/)).toBeTruthy()
  })

  it('la advertencia se puede cambiar', async () => {
    render(<CamaraChofer visible titulo="Foto del lugar" advertenciaPreview="Que se vea la puerta." onCerrar={onCerrar} onFoto={onFoto} />)
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    expect(await screen.findByText('Que se vea la puerta.')).toBeTruthy()
  })

  it('"Se ve bien, usar" entrega esa foto, una sola vez', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    await userEvent.press(await screen.findByText('Se ve bien, usar'))
    expect(onFoto).toHaveBeenCalledTimes(1)
    expect(onFoto).toHaveBeenCalledWith('file:///foto-1.jpg')
  })

  it('"Repetir" descarta la foto y vuelve a la cámara; la segunda sí se entrega', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    await userEvent.press(await screen.findByText('Repetir'))
    expect(onFoto).not.toHaveBeenCalled()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    await userEvent.press(await screen.findByText('Se ve bien, usar'))
    expect(onFoto).toHaveBeenCalledTimes(1)
    expect(onFoto).toHaveBeenCalledWith('file:///foto-2.jpg')
  })

  it('la ayuda se puede cambiar', async () => {
    render(<CamaraChofer visible titulo="Foto del lugar" ayudaPreview="Fijate que se vea la puerta." onCerrar={onCerrar} onFoto={onFoto} />)
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    expect(await screen.findByText('Fijate que se vea la puerta. Podés hacer zoom.')).toBeTruthy()
  })

  it('la calidad no sube sin medir el tamaño: sigue en 0.4 (el servidor corta en 2 MB)', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Sacar la foto'))
    expect(tomarFoto).toHaveBeenCalledWith({ quality: 0.4 })
  })

  it('"Cancelar la foto" cierra sin entregar nada', async () => {
    pintar()
    await userEvent.press(await screen.findByLabelText('Cancelar la foto'))
    expect(onCerrar).toHaveBeenCalledTimes(1)
    expect(onFoto).not.toHaveBeenCalled()
  })

  it('el helper dispararFoto se queda en la vista previa', async () => {
    const Formulario = () => {
      const [abierta, setAbierta] = React.useState(false)
      const { Pressable, Text } = require('react-native')
      return (
        <>
          <Pressable accessibilityLabel="Sacar foto del remito" onPress={() => setAbierta(true)}><Text>x</Text></Pressable>
          <CamaraChofer visible={abierta} titulo="Foto" onCerrar={() => setAbierta(false)} onFoto={onFoto} />
        </>
      )
    }
    render(<Formulario />)
    await dispararFoto('Sacar foto del remito')
    expect(await screen.findByText('¿Se lee bien?')).toBeTruthy()
  })
})
