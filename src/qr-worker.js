import { decodePixels } from './qr-core.js'

self.onmessage = ({ data }) => {
  let text = null
  try {
    const { id, width, height, buffer, robust } = data || {}
    if (
      Number.isInteger(id) &&
      Number.isInteger(width) &&
      Number.isInteger(height) &&
      width > 0 &&
      height > 0 &&
      buffer instanceof ArrayBuffer &&
      buffer.byteLength === width * height * 4
    ) {
      text = decodePixels({ data: new Uint8ClampedArray(buffer), width, height }, robust === true) ?? null
    }
  } catch {
    text = null
  }
  self.postMessage({ id: data?.id, text })
}
