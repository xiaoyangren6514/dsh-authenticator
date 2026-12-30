import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { defaults } from '../src/otp.js'
import {
  badges,
  resolveName,
  sameNames,
  finishRestore,
  planRestore,
  previewRestore,
  retainIds,
} from '../src/accounts.js'
import { connectTabs, maskState, notifyChanged, watchVisibility } from '../src/privacy.js'
import * as vault from '../src/vault.js'
import { prepareRestore } from '../src/recovery.js'

const old = {
  ...defaults,
  id: 'old',
  issuer: 'Example',
  account: 'example@example.com',
  secret: 'GEZDGNBVGY3TQOJQ',
  pinned: true,
  note: 'Office',
}
const fresh = { ...old, id: 'new', pinned: false, secret: 'JBSWY3DPEHPK3PXP', note: '' }
const other = { ...fresh, id: 'other', issuer: 'Another', secret: 'AAAAAAAAAAAAAAAA' }
const changed = { ...old, id: 'alt', algorithm: 'SHA256', period: 60, digits: 8 }
const pass = 'A temporary passphrase 1',
  newPass = 'Another local vault 2',
  filePass = 'Independent backup 3'
function setup(t) {
  const prior = globalThis.indexedDB
  globalThis.indexedDB = new IDBFactory()
  t.after(() => {
    globalThis.indexedDB = prior
  })
}
function confirmation() {
  const f = new FormData()
  f.set('password', newPass)
  f.set('repeat', newPass)
  f.set('replace', 'on')
  return f
}

