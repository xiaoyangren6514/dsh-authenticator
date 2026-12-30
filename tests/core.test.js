import assert from 'node:assert/strict'
import { createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { IDBFactory } from 'fake-indexeddb'
import { Problem, base32, parseURI, secondsLeft, totp, validate } from '../src/otp.js'
import {
  MAX,
  MAX_BACKUP_ITEMS,
  MAX_BACKUP_READ,
  autoUnlock,
  backup,
  clearRememberedKeys,
  decodeLocal,
  derive,
  erase,
  inspectBackupFile,
  load,
  loadRememberedKeys,
  passwordCheck,
  refreshRememberedKeys,
  rememberKeys,
  save,
  unlock,
} from '../src/vault.js'

// RFC 6238, Appendix B. Base32 encodings of the 20-, 32- and 64-byte ASCII seeds.
const ten = 'GEZDGNBVGY3TQOJQ'
const seeds = {
  SHA1: ten.repeat(2),
  SHA256: ten.repeat(3) + 'GEZA',
  SHA512: ten.repeat(6) + 'GEZDGNA',
}
const item = {
  issuer: '示例',
  account: 'a+b@example.org',
  secret: seeds.SHA1,
  algorithm: 'SHA1',
  digits: 6,
  period: 30,
  pinned: false,
}
const other = { ...item, account: 'second', secret: seeds.SHA256, algorithm: 'SHA256', pinned: true }
const password = '测试密码🔑 example passphrase'
const problem = (message) => (error) => error instanceof Problem && error.message === message
const withoutId = ({ id, ...fields }) => fields

for (const [seconds, SHA1, SHA256, SHA512] of [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
]) {
  for (const [algorithm, expected] of Object.entries({ SHA1, SHA256, SHA512 })) {
    test(`RFC 6238 ${algorithm} at ${seconds}`, async () => {
      assert.equal(
        await totp({ ...item, algorithm, secret: seeds[algorithm], digits: 8 }, seconds),
        expected,
      )
    })
  }
}

test('codes and countdown roll over together, including custom periods and 64-bit counters', async () => {
  for (const period of [5, 30, 300]) {
    const account = { ...item, period }
    for (const [time, code, left] of [
      [0, '755224', period],
      [period - 1, '755224', 1],
      [period, '287082', period],
      [period + 1, '287082', period - 1],
      [period * 2, '359152', period],
      [period * 2 ** 32, '999456', period],
    ]) {
      assert.equal(await totp(account, time), code)
      assert.equal(secondsLeft(period, time), left)
    }
  }
  assert.equal(await totp({ ...item, digits: 7 }, 1111111109), '7081804')
  for (const time of [-1, 1.5, NaN, Infinity, 2 ** 53, '59']) {
    await assert.rejects(totp(item, time), problem('clockError'))
  }
})

test('Base32 accepts separators and optional padding but rejects ambiguous encodings', () => {
  const decoded = base32(' gezd-gnbv gy3tqojq ge====== ')
  assert.equal(decoded.secret, ten + 'GE')
  assert.deepEqual(decoded.bytes, new TextEncoder().encode('12345678901'))
  assert.deepEqual(base32(decoded.secret), decoded)
  assert.equal(base32(ten).bytes.length, 10)
  assert.equal(base32('A'.repeat(512)).bytes.length, 320)
  for (const raw of [
    undefined,
    123,
    '',
    ten.slice(1),
    'A'.repeat(520),
    ' '.repeat(1024) + ten,
    ten + '0A',
    ten + '1A',
    ten + '8A',
    ten + '=A',
    ten + 'A',
    ten + 'AAA',
    ten + 'AAAAAA',
    ten + 'GE=',
    ten + 'GE=======',
    ten + 'GF',
    ten + 'GF======',
  ]) {
    assert.throws(() => base32(raw), problem('badKey'))
  }
})

test('account validation sanitizes imported fields and enforces names and numeric types', () => {
  assert.deepEqual(validate({ ...item, issuer: ' 示例 ', pinned: 'true', id: 'spoof', extra: 1 }), item)
  assert.throws(() => validate(null), problem('badFile'))
  for (const invalid of [
    { issuer: ' ', account: '' },
    { issuer: null },
    { account: 'x'.repeat(81) },
    { issuer: 'foo\n' },
    { account: 'foo\u202Ebar' },
    { issuer: '\u2066x' },
  ]) {
    assert.throws(() => validate({ ...item, ...invalid }), problem('badName'))
  }
  for (const invalid of [
    { algorithm: 'MD5' },
    { digits: 5 },
    { digits: 9 },
    { digits: '6' },
    { period: 4 },
    { period: 301 },
    { period: 5.5 },
    { period: '30' },
  ]) {
    assert.throws(() => validate({ ...item, ...invalid }), problem('badParams'))
  }
})

const uri = `otpauth://totp/示例%3Aa+b%40example.org?secret=${seeds.SHA1}`
test('otpauth decodes labels once, preserves plus signs and normalizes parameters', () => {
  assert.deepEqual(parseURI(uri), item)
  assert.deepEqual(parseURI(uri + '&issuer=%E7%A4%BA%E4%BE%8B&algorithm=sha-512&period=60&digits=8'), {
    ...item,
    algorithm: 'SHA512',
    period: 60,
    digits: 8,
  })
  assert.deepEqual(parseURI(`otpauth://totp/a%2Bb%40example.org?issuer=示例&secret=${seeds.SHA1}`), item)
  assert.equal(parseURI(uri.replace('a+b', 'a%252Bb')).account, 'a%2Bb@example.org')
})

test('otpauth rejects malformed, ambiguous and unsupported input', () => {
  for (const invalid of [
    uri.replace('totp', 'hotp'),
    uri.replace('otpauth', 'https'),
    uri + '#fragment',
    uri + '&',
    uri + '&missing',
    uri + '&=empty',
    uri + '&q=%C0%AF',
    uri.replace('示例', '%ZZ'),
    uri + '&SECRET=A',
    uri + '&%73ecret=A',
    uri + '&q=' + 'x'.repeat(4096),
    uri + '\n&x=y',
  ]) {
    assert.throws(() => parseURI(invalid), problem('badURI'))
  }
  for (const invalid of [
    'digits=6.0',
    'digits=6e0',
    'period=+30',
    'period=0',
    'period=301',
    'digits=10',
    'algorithm=SHA384',
    'counter=0',
    't0=1',
  ]) {
    assert.throws(() => parseURI(`${uri}&${invalid}`), problem('badParams'))
  }
  assert.throws(() => parseURI(uri + '&issuer=other'), problem('conflict'))
  assert.throws(() => parseURI('otpauth://totp/user?issuer=example'), problem('badKey'))
  assert.throws(() => parseURI(uri.replace('a+b', 'a%00b')), problem('badName'))
})

test('password checks enforce trimmed minimum, total maximum and exact confirmation', async () => {
  passwordCheck('a'.repeat(6), 'a'.repeat(6))
  passwordCheck('a'.repeat(256), 'a'.repeat(256))
  for (const weak of [' 12345 ', 'a'.repeat(257)]) {
    assert.throws(() => passwordCheck(weak, weak), problem('weak'))
  }
  assert.throws(() => passwordCheck(password, password + ' '), problem('mismatch'))
  await assert.rejects(backup([item], 'short'), problem('weak'))
  await assert.rejects(backup([], password), problem('noItems'))
})

// Independent BS01 implementation using Node's native cipher API, without Web Crypto.
function referenceKey(salt, passwordValue = password) {
  return pbkdf2Sync(passwordValue, salt, 600_000, 32, 'sha256')
}
function referenceBackup(value, aad = 'BS01', passwordValue = password) {
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', referenceKey(salt, passwordValue), iv)
  cipher.setAAD(Buffer.from(aad))
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([Buffer.from('BS01'), salt, iv, cipher.getAuthTag(), body])
}
function referenceOpen(bytes, magic) {
  const data = Buffer.from(bytes)
  assert.equal(data.subarray(0, 4).toString(), magic)
  const cipher = createDecipheriv(
    'aes-256-gcm',
    referenceKey(data.subarray(4, 20)),
    data.subarray(20, 32),
  )
  cipher.setAAD(Buffer.from(magic))
  cipher.setAuthTag(data.subarray(32, 48))
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(48)), cipher.final()]).toString('utf8'))
}

