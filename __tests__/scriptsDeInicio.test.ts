import pkg from '../package.json'

// Sin EXPO_PUBLIC_USE_RN_FETCH=1 la app usa el fetch de Expo y se cuelga con el servidor local (igual que en los perfiles de eas.json).
describe('los scripts que levantan la app fijan EXPO_PUBLIC_USE_RN_FETCH=1', () => {
  it.each(['start', 'start:prod', 'start:local', 'android'])('%s', nombre => {
    expect((pkg.scripts as Record<string, string>)[nombre]).toContain('EXPO_PUBLIC_USE_RN_FETCH=1')
  })
})
