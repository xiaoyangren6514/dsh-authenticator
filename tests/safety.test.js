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
} from '../src/accounts.js'
import { connectTabs, maskState } from '../src/privacy.js'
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
  await assert.rejects(vault.readCandidates(bytes, 'wrong'), /decrypt/)
  const damaged = bytes.slice()
  damaged[50] ^= 1
  await assert.rejects(vault.readCandidates(damaged, filePass), /decrypt/)
  const plan = planRestore([], await vault.readCandidates(bytes, filePass))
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
test('mask takes effect immediately and survives a failed write and a busy toggle', () => {
  const start = maskState(null, { type: 'init', hidden: false })
  const hidden = maskState(start, { type: 'toggle' })
  assert.deepEqual(hidden, { hidden: true, pending: true })
  const writing = maskState(hidden, { type: 'writing' })
  assert.equal(writing.hidden, true)
  assert.deepEqual(maskState(writing, { type: 'toggle' }), { hidden: false, pending: true })
})