test('same display name checks width, case, and visible fields, notes must be distinct', () => {
  assert.equal(
    sameNames([old], { ...fresh, issuer: 'Ｅxample', account: 'EXAMPLE@example.com' }).length,
    1,
  )
  assert.equal(
    sameNames([{ ...old, issuer: '' }], { ...fresh, issuer: old.account, account: '' }).length,
    1,
  )
  assert.throws(() => resolveName([old], fresh), /distinctNote/)
  assert.throws(() => resolveName([old], fresh, { note: 'office' }), /distinctNote/)
  const kept = resolveName([old], fresh, { note: 'New' })
  assert.deepEqual([...badges(kept).values()], ['#1 · New', '#2 · Office'])
  assert.equal(resolveName(kept, { ...old, note: 'Updated' })[1].note, 'Updated')
  assert.equal(badges([old]).get('old'), 'Office')
})
test('same-account peer refreshes keep local account IDs', () => {
  const local = [{ ...old, id: 'local-1' }]
  const peer = [{ ...old, id: 'peer-1' }, { ...fresh, id: 'peer-2' }]
  assert.deepEqual(
    retainIds(local, peer).map((row) => row.id),
    ['local-1', 'peer-2'],
  )
})
test('replacing requires the selected matching entry and explicit verification, with no in-place mutation', () => {
  const before = [old, other]
  for (const resolution of [
    { replaceId: 'old' },
    { replaceId: 'other', verified: true },
    { replaceId: 'missing', verified: true },
  ])
    assert.throws(() => resolveName(before, fresh, resolution), /verifyNew/)
  assert.throws(() => resolveName(before, { ...fresh, secret: old.secret }), /duplicate/)
  const after = resolveName(before, fresh, { replaceId: 'old', verified: true })
  assert.deepEqual(after, [{ ...fresh, pinned: true, note: 'Office' }, other])
  assert.deepEqual(before, [old, other])
})
test('restore distinguishes identical records, same-key parameter conflicts and same-name new keys', () => {
  const plan = planRestore(
    [old],
    [{ ...old, id: 'ignored' }, changed, fresh, { ...fresh, id: 'another-id' }],
  )
  assert.equal(plan.duplicates, 2)
  assert.equal(plan.added, 1)
  assert.equal(plan.conflicts, 1)
  assert.equal(previewRestore(plan, {}).unresolved, 1)
  assert.throws(() => finishRestore(plan, {}, true), /chooseVariant/)
  assert.throws(() => finishRestore(plan, { 0: 1 }, false), /confirmNames/)
  assert.deepEqual(finishRestore(plan, { 0: 0 }, true), [old, fresh])
  assert.deepEqual(finishRestore(plan, { 0: 1 }, true), [{ ...changed, id: 'old' }, fresh])
  assert.throws(() => finishRestore(planRestore([old], [old]), {}, true), /noChanges/)
})
test('intra-backup conflicts cannot be silently dropped, even in a fresh vault', () => {
  const plan = planRestore([], [old, changed, other])
  assert.throws(() => finishRestore(plan, { 0: 3 }, true), /chooseVariant/)
  assert.deepEqual(finishRestore(plan, { 0: 1 }, false), [changed, other])
})
test('locked restore leaves ciphertext intact on wrong password, damage, cancellation and invalid new password', async (t) => {
  setup(t)
  const record = await vault.save(undefined, { ...vault.empty, items: [old] }, await vault.derive(pass))
  const bytes = await vault.backup([other], filePass)
  await assert.rejects(vault.inspectBackupFile(bytes, 'wrong'), /decrypt/)
  const damaged = bytes.slice()
  damaged[50] ^= 1
  await assert.rejects(vault.inspectBackupFile(damaged, filePass), /decrypt/)
  const plan = planRestore([], (await vault.inspectBackupFile(bytes, filePass)).items)
  assert.deepEqual(await vault.load(), record)
  const fields = confirmation(),
    request = { record, plan, fields, choices: {} }
  fields.delete('replace')
  await assert.rejects(prepareRestore(request), /replaceWarning/)
  fields.set('replace', 'on')
  fields.set('repeat', 'different')
  await assert.rejects(prepareRestore(request), /mismatch/)
  assert.deepEqual(await vault.load(), record)
  assert.equal((await vault.unlock(record, pass)).data.items[0].note, old.note)
  const { next, keys } = await prepareRestore({ ...request, fields: confirmation() })
  assert.deepEqual(await vault.load(), record)
  await assert.rejects(vault.save(record, { ...next, padding: 'a'.repeat(vault.MAX) }, keys), /tooLarge/)
  assert.deepEqual(await vault.load(), record)
  const saved = await vault.save(record, next, keys)
  const restored = await vault.unlock(saved, newPass)
  assert.equal(restored.data.masked, true)
  assert.equal(restored.data.items[0].secret, other.secret)
  await assert.rejects(vault.unlock(saved, pass), /decrypt/)
  await assert.rejects(vault.save(record, next, keys), /stale/)
  assert.deepEqual(await vault.load(), saved)
})
test('merge keeps local preferences and key; fresh restore does not require destructive consent', async () => {
  const session = { data: { items: [old], idle: 15, masked: true }, keys: await vault.derive(pass) }
  const merged = await prepareRestore({
    session,
    plan: planRestore([old], [other]),
    choices: {},
    fields: new FormData(),
  })
  assert.deepEqual(merged, { next: { ...session.data, items: [old, other] }, keys: session.keys })
  const fields = confirmation()
  fields.delete('replace')
  assert.equal(
    (await prepareRestore({ plan: planRestore([], [old]), choices: {}, fields })).next.items.length,
    1,
  )
})
test('manual lock and mutation notify peers without an echo or a secret', async (t) => {
  const name = crypto.randomUUID(),
    events = []
  const received = Promise.withResolvers()
  const a = connectTabs(globalThis, () => assert.fail('sender received a message'), name)
  const b = connectTabs(
    globalThis,
    (kind) => {
      events.push(kind)
      if (events.length === 2) received.resolve()
    },
    name,
  )
  const timer = setTimeout(() => received.reject(Error('timeout')), 1500)
  t.after(() => {
    a.close()
    b.close()
    clearTimeout(timer)
  })
  a.send('lock')
  a.send('changed')
  await received.promise
  assert.deepEqual(events, ['lock', 'changed'])
})
test('storage fallback filters unrelated events, reports failed delivery and detaches', () => {
  const host = new EventTarget(),
    seen = []
  host.localStorage = {
    setItem(key, newValue) {
      host.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }))
    },
  }
  const bus = connectTabs(host, (kind) => seen.push(kind))
  host.localStorage.setItem('other', 'lock:123')
  bus.send('lock')
  bus.send('changed')
  bus.close()
  bus.send('lock')
  assert.deepEqual(seen, ['lock', 'changed'])
  host.localStorage.setItem = () => {
    throw Error('disabled')
  }
  assert.equal(bus.send('lock'), false)
})
test('a failed lock marker is reported even when the broadcast channel is available', () => {
  const sent = []
  const host = {
    localStorage: {
      getItem: () => null,
      setItem() {
        throw Error('blocked')
      },
    },
    BroadcastChannel: class {
      postMessage(message) {
        sent.push(message)
      }
      close() {}
    },
  }
  const tabs = connectTabs(host, () => {})
  assert.equal(tabs.send('lock'), false)
  assert.deepEqual(sent, ['lock'])
  assert.equal(tabs.send('prefs'), true)
  tabs.close()
})
test('mask takes effect immediately and survives a failed write and a busy toggle', () => {
  const start = maskState(null, { type: 'init', hidden: false })
  const hidden = maskState(start, { type: 'toggle' })
  assert.deepEqual(hidden, { hidden: true, pending: true })
  const writing = maskState(hidden, { type: 'writing' })
  assert.equal(writing.hidden, true)
  assert.deepEqual(maskState(writing, { type: 'toggle' }), { hidden: false, pending: true })
})

