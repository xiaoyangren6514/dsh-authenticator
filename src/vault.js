import { check, merge, Problem, validate } from './otp.js'
import { LAYOUTS, SORTS } from './catalog.js'

const encoder = new TextEncoder()
const BACKUP = encoder.encode('BS01'),
  LOCAL = encoder.encode('DS01')
export const MAX = 2 * 1024 * 1024
export const idleOptions = [1, 5, 15, 30]
export const empty = { items: [], idle: 5, masked: true }
export const MIN_PASSWORD = 6
const random = (length) => crypto.getRandomValues(new Uint8Array(length))

export function passwordCheck(password, repeat) {
  // Keep the input's UTF-16 upper bound. TextEncoder would replace lone surrogates with U+FFFD.
  check(
    password.length <= 256 &&
      !/[\uD800-\uDFFF]/u.test(password) &&
      [...password.trim()].length >= MIN_PASSWORD,
    'weak',
  )
  check(password === repeat, 'mismatch')
}

export function passwordHint(password) {
  const value = password.trim().toLowerCase()
  const length = [...value].length
  if (value.length > 256 || length < MIN_PASSWORD) return false
  if (length < 10) return true
  if (/^(.+)\1+$/u.test(value)) return true
  const reverse = [...value].reverse().join('')
  return ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'].some((row) => {
    const sequence = row.repeat(1 + Math.ceil(value.length / row.length))
    return sequence.includes(value) || sequence.includes(reverse)
  })
}

export async function derive(password, salt = random(16)) {
  const bytes = encoder.encode(password)
  try {
    const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey'])
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
    return { key, salt }
  } finally {
    bytes.fill(0)
  }
}

// Both envelopes use magic | salt | nonce | tag | ciphertext. Bind the type as AAD.
async function seal(value, { key, salt }, magic) {
  const iv = random(12),
    plain = encoder.encode(JSON.stringify(value))
  try {
    check(plain.length + 48 <= MAX, 'tooLarge')
    const body = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: magic }, key, plain),
    )
    const result = new Uint8Array(48 + plain.length)
    result.set(magic)
    result.set(salt, 4)
    result.set(iv, 20)
    result.set(body.subarray(-16), 32)
    result.set(body.subarray(0, -16), 48)
    return result
  } finally {
    plain.fill(0)
  }
}

async function unseal(bytes, password, magic) {
  check(
    bytes instanceof Uint8Array &&
      bytes.length > 48 &&
      bytes.length <= MAX &&
      magic.every((v, i) => bytes[i] === v),
    'badFile',
  )
  const keys = await derive(password, bytes.slice(4, 20))
  const body = new Uint8Array(bytes.length - 32)
  body.set(bytes.subarray(48))
  body.set(bytes.subarray(32, 48), body.length - 16)
  let plain
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.slice(20, 32), additionalData: magic },
        keys.key,
        body,
      ),
    )
    return { keys, value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)) }
  } catch {
    throw new Problem('decrypt')
  } finally {
    plain?.fill(0)
  }
}

export async function backup(items, password) {
  passwordCheck(password, password)
  check(items.length, 'noItems')
  return seal(items, await derive(password), BACKUP)
}
async function readBackup(bytes, password) {
  const { value } = await unseal(bytes, password, BACKUP)
  check(Array.isArray(value) && value.length, 'badFile')
  return value
}
export async function readCandidates(bytes, password) {
  const items = await readBackup(bytes, password)
  return items.map((item) => ({ ...validate(item), id: crypto.randomUUID() }))
}
export async function recover(bytes, password) {
  return merge([], await readBackup(bytes, password))
}
// Envelope codec for format validation. Interactive operations must use unlock().
export async function decodeLocal(record, password) {
  const { keys, value } = await unseal(record.bytes, password, LOCAL)
  check(
    Array.isArray(value?.items) && idleOptions.includes(value.idle) && typeof value.masked === 'boolean',
    'badFile',
  )
  for (const key of ['layout', 'sort']) {
    check(
      value[key] === undefined || (key === 'layout' ? LAYOUTS : SORTS).includes(value[key]),
      'badFile',
    )
  }
  check(
    value.lastBackupAt === undefined ||
      (Number.isSafeInteger(value.lastBackupAt) &&
        value.lastBackupAt >= 0 &&
        value.lastBackupAt <= 8640000000000000),
    'badFile',
  )
  check(
    value.backupSignature === undefined ||
      (typeof value.backupSignature === 'string' &&
        (value.backupSignature === '' || /^[0-9a-f]{16}$/.test(value.backupSignature))),
    'badFile',
  )
  const data = { items: merge([], value.items), idle: value.idle, masked: value.masked }
  for (const key of ['layout', 'sort', 'lastBackupAt', 'backupSignature']) {
    if (value[key] !== undefined) data[key] = value[key]
  }
  return { keys, data }
}

// Compare the revision and replace the single ciphertext in one read/write transaction.
const database = 'dsh-totp-v1'
function transact(write, expected, next) {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Problem('storage'))
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('vault')
    request.onerror = fail
    request.onsuccess = () => {
      const db = request.result
      let result,
        conflict = false
      try {
        const tx = db.transaction('vault', write ? 'readwrite' : 'readonly')
        const store = tx.objectStore('vault'),
          read = store.get(1)
        read.onsuccess = () => {
          result = read.result
          if (!write) return
          if (result?.revision !== expected) {
            conflict = true
            tx.abort()
            return
          }
          if (next) store.put(next, 1)
          else store.delete(1)
          result = next
        }
        tx.oncomplete = () => resolve(result)
        tx.onabort = () => reject(new Problem(conflict ? 'stale' : 'storage'))
      } catch {
        fail()
      } finally {
        db.close()
      }
    }
  })
}
export const load = () => transact(false)

// A tab may miss a notification while suspended, or a writer may close its
// channel before the transaction finishes. Only IndexedDB owns the live version.
export async function requireCurrent(expected) {
  const latest = await load()
  check(
    expected == null
      ? latest == null
      : typeof expected.revision === 'string' && latest?.revision === expected.revision,
    'stale',
  )
  return latest
}

export async function unlock(expected, password) {
  const current = await requireCurrent(expected)
  check(current, 'stale')
  const session = await decodeLocal(current, password)
  // PBKDF2 and decryption yield to other tabs. Never open a superseded session.
  await requireCurrent(current)
  return session
}

export async function exportBackup(expected, { current, password, repeat }, alive, download) {
  passwordCheck(password, repeat)
  check(current !== password, 'differentPassword')
  const { data } = await unlock(expected, current)
  if (!alive()) return
  const bytes = await backup(data.items, password)
  // The later write of the backup timestamp cannot undo an obsolete download.
  await requireCurrent(expected)
  if (alive()) download(bytes)
}

export async function save(record, data, keys) {
  const bytes = await seal(data, keys, LOCAL)
  return transact(true, record?.revision, { revision: crypto.randomUUID(), bytes })
}
export const erase = (record) => transact(true, record.revision, null)
