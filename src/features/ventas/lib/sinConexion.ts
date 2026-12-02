// Temporary re-export: the hooks live in `@/core/network/sinConexion`. Deudores, calendario and compras still import
// this path; once they import the core module, delete this file.
export { useEnLinea, useSinConexionSinDatos } from '@/core/network/sinConexion'