test('BS01 interoperates in both directions with Node crypto and generates fresh IDs', async () => {
  const items = [{ ...item, id: 'old' }, other]
  const first = await backup(items, password),
    second = await backup(items, password)
  assert.deepEqual(referenceOpen(first, 'BS01'), items)
  assert.notDeepEqual(first.slice(4, 20), second.slice(4, 20))
  assert.notDeepEqual(first.slice(20, 32), second.slice(20, 32))
  const restored = (await inspectBackupFile(referenceBackup([...items, item]), password)).items
  assert.deepEqual(restored.map(withoutId), [item, other, item])
  assert.ok(restored.every(({ id }) => id !== 'old'))
  assert.equal(new Set(restored.map(({ id }) => id)).size, 3)
})

test('new envelopes trim surrounding password whitespace while legacy raw envelopes still open', async () => {
  const padded = '  ' + password + '  '
  assert.deepEqual(referenceOpen(await backup([item], padded), 'BS01'), [item])
  const trimmed = referenceBackup([item], 'BS01', password)
  assert.deepEqual((await inspectBackupFile(trimmed, padded)).items.map(withoutId), [item])
  const rawLegacy = referenceBackup([item], 'BS01', padded)
  assert.deepEqual((await inspectBackupFile(rawLegacy, padded)).items.map(withoutId), [item])
  await assert.rejects(inspectBackupFile(rawLegacy, password), problem('decrypt'))
})

