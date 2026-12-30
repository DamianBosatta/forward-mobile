import React from 'react'
import { screen } from '@testing-library/react-native'
import { api } from '@/core/api/client'
import type { SocioDetailDto } from '@/libs/api-client/types'
import { DatosDelCliente } from '../components/DatosDelCliente'
import { clienteDeLista, conPermisos, renderConQuery } from '../__testing__/ayuda'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: '' }))
const get = api.get as jest.Mock

const local = (id: string, direccion: string) => ({ id, nombre: id, direccion, localidad: 'Mar del Plata', esPrincipal: id === 'd1', sinUbicar: false })

const titulos = () => screen.getAllByRole('header').map((t) => t.props.children as string)

async function abrirDatos(locales: ReturnType<typeof local>[]) {
  get.mockResolvedValue(locales)
  renderConQuery(
    <DatosDelCliente cliente={clienteDeLista() as unknown as SocioDetailDto} estado={undefined} puedeEditar puedeSolicitar onEditar={jest.fn()} onPedirCambio={jest.fn()} />,
  )
  await screen.findByText(locales[0]!.direccion)
}

describe('orden de los bloques de Datos del cliente', () => {
  beforeEach(() => conPermisos([]))

  it('con varios locales, "Locales de entrega" va primero', async () => {
    await abrirDatos([local('d1', 'Güemes 3480'), local('d2', 'Calle 12 845')])
    expect(titulos()[0]).toBe('Locales de entrega')
    expect(titulos().filter((t) => t === 'Locales de entrega')).toHaveLength(1)
  })

  it('con un solo local, el contacto va primero y los locales al final', async () => {
    await abrirDatos([local('d1', 'Güemes 3480')])
    expect(titulos()[0]).toBe('Contacto')
    expect(titulos().at(-1)).toBe('Locales de entrega')
  })
})
