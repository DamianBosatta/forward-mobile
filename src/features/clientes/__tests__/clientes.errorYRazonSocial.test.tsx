/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react'
import { ScrollView } from 'react-native'
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import { ClienteForm } from '@/features/clientes/components/ClienteForm'
// The legacy single-page form (edit, and the engine rules of the alta): the route now opens the step-by-step alta.
const ClienteFormScreen = () => <ClienteForm id={(useLocalSearchParams() as { id?: string }).id} />
import { api } from '@/core/api/client'
import { conPermisos, renderConQuery } from '../__testing__/ayuda'

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
}))
jest.mock('expo-router/react-navigation', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))
jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() }, API_URL: '' }))

const post = api.post as jest.Mock

beforeEach(() => {
  jest.clearAllMocks()
  post.mockResolvedValue('nuevo-id')
  conPermisos([{ module: 'MOD_CLIENTES', canRead: true, canCreate: true, canUpdate: true }])
})

const layout = (testID: string, y: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 80 } } })

describe('alta de cliente: razón social obligatoria y vista al primer error (F712, F713)', () => {
  it('la razón social figura como obligatoria y, vacía, frena el guardado con el texto del servidor', async () => {
    renderConQuery(<ClienteFormScreen />)
    expect(screen.getAllByText(/obligatorio/).length).toBeGreaterThan(0)
    fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Av. del Valle 89')
    fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Kiosco Chela')
    fireEvent.changeText(screen.getByLabelText('Contacto'), 'Chela')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '1146582291')
    fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567-1')
    await userEvent.press(screen.getByRole('button', { name: 'Guardar y vender' }))

    expect(post).not.toHaveBeenCalled()
    expect(await screen.findByText('La razón social es requerida.')).toBeTruthy()
  })

  it('con la razón social completa sigue guardando', async () => {
    renderConQuery(<ClienteFormScreen />)
    fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Av. del Valle 89')
    fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Kiosco Chela')
    fireEvent.changeText(screen.getByLabelText('Contacto'), 'Chela')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '1146582291')
    fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567-1')
    fireEvent.changeText(screen.getByLabelText(/Razón social/), 'Graciela Ruiz')
    await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
  })

  it('"Guardar y vender" lleva la vista al primer campo con error', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as any, 'scrollTo').mockImplementation(() => {})
    renderConQuery(<ClienteFormScreen />)
    layout('grupo-Entrega', 100)
    layout('grupo-Datos de contacto', 900)
    layout('campo-nombreContacto', 0)
    layout('campo-telefono', 80)
    fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Av. del Valle 89')
    fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Kiosco Chela')
    fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567-1')
    fireEvent.changeText(screen.getByLabelText(/Razón social/), 'Graciela Ruiz')
    await userEvent.press(screen.getByRole('button', { name: 'Guardar y vender' }))

    expect(post).not.toHaveBeenCalled()
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ y: 900 - 8, animated: true }))
    scrollTo.mockRestore()
  })

  it('un formulario válido no mueve la vista', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype as any, 'scrollTo').mockImplementation(() => {})
    renderConQuery(<ClienteFormScreen />)
    fireEvent.changeText(screen.getByLabelText('Dirección de entrega'), 'Av. del Valle 89')
    fireEvent.changeText(screen.getByLabelText('Nombre del local'), 'Kiosco Chela')
    fireEvent.changeText(screen.getByLabelText('Contacto'), 'Chela')
    fireEvent.changeText(screen.getByLabelText('Teléfono'), '1146582291')
    fireEvent.changeText(screen.getByLabelText('CUIT'), '30-71234567-1')
    fireEvent.changeText(screen.getByLabelText(/Razón social/), 'Graciela Ruiz')
    await userEvent.press(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(scrollTo).not.toHaveBeenCalled()
    scrollTo.mockRestore()
  })
})

it('los textos del alta tienen el tope del servidor (Q101)', () => {
  renderConQuery(<ClienteFormScreen />)
  expect(screen.getByLabelText('Nombre del local').props.maxLength).toBe(160)
  expect(screen.getByLabelText('Contacto').props.maxLength).toBe(160)
  expect(screen.getByLabelText(/Localidad/).props.maxLength).toBe(100)
})
