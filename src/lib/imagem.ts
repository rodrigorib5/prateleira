/** Abre a câmera ou a galeria pelo mesmo campo de arquivo (com "capture" o celular só oferece a câmera). */
export function pedirFoto(campo: HTMLInputElement | null, origem: 'camera' | 'galeria') {
  if (!campo) return
  if (origem === 'camera') campo.setAttribute('capture', 'environment')
  else campo.removeAttribute('capture')
  campo.click()
}

/** Decodifica a foto. Se o navegador não abre direto (alguns formatos da galeria), tenta como imagem comum. */
async function abrir(arquivo: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  } catch {
    const url = URL.createObjectURL(arquivo)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return await createImageBitmap(img)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Reduz a foto para caber no plano grátis: 640px no lado maior, WebP (ou JPEG no Safari antigo). */
export async function comprimir(arquivo: Blob, lado = 640): Promise<Blob> {
  const bmp = await abrir(arquivo)
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * escala)
  const h = Math.round(bmp.height * escala)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  const webp = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.78))
  if (webp && webp.type === 'image/webp') return webp
  return new Promise<Blob>((r, f) => c.toBlob((b) => (b ? r(b) : f(new Error('sem imagem'))), 'image/jpeg', 0.8))
}

/**
 * Recorta a foto na caixa da capa ([ymin, xmin, ymax, xmax] de 0 a 1000) e comprime.
 * Ignora caixas que não fazem sentido (muito pequenas ou quase a foto inteira).
 */
export async function recortarCapa(arquivo: Blob, caixa: number[], lado = 640): Promise<Blob | null> {
  const [y0, x0, y1, x1] = caixa
  const area = ((y1 - y0) * (x1 - x0)) / 1e6
  if (!(y1 > y0 && x1 > x0) || area < 0.06 || area > 0.94) return null
  const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  // um respiro de 1% para não comer a borda da capa
  const m = 10
  const sx = Math.max(0, ((x0 - m) / 1000) * bmp.width)
  const sy = Math.max(0, ((y0 - m) / 1000) * bmp.height)
  const sw = Math.min(bmp.width - sx, ((x1 - x0 + 2 * m) / 1000) * bmp.width)
  const sh = Math.min(bmp.height - sy, ((y1 - y0 + 2 * m) / 1000) * bmp.height)
  const escala = Math.min(1, lado / Math.max(sw, sh))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * escala)
  c.height = Math.round(sh * escala)
  c.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height)
  bmp.close()
  const webp = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.8))
  if (webp && webp.type === 'image/webp') return webp
  return new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82))
}
