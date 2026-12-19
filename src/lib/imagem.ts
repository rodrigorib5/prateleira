/** Reduz a foto para caber no plano grátis: 640px no lado maior, WebP (ou JPEG no Safari antigo). */
export async function comprimir(arquivo: Blob, lado = 640): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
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
