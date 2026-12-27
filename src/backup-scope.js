import { check } from './otp.js'

const KEYS = [
  'kind',
  'batchId',
  'createdAt',
  'totalTokens',
  'includedTokens',
  'missingTokens',
  'volumeIndex',
  'volumeCount',
]
const MAX_TIMESTAMP = 8640000000000000
const intAtLeast = (value, minimum) => Number.isSafeInteger(value) && value >= minimum

function sameScope(other, scope) {
  return Boolean(other && typeof other === 'object') && KEYS.every((key) => other[key] === scope[key])
}

// Validate the optional cross-client scope declaration before any field projection strips it.
// Field rules mirror the BlueSec BS01 scope contract: full, partial and volume are distinct.
export function normalizeScope(value, count) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'badScope')
  check(typeof value.kind === 'string' && typeof value.batchId === 'string' && value.batchId.length <= 256, 'badScope')
  check(
    intAtLeast(value.createdAt, 0) &&
      value.createdAt <= MAX_TIMESTAMP &&
      intAtLeast(value.totalTokens, 1) &&
      intAtLeast(value.includedTokens, 1) &&
      intAtLeast(value.missingTokens, 0) &&
      intAtLeast(value.volumeIndex, 1) &&
      intAtLeast(value.volumeCount, 1),
    'badScope',
  )
  check(value.includedTokens === count && value.volumeIndex <= value.volumeCount, 'badScope')
  if (value.kind === 'full') {
    check(value.volumeCount === 1 && value.missingTokens === 0 && value.totalTokens === count, 'badScope')
  } else if (value.kind === 'partial') {
    check(
      value.volumeCount === 1 &&
        value.missingTokens > 0 &&
        value.totalTokens === count + value.missingTokens,
      'badScope',
    )
  } else if (value.kind === 'volume') {
    check(
      value.volumeCount >= 2 &&
        value.batchId.length > 0 &&
        value.totalTokens >= value.includedTokens + value.missingTokens,
      'badScope',
    )
  } else {
    check(false, 'badScope')
  }
  return Object.fromEntries(KEYS.map((key) => [key, value[key]]))
}

export function inspectScope(raw) {
  if (!Array.isArray(raw) || !raw.length) return null
  const first = raw[0] && typeof raw[0] === 'object' ? raw[0].backupScope : undefined
  if (first === undefined || first === null) {
    for (let i = 1; i < raw.length; i++) {
      const later = raw[i] && typeof raw[i] === 'object' ? raw[i].backupScope : undefined
      check(later === undefined || later === null, 'badScope')
    }
    return null
  }
  const scope = normalizeScope(first, raw.length)
  for (let i = 1; i < raw.length; i++) {
    const later = raw[i] && typeof raw[i] === 'object' ? raw[i].backupScope : undefined
    if (later !== undefined && later !== null) check(sameScope(later, scope), 'badScope')
  }
  return scope
}

export const canReplaceScope = (scope) => !scope || scope.kind === 'full'
export const isIncompleteScope = (scope) =>
  Boolean(scope && (scope.kind === 'partial' || scope.kind === 'volume'))