test('BS01 authenticates salt, nonce, tag, ciphertext and envelope type', async () => {
  const bytes = await backup([item], password)
  for (const offset of [0, 4, 20, 32, 48, bytes.length - 1]) {
    const corrupt = bytes.slice()
    corrupt[offset] ^= 1
    await assert.rejects(
      inspectBackupFile(corrupt, password),
      problem(offset === 0 ? 'badFile' : 'decrypt'),
      `byte ${offset}`,
    )
  }
  await assert.rejects(inspectBackupFile(bytes, password + '!'), problem('decrypt'))
  await assert.rejects(inspectBackupFile(bytes.slice(0, -1), password), problem('decrypt'))
  await assert.rejects(inspectBackupFile(referenceBackup([item], 'DS01'), password), problem('decrypt'))
  await assert.rejects(decodeLocal({ bytes }, password), problem('badFile'))
})

test('recovery rejects invalid containers and validates every authenticated account', async () => {
  assert.equal(MAX, 2 * 1024 * 1024)
  assert.equal(MAX_BACKUP_READ, 16 * 1024 * 1024)
  const oversized = new Uint8Array(MAX_BACKUP_READ + 1)
  oversized.set(Buffer.from('BS01'))
  for (const invalid of [
    null,
    oversized.buffer,
    oversized,
    oversized.slice(0, 48),
    referenceBackup([]),
    referenceBackup({ items: [item] }),
  ]) {
    await assert.rejects(inspectBackupFile(invalid, password), problem('badFile'))
  }
  await assert.rejects(
    inspectBackupFile(referenceBackup([item, { ...other, secret: 'bad' }]), password),
    problem('badKey'),
  )
  const many = Array.from({ length: MAX_BACKUP_ITEMS + 1 }, (_, index) => ({
    ...item,
    account: 'user' + index,
  }))
  await assert.rejects(inspectBackupFile(referenceBackup(many), password), problem('tooMany'))
  await assert.rejects(backup(Array(20_000).fill(item), password), problem('tooMany'))
  await assert.rejects(
    backup([{ ...item, padding: 'x'.repeat(MAX) }], password),
    problem('tooLarge'),
  )
})

function freshDatabase(t) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() })
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'indexedDB', prior)
    else delete globalThis.indexedDB
  })
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Inspect all stored values independently of the production load() path.
async function storedRecords() {
  const databases = await indexedDB.databases()
  assert.equal(databases.length, 1)
  const db = await requestResult(indexedDB.open(databases[0].name))
  try {
    assert.deepEqual([...db.objectStoreNames].sort(), ['unlock', 'vault'])
    return await requestResult(db.transaction('vault').objectStore('vault').getAll())
  } finally {
    db.close()
  }
}

const state = { items: [item, other], idle: 15, masked: true }

test('IndexedDB stores one encrypted DS01 record and reopens it with the password', async (t) => {
  freshDatabase(t)
  assert.equal(await load(), undefined)
  const keys = await derive(password)
  assert.equal(keys.key.extractable, false)
  const saved = await save(undefined, state, keys)
  const record = await load()
  assert.deepEqual(record, saved)
  assert.deepEqual(await storedRecords(), [record])
  assert.deepEqual(Object.keys(record).sort(), ['bytes', 'revision'])
  assert.equal(Buffer.from(record.bytes).includes(item.secret), false)
  assert.deepEqual(referenceOpen(record.bytes, 'DS01'), state)
  await assert.rejects(inspectBackupFile(record.bytes, password), problem('badFile'))
  await assert.rejects(unlock(record, password + '!'), problem('decrypt'))
  const restored = await unlock(record, password)
  assert.deepEqual({ ...restored.data, items: restored.data.items.map(withoutId) }, state)
  const updated = await save(record, { ...state, masked: false }, restored.keys)
  assert.deepEqual(await storedRecords(), [updated])
  assert.notEqual(updated.revision, record.revision)
  assert.notDeepEqual(updated.bytes.slice(20, 32), record.bytes.slice(20, 32))
  assert.equal((await unlock(await load(), password)).data.masked, false)
  await assert.rejects(unlock(record, password), problem('stale'))
  record.bytes[32] ^= 1
  await assert.rejects(decodeLocal(record, password), problem('decrypt'))
})

