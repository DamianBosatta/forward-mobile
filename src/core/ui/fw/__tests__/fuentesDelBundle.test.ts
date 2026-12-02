/**
 * Audit 10, MP-02: the bundle must carry only the three Manrope weights the screens use (`FONT` in
 * libs/theme.ts). The `@expo-google-fonts/*` barrels `require` every variant, and with no tree shaking
 * Metro would pack all of them, so fonts are imported per weight and `useFonts` comes from `expo-font`.
 */
import fs from 'node:fs'
import path from 'node:path'

const raiz = path.resolve(__dirname, '../../../../..')
const leer = (relativa: string) => fs.readFileSync(path.join(raiz, relativa), 'utf8')

describe('fuentes del bundle (MP-02)', () => {
  const paquete = JSON.parse(leer('package.json')) as { dependencies: Record<string, string> }
  const layout = leer('app/_layout.tsx')

  it('does not depend on the Inter package: no screen uses it', () => {
    expect(paquete.dependencies['@expo-google-fonts/inter']).toBeUndefined()
    expect(layout).not.toMatch(/@expo-google-fonts\/inter/)
  })

  it('loads Manrope weights by direct path, never through the package barrel', () => {
    expect(layout).not.toMatch(/from '@expo-google-fonts\/manrope'/)
    for (const peso of ['600SemiBold', '700Bold', '800ExtraBold']) {
      expect(layout).toContain(`@expo-google-fonts/manrope/${peso}`)
    }
  })

  it('takes useFonts from expo-font', () => {
    expect(layout).toMatch(/import \{ useFonts \} from 'expo-font'/)
  })
})
