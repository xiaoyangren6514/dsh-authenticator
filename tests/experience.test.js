import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { defaults, Problem, validate } from '../src/otp.js'
import { ACCOUNT_ICONS, iconFor, serviceMeta, toneFor } from '../src/catalog.js'
import {
  canMove,
  finishRestore,
  groupKey,
  groupOptions,
  manualOrder,
  moveAccount,
  planRestore,
  previewRestore,
  visibleAccounts,
} from '../src/accounts.js'
import { preferencesOf, withPreferences } from '../src/preferences.js'
import { backupStatus, markBackedUp, signatureOf } from '../src/inventory.js'
import { messages } from '../src/strings.js'
import * as vault from '../src/vault.js'

const fields = {
  ...defaults,
  issuer: 'Example',
  account: 'user@example.test',
  secret: 'GEZDGNBVGY3TQOJQ',
}
const base = { ...fields, id: 'base' }
const problem = (message) => (error) => error instanceof Problem && error.message === message

test('optional account organization and appearance fields validate and preserve old shape', () => {
  assert.deepEqual(validate({ ...fields, group: ' 工作 ', icon: 'cloud', tone: 0 }), {
    ...fields,
    group: '工作',
    icon: 'cloud',
    tone: 0,
  })
  assert.deepEqual(validate({ ...fields, group: ' ', icon: '', tone: undefined }), fields)
  assert.deepEqual(Object.keys(validate({ ...fields, note: '', group: '' })), Object.keys(fields))
  for (const group of ['a'.repeat(25), 'bad\nname', 'bad\u202ename', null, 1]) {
    assert.throws(() => validate({ ...fields, group }), problem('badGroup'))
  }
  for (const icon of ['github', 'Folder', null, 1, false]) {
    assert.throws(() => validate({ ...fields, icon }), problem('badParams'))
  }
  for (const tone of [-1, 6, 1.5, '1', null, NaN]) {
    assert.throws(() => validate({ ...fields, tone }), problem('badParams'))
  }
  assert.equal(ACCOUNT_ICONS.length, 10)
})

test('local service icons and tones recognize common accounts and honor explicit choices', () => {
  const cases = [
    ['GitHub', 'code'],
    ['AWS', 'cloud'],
    ['Google Cloud', 'cloud'],
    ['Google', 'mail'],
    ['Slack', 'chat'],
    ['ssh production', 'server'],
    ['PostgreSQL', 'database'],
    ['1Password', 'shield'],
    ['PayPal', 'wallet'],
    ['example.com', 'globe'],
    ['personal cloud', 'cloud'],
    ['Unknown Service', ''],
  ]
  for (const [issuer, icon] of cases) assert.equal(iconFor({ issuer, account: 'demo' }), icon, issuer)
  assert.equal(serviceMeta({ ...base, issuer: 'GitHub', icon: 'shield', tone: 4 }).icon, 'shield')
  assert.equal(serviceMeta({ ...base, issuer: 'GitHub', icon: 'shield', tone: 4 }).tone, 4)
  assert.equal(toneFor({ issuer: 'GitHub', account: 'A' }), toneFor({ issuer: 'github', account: 'a' }))
  for (const name of ['GitHub', 'AWS', 'Google', '随机服务']) {
    assert.ok(Number.isInteger(toneFor({ issuer: name })))
    assert.ok(toneFor({ issuer: name }) >= 0 && toneFor({ issuer: name }) < 6)
  }
  for (const lang of ['zh', 'en']) {
    for (const key of [
      'iconAuto',
      'iconCode',
      'iconCloud',
      'iconMail',
      'iconChat',
      'iconServer',
      'iconDatabase',
      'iconShield',
      'iconWallet',
      'iconGlobe',
      'iconTerminal',
      'toneAuto',
      'tone1',
      'tone2',
      'tone3',
      'tone4',
      'tone5',
      'tone6',
    ])
      assert.ok(messages[lang][key], `${lang}/${key}`)
  }
})