const exportFields = { current: pass, password: filePass, repeat: filePass }
const active = () => true

test('new vaults mask codes, existing vaults keep their explicit choice', async (t) => {
  setup(t)
  assert.equal(vault.empty.masked, true)
  const record = await vault.save(undefined, { ...vault.empty, masked: false }, await vault.derive(pass))
  assert.equal((await vault.unlock({ revision: record.revision }, pass)).data.masked, false)
})

test('missed password change, erase and recreation invalidate cached unlock and export', async (t) => {
  setup(t)
  const keys = await vault.derive(pass)
  const cached = await vault.save(undefined, { ...vault.empty, items: [old] }, keys)
  const current = await vault.save(cached, { ...vault.empty, items: [other] }, await vault.derive(newPass))
  const download = t.mock.fn()
  async function rejectObsolete() {
    await assert.rejects(vault.unlock(cached, pass), /stale/)
    await assert.rejects(vault.exportBackup(cached, exportFields, active, download), /stale/)
    assert.equal(download.mock.callCount(), 0)
  }
  await rejectObsolete()
  await assert.rejects(vault.unlock(current, pass), /decrypt/)
  await assert.rejects(vault.requireCurrent(undefined), /stale/)
  await vault.erase(current)
  await rejectObsolete()
  assert.equal(await vault.requireCurrent(undefined), undefined)
  await vault.save(undefined, vault.empty, keys)
  await rejectObsolete()
})

test('a replacement during decryption cannot open the old session', async (t) => {
  setup(t)
  const keys = await vault.derive(pass)
  const cached = await vault.save(undefined, { ...vault.empty, items: [old] }, keys)
  const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
  t.mock.method(crypto.subtle, 'decrypt', async (...args) => {
    const plain = await decrypt(...args)
    await vault.save(cached, vault.empty, keys)
    return plain
  })
  await assert.rejects(vault.unlock(cached, pass), /stale/)
})

test('an erase during backup encryption blocks delivery before any download starts', async (t) => {
  setup(t)
  const cached = await vault.save(undefined, { ...vault.empty, items: [old] }, await vault.derive(pass))
  const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
  t.mock.method(crypto.subtle, 'encrypt', async (...args) => {
    const bytes = await encrypt(...args)
    await vault.erase(cached)
    return bytes
  })
  const download = t.mock.fn()
  await assert.rejects(vault.exportBackup(cached, exportFields, active, download), /stale/)
  assert.equal(download.mock.callCount(), 0)
  assert.equal(await vault.load(), undefined)
})

