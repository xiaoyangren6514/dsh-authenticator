import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto'
import { IDBFactory } from 'fake-indexeddb'
import { defaults, Problem } from '../src/otp.js'
import * as vault from '../src/vault.js'
import { planRestore } from '../src/accounts.js'
import { prepareRestore } from '../src/recovery.js'
import { canReplaceScope, inspectScope } from '../src/backup-scope.js'
import {
  connectTabs,
  notifyChanged,
  peerMessageAction,
  sameAccountSnapshot,
} from '../src/privacy.js'
import { createSessionStore } from '../src/session.js'

const pass = 'Temporary vault passphrase 1'
const base = {
  ...defaults,
  issuer: 'Example',
  account: 'demo@example.test',
  secret: 'GEZDGNBVGY3TQOJQ',
}
const other = {
  ...base,
  issuer: 'Second',
  account: 'two@example.test',
  secret: 'JBSWY3DPEHPK3PXP',
}
const fullScope = {
  kind: 'full',
  batchId: '',
  createdAt: 1700000000000,
  totalTokens: 2,
  includedTokens: 2,
  missingTokens: 0,
  volumeIndex: 1,
  volumeCount: 1,
}
const partialScope = {
  kind: 'partial',
  batchId: '',
  createdAt: 1700000000000,
  totalTokens: 4,
  includedTokens: 2,
  missingTokens: 2,
  volumeIndex: 1,
  volumeCount: 1,
}
const volumeScope = {
  kind: 'volume',
  batchId: 'batch-demo-1',
  createdAt: 1700000000000,
  totalTokens: 6,
  includedTokens: 2,
  missingTokens: 0,
  volumeIndex: 1,
  volumeCount: 3,
}

function legacyEnvelope(magic, value, password = pass) {
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const key = pbkdf2Sync(password, salt, 600_000, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(magic))
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return Buffer.concat([Buffer.from(magic), salt, iv, cipher.getAuthTag(), body])
}

function confirmation() {
  const f = new FormData()
  f.set('password', pass)
  f.set('repeat', pass)
  f.set('replace', 'on')
  return f
}

test('scope parser validates full, partial and volume rules before projection strips fields', () => {
  assert.equal(inspectScope([base]), null)
  assert.equal(canReplaceScope(inspectScope([{ ...base, backupScope: fullScope }, other])), true)

  const partial = inspectScope([
    { ...base, backupScope: partialScope },
    { ...other, backupScope: { ...partialScope } },
  ])
  assert.equal(partial.kind, 'partial')
  assert.equal(partial.missingTokens, 2)
  assert.equal(canReplaceScope(partial), false)

  const volume = inspectScope([{ ...base, backupScope: volumeScope }, { ...other }])
  assert.equal(volume.volumeIndex, 1)
  assert.equal(volume.volumeCount, 3)
  assert.equal(canReplaceScope(volume), false)

  const badScopes = [
    { ...fullScope, includedTokens: 3 },
    { ...fullScope, volumeCount: 2 },
    { ...fullScope, missingTokens: 1 },
    { ...partialScope, missingTokens: 0 },
    { ...volumeScope, volumeCount: 1 },
    { ...volumeScope, batchId: '' },
    { ...volumeScope, volumeIndex: 4 },
    { ...volumeScope, kind: 'all' },
    { ...fullScope, createdAt: NaN },
    { ...fullScope, includedTokens: '2' },
  ]
  for (const bad of badScopes) {
    assert.throws(() => inspectScope([{ ...base, backupScope: bad }]), (e) => e instanceof Problem && e.message === 'badScope')
  }
  // Scope present on a later row but absent on the first, or conflicting across rows, is rejected.
  assert.throws(() => inspectScope([base, { ...other, backupScope: fullScope }]), /badScope/)
  assert.throws(
    () =>
      inspectScope([
        { ...base, backupScope: volumeScope },
        { ...other, backupScope: { ...volumeScope, volumeIndex: 2 } },
      ]),
    /badScope/,
  )
})

test('external icon and display metadata fall back visibly without dropping secrets or hiding invalid params', async () => {
  const raw = [
    { ...base, icon: 'shield' },
    { ...other, icon: 'mobile-brand-icon' },
    {
      ...base,
      issuer: 'Third',
      secret: 'MFRGGZDFMZTWQ2LK',
      brandIcon: 'external-brand',
      displayName: '自定义显示名',
      color: 'blue',
    },
  ]
  const bytes = legacyEnvelope('BS01', raw)
  const inspected = await vault.inspectBackupFile(bytes, pass)
  assert.equal(inspected.items.length, 3)
  assert.equal(inspected.items[0].icon, 'shield')
  assert.equal(inspected.items[1].icon, undefined)
  assert.equal(inspected.items[2].icon, undefined)
  for (const [i, source] of raw.entries()) {
    assert.equal(inspected.items[i].secret, source.secret)
    assert.equal(inspected.items[i].issuer, source.issuer)
    assert.equal(inspected.items[i].account, source.account)
  }
  assert.equal(inspected.notes.appearanceItems, 2)
  assert.equal(inspected.notes.displayNames, 1)
  assert.deepEqual(
    (await vault.inspectBackupFile(bytes, pass)).items.map((r) => r.secret),
    raw.map((r) => r.secret),
  )

  const plan = planRestore([], inspected.items, { scope: inspected.scope, notes: inspected.notes })
  assert.equal(plan.scope, undefined)
  assert.equal(plan.notes.appearanceItems, 2)
  assert.ok(!Object.hasOwn(planRestore([], inspected.items), 'scope'))

  // Parameter and injection constraints remain strict.
  await assert.rejects(vault.inspectBackupFile(legacyEnvelope('BS01', [{ ...base, tone: 99 }]), pass), /badParams/)
  await assert.rejects(
    vault.inspectBackupFile(legacyEnvelope('BS01', [{ ...base, note: '\u202e' }]), pass),
    /badNote/,
  )
})

