// Mirror the raster formats handled by Paseo 0.21.3's own image paste path.
const raster = /^(?:png|jpeg|jpg|gif|webp|bmp|heic|heif|avif|tiff)$/i
const extensions = /\.(?:png|jpe?g|gif|webp|bmp|heic|heif|avif|tiff?)$/i

type NamedFile = { name: string; type: string }

function isRaster(file: NamedFile): boolean {
  const mime = file.type.trim().split(';', 1)[0].trim().toLowerCase()
  if (!mime) return extensions.test(file.name)
  return mime.startsWith('image/') && raster.test(mime.slice(6))
}

export function selectBatch<T extends NamedFile>(
  files: readonly T[],
  incomplete: boolean,
): readonly T[] | null {
  if (incomplete || files.every(isRaster)) return null
  return files
}
