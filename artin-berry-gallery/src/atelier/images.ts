/** Lire les dimensions dans l'en-tête avant tout décodage de l'image sur téléphone. */
function dimensions(header: DataView) {
  const byte = (i: number) => header.getUint8(i)
  if (header.getUint32(0) === 0x89504e47 && header.getUint32(12) === 0x49484452) {
    return [header.getUint32(16), header.getUint32(20)]
  }
  if (header.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 < header.byteLength && byte(i) === 0xff;) {
      const marker = byte(i + 1)
      if (marker === 0xff) { i++; continue }
      if ([0xc0, 0xc1, 0xc2].includes(marker)) return [header.getUint16(i + 7), header.getUint16(i + 5)]
      if (marker === 0xda || marker === 0xd9) break
      const length = header.getUint16(i + 2)
      if (length < 2) break
      i += length + 2
    }
  }
  return [0, 0]
}

function compressed(image: HTMLImageElement, size: number, quality: number) {
  const ratio = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cet appareil ne peut pas préparer ce fichier.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.width = canvas.height = 0
      if (blob) resolve(blob)
      else reject(new Error('Impossible de compresser cette image.'))
    }, 'image/jpeg', quality)
  })
}

export async function preparePicture(file: File) {
  if (file.size < 24 || file.size > 10 * 1024 * 1024) throw new Error('Choisissez un JPEG ou PNG de 10 Mo maximum.')
  const [w, h] = dimensions(new DataView(await file.slice(0, 512 * 1024).arrayBuffer()))
  if (!w || !h) throw new Error('Le fichier doit être une image JPEG ou PNG valide.')
  if (w * h > 16_000_000 || Math.max(h, w) > 8192) throw new Error('Réduisez votre image à 16 mégapixels maximum avant de l’importer.')
  if (Math.max(w / h, h / w) > 5) throw new Error('Le rapport de format maximal du cadre est de 5 pour 1.')
  const url = URL.createObjectURL(file)
  const picture = new Image()
  try {
    picture.src = url
    await picture.decode().catch(() => { throw new Error('Cette image est illisible. Essayez un autre fichier.') })
    const aspect = picture.naturalWidth / picture.naturalHeight
    const preview = await compressed(picture, 384, 0.81)
    const image = await compressed(picture, 1024, 0.9)
    if (image.size > 1_000_000 || preview.size > 300_000) throw new Error('Cette image reste trop volumineuse. Essayez un export plus léger.')
    return { image, preview, aspect, id: crypto.randomUUID() }
  } finally {
    URL.revokeObjectURL(url)
    picture.removeAttribute('src')
  }
}