test('groups normalize case and width while search covers names, notes and groups', () => {
  const items = [
    { ...base, id: 'u1', issuer: 'Zeta', account: 'one', note: 'Night', group: 'Work' },
    { ...base, id: 'p1', issuer: 'Beta', account: 'first', group: 'Personal', pinned: true },
    { ...base, id: 'u2', issuer: 'alpha', account: 'two', note: 'Office', group: ' work ' },
    { ...base, id: 'p2', issuer: 'Alpha', account: 'a', group: '', pinned: true },
  ]
  assert.deepEqual(
    groupOptions(items).map(({ key, label, count }) => ({ key, label, count })),
    [
      { key: 'g:personal', label: 'Personal', count: 1 },
      { key: 'g:work', label: 'Work', count: 2 },
      { key: 'none', label: '', count: 1 },
    ],
  )
  assert.equal(groupKey(items[2]), 'g:work')
  assert.equal(groupKey(items[3]), 'none')
  const ids = (options) => visibleAccounts(items, options).map((row) => row.id)
  assert.deepEqual(ids({ sort: 'manual' }), ['p1', 'p2', 'u1', 'u2'])
  assert.deepEqual(ids({ sort: 'name' }), ['p2', 'p1', 'u1', 'u2'])
  assert.deepEqual(ids({ sort: 'issuer' }), ['p2', 'p1', 'u2', 'u1'])
  assert.deepEqual(ids({ sort: 'name', query: 'OFFICE' }), ['u2'])
  assert.deepEqual(ids({ sort: 'name', query: 'personal' }), ['p1'])
  assert.deepEqual(ids({ sort: 'name', query: 'work' }), ['u1', 'u2'])
  assert.deepEqual(ids({ sort: 'manual', pinnedOnly: true }), ['p1', 'p2'])
  assert.deepEqual(ids({ sort: 'manual', group: 'g:work' }), ['u1', 'u2'])
  assert.deepEqual(ids({ sort: 'manual', group: 'none' }), ['p2'])
  assert.deepEqual(ids({ sort: 'manual', group: 'g:work', pinnedOnly: true }), [])
  assert.deepEqual(ids({ sort: 'name', group: 'g:missing' }), [])
})

test('account and service sorts use different primary keys, fallbacks and stable tie breakers', () => {
  const rows = [
    { issuer: 'Zed', account: 'Amy' },
    { issuer: 'Acme', account: 'Zoe' },
    { issuer: '', account: 'Ben' },
    { issuer: 'Delta', account: '' },
    { issuer: 'Beta', account: 'Amy' },
    { issuer: 'Acme', account: 'Toby' },
  ].map((row, id) => ({ ...base, ...row, id }))
  const ids = (sort) => visibleAccounts(rows, { sort }).map((row) => row.id)
  assert.deepEqual(ids('name'), [4, 0, 2, 3, 5, 1])
  assert.deepEqual(ids('issuer'), [5, 1, 2, 4, 3, 0])
  assert.deepEqual(ids('manual'), [0, 1, 2, 3, 4, 5])
})

test('custom ordering swaps neighbors within pinned or unpinned groups without mutation', () => {
  const items = [
    { ...base, id: 'u1', pinned: false },
    { ...base, id: 'p1', pinned: true },
    { ...base, id: 'u2', pinned: false },
    { ...base, id: 'p2', pinned: true },
  ]
  const ids = (rows) => visibleAccounts(rows, { sort: 'manual' }).map((row) => row.id)
  assert.deepEqual(ids(items), ['p1', 'p2', 'u1', 'u2'])
  assert.deepEqual(
    manualOrder(items).map((row) => row.id),
    ['p1', 'p2', 'u1', 'u2'],
  )
  assert.equal(canMove(items, 'p1', -1), false)
  assert.equal(canMove(items, 'p1', 1), true)
  assert.equal(canMove(items, 'p2', 1), false)
  assert.equal(canMove(items, 'u1', -1), false)
  assert.equal(canMove(items, 'u2', -1), true)
  assert.equal(canMove(items, 'u2', 1), false)
  assert.equal(canMove(items, 'missing', 1), false)
  assert.equal(canMove(items, 'p1', 0), false)
  const pinned = moveAccount(items, 'p1', 1)
  assert.deepEqual(ids(pinned), ['p2', 'p1', 'u1', 'u2'])
  assert.deepEqual(ids(items), ['p1', 'p2', 'u1', 'u2'])
  assert.notEqual(pinned, items)
  const unpinned = moveAccount(items, 'u2', -1)
  assert.deepEqual(ids(unpinned), ['p1', 'p2', 'u2', 'u1'])
  assert.equal(moveAccount(items, 'u1', -1), items)
  assert.equal(moveAccount(items, 'missing', 1), items)
})

