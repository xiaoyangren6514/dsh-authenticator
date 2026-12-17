import assert from 'node:assert/strict'
import { test } from 'node:test'
import { qrKind } from '../src/qr-content.js'

test('qrKind recognizes passkey, HOTP and migration payloads without decoding TOTP', () => {
  assert.equal(qrKind(' FIDO:/synthetic-payload'), 'passkey')
  assert.equal(qrKind('fido:/other'), 'passkey')
  assert.equal(qrKind('otpauth-migration://offline?data=example'), 'migration')
  assert.equal(qrKind('otpauth://hotp/Demo?secret=GEZDGNBVGY3TQOJQ'), 'hotp')
  assert.equal(qrKind('otpauth://totp/Demo?secret=GEZDGNBVGY3TQOJQ'), '')
  assert.equal(qrKind('https://example.org'), '')
  assert.equal(qrKind(null), '')
})
