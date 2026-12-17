// Extract an image file from a paste event without touching text clipboard data.
export function clipboardImage(data) {
  if (!data) return null
  for (const file of Array.from(data.files || [])) {
    if (typeof file?.type === 'string' && file.type.startsWith('image/')) return file
  }
  for (const item of Array.from(data.items || [])) {
    if (item?.kind !== 'file' || typeof item.type !== 'string' || !item.type.startsWith('image/'))
      continue
    const file = typeof item.getAsFile === 'function' ? item.getAsFile() : null
    if (file) return file
  }
  return null
}
