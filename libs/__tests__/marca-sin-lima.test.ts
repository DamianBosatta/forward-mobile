import { readFileSync } from 'fs'
import { join } from 'path'

// Dirección C (S2): la única marca es el teal de los botones. Lista positiva de piezas ya migradas: cada unidad
// suma las suyas; no hay lista de excepciones.
const MIGRADOS = [
  'src/core/ui/fw/Fab.tsx',
  'src/core/ui/fw/NuevaVentaCentral.tsx',
  'src/core/ui/fw/TopBar.tsx',
  'src/core/ui/fw/BottomBar.tsx',
  'src/core/ui/fw/DrawerItem.tsx',
  'src/core/ui/fw/DrawerExpandable.tsx',
  'src/core/ui/fw/DrawerGroupTitle.tsx',
  'src/core/ui/fw/DrawerHeader.tsx',
  'src/core/ui/fw/OptionCard.tsx',
  'src/core/ui/fw/Segmented.tsx',
  'src/core/ui/fw/FiltroChip.tsx',
  'src/core/ui/fw/AvisoGuardarAntesDeSalir.tsx',
  'src/core/ui/fw/Progress.tsx',
  'src/core/ui/fw/TotalsRow.tsx',
  'src/components/layout/CustomDrawerContent.tsx',
  'src/components/layout/AccionPrincipalFab.tsx',
]

describe('piezas sin lima (dirección C, S2)', () => {
  it.each(MIGRADOS)('%s no usa el token lime ni su valor', (archivo) => {
    const fuente = readFileSync(join(__dirname, '..', '..', archivo), 'utf8')
    expect(fuente).not.toMatch(/\blime\b|#e0eb3c/i)
  })
})
