import React from 'react'
import { render, screen } from '@testing-library/react-native'
import { radii } from '@/libs/theme'
import { cajaDe, conTema, TEMAS } from '@/core/ui/fw/__testing__/tema'
import { formNuevo } from '../../lib/comprobante'
import { ComprobanteProveedorPantalla } from '../../components/ComprobanteProveedorPantalla'

jest.mock('@/core/api/client', () => ({ api: { get: jest.fn(), post: jest.fn() }, API_URL: '', ApiError: class extends Error {} }))
jest.mock('@/features/cuentas/components/FotoDelCobro', () => ({ FotoDelCobro: () => null }))

describe.each(TEMAS)('estética neutra: comprobante del proveedor (%s)', (modo) => {
  it('la zona de la foto usa el radio de tarjeta y sigue punteada', async () => {
    conTema(modo)
    await render(<ComprobanteProveedorPantalla visible form={formNuevo({}, '01/12/2026')} fotoUrl={null} onVolver={jest.fn()} onGuardar={jest.fn()} />)
    expect(cajaDe(screen.getByText('Foto de la factura'))).toMatchObject({ borderRadius: radii.tarjetaPlana, borderStyle: 'dashed' })
  })
})
