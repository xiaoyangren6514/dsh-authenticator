import jsQR from 'jsqr'

// Some service QR codes use round dots with tiny gaps that jsQR skips on its
// first pass. A bounded, local fallback dilates dark pixels before retrying.
function decodeDotted({ data, width, height }) {
  const size = width * height,
    gray = new Uint8Array(size)
  for (let i = 0, j = 0; i < size; i++, j += 4) {
    gray[i] =
      data[j + 3] === 0
        ? 255
        : Math.round((data[j] * 299 + data[j + 1] * 587 + data[j + 2] * 114) / 1000)
  }
  const out = new Uint8ClampedArray(size * 4)
  for (const threshold of [160, 96]) {
    const dark = new Uint8Array(size)
    for (let i = 0; i < size; i++) dark[i] = gray[i] < threshold ? 1 : 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        let on = dark[i]
        if (!on) {
          const up = y > 0 && dark[i - width],
            down = y + 1 < height && dark[i + width],
            left = x > 0 && dark[i - 1],
            right = x + 1 < width && dark[i + 1]
          on = Boolean(
            up ||
              down ||
              left ||
              right ||
              (x > 0 && y > 0 && dark[i - width - 1]) ||
              (x + 1 < width && y > 0 && dark[i - width + 1]) ||
              (x > 0 && y + 1 < height && dark[i + width - 1]) ||
              (x + 1 < width && y + 1 < height && dark[i + width + 1]),
          )
        }
        const value = on ? 0 : 255,
          offset = i * 4
        out[offset] = value
        out[offset + 1] = value
        out[offset + 2] = value
        out[offset + 3] = 255
      }
    }
    const found = jsQR(out, width, height, { inversionAttempts: 'attemptBoth' })?.data
    if (found) return found
  }
}

export function decodePixels({ data, width, height }, robust = false) {
  const value = jsQR(data, width, height)?.data
  return value ?? (robust ? decodeDotted({ data, width, height }) : undefined)
}