test('non-string icons and incompatible icon modes fall back with a preview notice', async () => {
  const raw = [
    { ...base, icon: 42 },
    { ...other, icon: { id: 'external' } },
    {
      ...base,
      issuer: 'Third',
      secret: 'MFRGGZDFMZTWQ2LK',
      icon: null,
      iconMode: 'letter',
    },
    { ...other, issuer: 'Fourth', iconMode: 'auto' },
  ]
  const inspected = await vault.inspectBackupFile(legacyEnvelope('BS01', raw), pass)
  assert.equal(inspected.items.length, 4)
  assert.ok(inspected.items.every((row) => row.icon === undefined))
  assert.equal(inspected.notes.appearanceItems, 3)
})

test('BlueSec-compatible long and multiline notes import without rejection', async () => {
  const note = 'line one\nline two\n' + 'x'.repeat(170)
  const inspected = await vault.inspectBackupFile(
    legacyEnvelope('BS01', [{ ...base, note }]),
    pass,
  )
  assert.equal(inspected.items[0].note, note)
  await assert.rejects(
    vault.inspectBackupFile(
      legacyEnvelope('BS01', [{ ...base, note: 'x'.repeat(201) }]),
      pass,
    ),
    /badNote/,
  )
})

test('historical backups with now-forbidden invisible characters import after normalization', async () => {
  const raw = [{ ...base, issuer: 'Legacy\u200eName', note: 'a\u200eb\u200fc' }]
  const inspected = await vault.inspectBackupFile(legacyEnvelope('BS01', raw), pass)
  assert.equal(inspected.items[0].issuer, 'LegacyName')
  assert.equal(inspected.items[0].note, 'abc')
  assert.equal(inspected.notes.textFallbackItems, 1)
})

test('backup read limit is 16 MiB while local DS01 writes remain capped at 2 MiB', async () => {
  const largeItem = { ...base, pad: 'x'.repeat(2.2 * 1024 * 1024) }
  const bytes = legacyEnvelope('BS01', [largeItem, { ...other, pad: 'y'.repeat(400 * 1024) }])
  assert.ok(bytes.length > vault.MAX && bytes.length < vault.MAX_BACKUP_READ)
  assert.equal((await vault.inspectBackupFile(bytes, pass)).items.length, 2)
  await assert.rejects(vault.inspectBackupFile(bytes.subarray(0, 20), pass), /badFile/)

  const prior = globalThis.indexedDB
  globalThis.indexedDB = new IDBFactory()
  try {
    const keys = await vault.derive(pass)
    await assert.rejects(
      vault.save(undefined, { ...vault.empty, items: [base], pad: 'z'.repeat(2.2 * 1024 * 1024) }, keys),
      /tooLarge/,
    )
    assert.equal(await vault.load(), undefined)
  } finally {
    globalThis.indexedDB = prior
  }
})

test('backups with too many accounts are rejected before building a preview', async () => {
  const items = Array.from({ length: vault.MAX_BACKUP_ITEMS + 1 }, (_, index) => ({
    ...base,
    account: 'user' + index,
  }))
  const bytes = legacyEnvelope('BS01', items)
  await assert.rejects(vault.inspectBackupFile(bytes, pass), /tooMany/)
  await assert.rejects(vault.backup(items, pass), /tooMany/)
})

test('partial and volume backups cannot replace while locked, but can merge into an unlocked vault', async () => {
  const candidates = [
    { ...base, id: 'b1' },
    { ...other, id: 'b2' },
  ]
  for (const scope of [partialScope, volumeScope]) {
    const items = candidates.map((row) => ({ ...row, scopeTest: true }))
    const plan = planRestore([], items, { scope })
    await assert.rejects(
      prepareRestore({ plan, choices: {}, fields: confirmation(), session: null, record: undefined }),
      /scopeLockedBlocked/,
    )

    const sessionKeys = await vault.derive(pass)
    const session = {
      keys: sessionKeys,
      data: { ...vault.empty, items: [{ ...base, id: 'local', issuer: 'Local existing', account: 'local@example.test', secret: 'MFRGGZDFMZTWQ2LK' }] },
    }
    const merged = await prepareRestore({
      plan: planRestore(session.data.items, candidates, { scope }),
      choices: {},
      fields: new FormData(),
      session,
      record: undefined,
    })
    assert.equal(merged.keys, sessionKeys)
    assert.equal(merged.next.items.length, 3)
  }

  // Also guard against a non-integer unresolved conflict masking the scope error order: clear scope error comes first.
  await assert.rejects(
    prepareRestore({
      plan: planRestore([{ ...base, id: 'a' }], [{ ...base, note: 'different', id: 'b' }], { scope: partialScope }),
      choices: {},
      fields: new FormData(),
      session: null,
      record: undefined,
    }),
    /scopeLockedBlocked/,
  )
})

