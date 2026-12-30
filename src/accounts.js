import { check, validate } from './otp.js'

const normalized = (value) => value.normalize('NFKC').trim().toLowerCase()
const normalizeGroup = (value = '') => String(value).normalize('NFKC').trim().toLowerCase()
const nameKey = (a) =>
  JSON.stringify([normalized(a.issuer || a.account), normalized(a.issuer ? a.account : '')])
const variant = (a) =>
  JSON.stringify([
    a.issuer,
    a.account,
    a.algorithm,
    a.digits,
    a.period,
    a.note || '',
    a.pinned,
    a.group || '',
  ])
export const groupKey = (row) => (row.group ? `g:${normalizeGroup(row.group)}` : 'none')

export function groupOptions(items = [], locale = 'en') {
  const named = new Map()
  let ungrouped = 0
  for (const row of items) {
    if (!row.group) {
      ungrouped++
      continue
    }
    const key = groupKey(row)
    const existing = named.get(key)
    if (existing) existing.count++
    else named.set(key, { key, label: row.group, count: 1 })
  }
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const result = [...named.values()].sort((a, b) => collator.compare(a.label, b.label))
  if (ungrouped) result.push({ key: 'none', label: '', count: ungrouped })
  return result
}

export function visibleAccounts(
  items = [],
  { query = '', pinnedOnly = false, group = '*', sort = 'name', locale = 'en' } = {},
) {
  const needle = query.normalize('NFKC').trim().toLowerCase()
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const result = items.filter(
    (row) =>
      (!pinnedOnly || row.pinned) &&
      (group === '*' || groupKey(row) === group) &&
      `${row.issuer || ''} ${row.account} ${row.note || ''} ${row.group || ''}`
        .normalize('NFKC')
        .toLowerCase()
        .includes(needle),
  )
  const byPin = (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
  if (sort === 'name') {
    return result.sort(
      (a, b) =>
        byPin(a, b) ||
        collator.compare(a.account || a.issuer, b.account || b.issuer) ||
        collator.compare(a.issuer, b.issuer),
    )
  }
  if (sort === 'issuer') {
    return result.sort(
      (a, b) =>
        byPin(a, b) ||
        collator.compare(a.issuer || a.account, b.issuer || b.account) ||
        collator.compare(a.account, b.account),
    )
  }
  return result.sort(byPin)
}

export function manualOrder(items) {
  return items
    .map((row, index) => ({ row, index }))
    .sort((a, b) => Number(Boolean(b.row.pinned)) - Number(Boolean(a.row.pinned)) || a.index - b.index)
    .map(({ row }) => row)
}

export function moveAccount(items, id, delta) {
  if (delta !== -1 && delta !== 1) return items
  const order = manualOrder(items)
  const position = order.findIndex((row) => row.id === id)
  const target = position + delta
  if (position < 0 || target < 0 || target >= order.length) return items
  if (Boolean(order[position].pinned) !== Boolean(order[target].pinned)) return items
  const from = items.indexOf(order[position]),
    to = items.indexOf(order[target])
  if (from < 0 || to < 0) return items
  const next = items.slice()
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

export function canMove(items, id, delta) {
  return moveAccount(items, id, delta) !== items
}

export function sameNames(items, candidate) {
  const name = nameKey(candidate)
  return items.filter((row) => row.id !== candidate.id && nameKey(row) === name)
}

// A peer preference refresh re-decodes the same account set. Keep this tab's IDs so
// dialogs that already reference an account (remove, edit, name review) stay valid.
export function retainIds(previous = [], next = []) {
  const bySecret = new Map(previous.map((row) => [row.secret, row.id])),
    used = new Set()
  return next.map((row) => {
    const id = bySecret.get(row.secret)
    if (id && !used.has(id)) {
      used.add(id)
      return { ...row, id }
    }
    return row
  })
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
export function planRestore(existing, candidates, meta = {}) {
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
  const plan = {
    existing,
    rows,
    duplicates,
    added: rows.filter((g) => !g.current).length,
    conflicts: rows.filter((g) => g.options.length > 1).length,
  }
  if (meta.scope) plan.scope = meta.scope
  if (meta.notes) plan.notes = meta.notes
  return plan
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