test('layout and sort preferences default for legacy data and normalize invalid values', () => {
  assert.deepEqual(preferencesOf(undefined), { layout: 'cards', sort: 'name' })
  assert.deepEqual(preferencesOf({ layout: 'bad', sort: 'bad' }), { layout: 'cards', sort: 'name' })
  assert.deepEqual(preferencesOf({ layout: 'compact', sort: 'manual' }), {
    layout: 'compact',
    sort: 'manual',
  })
  const data = { items: [], idle: 5, masked: false }
  assert.deepEqual(withPreferences(data, { layout: 'compact' }), {
    ...data,
    layout: 'compact',
    sort: 'name',
  })
  assert.deepEqual(data, { items: [], idle: 5, masked: false })
})

test('backup status detects changed accounts and explicit pin or metadata conflicts', () => {
  const items = [{ ...base, group: 'Work', icon: 'cloud', tone: 2, note: 'Office' }]
  assert.match(signatureOf(items), /^[0-9a-f]{16}$/)
  assert.equal(signatureOf(items), signatureOf(items.map((row) => ({ ...row }))))
  assert.equal(signatureOf([{ ...items[0], id: 'first' }]), signatureOf([{ ...items[0], id: 'second' }]))
  assert.equal(
    signatureOf([{ ...base, pinned: true }]),
    signatureOf([{ ...base, pinned: true, note: '' }]),
  )
  for (const [key, value] of [
    ['secret', 'JBSWY3DPEHPK3PXP'],
    ['note', 'Home'],
    ['group', 'Home'],
    ['icon', 'shield'],
    ['tone', 3],
    ['pinned', true],
  ]) {
    assert.notEqual(signatureOf([{ ...items[0], [key]: value }]), signatureOf(items), key)
  }
  assert.notEqual(signatureOf([...items, { ...base, id: 'two' }]), signatureOf(items))
  assert.deepEqual(backupStatus({}), { state: 'empty', at: 0 })
  assert.deepEqual(backupStatus({ items }), { state: 'never', at: 0 })
  assert.deepEqual(backupStatus({ items, backupSignature: signatureOf(items) }), {
    state: 'never',
    at: 0,
  })
  assert.deepEqual(backupStatus({ items, lastBackupAt: 1700000000000 }), {
    state: 'stale',
    at: 1700000000000,
  })
  const backed = markBackedUp({ items }, 1700000000000)
  assert.equal(backed.lastBackupAt, 1700000000000)
  assert.equal(backed.backupSignature, signatureOf(items))
  assert.deepEqual(backupStatus(backed), { state: 'current', at: 1700000000000 })
  assert.equal(backupStatus({ ...backed, items: [{ ...items[0], note: 'Changed' }] }).state, 'stale')
  assert.equal(backupStatus({ ...backed, items: [...items, { ...base, id: 'extra' }] }).state, 'stale')
})

