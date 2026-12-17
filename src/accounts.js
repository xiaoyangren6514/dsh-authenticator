import { check, validate } from './otp.js'

const normalized = (value) => value.normalize('NFKC').trim().toLowerCase()
const nameKey = (a) =>
  JSON.stringify([normalized(a.issuer || a.account), normalized(a.issuer ? a.account : '')])
const variant = (a) =>
  JSON.stringify([a.issuer, a.account, a.algorithm, a.digits, a.period, a.note || '', a.pinned])

export function sameNames(items, candidate) {
  const name = nameKey(candidate)
  return items.filter((row) => row.id !== candidate.id && nameKey(row) === name)
}

// Number collisions in vault order, independent of sorting, filtering and pinning.
export function badges(items) {
  const groups = new Map(),
    result = new Map()
  for (const row of items) {
    const key = nameKey(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  for (const group of groups.values())
    group.forEach((row, i) => {
      result.set(row.id, [group.length > 1 ? `#${i + 1}` : '', row.note].filter(Boolean).join(' · '))
    })
  return result
}

export function resolveName(items, candidate, { note, replaceId, verified } = {}) {
  const matches = sameNames(items, candidate)
  check(!items.some((a) => a.secret === candidate.secret && a.id !== candidate.id), 'duplicate')
  if (replaceId) {
    check(
      !items.some((a) => a.id === candidate.id) &&
        matches.some((a) => a.id === replaceId) &&
        verified === true,
      'verifyNew',
    )
    return items.map((a) =>
      a.id === replaceId ? { ...candidate, pinned: a.pinned, note: candidate.note || a.note } : a,
    )
  }
  const next = { ...validate({ ...candidate, note: note ?? candidate.note }), id: candidate.id }
  if (matches.length)
    check(
      next.note && !matches.some((a) => normalized(a.note || '') === normalized(next.note)),
      'distinctNote',
    )
  return items.some((a) => a.id === next.id)
    ? items.map((a) => (a.id === next.id ? next : a))
    : [next, ...items]
}

// Never collapse a backup by key until all alternatives have been reviewed.
export function planRestore(existing, candidates) {
  const local = new Map(existing.map((a) => [a.secret, a])),
    groups = new Map()
  let duplicates = 0
  for (const row of candidates) {
    if (!groups.has(row.secret)) {
      const current = local.get(row.secret)
      groups.set(row.secret, {
        current,
        options: current ? [current] : [],
        seen: new Set(current ? [variant(current)] : []),
      })
    }
    const group = groups.get(row.secret),
      signature = variant(row)
    if (group.seen.has(signature)) {
      duplicates++
      continue
    }
    group.seen.add(signature)
    group.options.push(row)
  }
  const rows = [...groups.values()].filter((g) => !g.current || g.options.length > 1)
  return {
    existing,
    rows,
    duplicates,
    added: rows.filter((g) => !g.current).length,
    conflicts: rows.filter((g) => g.options.length > 1).length,
  }
}

export function previewRestore(plan, choices) {
  const result = plan.existing.slice(),
    positions = new Map(result.map((a, i) => [a.id, i]))
  let updated = 0,
    unresolved = 0
  const affected = new Set()
  plan.rows.forEach(({ current, options }, index) => {
    const choice = options.length === 1 ? 0 : choices[index]
    if (!Number.isInteger(choice) || !options[choice]) {
      unresolved++
      return
    }
    const row = options[choice]
    if (current === row) return
    affected.add(nameKey(row))
    if (current) {
      result[positions.get(current.id)] = { ...row, id: current.id }
      updated++
    } else result.push(row)
  })
  const counts = new Map()
  for (const row of result) {
    const key = nameKey(row)
    if (affected.has(key)) counts.set(key, (counts.get(key) || 0) + 1)
  }
  const collisions = result.filter((a) => counts.get(nameKey(a)) > 1)
  return { items: result, updated, unresolved, collisions }
}

export function finishRestore(plan, choices, acknowledged) {
  const result = previewRestore(plan, choices)
  check(!result.unresolved, 'chooseVariant')
  check(!result.collisions.length || acknowledged, 'confirmNames')
  check(plan.added + result.updated > 0, 'noChanges')
  return result.items
}
