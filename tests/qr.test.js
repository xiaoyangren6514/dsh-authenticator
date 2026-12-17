import test from 'node:test'
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import { decodePixels } from '../src/qr-core.js'
import { parseURI, totp } from '../src/otp.js'

function pixels(uri, invert) {
  const { modules } = QRCode.create(uri)
  const width = (modules.size + 8) * 6
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const row = Math.floor(y / 6) - 4,
        col = Math.floor(x / 6) - 4
      const bit =
        row >= 0 && col >= 0 && row < modules.size && col < modules.size && !!modules.get(row, col)
      if (bit !== invert) data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
    }
  return { data, width, height: width }
}

test('normal and inverted QR pixels decode into the expected RFC code', async () => {
  const uri = 'otpauth://totp/Example%3Aalice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8'
  for (const inverted of [false, true]) {
    const token = parseURI(decodePixels(pixels(uri, inverted)))
    assert.equal(token.issuer, 'Example')
    assert.equal(token.account, 'alice')
    assert.equal(await totp(token, 59), '94287082')
  }
})
test('blank images and non-TOTP QR payloads cannot add accounts', () => {
  assert.equal(decodePixels({ data: new Uint8ClampedArray(40000), width: 100, height: 100 }), undefined)
  assert.throws(() => parseURI(decodePixels(pixels('https://example.org', false))), /badURI/)
})

function roundedPixels(uri, scale = 6) {
  const { modules } = QRCode.create(uri)
  const margin = 4,
    width = (modules.size + margin * 2) * scale
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (!modules.get(row, col)) continue
      const cx = (col + margin + 0.5) * scale,
        cy = (row + margin + 0.5) * scale
      for (let y = Math.floor(cy - scale / 2); y < cy + scale / 2; y++) {
        for (let x = Math.floor(cx - scale / 2); x < cx + scale / 2; x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > scale * 0.36) continue
          const i = (y * width + x) * 4
          data[i] = data[i + 1] = data[i + 2] = 0
        }
      }
    }
  }
  return { data, width, height: width }
}

test('rounded dot QR codes decode with the robust fallback only', () => {
  const uri =
    'otpauth://totp/Demo%3Aalice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Demo'
  const image = roundedPixels(uri)
  assert.equal(decodePixels(image), undefined)
  assert.equal(decodePixels(image, true), uri)
  const blank = { data: new Uint8ClampedArray(100 * 100 * 4).fill(255), width: 100, height: 100 }
  assert.equal(decodePixels(blank, true), undefined)
})
