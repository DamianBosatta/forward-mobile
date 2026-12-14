import React from 'react'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { FotoDelCobro } from '../FotoDelCobro'

const mockCamara = jest.fn()
const mockGaleria = jest.fn()
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
  launchCameraAsync: (o: unknown) => mockCamara(o),
  launchImageLibraryAsync: (o: unknown) => mockGaleria(o),
}))

describe.each(TEMAS)('foto del cobro: paso "¿Se lee bien?" (%s)', (tema) => {
  const subir = jest.fn()
  const onUrl = jest.fn()
  const onSubiendo = jest.fn()
  const pintar = () => render(<FotoDelCobro que="del comprobante" url={null} subir={subir} onUrl={onUrl} onSubiendo={onSubiendo} />)

  beforeEach(() => {
    jest.clearAllMocks()
    conTema(tema)
    let n = 0
    mockCamara.mockImplementation(() => Promise.resolve({ canceled: false, assets: [{ uri: `file:///c-${++n}.jpg` }] }))
    mockGaleria.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///g.jpg' }] })
    subir.mockResolvedValue('https://r2.test/comprobante.jpg')
  })

  it('la foto no se sube hasta que se confirma; la ayuda habla del importe, la fecha y la operación', async () => {
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Sacar foto del comprobante' }))
    expect(await screen.findByText('¿Se lee bien?')).toBeTruthy()
    expect(screen.getByText('Fijate que se vean el importe, la fecha y el número de operación. Podés hacer zoom.')).toBeTruthy()
    expect(subir).not.toHaveBeenCalled()
    await userEvent.press(screen.getByText('Se ve bien, usar'))
    expect(subir).toHaveBeenCalledWith('file:///c-1.jpg')
    await waitFor(() => expect(onUrl).toHaveBeenCalled())
    expect(screen.queryByText('¿Se lee bien?')).toBeNull()
    expect(onUrl).toHaveBeenCalledWith('https://r2.test/comprobante.jpg')
  })

  it('"Repetir" vuelve a abrir la cámara y no sube la primera foto', async () => {
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Sacar foto del comprobante' }))
    await userEvent.press(await screen.findByText('Repetir'))
    await userEvent.press(await screen.findByText('Se ve bien, usar'))
    expect(mockCamara).toHaveBeenCalledTimes(2)
    expect(subir).toHaveBeenCalledTimes(1)
    expect(subir).toHaveBeenCalledWith('file:///c-2.jpg')
  })

  it('la foto de la galería también pasa por la vista previa, y "Repetir" vuelve a la galería', async () => {
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Elegir foto del comprobante de la galería' }))
    await userEvent.press(await screen.findByText('Repetir'))
    await userEvent.press(await screen.findByText('Se ve bien, usar'))
    expect(mockGaleria).toHaveBeenCalledTimes(2)
    expect(subir).toHaveBeenCalledWith('file:///g.jpg')
  })

  it('si el usuario cancela la cámara no hay vista previa', async () => {
    mockCamara.mockResolvedValue({ canceled: true, assets: [] })
    pintar()
    await userEvent.press(screen.getByRole('button', { name: 'Sacar foto del comprobante' }))
    expect(screen.queryByText('¿Se lee bien?')).toBeNull()
    expect(subir).not.toHaveBeenCalled()
  })
})