test('remembered non-exportable keys auto-unlock and rotate with vault changes', async (t) => {
  freshDatabase(t)
  assert.deepEqual(await autoUnlock(), { enabled: false, session: null })
  const keys = await derive(password)
  assert.equal(await refreshRememberedKeys(keys), false)
  const record = await save(undefined, { ...state, items: [item] }, keys)
  await rememberKeys(keys)
  const saved = await loadRememberedKeys()
  assert.ok(saved?.key)
  assert.equal(saved.key.extractable, false)
  assert.equal(saved.salt.length, 16)
  const auto = await autoUnlock()
  assert.equal(auto.enabled, true)
  assert.equal(auto.session.revision, record.revision)
  assert.deepEqual(auto.session.data.items.map(withoutId), [item])
  assert.equal(auto.session.keys.key.extractable, false)
  assert.equal(await refreshRememberedKeys(keys), false)

  const updated = await save(record, { ...state, items: [item], layout: 'compact' }, keys)
  const reopened = await autoUnlock()
  assert.equal(reopened.session.revision, updated.revision)
  assert.equal(reopened.session.data.layout, 'compact')

  const rotatedKeys = await derive('Rotated remembered pass 8')
  const rotated = await save(updated, { ...state, items: [item] }, rotatedKeys)
  assert.deepEqual(await autoUnlock(), { enabled: true, session: null })
  assert.equal(await refreshRememberedKeys(rotatedKeys), true)
  const refreshed = await autoUnlock()
  assert.equal(refreshed.session.revision, rotated.revision)

  await erase(await load())
  assert.equal(await loadRememberedKeys(), null)
  assert.deepEqual(await autoUnlock(), { enabled: false, session: null })
  await clearRememberedKeys()
  assert.equal(await loadRememberedKeys(), null)
})

test('upgrading a version 1 vault database adds the unlock store without losing records', async (t) => {
  freshDatabase(t)
  const request = indexedDB.open('dsh-totp-v1', 1)
  const db = await new Promise((resolve, reject) => {
    request.onupgradeneeded = () => request.result.createObjectStore('vault')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  const record = { revision: 'legacy-revision', bytes: new Uint8Array([1, 2, 3]) }
  await new Promise((resolve, reject) => {
    const tx = db.transaction('vault', 'readwrite')
    tx.objectStore('vault').put(record, 1)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  db.close()
  assert.deepEqual(await load(), record)
  const opened = await new Promise((resolve, reject) => {
    const req = indexedDB.open('dsh-totp-v1')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  assert.deepEqual([...opened.objectStoreNames].sort(), ['unlock', 'vault'])
  opened.close()
})

test('only one tab can create or update each revision, stale tabs cannot erase or resurrect it', async (t) => {
  freshDatabase(t)
  const keys = await derive(password)
  const choices = [
    { ...state, items: [item] },
    { ...state, items: [other] },
  ]
  for (const creating of [true, false]) {
    const snapshots = await Promise.all([load(), load()])
    assert.equal(snapshots[0] === undefined, creating)
    assert.deepEqual(snapshots[0], snapshots[1])
    const writes = await Promise.allSettled(choices.map((data, i) => save(snapshots[i], data, keys)))
    const winner = writes.findIndex((result) => result.status === 'fulfilled')
    assert.notEqual(winner, -1)
    const loser = writes[1 - winner]
    assert.equal(loser.status, 'rejected')
    assert.ok(loser.reason instanceof Problem)
    assert.equal(loser.reason.message, 'stale')
    if (!creating) await assert.rejects(erase(snapshots[0]), problem('stale'))
    const persisted = await load()
    assert.deepEqual(persisted, writes[winner].value)
    assert.deepEqual(referenceOpen(persisted.bytes, 'DS01'), choices[winner])
  }
  const stale = await load()
  await erase(await load())
  await assert.rejects(save(stale, state, keys), problem('stale'))
  await assert.rejects(erase(stale), problem('stale'))
  assert.equal(await load(), undefined)
  assert.deepEqual(await storedRecords(), [])
})

test('a BS01 backup restores accounts into a fresh vault with an independent password', async (t) => {
  freshDatabase(t)
  const exported = await backup(state.items, password)
  const items = (await inspectBackupFile(exported, password)).items
  const localPassword = 'different local passphrase'
  await save(undefined, { ...state, items }, await derive(localPassword))
  const record = await load()
  await assert.rejects(unlock(record, password), problem('decrypt'))
  const { data } = await unlock(record, localPassword)
  assert.deepEqual(data.items.map(withoutId), state.items)
})
