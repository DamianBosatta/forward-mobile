import fs from 'node:fs'
import path from 'node:path'
import { rolloutsActivos } from '../rollouts-activos'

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

  it('MS-01: revertir nombra el grupo y el mensaje, lo único que EAS acepta sin preguntas', () => {
    const revertir = paso(leer('ota-rollout.yml'), 'Revert the rollout')
    expect(revertir).toContain('--group "$GROUP" --message')
    expect(revertir).not.toContain('--channel')
  })

  it('MS-01: promover y revertir recorren todos los rollouts en curso (Android y iOS son grupos distintos)', () => {
    const rollout = leer('ota-rollout.yml')
    expect(rollout).not.toContain('--platform android')
    for (const nombre of ['Revert the rollout', 'Change the rollout percentage']) {
      expect(paso(rollout, nombre)).toContain('for GROUP in $GROUPS_EN_CURSO')
    }
  })

  it('MS-01: en curso es solo lo último de cada plataforma que todavía tiene porcentaje', () => {
    const grupo = (group: string, platforms: string, rolloutPercentage?: number) => ({ group, platforms, rolloutPercentage })
    expect(rolloutsActivos({ currentPage: [grupo('a2', 'android', 20), grupo('i2', 'ios', 20), grupo('i1', 'ios'), grupo('a1', 'android')] })).toEqual(['a2', 'i2'])
    expect(rolloutsActivos({ currentPage: [grupo('i2', 'ios', 20), grupo('a2', 'android'), grupo('a1', 'android', 20)] })).toEqual(['i2'])
    expect(rolloutsActivos({ currentPage: [grupo('ambas', 'android, ios', 20)] })).toEqual(['ambas'])
    expect(rolloutsActivos({ currentPage: [grupo('a2', 'android'), grupo('i2', 'ios')] })).toEqual([])
    expect(() => rolloutsActivos({ error: 'x' })).toThrow()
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
