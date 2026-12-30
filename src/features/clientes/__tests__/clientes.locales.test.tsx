import React from 'react'
import { Linking } from 'react-native'
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import { textoHorario } from '@/core/utils/horario'
import { conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { LocalesDeEntrega } from '../components/LocalesDeEntrega'
import { renderConQuery } from '../__testing__/ayuda'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: '' }))
const get = api.get as jest.Mock
const post = api.post as jest.Mock

const LOCAL = { id: 'd1', nombre: 'Local centro', direccion: 'Güemes 3480', localidad: 'Mar del Plata', esPrincipal: true, sinUbicar: false }

describe.each(TEMAS)('LocalesDeEntrega (%s)', (tema) => {
  beforeEach(() => {
    jest.clearAllMocks()
    conTema(tema)
    get.mockResolvedValue([LOCAL])
    post.mockResolvedValue('d2')
  })

  it('lists the client addresses and hides "Agregar" without permission', async () => {
    renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar={false} />)
    expect(await screen.findByText('Güemes 3480')).toBeTruthy()
    expect(screen.getByText(/Principal/)).toBeTruthy()
    expect(screen.queryByText('Agregar')).toBeNull()
  })

  it('shows schedule and name with phone, and opens WhatsApp and the map', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    const horario = [{ dia: 1, desde: '08:00', hasta: '12:00' }]
    get.mockResolvedValue([{ ...LOCAL, telefono: '2235551234', horario }])
    renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar={false} />)

    expect(await screen.findByText(textoHorario(horario)!)).toBeTruthy()
    expect(screen.getByText(/^Local centro · .*1234$/)).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: /WhatsApp/ }))
    await waitFor(() => expect(abrir).toHaveBeenLastCalledWith(expect.stringContaining('wa.me/542235551234')))
    fireEvent.press(screen.getByRole('button', { name: 'Cómo llegar a Güemes 3480' }))
    expect(abrir).toHaveBeenLastCalledWith(expect.stringContaining('query=G%C3%BCemes%203480'))
  })

  it('has no WhatsApp button for a local without phone', async () => {
    renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar={false} />)

    await screen.findByText('Güemes 3480')
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
  })

  it('creates the address through the existing endpoint when the seller adds a local', async () => {
    renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar />)
    await screen.findByText('Güemes 3480')
    fireEvent.press(screen.getByText('Agregar'))
    fireEvent.changeText(screen.getByLabelText(/Nombre del local/), 'Depósito')
    fireEvent.changeText(screen.getByLabelText(/Calle y número/), 'Ruta 2 km 400')
    fireEvent.changeText(screen.getByLabelText(/Localidad/), 'Santa Clara')
    fireEvent.press(screen.getByText('Guardar local'))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/socios-comerciales/c1/direcciones', { nombre: 'Depósito', direccion: 'Ruta 2 km 400', localidad: 'Santa Clara' }))
  })

  it('does not post and shows the errors when required fields are empty', async () => {
    renderConQuery(<LocalesDeEntrega clienteId="c1" puedeAgregar />)
    await screen.findByText('Güemes 3480')
    fireEvent.press(screen.getByText('Agregar'))
    fireEvent.press(screen.getByText('Guardar local'))
    expect(await screen.findByText('Escribí la calle y el número.')).toBeTruthy()
    expect(post).not.toHaveBeenCalled()
  })
})
