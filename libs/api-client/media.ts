import { api, API_URL } from '@/core/api/client'

export interface UploadResult {
  url: string
}

export function getFullImageUrl(path?: string | null): string | null {
  if (!path) return null
  
  // Si la ruta ya es absoluta (ej. subida a un bucket en la nube, S3, Cloudinary o archivo local file://)
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('file://') || path.startsWith('data:')) {
    return path
  }
  
  const cleanBase = API_URL.endsWith('/') ? API_URL.slice(0, -1) : API_URL
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  
  return `${cleanBase}${cleanPath}`
}

/**
 * Sube una foto de la entrega (remito firmado, comprobante, firma) a la carpeta de entregas
 * (`POST /Media/upload-entrega`, MOD_VIAJES:Update, hasta 2 MB). Devuelve la URL que va en el cuerpo
 * de la entrega: el servidor solo acepta fotos de su propio storage. Como toda subida, corta a los
 * 60 s de `SUBIDA_TIMEOUT_MS`; `plazoMs` lo cambia para un caso puntual (MR-05).
 */
export async function uploadFotoEntrega(uri: string, opciones: { plazoMs?: number } = {}): Promise<string> {
  const formData = new FormData()
  const filename = uri.split('/').pop() ?? 'entrega.jpg'
  const match = /\.(\w+)$/.exec(filename)
  const type = match ? `image/${match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase()}` : 'image/jpeg'
  // @ts-expect-error FormData de React Native acepta {uri, name, type}
  formData.append('file', { uri, name: filename, type })
  const r = await api.post<UploadResult>('/api/v1/Media/upload-entrega', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    ...(opciones.plazoMs ? { plazoMs: opciones.plazoMs } : {}),
  })
  return r.url
}