test('decodeWithKeys reopens newer same-key ciphertext and rejects rotated, damaged or missing records', async (t) => {
  const prior = globalThis.indexedDB
  globalThis.indexedDB = new IDBFactory()
  t.after(() => {
    globalThis.indexedDB = prior
  })
  const keys = await vault.derive(pass)
  const stored = { ...base, id: 'kept-account' }
  const record = await vault.save(undefined, { ...vault.empty, items: [stored], layout: 'cards' }, keys)
  const first = await vault.decodeWithKeys(record, keys)
  assert.equal(first.data.items[0].id, 'kept-account')
  assert.equal(sameAccountSnapshot(first.data, (await vault.decodeLocal(record, pass)).data), true)

  const prefsOnly = await vault.save(record, { ...vault.empty, items: [stored], layout: 'compact' }, keys)
  const refreshed = await vault.decodeWithKeys(prefsOnly, keys)
  assert.equal(refreshed.data.layout, 'compact')
  assert.equal(refreshed.data.items[0].id, 'kept-account')
  assert.equal(sameAccountSnapshot(first.data, refreshed.data), true)
  assert.equal(sameAccountSnapshot(first.data, { ...refreshed.data, layout: 'cards' }), true)
  assert.equal(sameAccountSnapshot(first.data, { ...refreshed.data, items: [{ ...base, pinned: true }] }), false)

  const rotated = await vault.save(prefsOnly, { ...vault.empty, items: [base] }, await vault.derive('Rotated passphrase 77'))
  await assert.rejects(vault.decodeWithKeys(rotated, keys), /stale/)

  const damaged = { revision: 'bad', bytes: new Uint8Array(prefsOnly.bytes) }
  damaged.bytes[damaged.bytes.length - 1] ^= 1
  await assert.rejects(vault.decodeWithKeys(damaged, keys), /stale/)
  await assert.rejects(vault.decodeWithKeys(undefined, keys), /stale/)
})

test('peer preference refresh updates cached data without extending the idle deadline', () => {
  let time = 0,
    id = 0
  const timers = new Map()
  const store = createSessionStore({
    now: () => time,
    schedule(fn, ms) {
      const key = ++id
      timers.set(key, { fn, at: time + ms })
      return key
    },
    cancel: (key) => timers.delete(key),
  })
  assert.equal(store.update({ ...vault.empty }, 'r'), false)
  store.remember({ keys: { k: 1 }, data: { ...vault.empty, layout: 'cards' }, revision: 'r1', lock: 'l1' })
  time = 4 * 60000
  const next = { ...vault.empty, layout: 'compact' }
  assert.equal(store.update(next, 'r2'), true)
  assert.equal(store.get().data.layout, 'compact')
  assert.equal(store.get().revision, 'r2')
  assert.equal(store.get().touched, 0)
  time = 5 * 60000
  for (const timer of [...timers.values()]) timer.fn()
  assert.equal(store.get(), null)
})

test('peer message classification and prefs channel delivery never touch the manual lock marker', async () => {
  assert.equal(peerMessageAction('lock'), 'lock')
  assert.equal(peerMessageAction('prefs'), 'refresh')
  assert.equal(peerMessageAction('changed'), 'stale')
  assert.equal(peerMessageAction('unknown'), 'ignore')

  const host = new EventTarget(),
    values = new Map(),
    seen = []
  host.localStorage = {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem(key, value) {
      values.set(key, String(value))
      host.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: String(value) }))
    },
  }
  const a = connectTabs(host, () => {}, 'prefs-storage-test'),
    b = connectTabs(host, (kind) => seen.push(kind), 'prefs-storage-test')
  try {
    const lockMarkerBefore = values.get('prefs-storage-test-lock')
    assert.notEqual(a.send('prefs'), false)
    notifyChanged(host, a, 'prefs')
    assert.deepEqual(seen, ['prefs', 'prefs'])
    assert.equal(values.get('prefs-storage-test-lock'), lockMarkerBefore)
  } finally {
    a.close()
    b.close()
  }

  const name = `prefs-bc-${crypto.randomUUID()}`,
    events = [],
    done = Promise.withResolvers(),
    timer = setTimeout(() => done.reject(Error('timeout')), 1500)
  const x = connectTabs(globalThis, () => {}, name),
    y = connectTabs(globalThis, (kind) => {
      events.push(kind)
      if (events.length === 1) done.resolve()
    }, name)
  try {
    x.send('prefs')
    await done.promise
    assert.deepEqual(events, ['prefs'])
  } finally {
    x.close()
    y.close()
    clearTimeout(timer)
  }
})
