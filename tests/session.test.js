import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSessionStore } from '../src/session.js'

function clock(start = 1000) {
  let time = start
  let id = 0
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
  return {
    store,
    timers,
    set: (value) => {
      time = value
    },
    advance(ms) {
      time += ms
      for (const [key, timer] of [...timers]) {
        if (timer.at <= time) {
          timers.delete(key)
          timer.fn()
        }
      }
    },
  }
}

const data = { items: [], idle: 1, masked: true }
const keys = { key: 'synthetic-key' }

test('a remembered session survives until its idle deadline, then clears', () => {
  const { store, advance } = clock()
  const session = store.remember({ keys, data, revision: 'rev-1', lock: 'lock-1' })
  assert.equal(session.touched, 1000)
  assert.equal(store.get(), session)
  advance(59999)
  assert.equal(store.get(), session)
  advance(1)
  assert.equal(store.get(), null)
})

test('activity extends the session deadline and a backward clock clears it', () => {
  const { store, advance, set } = clock()
  store.remember({ keys, data, revision: 'rev-1', lock: 'lock-1' })
  advance(30000)
  store.touch()
  advance(59999)
  assert.ok(store.get())
  advance(1)
  assert.equal(store.get(), null)

  store.remember({ keys, data, revision: 'rev-1', lock: 'lock-1' })
  set(0)
  assert.equal(store.get(), null)
})

test('replacement updates the revision, lock marker and timer; clear drops the session', () => {
  const { store, advance } = clock()
  store.remember({ keys, data, revision: 'rev-1', lock: 'lock-1' })
  const next = store.remember({ keys, data, revision: 'rev-2', lock: 'lock-2' })
  assert.equal(next.revision, 'rev-2')
  assert.equal(next.lock, 'lock-2')
  advance(59999)
  assert.equal(store.get(), next)
  advance(1)
  assert.equal(store.get(), null)

  store.remember({ keys, data, revision: 'rev-3', lock: 'lock-3' })
  store.clear()
  assert.equal(store.get(), null)
})

test('peer preference refresh re-arms the idle deadline without extending local activity', () => {
  const { store, advance } = clock()
  store.remember({ keys, data: { ...data, idle: 5 }, revision: 'rev-1', lock: 'lock-1' })
  advance(4 * 60000)
  store.update({ ...data, idle: 15 }, 'rev-2')
  advance(60000)
  assert.ok(store.get())
  advance(9 * 60000)
  assert.ok(store.get())
  advance(60000)
  assert.equal(store.get(), null)

  store.remember({ keys, data: { ...data, idle: 5 }, revision: 'rev-3', lock: 'lock-2' })
  advance(30000)
  store.update({ ...data, idle: 1 }, 'rev-4')
  advance(30000)
  assert.equal(store.get(), null)
})
