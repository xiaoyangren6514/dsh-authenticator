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

function label(value, max = 80, key = 'badName') {
  check(
    typeof value === 'string' &&
      value.length <= max &&
      !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value),
    key,
  )
  return value.trim()
}

export function validate(item) {
  check(item && typeof item === 'object', 'badFile')
  const { algorithm, digits, period, pinned } = item
  const issuer = label(item.issuer),
    account = label(item.account),
    note = item.note === undefined ? '' : label(item.note)
  const group = item.group === undefined ? '' : label(item.group, GROUP_MAX, 'badGroup')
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

export function merge(existing, incoming) {
  const seen = new Set(existing.map((a) => a.secret)),
    result = existing.slice()
  for (const candidate of incoming) {
    const item = validate(candidate)
    if (seen.has(item.secret)) continue
    seen.add(item.secret)
    result.push({ ...item, id: crypto.randomUUID() })
  }
  return result
}

export function secondsLeft(period, seconds) {
  return period - (seconds % period)
}

export async function totp(item, seconds) {
  const { algorithm, secret, digits, period } = validate(item)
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
