import { check, cleanLegacyText, Problem, validate } from './otp.js'
import { ACCOUNT_ICONS, LAYOUTS, SORTS } from './catalog.js'
import { inspectScope } from './backup-scope.js'

const encoder = new TextEncoder()
const BACKUP = encoder.encode('BS01'),
  LOCAL = encoder.encode('DS01')
export const MAX = 2 * 1024 * 1024
export const MAX_BACKUP_READ = 16 * 1024 * 1024
export const MAX_BACKUP_ITEMS = 5000
export const idleOptions = [1, 5, 15, 30]
export const empty = { items: [], idle: 5, masked: true }
const MIN_PASSWORD = 6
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

async function deriveFor(password, salt) {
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

// BlueSec trims surrounding whitespace before key derivation; new envelopes do the same.
export async function derive(password, salt = random(16)) {
  return deriveFor(typeof password === 'string' ? password.trim() : password, salt)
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

async function unseal(bytes, password, magic, maxBytes = MAX) {
  check(
    bytes instanceof Uint8Array &&
      bytes.length > 48 &&
      bytes.length <= maxBytes &&
      magic.every((v, i) => bytes[i] === v),
    'badFile',
  )
  const salt = bytes.slice(4, 20)
  const body = new Uint8Array(bytes.length - 32)
  body.set(bytes.subarray(48))
  body.set(bytes.subarray(32, 48), body.length - 16)
  const candidates = []
  if (typeof password === 'string') {
    const trimmed = password.trim()
    candidates.push(trimmed)
    if (trimmed !== password) candidates.push(password)
  } else candidates.push(password)
  for (const candidate of candidates) {
    const keys = await deriveFor(candidate, salt)
    let plain
    try {
      plain = new Uint8Array(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: bytes.slice(20, 32), additionalData: magic },
          keys.key,
          body,
        ),
      )
    } catch {
      continue
    }
    try {
      return { keys, value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)) }
    } catch {
      throw new Problem('decrypt')
    } finally {
      plain.fill(0)
    }
  }
  throw new Problem('decrypt')
}

export async function backup(items, password) {
  passwordCheck(password, password)
  check(items.length, 'noItems')
  check(items.length <= MAX_BACKUP_ITEMS, 'tooMany')
  return seal(items, await derive(password), BACKUP)
}
async function readBackup(bytes, password) {
  const { value } = await unseal(bytes, password, BACKUP, MAX_BACKUP_READ)
  check(Array.isArray(value) && value.length, 'badFile')
  check(value.length <= MAX_BACKUP_ITEMS, 'tooMany')
  return value
}
export async function inspectBackupFile(bytes, password) {
  const raw = await readBackup(bytes, password),
    scope = inspectScope(raw),
    candidates = []
  let appearanceItems = 0,
    displayNames = 0,
    textFallbackItems = 0
  for (const item of raw) {
    check(item && typeof item === 'object' && !Array.isArray(item), 'badFile')
    const next = { ...item }
    let externalAppearance = false
    // Cross-client icon identifiers and DSH geometry icon ids share a field name but not semantics.
    // Fall back to local automatic appearance and disclose the count in preview instead of failing secrets.
    if (next.icon !== undefined && next.icon !== '' && !ACCOUNT_ICONS.includes(next.icon)) {
      delete next.icon
      externalAppearance = true
    }
    if (next.displayName !== undefined && next.displayName !== null && next.displayName !== '') {
      if (typeof next.displayName === 'string') {
        if (next.displayName.trim()) {
          displayNames++
          externalAppearance = true
        }
      } else externalAppearance = true
    }
    if (
      (next.brandIcon !== undefined && next.brandIcon !== null && next.brandIcon !== '') ||
      (next.color !== undefined && next.color !== null && next.color !== '')
    ) {
      externalAppearance = true
    }
    if (
      next.iconMode !== undefined &&
      next.iconMode !== null &&
      next.iconMode !== '' &&
      next.iconMode !== 'auto'
    ) {
      externalAppearance = true
    }
    if (externalAppearance) appearanceItems++
    const { item: cleaned, changed } = cleanLegacyText(next)
    if (changed) textFallbackItems++
    let valid
    try {
      valid = validate(cleaned)
    } catch (error) {
      if (!(error instanceof Problem) || !['badName', 'badNote', 'badGroup'].includes(error.message)) {
        throw error
      }
      // Preserve only the original name when stripping made it empty; clean note/group too.
      valid = validate({ ...cleaned, issuer: next.issuer, account: next.account }, { legacy: true })
    }
    candidates.push({ ...valid, id: crypto.randomUUID() })
  }
  return { items: candidates, scope, notes: { appearanceItems, displayNames, textFallbackItems } }
}
function storedItems(rawItems) {
  const secrets = new Set(),
    ids = new Set(),
    items = []
  for (const raw of rawItems) {
    const { item: cleaned } = cleanLegacyText(raw)
    let item
    try {
      item = validate(cleaned)
    } catch (error) {
      if (!(error instanceof Problem) || !['badName', 'badNote', 'badGroup'].includes(error.message)) {
        throw error
      }
      item = validate({ ...cleaned, issuer: raw.issuer, account: raw.account }, { legacy: true })
    }
    if (secrets.has(item.secret)) continue
    secrets.add(item.secret)
    const stored = raw.id
    let id = typeof stored === 'string' && stored.length > 0 && stored.length <= 128 ? stored : ''
    if (!id || ids.has(id)) id = crypto.randomUUID()
    ids.add(id)
    items.push({ ...item, id })
  }
  return items
}

