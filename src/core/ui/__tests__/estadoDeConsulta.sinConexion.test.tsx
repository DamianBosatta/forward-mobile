import React from 'react'
import { act, render, screen } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { ApiError } from '@/core/api/client'
import { ErrorDeConsulta } from '../estados/EstadoDeConsulta'

// El texto aprobado del dibujo "sin conexión" (`textoSinConexion`).
const SIN_CONEXION = /^Parece que no hay señal/
const DE_NUESTRO_LADO = /Algo salió mal de nuestro lado/

describe('ErrorDeConsulta: "Sin conexión" como causa (S11)', () => {
  afterEach(() => { act(() => { onlineManager.setOnline(true) }) })

  it('sin red y sin error (la consulta quedó en pausa) muestra el dibujo de sin conexión aunque la pantalla no lo avise', () => {
    onlineManager.setOnline(false)
    render(<ErrorDeConsulta error={null} titulo="No pudimos cargar la lista" />)
    expect(screen.getByText(SIN_CONEXION)).toBeTruthy()
    expect(screen.queryByText(DE_NUESTRO_LADO)).toBeNull()
  })

  it('lo que contestó el servidor sigue siendo un error del servidor, también sin red', () => {
    onlineManager.setOnline(false)
    render(<ErrorDeConsulta error={new ApiError(500, 'x')} titulo="No pudimos cargar la lista" />)
    expect(screen.getByText(DE_NUESTRO_LADO)).toBeTruthy()
    expect(screen.queryByText(SIN_CONEXION)).toBeNull()
  })
})
