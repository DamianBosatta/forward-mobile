import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import pkg from '../package.json'

// Without EXPO_PUBLIC_USE_RN_FETCH=1 the app uses Expo's fetch and hangs against the local server (same as the eas.json profiles).
// The flag lives in the .env files, not in the package.json scripts: the fingerprint runtime hashes the scripts, and changing them
// moves the runtime away from the store build, so no OTA reaches any phone (it happened with #271).
describe('EXPO_PUBLIC_USE_RN_FETCH=1 for the local app', () => {
  it.each(['.env.development', '.env.production'])('%s sets it', archivo => {
    const contenido = readFileSync(join(__dirname, '..', archivo), 'utf8')
    expect(contenido).toMatch(/^EXPO_PUBLIC_USE_RN_FETCH=1\s*$/m)
  })

  it.each(['start', 'start:prod', 'start:local', 'android'])('the %s script does not set environment variables of the bundle', nombre => {
    expect((pkg.scripts as Record<string, string>)[nombre]).not.toContain('EXPO_PUBLIC_')
  })
})
