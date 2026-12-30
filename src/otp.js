export class Problem extends Error {}
export function check(condition, key) {
  if (!condition) throw new Problem(key)
}
export const defaults = {
  issuer: '',
  account: '',
  secret: '',
  algorithm: 'SHA1',
  digits: 6,
  period: 30,
  pinned: false,
}

export function base32(input) {
  check(typeof input === 'string' && input.length <= 1024, 'badKey')
  const clean = input.replace(/[\s-]/g, '')
  check(/^[a-zA-Z2-7]+=*$/.test(clean), 'badKey')
  const secret = clean.replace(/=+$/, '').toUpperCase()
  const n = secret.length
  check(
    n >= 16 &&
      n <= 512 &&
      ![1, 3, 6].includes(n % 8) &&
      (clean.length === n || clean.length === Math.ceil(n / 8) * 8),
    'badKey',
  )
  const bytes = new Uint8Array(Math.floor((n * 5) / 8))
  let acc = 0,
    bits = 0,
    i = 0
  for (const c of secret) {
    acc = (acc << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c)
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes[i++] = acc >>> bits
      acc &= (1 << bits) - 1
    }
  }
  check(acc === 0, 'badKey')
  return { secret, bytes }
}

// Shared with BlueSec's cross-client rules: reject invisible/bidi controls that can
// spoof a service or account label, while allowing ZWJ/ZWNJ used by emoji/scripts.
const UNSAFE_TEXT =
  /[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2028\u2029\u2060-\u2069\ufeff]/u
// Notes may contain line breaks (normalized to \n); every other control is rejected.
const UNSAFE_NOTE =
  /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2028\u2029\u2060-\u2069\ufeff]/u
// Older local vaults could store characters the current rules reject. Decoding those
// records keeps the previous set readable; new input and backup imports stay strict.
const LEGACY_TEXT = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u
const LEGACY_NOTE = /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u
// Characters older versions allowed that the stricter rules reject. Local records and
// historical backups are normalized by removing these from text fields before validation.
const LEGACY_ONLY = /[\u0080-\u009f\u061c\u200b\u200e\u200f\u2028\u2029\u2060-\u2065\ufeff]/gu
const NOTE_MAX = 200

export function cleanLegacyText(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return { item, changed: false }
  let changed = false
  const next = { ...item }
  for (const key of ['issuer', 'account', 'note', 'group']) {
    if (typeof next[key] !== 'string') continue
    const cleaned = next[key].replace(LEGACY_ONLY, '')
    if (cleaned !== next[key]) {
      next[key] = cleaned
      changed = true
    }
  }
  return { item: next, changed }
}

function label(value, max = 80, key = 'badName', pattern = UNSAFE_TEXT) {
  check(typeof value === 'string' && value.length <= max && !pattern.test(value), key)
  return value.trim()
}

function noteLabel(value, legacy) {
  if (value === undefined) return ''
  check(typeof value === 'string', 'badNote')
  const text = value.replace(/\r\n?/g, '\n').trim()
  if (!text) return ''
  check([...text].length <= NOTE_MAX && !(legacy ? LEGACY_NOTE : UNSAFE_NOTE).test(text), 'badNote')
  return text
}

export function validate(item, { legacy = false } = {}) {
  check(item && typeof item === 'object', 'badFile')
  const { algorithm, digits, period, pinned } = item
  const pattern = legacy ? LEGACY_TEXT : UNSAFE_TEXT
  const issuer = label(item.issuer, 80, 'badName', pattern),
    account = label(item.account, 80, 'badName', pattern),
    note = noteLabel(item.note, legacy)
  const group = item.group === undefined ? '' : label(item.group, GROUP_MAX, 'badGroup', pattern)
  check(item.icon === undefined || item.icon === '' || ACCOUNT_ICONS.includes(item.icon), 'badParams')
  check(
    item.tone === undefined || (Number.isInteger(item.tone) && item.tone >= 0 && item.tone < TONE_COUNT),
    'badParams',
  )
  check(issuer || account, 'badName')
  check(
    ['SHA1', 'SHA256', 'SHA512'].includes(algorithm) &&
      [6, 7, 8].includes(digits) &&
      Number.isInteger(period) &&
      period >= 5 &&
      period <= 300,
    'badParams',
  )
  const { secret, bytes } = base32(item.secret)
  bytes.fill(0)
  const result = { issuer, account, secret, algorithm, digits, period, pinned: pinned === true }
  if (note) result.note = note
  if (group) result.group = group
  if (item.icon) result.icon = item.icon
  if (item.tone !== undefined) result.tone = item.tone
  return result
}

export function parseURI(raw) {
  const s = raw.trim()
  const match = /^otpauth:\/\/totp\/([^?#]*)\?([^#]+)$/i.exec(s)
  check(s.length <= 4096 && match && !/[\r\n]/.test(s), 'badURI')
  const decode = (value) => {
    try {
      return decodeURIComponent(value)
    } catch {
      throw new Problem('badURI')
    }
  }
  const name = decode(match[1]),
    split = name.indexOf(':')
  const prefix = split < 0 ? '' : name.slice(0, split).trim()
  const params = new Map()
  for (const pair of match[2].split('&')) {
    const eq = pair.indexOf('=')
    const key = decode(pair.slice(0, eq)).toLowerCase()
    check(eq > 0 && !params.has(key), 'badURI')
    const rawValue = pair.slice(eq + 1)
    let value = decode(rawValue)
    // A matching path prefix disambiguates literal '+'. Form decoding must leave %2B intact.
    if (key === 'issuer' && rawValue.includes('+') && (!prefix || value.trim() !== prefix)) {
      value = decode(rawValue.replaceAll('+', ' '))
    }
    params.set(key, value)
  }
  const issuer = (params.get('issuer') ?? prefix).trim()
  check(!prefix || issuer === prefix, 'conflict')
  const digits = params.get('digits') ?? '6',
    period = params.get('period') ?? '30'
  check(
    /^\d+$/.test(digits) &&
      /^\d+$/.test(period) &&
      !params.has('counter') &&
      (params.get('t0') ?? '0') === '0',
    'badParams',
  )
  return validate({
    issuer,
    account: name.slice(split + 1),
    secret: params.get('secret'),
    algorithm: (params.get('algorithm') ?? 'SHA1').toUpperCase().replace(/^SHA-/, 'SHA'),
    digits: Number(digits),
    period: Number(period),
  })
}

export function secondsLeft(period, seconds) {
  return period - (seconds % period)
}

export async function totp(item, seconds) {
  const { algorithm, secret, digits, period } = validate(item, { legacy: true })
  check(Number.isSafeInteger(seconds) && seconds >= 0, 'clockError')
  const { bytes } = base32(secret)
  const data = new DataView(new ArrayBuffer(8))
  data.setBigUint64(0, BigInt(Math.floor(seconds / period)))
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      bytes,
      { name: 'HMAC', hash: algorithm.replace('SHA', 'SHA-') },
      false,
      ['sign'],
    )
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, data))
    const number = new DataView(mac.buffer).getUint32(mac.at(-1) & 15) & 0x7fffffff
    mac.fill(0)
    return String(number % 10 ** digits).padStart(digits, '0')
  } finally {
    bytes.fill(0)
  }
}
import { ACCOUNT_ICONS, GROUP_MAX, TONE_COUNT } from './catalog.js'