test('export uses live stored items and requires an active session and independent password', async (t) => {
  setup(t)
  const saved = await vault.save(undefined, { ...vault.empty, items: [old] }, await vault.derive(pass))
  const expected = { revision: saved.revision }
  const download = t.mock.fn()
  await assert.rejects(
    vault.exportBackup(expected, { ...exportFields, current: filePass }, active, download),
    /differentPassword/,
  )
  await assert.rejects(
    vault.exportBackup(
      expected,
      { ...exportFields, password: ' ' + pass + ' ', repeat: ' ' + pass + ' ' },
      active,
      download,
    ),
    /differentPassword/,
  )
  await assert.rejects(
    vault.exportBackup(expected, { ...exportFields, current: 'wrong' }, active, download),
    /decrypt/,
  )
  await vault.exportBackup(expected, exportFields, () => false, download)
  assert.equal(download.mock.callCount(), 0)
  await vault.exportBackup(expected, exportFields, active, download)
  assert.equal(download.mock.callCount(), 1)
  const rows = (await vault.inspectBackupFile(download.mock.calls[0].arguments[0], filePass)).items
  assert.deepEqual(rows.map((row) => row.secret), [old.secret])
})

test('a write completing after panel disposal still signals other tabs', async (t) => {
  const peer = Promise.withResolvers()
  const receiver = connectTabs(globalThis, peer.resolve)
  const closed = connectTabs(globalThis, () => {})
  closed.close()
  const timer = setTimeout(() => peer.reject(Error('timeout')), 2000)
  t.after(() => {
    receiver.close()
    clearTimeout(timer)
  })
  notifyChanged(globalThis, closed)
  assert.equal(await peer.promise, 'changed')
})

test('missed manual lock persists across checks until acknowledged, without storing user data', () => {
  const store = new Map()
  const host = {
    BroadcastChannel: class {
      postMessage() {} // Simulate a suspended peer missing every signal.
      close() {}
    },
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
  }
  const writer = connectTabs(host, assert.fail)
  const reader = connectTabs(host, assert.fail)
  const originalMarker = reader.marker()
  writer.send('changed')
  assert.equal(reader.missedLock(), false)
  writer.send('lock')
  assert.notEqual(reader.marker(), originalMarker)
  assert.equal(writer.missedLock(), false)
  assert.equal(reader.missedLock(), true)
  assert.equal(reader.missedLock(), true)
  assert.equal(store.size, 1)
  assert.match(store.get('dsh-totp-lock'), /^[0-9a-f-]{36}$/)
  reader.acknowledgeLock()
  assert.equal(reader.missedLock(), false)
  writer.close()
  reader.close()
})

test('a resumed tab stays concealed until the latest check passes and ignores disposed checks', async () => {
  const doc = new EventTarget(), checks = [], failures = []
  const attributes = new Map()
  const root = {
    setAttribute: (key, value) => attributes.set(key, value),
    removeAttribute: (key) => attributes.delete(key),
  }
  const stop = watchVisibility(doc, root, () => {
    const check = Promise.withResolvers()
    checks.push(check)
    return check.promise
  }, (error) => failures.push(error.message))
  function visit(hidden) {
    doc.hidden = hidden
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  visit(true)
  assert.equal(attributes.size, 1)
  visit(false)
  visit(true)
  visit(false)
  checks[0].resolve()
  await Promise.resolve()
  assert.equal(attributes.size, 1)
  checks[1].resolve()
  await Promise.resolve()
  assert.equal(attributes.size, 0)
  visit(false)
  checks[2].reject(Error('stale'))
  await Promise.resolve()
  assert.deepEqual(failures, ['stale'])
  assert.equal(attributes.size, 1)
  visit(false)
  stop()
  checks[3].reject(Error('storage'))
  await Promise.resolve()
  visit(false)
  assert.equal(checks.length, 4)
  assert.deepEqual(failures, ['stale'])
  assert.equal(attributes.size, 0)
})
