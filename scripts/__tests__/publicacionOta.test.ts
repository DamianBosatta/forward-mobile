import fs from 'node:fs'
import path from 'node:path'

const leer = (archivo: string) =>
  fs.readFileSync(path.resolve(__dirname, '../../.github/workflows', archivo), 'utf8').replace(/\r\n/g, '\n')

/** El paso `name:` de un job: desde su línea hasta el siguiente paso (`      - `). */
const paso = (yaml: string, nombre: string) => {
  const ini = yaml.indexOf(`- name: ${nombre}`)
  if (ini < 0) throw new Error(`No encuentro el paso "${nombre}"`)
  const fin = yaml.indexOf('\n      - ', ini + 1)
  return yaml.slice(ini, fin < 0 ? undefined : fin)
}

describe('publicación de OTA en CI (MS-01, MS-02, MA-01)', () => {
  const ci = leer('ci.yml')

  it('MS-01: cada merge se publica a un porcentaje de los teléfonos, nunca al 100 %', () => {
    const publicar = paso(ci, 'Publish update to production (staged rollout)')
    expect(publicar).toContain('eas update --channel production')
    expect(publicar).toContain('--rollout-percentage "$OTA_ROLLOUT_PERCENTAGE"')
    expect(ci).toMatch(/OTA_ROLLOUT_PERCENTAGE: '([1-9]|[1-4][0-9])'/)
  })

  it('MS-01: nunca fuerza el cierre de un rollout activo (mandaría la OTA a todos de golpe)', () => {
    const sinComentarios = ci
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n')
    expect(sinComentarios).not.toContain('--force-end-active-rollout')
  })

  it('MS-01: existe el flujo manual para promover o revertir el rollout', () => {
    const rollout = leer('ota-rollout.yml')
    expect(rollout).toContain('workflow_dispatch')
    expect(rollout).toContain('eas update:edit')
    expect(rollout).toContain('eas update:revert-update-rollout')
  })

  it('MS-02: sube los sourcemaps a Sentry sin hacer fallar un update ya publicado', () => {
    const subir = paso(ci, 'Upload source maps to Sentry')
    expect(subir).toContain('sentry-expo-upload-sourcemaps dist')
    expect(subir).toContain('continue-on-error: true')
    expect(subir).toContain('SENTRY_AUTH_TOKEN: ${{ secrets.SENTRY_AUTH_TOKEN }}')
    expect(ci.indexOf('Upload source maps to Sentry')).toBeGreaterThan(ci.indexOf('Publish update to production'))
  })

  it('MA-01: el job de contrato corre la comparación de reglasDeRuta con forward-system y la exige', () => {
    const contrato = ci.slice(ci.indexOf('\n  contrato:'), ci.indexOf('\n  publish-update:'))
    expect(contrato).toContain('npx jest src/core/auth/__tests__/reglasDeRuta.test.ts')
    expect(contrato).toContain("FORWARD_SYSTEM_REPO: forward-system")
    expect(contrato).toContain("CHECK_REGLAS_EXIGIR_FUENTE: '1'")
  })
})
