#!/usr/bin/env node
/**
 * Lista los grupos de EAS Update que están en rollout, uno por línea. Lo usa `ota-rollout.yml`.
 *
 *   eas update:list --branch production --limit 10 --json --non-interactive | node scripts/rollouts-activos.js
 *
 * Android y iOS tienen runtime distinto, así que cada merge publica un grupo por plataforma: hay que
 * promover o revertir los dos. En curso es el grupo más nuevo de cada plataforma que todavía tiene
 * porcentaje (EAS lo borra al llegar a 100).
 */
function rolloutsActivos(lista) {
  const grupos = Array.isArray(lista) ? lista : lista?.currentPage
  if (!Array.isArray(grupos)) throw new Error('La salida de `eas update:list` no trae la lista de grupos.')
  const vistas = new Set()
  const activos = new Set()
  for (const { group, platforms, rolloutPercentage } of grupos) {
    for (const plataforma of String(platforms).split(',').map((p) => p.trim())) {
      if (vistas.has(plataforma)) continue
      vistas.add(plataforma)
      if (rolloutPercentage != null) activos.add(group)
    }
  }
  return [...activos]
}

module.exports = { rolloutsActivos }

if (require.main === module) {
  const activos = rolloutsActivos(JSON.parse(require('fs').readFileSync(0, 'utf8')))
  if (activos.length === 0) {
    console.error('No hay ningún rollout en curso.')
    process.exit(1)
  }
  console.log(activos.join('\n'))
}
