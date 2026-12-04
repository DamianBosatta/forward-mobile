// Copias de reglas de la web que viven FUERA de libs/reglas (MA-04, MF-03, MF-05 de la auditoría 10).
// libs/reglas se verifica entera con reglas.hash; estas dos son copias parciales de un archivo de la web y no
// entran en ese hash, así que `check:reglas` también las compara con forward-system: el bloque de la tabla
// de rutas (texto por texto) y el cálculo del total de venta (sin importar espacios ni saltos de línea:
// prettier acomoda distinto en cada repo, y los imports usan otra ruta).
// Lo comparten check-reglas.js y el test de src/core/auth.

/** Sin espacios, saltos ni comas finales: solo cuenta el código. */
const sinEspacios = (texto) => texto.replace(/\s+/g, '').replace(/,([)\]}])/g, '$1');
const lf = (texto) => texto.replace(/\r\n/g, '\n');

/** Desde el comentario de las pestañas de Tesorería hasta el cierre de `REGLAS_DE_RUTA`. */
function rutasDeLaWeb(fuente) {
  const texto = lf(fuente);
  const ini = texto.indexOf('/**\n * Pestañas de Tesorería');
  const fin = ini < 0 ? -1 : texto.indexOf('\n]\n', ini);
  if (ini < 0 || fin < 0) throw new Error('No encuentro REGLAS_DE_RUTA en permisos.ts de la web');
  return texto.slice(ini, fin + 3);
}

/** El bloque entre los marcadores `<copia-de-la-web>` de reglasDeRuta.ts. */
function rutasLocal(fuente) {
  const texto = lf(fuente);
  const marca = '// <copia-de-la-web>\n';
  const ini = texto.indexOf(marca);
  const fin = texto.indexOf('// </copia-de-la-web>');
  if (ini < 0 || fin < 0) throw new Error('No encuentro los marcadores <copia-de-la-web> en reglasDeRuta.ts');
  return texto.slice(ini + marca.length, fin);
}

/** `TotalesVenta` y `calcularTotalesVenta`: lo que decide el total que se compara con el servidor. */
function totalVenta(fuente) {
  const texto = lf(fuente);
  const ini = texto.indexOf('export interface TotalesVenta');
  const funcion = texto.indexOf('export function calcularTotalesVenta');
  const fin = funcion < 0 ? -1 : texto.indexOf('\n}\n', funcion);
  if (ini < 0 || fin < 0) throw new Error('No encuentro calcularTotalesVenta en total-venta.ts');
  return texto.slice(ini, fin + 3);
}

const COPIAS = [
  {
    nombre: 'REGLAS_DE_RUTA',
    local: 'src/core/auth/reglasDeRuta.ts',
    fuente: 'forward-frontend/packages/api-client/src/permisos.ts',
    delLocal: rutasLocal,
    delaWeb: rutasDeLaWeb,
    exacta: true,
  },
  {
    nombre: 'calcularTotalesVenta',
    local: 'src/features/ventas/lib/totalVenta.ts',
    fuente: 'forward-frontend/apps/web/src/features/ventas/core/domain/total-venta.ts',
    delLocal: totalVenta,
    delaWeb: totalVenta,
    exacta: false,
  },
];

/** `null` si la copia local es la de la web; si no, el motivo. */
function compararCopia(copia, textoLocal, textoWeb) {
  const local = copia.delLocal(textoLocal);
  const web = copia.delaWeb(textoWeb);
  const iguales = copia.exacta ? local === web : sinEspacios(local) === sinEspacios(web);
  return iguales
    ? null
    : `${copia.local} (${copia.nombre}) no es igual a ${copia.fuente} de forward-system. Copiá la regla de la web.`;
}

module.exports = { COPIAS, compararCopia, rutasDeLaWeb, rutasLocal, totalVenta, sinEspacios };
