import jsQR from 'jsqr'

export function decodePixels({ data, width, height }) {
  return jsQR(data, width, height)?.data
}
