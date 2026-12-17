import assert from 'node:assert/strict'
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { defaults, parseURI, Problem, validate } from '../src/otp.js'
import { backup, decodeLocal, passwordCheck, passwordHint, readCandidates, recover } from '../src/vault.js'

const item = { ...defaults, account: 'alice+otp@example.com', secret: 'GEZDGNBVGY3TQOJQ' }
const password = '蓝色 山谷 7 | autumn'
const problem = (message) => (error) => error instanceof Problem && error.message === message
const parse = (prefix, issuer) =>
  parseURI(`otpauth://totp/${prefix}alice+otp%40example.com?secret=${item.secret}&issuer=${issuer}`)

test('issuer supports form spaces while path and escaped plus signs stay literal', () => {
  for (const [prefix, issuer, expected] of [
    ['Blue%20Sec:', 'Blue+Sec', 'Blue Sec'],
    ['', 'Blue+Sec', 'Blue Sec'],
    ['Blue+Sec:', 'Blue+Sec', 'Blue+Sec'],
    ['C%2B%2B%3A', 'C++', 'C++'],
    ['', 'C%2B%2B+Lab', 'C++ Lab'],
    ['C++%20Lab:', 'C%2B%2B+Lab', 'C++ Lab'],
    ['', 'a%252Bb', 'a%2Bb'],
  ]) {
    assert.deepEqual(parse(prefix, issuer), { ...item, issuer: expected })
  }
})

test('issuer decoding still rejects conflicts, duplicate keys and invalid escapes', () => {
  for (const [prefix, issuer] of [
    ['Blue%20Sec:', 'Blue%2BSec'],
    ['Blue+Sec:', 'Blue%20Sec'],
    ['Blue%20Sec:', 'Other+Sec'],
    ['Blue+Sec:', 'Blue+Other'],
  ]) {
    assert.throws(() => parse(prefix, issuer), problem('conflict'))
  }
  assert.throws(() => parse('', 'Blue+Sec&%49ssuer=Blue+Sec'), problem('badURI'))
  assert.throws(() => parse('', 'Blue+%ZZ'), problem('badURI'))
})

test('optional notes use label constraints and leave legacy account shapes unchanged', () => {
  for (const note of [undefined, '', '  ']) {
    assert.deepEqual(validate({ ...item, note }), item)
  }
  assert.deepEqual(validate({ ...item, note: ' 工作 ' }), { ...item, note: '工作' })
  for (const note of [null, 1, 'a'.repeat(81), 'a\nb', 'a\u202Eb']) {
    assert.throws(() => validate({ ...item, note }), problem('badName'))
  }
})

test('new passwords count trimmed Unicode code points and reject unpaired surrogates', async () => {
  for (const weak of [
    '🔑'.repeat(2),
    ` ${'🔑'.repeat(5)} `,
    password + '\ud800',
    '\udc00' + password,
  ]) {
    assert.throws(() => passwordCheck(weak, weak), problem('weak'))
    await assert.rejects(backup([item], weak), problem('weak'))
  }
  const valid = '🔑'.repeat(6)
  passwordCheck(valid, valid)
  assert.throws(() => passwordCheck(valid, valid + ' '), problem('mismatch'))
})

test('simple repeats and sequences trigger advisory hints without blocking creation', () => {
  for (const value of [
    '🔑'.repeat(12),
    'abc123abc123',
    '123456789012',
    'LKJIHGFEDCBA',
    'qwertyuiopas',
  ]) {
    passwordCheck(value, value)
    assert.equal(passwordHint(value), true)
  }
  assert.equal(passwordHint(password), false)
  assert.equal(passwordHint(''), false)
  assert.equal(passwordHint('a'), false)
  assert.equal(passwordHint('123456'), true)
  assert.equal(passwordHint('abc123abc123'.slice(0, 11)), false)
})

// Generate legacy envelopes independently of the current password policy.
function legacyEnvelope(magic, value, oldPassword) {
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const key = pbkdf2Sync(oldPassword, salt, 600_000, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(magic))
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return Buffer.concat([Buffer.from(magic), salt, iv, cipher.getAuthTag(), body])
}

test('legacy DS01 and BS01 decryption still accepts passwords outside the new policy', async () => {
  const oldPassword = '🔑'.repeat(6)
  const bytes = legacyEnvelope('DS01', { items: [item], idle: 5, masked: false }, oldPassword)
  const { data } = await decodeLocal({ bytes }, oldPassword)
  assert.equal(data.masked, false)
  assert.equal(data.items[0].secret, item.secret)
  const malformed = password + '\ud800'
  const file = legacyEnvelope('BS01', [item], malformed)
  assert.equal((await recover(file, malformed))[0].secret, item.secret)
  assert.equal((await readCandidates(file, malformed))[0].secret, item.secret)
})

test('preview retains conflicting accounts, canonicalizes each and generates new IDs', async () => {
  const file = await backup(
    [
      { ...item, id: 'old', extra: 123 },
      { ...item, id: 'old', note: ' Work ', digits: 8, secret: item.secret.toLowerCase() },
    ],
    password,
  )
  const preview = await readCandidates(file, password)
  assert.deepEqual(
    preview.map(({ id, ...fields }) => fields),
    [item, { ...item, digits: 8, note: 'Work' }],
  )
  assert.equal(new Set(preview.map(({ id }) => id)).size, 2)
  assert.ok(preview.every(({ id }) => id && id !== 'old'))
  assert.equal((await recover(file, password)).length, 1)
  await assert.rejects(readCandidates(file, password + '!'), problem('decrypt'))
})

test('an invalid duplicate fails the entire preview', async () => {
  const file = await backup([item, { ...item, note: '\u2066' }], password)
  await assert.rejects(readCandidates(file, password), problem('badName'))
})
