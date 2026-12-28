import { shadowMd, shadowSm } from '../theme'

// Las tarjetas de contenido son planas (sin sombra); solo lo que flota tiene sombra.
describe.each(['light', 'dark'] as const)('sombra (%s)', (esquema) => {
  it('shadowSm, la de las tarjetas, no dibuja nada', () => {
    expect(shadowSm[esquema]).toMatchObject({ shadowOpacity: 0, shadowRadius: 0, elevation: 0 })
  })

  it('shadowMd, la de lo que flota, se sigue viendo', () => {
    expect(shadowMd[esquema].shadowOpacity).toBeGreaterThan(0)
    expect(shadowMd[esquema].elevation).toBeGreaterThan(0)
  })
})
