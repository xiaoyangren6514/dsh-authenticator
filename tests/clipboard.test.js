import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clipboardImage } from '../src/clipboard.js'

const image = { type: 'image/png', name: 'qr.png' }

test('clipboardImage prefers an image file and ignores plain clipboard data', () => {
  assert.equal(clipboardImage(null), null)
  assert.equal(clipboardImage({}), null)
  assert.equal(clipboardImage({ files: [{ type: 'text/plain' }] }), null)
  assert.equal(clipboardImage({ files: [image], items: [{ kind: 'string', type: 'text/html' }] }), image)
})

test('clipboardImage falls back to clipboard items for browsers without files', () => {
  const qr = { type: 'image/png' }
  const data = {
    files: [],
    items: [
      { kind: 'string', type: 'text/html' },
      { kind: 'file', type: 'image/png', getAsFile: () => qr },
    ],
  }
  assert.equal(clipboardImage(data), qr)
  assert.equal(clipboardImage({ items: [{ kind: 'file', type: 'image/png', getAsFile: () => null }] }), null)
})
