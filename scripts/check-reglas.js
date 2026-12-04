// Gate de las reglas compartidas (C-022, D25): la copia en libs/reglas tiene que ser la que dice
// libs/reglas/reglas.hash y, si forward-system es alcanzable, la que tiene forward-system.
// Repo en FORWARD_SYSTEM_REPO (default ../fs-combo); ref en FORWARD_SYSTEM_REF (default origin/main).
// Si el repo no está, solo verifica la copia contra su hash; con CHECK_REGLAS_EXIGIR_FUENTE=1 eso falla.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { listar, hashDe, REGLAS_DATOS } = require('./reglas-hash');
const { COPIAS, compararCopia } = require('./check-reglas-copias');

const repo = process.env.FORWARD_SYSTEM_REPO || path.join('..', 'fs-combo');
const ref = process.env.FORWARD_SYSTEM_REF || 'origin/main';
const fuente = 'forward-frontend/packages/reglas/src';
const carpeta = path.join('libs', 'reglas');

let fallo = false;
const archivos = listar(carpeta, carpeta, ['.ts', '.json']);
const local = hashDe(archivos, (rel) => fs.readFileSync(path.join(carpeta, rel), 'utf8'));
const guardado = fs.readFileSync(path.join(carpeta, 'reglas.hash'), 'utf8').trim();
if (local !== guardado) {
  console.error(
    `libs/reglas fue editada a mano: su hash ${local} no es el de reglas.hash (${guardado}).\n` +
      'Volvé a copiarla: npm run sync:reglas',
  );
  fallo = true;
} else {
  console.log(`libs/reglas coincide con reglas.hash (${guardado.slice(0, 12)}).`);
}

function git(args) {
  return spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
const existe = fs.existsSync(repo) && git(['rev-parse', '--git-dir']).status === 0;
if (!existe) {
  if (process.env.CHECK_REGLAS_EXIGIR_FUENTE === '1') {
    console.error(`No encuentro forward-system en ${repo} (FORWARD_SYSTEM_REPO).`);
    fallo = true;
  } else {
    console.log(`forward-system no está en ${repo}: solo se verificó la copia contra su hash.`);
  }
} else {
  if (ref.startsWith('origin/')) git(['fetch', '-q', 'origin', ref.slice('origin/'.length)]);
  const lista = git(['ls-tree', '-r', '--name-only', ref, fuente]);
  if (lista.status !== 0) {
    console.error(`git ls-tree falló para ${ref} en ${repo}:\n${lista.stderr}`);
    process.exit(2);
  }
  const rels = lista.stdout
    .split('\n')
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => f.slice(fuente.length + 1));
  const remoto = hashDe(
    [...rels, ...Object.keys(REGLAS_DATOS)],
    (rel) => git(['show', `${ref}:${REGLAS_DATOS[rel] ?? `${fuente}/${rel}`}`]).stdout,
  );
  if (remoto !== guardado) {
    console.error(`libs/reglas está desactualizada respecto de forward-system ${ref}.\nCopiala de nuevo: npm run sync:reglas`);
    fallo = true;
  } else {
    console.log(`libs/reglas coincide con forward-system ${ref}.`);
  }
}

// MA-04: las copias de la web fuera de libs/reglas (tabla de rutas, total de venta). Sin el repo se verifica
// que sigan siendo reconocibles (marcadores y función presentes); con el repo, que sean las de la web.
for (const copia of COPIAS) {
  try {
    const textoLocal = fs.readFileSync(copia.local, 'utf8');
    if (!existe) {
      copia.delLocal(textoLocal);
      continue;
    }
    const web = git(['show', `${ref}:${copia.fuente}`]);
    if (web.status !== 0) {
      console.error(`git show ${ref}:${copia.fuente} falló en ${repo}:
${web.stderr}`);
      fallo = true;
      continue;
    }
    const motivo = compararCopia(copia, textoLocal, web.stdout);
    if (motivo) {
      console.error(motivo);
      fallo = true;
    } else {
      console.log(`${copia.local} coincide con forward-system ${ref}.`);
    }
  } catch (e) {
    console.error(`${copia.local}: ${e.message}`);
    fallo = true;
  }
}
process.exit(fallo ? 1 : 0);
