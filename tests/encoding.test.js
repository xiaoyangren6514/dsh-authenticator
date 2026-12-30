import assert from 'node:assert/strict'
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { defaults, parseURI, Problem, totp, validate } from '../src/otp.js'
import { planRestore } from '../src/accounts.js'
import {
  backup,
  decodeLocal,
  inspectBackupFile,
  passwordCheck,
  passwordHint,
} from '../src/vault.js'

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

test('optional notes accept BlueSec-compatible multiline text and leave legacy shapes unchanged', () => {
  for (const note of [undefined, '', '  ']) {
    assert.deepEqual(validate({ ...item, note }), item)
  }
  assert.deepEqual(validate({ ...item, note: ' 工作 ' }), { ...item, note: '工作' })
  assert.deepEqual(validate({ ...item, note: 'a\r\nb' }), { ...item, note: 'a\nb' })
  assert.deepEqual(validate({ ...item, note: 'a'.repeat(200) }), { ...item, note: 'a'.repeat(200) })
  for (const note of [null, 1, 'a'.repeat(201), 'a\tb', 'a\u202Eb', 'a\u200eb']) {
    assert.throws(() => validate({ ...item, note }), problem('badNote'))
  }
  // Legacy local records keep the older permissive character set readable.
  assert.deepEqual(
    validate(
      { ...item, issuer: 'a\u200eb', note: 'a\u200eb', group: 'g\u200eg' },
      { legacy: true },
    ),
    { ...item, issuer: 'a\u200eb', note: 'a\u200eb', group: 'g\u200eg' },
  )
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
  assert.equal((await inspectBackupFile(file, malformed)).items[0].secret, item.secret)
})

test('new envelopes ignore surrounding password whitespace while legacy raw keys still open', async () => {
  const basePass = 'Synthetic spaced pass 1'
  const padded = ' ' + basePass + ' '
  const trimmedEnvelope = legacyEnvelope('DS01', { items: [item], idle: 5, masked: true }, basePass)
  assert.equal((await decodeLocal({ bytes: trimmedEnvelope }, padded)).data.masked, true)
  const rawEnvelope = legacyEnvelope('DS01', { items: [item], idle: 5, masked: false }, padded)
  assert.equal((await decodeLocal({ bytes: rawEnvelope }, padded)).data.items[0].secret, item.secret)
  await assert.rejects(decodeLocal({ bytes: rawEnvelope }, basePass), problem('decrypt'))
})

test('local decoding preserves stored account IDs and repairs missing or duplicate IDs', async () => {
  const items = [
    { ...item, id: 'kept-a' },
    { ...item, id: 'kept-b', account: 'second@example.com', secret: 'JBSWY3DPEHPK3PXP' },
    { ...item, id: 'kept-a', account: 'third@example.com', secret: 'MFRGGZDFMZTWQ2LK' },
    {
      ...item,
      account: 'fourth@example.com',
      secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    },
  ]
  const file = legacyEnvelope('DS01', { items, idle: 5, masked: true }, password)
  const { data } = await decodeLocal({ bytes: file }, password)
  assert.equal(data.items.length, 4)
  assert.equal(data.items[0].id, 'kept-a')
  assert.equal(data.items[1].id, 'kept-b')
  assert.notEqual(data.items[2].id, 'kept-a')
  assert.match(data.items[2].id, /^[0-9a-f-]{36}$/)
  assert.match(data.items[3].id, /^[0-9a-f-]{36}$/)
})

test('legacy local records with older label characters remain readable and usable', async () => {
  const legacy = { ...item, id: 'legacy-1', issuer: 'a\u200eb', note: 'a\u200eb' }
  const file = legacyEnvelope('DS01', { items: [legacy], idle: 5, masked: true }, password)
  const { data } = await decodeLocal({ bytes: file }, password)
  assert.equal(data.items[0].issuer, 'ab')
  assert.equal(data.items[0].note, 'ab')
  assert.match(await totp(data.items[0], 59), /^\d{6}$/)
  assert.throws(() => validate({ ...item, issuer: 'a\u200eb' }), problem('badName'))
  assert.throws(() => validate({ ...item, group: 'g\u200eg' }), problem('badGroup'))
  const exported = await backup(data.items, password)
  const imported = await inspectBackupFile(exported, password)
  assert.equal(imported.items[0].issuer, 'ab')
  assert.equal(imported.items[0].note, 'ab')
  assert.equal(imported.notes.textFallbackItems, 0)
})

test('legacy records whose names contain only removed characters preserve a usable name', async () => {
  const legacy = {
    ...item,
    id: 'legacy-edge',
    issuer: '\u200e',
    account: '',
    note: 'n\u200eote',
    group: 'g\u200eg',
  }
  const file = legacyEnvelope('DS01', { items: [legacy], idle: 5, masked: true }, password)
  const { data } = await decodeLocal({ bytes: file }, password)
  assert.equal(data.items[0].issuer, '\u200e')
  assert.equal(data.items[0].note, 'note')
  assert.equal(data.items[0].group, 'gg')
  const imported = await inspectBackupFile(await backup(data.items, password), password)
  assert.equal(imported.items[0].issuer, '\u200e')
  assert.equal(imported.items[0].note, 'note')
  assert.equal(imported.items[0].group, 'gg')
  assert.equal(imported.notes.textFallbackItems, 1)
})

test('preview retains conflicting accounts, canonicalizes each and generates new IDs', async () => {
  const file = await backup(
    [
      { ...item, id: 'old', extra: 123 },
      { ...item, id: 'old', note: ' Work ', digits: 8, secret: item.secret.toLowerCase() },
    ],
    password,
  )
  const preview = (await inspectBackupFile(file, password)).items
  assert.deepEqual(
    preview.map(({ id, ...fields }) => fields),
    [item, { ...item, digits: 8, note: 'Work' }],
  )
  assert.equal(new Set(preview.map(({ id }) => id)).size, 2)
  assert.ok(preview.every(({ id }) => id && id !== 'old'))
  const plan = planRestore([], preview)
  assert.equal(plan.conflicts, 1)
  assert.equal(plan.rows[0].options.length, 2)
  await assert.rejects(inspectBackupFile(file, password + '!'), problem('decrypt'))
})

test('an invalid duplicate fails the entire preview', async () => {
  const file = await backup([item, { ...item, note: '\u2066' }], password)
  await assert.rejects(inspectBackupFile(file, password), problem('badNote'))
})