function dataFromPayload(value) {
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
  const data = { items: storedItems(value.items), idle: value.idle, masked: value.masked }
  for (const key of ['layout', 'sort', 'lastBackupAt', 'backupSignature']) {
    if (value[key] !== undefined) data[key] = value[key]
  }
  return data
}

// Envelope codec for format validation. Interactive operations must use unlock().
export async function decodeLocal(record, password) {
  const { keys, value } = await unseal(record.bytes, password, LOCAL)
  return { keys, data: dataFromPayload(value) }
}

// Re-open a newer record with the already-unlocked key. Same salt + GCM tag proves the key was not rotated.
export async function decodeWithKeys(record, keys) {
  const bytes = record?.bytes,
    salt = keys?.salt
  check(
    bytes instanceof Uint8Array &&
      bytes.length > 48 &&
      bytes.length <= MAX &&
      LOCAL.every((v, i) => bytes[i] === v) &&
      salt instanceof Uint8Array &&
      salt.length === 16 &&
      keys?.key,
    'stale',
  )
  for (let i = 0; i < 16; i++) check(bytes[4 + i] === salt[i], 'stale')
  const body = new Uint8Array(bytes.length - 32)
  body.set(bytes.subarray(48))
  body.set(bytes.subarray(32, 48), body.length - 16)
  let plain, value
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.slice(20, 32), additionalData: LOCAL },
        keys.key,
        body,
      ),
    )
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain))
  } catch {
    throw new Problem('stale')
  } finally {
    plain?.fill(0)
  }
  try {
    return { data: dataFromPayload(value) }
  } catch {
    throw new Problem('stale')
  }
}

// Compare the revision and replace the single ciphertext in one read/write transaction.
const database = 'dsh-totp-v1'
const UNLOCK_STORE = 'unlock'
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 2)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('vault')) db.createObjectStore('vault')
      if (!db.objectStoreNames.contains(UNLOCK_STORE)) db.createObjectStore(UNLOCK_STORE)
    }
    request.onerror = () => reject(new Problem('storage'))
    request.onsuccess = () => resolve(request.result)
  })
}
function transact(write, expected, next) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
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
          reject(new Problem('storage'))
        } finally {
          db.close()
        }
      }),
  )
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
  check(typeof current === 'string' && current.trim() !== password.trim(), 'differentPassword')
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

function keyRecord(keys) {
  return Boolean(keys?.key) && keys.salt instanceof Uint8Array && keys.salt.length === 16
}
function unlockTransaction(mode, run) {
  return openDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        let result
        try {
          const tx = db.transaction(UNLOCK_STORE, mode)
          const request = run(tx.objectStore(UNLOCK_STORE))
          if (request) {
            request.onsuccess = () => {
              result = request.result
            }
            request.onerror = () => reject(new Problem('storage'))
          }
          tx.oncomplete = () => resolve(result)
          tx.onabort = () => reject(new Problem('storage'))
        } catch {
          reject(new Problem('storage'))
        } finally {
          db.close()
        }
      }),
  )
}

// Optional convenience: store the non-exportable vault key in this browser's IndexedDB
// so opening the panel can skip the password gate. The ciphertext is not weakened, but
// anyone who can use this browser profile can ask the stored key to decrypt it.
export async function loadRememberedKeys() {
  const saved = await unlockTransaction('readonly', (store) => store.get(1))
  return keyRecord(saved) ? saved : null
}
export async function rememberKeys(keys) {
  check(keyRecord(keys), 'storage')
  const salt = keys.salt.slice()
  await unlockTransaction('readwrite', (store) => store.put({ key: keys.key, salt }, 1))
}
export async function clearRememberedKeys() {
  await unlockTransaction('readwrite', (store) => store.delete(1))
}
// Rotate the remembered key after a password change or vault replacement without
// enabling the feature when the user has it switched off.
export async function refreshRememberedKeys(keys) {
  const saved = await loadRememberedKeys()
  if (!saved || !keyRecord(keys)) return false
  if (saved.salt.every((value, index) => value === keys.salt[index])) return false
  await rememberKeys(keys)
  return true
}
export async function autoUnlock() {
  const saved = await loadRememberedKeys()
  if (!saved) return { enabled: false, session: null }
  for (let attempt = 0; attempt < 2; attempt++) {
    const latest = await load()
    if (!latest) {
      await clearRememberedKeys()
      return { enabled: false, session: null }
    }
    let data
    try {
      data = (await decodeWithKeys(latest, saved)).data
    } catch {
      return { enabled: true, session: null }
    }
    const current = await load()
    if (!current) {
      await clearRememberedKeys()
      return { enabled: false, session: null }
    }
    if (current.revision === latest.revision) {
      return { enabled: true, session: { keys: saved, data, revision: latest.revision } }
    }
  }
  return { enabled: true, session: null }
}
export async function erase(record) {
  const result = await transact(true, record.revision, null)
  await clearRememberedKeys()
  return result
}