test('metadata conflicts in backups are presented and selected versions keep new fields', () => {
  const local = { ...base, group: 'Work', icon: 'cloud', tone: 1, note: 'Old' }
  const remote = { ...local, id: 'backup', group: 'Personal', icon: 'shield', tone: 2, note: 'New' }
  const plan = planRestore([local], [remote])
  assert.equal(plan.conflicts, 1)
  assert.equal(plan.added, 0)
  assert.equal(plan.duplicates, 0)
  const merged = finishRestore(plan, { 0: 1 }, true)
  assert.equal(merged.length, 1)
  assert.equal(merged[0].id, local.id)
  assert.deepEqual(
    { group: merged[0].group, icon: merged[0].icon, tone: merged[0].tone, note: merged[0].note },
    { group: 'Personal', icon: 'shield', tone: 2, note: 'New' },
  )
  const duplicates = planRestore([local], [{ ...remote, group: local.group, note: local.note }])
  assert.equal(duplicates.conflicts, 0)
  assert.equal(duplicates.duplicates, 1)
  const appearanceOnly = planRestore([local], [{ ...local, id: 'backup', icon: 'shield', tone: 2 }])
  assert.equal(appearanceOnly.conflicts, 0)
  assert.equal(appearanceOnly.duplicates, 1)
  assert.equal(previewRestore(appearanceOnly, {}).items[0].icon, local.icon)
  assert.equal(previewRestore(appearanceOnly, {}).items[0].tone, local.tone)
  assert.throws(() => finishRestore(appearanceOnly, {}, false), /noChanges/)
})

function setup(t) {
  const prior = globalThis.indexedDB
  globalThis.indexedDB = new IDBFactory()
  t.after(() => {
    globalThis.indexedDB = prior
  })
}

test('vault persists new preferences and backup metadata while keeping legacy records readable', async (t) => {
  setup(t)
  const password = 'Only synthetic review pass'
  const keys = await vault.derive(password)
  const legacy = { ...vault.empty, items: [{ ...base, icon: 'cloud', tone: 1, group: 'Work' }] }
  const first = await vault.save(undefined, legacy, keys)
  const opened = await vault.unlock(first, password)
  assert.deepEqual(Object.keys(opened.data).sort(), ['idle', 'items', 'masked'])
  assert.equal(opened.data.items[0].group, 'Work')
  assert.equal(opened.data.items[0].icon, 'cloud')
  assert.equal(opened.data.items[0].tone, 1)

  const tuned = markBackedUp(
    withPreferences(opened.data, { layout: 'compact', sort: 'manual' }),
    1700000000000,
  )
  const second = await vault.save(first, tuned, keys)
  const reopened = await vault.unlock(second, password)
  assert.equal(reopened.data.layout, 'compact')
  assert.equal(reopened.data.sort, 'manual')
  assert.equal(reopened.data.lastBackupAt, 1700000000000)
  assert.equal(reopened.data.backupSignature, signatureOf(reopened.data.items))
  assert.equal(backupStatus(reopened.data).state, 'current')
  const changed = [
    { ...reopened.data.items[0], note: 'Edited' },
    { ...base, id: 'new', group: 'Home' },
  ]
  const third = await vault.save(second, { ...reopened.data, items: changed }, keys)
  const afterChange = await vault.unlock(third, password)
  assert.equal(afterChange.data.layout, 'compact')
  assert.equal(afterChange.data.sort, 'manual')
  assert.equal(backupStatus(afterChange.data).state, 'stale')
})

test('unlock rejects invalid persisted view, sort, backup timestamp and signature values', async (t) => {
  setup(t)
  const password = 'Another synthetic review pass'
  const keys = await vault.derive(password)
  let record
  for (const invalid of [
    { layout: 'grid' },
    { layout: null },
    { sort: 'recent' },
    { lastBackupAt: -1 },
    { lastBackupAt: 1.5 },
    { lastBackupAt: '1700' },
    { lastBackupAt: 8640000000000001 },
    { backupSignature: 'ABCDEF0123456789' },
    { backupSignature: 'abc' },
    { backupSignature: 42 },
  ]) {
    record = await vault.save(record, { ...vault.empty, items: [base], ...invalid }, keys)
    await assert.rejects(vault.unlock(record, password), problem('badFile'), JSON.stringify(invalid))
  }
})
