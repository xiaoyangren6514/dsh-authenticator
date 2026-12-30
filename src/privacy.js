import { signatureOf } from './inventory.js'

export function peerMessageAction(kind) {
  if (kind === 'lock') return 'lock'
  if (kind === 'prefs') return 'refresh'
  if (kind === 'changed') return 'stale'
  return 'ignore'
}

// Safe to apply a newer snapshot without disturbing drafts only when canonical accounts are unchanged.
export function sameAccountSnapshot(first, second) {
  return Boolean(first && second) && signatureOf(first.items) === signatureOf(second.items)
}

// Keep a random marker independent of vault writes so a suspended tab can
// detect a missed manual lock. Storage may be blocked even when the bus works.
export function connectTabs(host, receive, name = 'dsh-totp') {
  const key = `${name}-lock`
  function readLock() {
    try {
      return host.localStorage.getItem(key)
    } catch {
      return undefined
    }
  }
  let seen = readLock()
  const bus = openChannel(host, receive, name)
  return {
    close: bus.close,
    marker: readLock,
    send(kind) {
      let marked = true
      if (kind === 'lock') {
        try {
          const marker = crypto.randomUUID()
          host.localStorage.setItem(key, marker)
          seen = marker
        } catch {
          marked = false
        }
      }
      const sent = bus.send(kind) !== false
      return marked && sent
    },
    missedLock() {
      return seen !== readLock()
    },
    acknowledgeLock() {
      seen = readLock()
    },
  }
}

// Only control messages cross tabs. Never echo a received lock back to peers.
function openChannel(host, receive, name) {
  const dispatch = (kind) => {
    if (kind === 'lock' || kind === 'changed' || kind === 'prefs') receive(kind)
  }
  try {
    const bus = new host.BroadcastChannel(name)
    bus.onmessage = (e) => dispatch(e.data)
    return {
      send(kind) {
        try {
          bus.postMessage(kind)
        } catch {
          return false
        }
      },
      close: () => bus.close(),
    }
  } catch {
    const key = `${name}-signal`
    const onStorage = (e) => {
      if (e.key === key && e.newValue) dispatch(e.newValue.split(':')[0])
    }
    host.addEventListener('storage', onStorage)
    return {
      send(kind) {
        try {
          host.localStorage.setItem(key, `${kind}:${crypto.randomUUID()}`)
        } catch {
          return false
        }
      },
      close: () => host.removeEventListener('storage', onStorage),
    }
  }
}

// A transaction can finish after its panel has unmounted and closed the bus.
export function notifyChanged(host, channel, kind = 'changed') {
  const message = kind === 'prefs' ? 'prefs' : 'changed'
  if (channel && channel.send(message) !== false) return
  const temporary = connectTabs(host, () => {})
  try {
    temporary.send(message)
  } finally {
    temporary.close()
  }
}

// Hide the panel across a background/foreground transition until its revision
// has been checked. Ignore late results for a superseded session or tab visit.
export function watchVisibility(doc, root, verify, invalidate) {
  let visit = 0
  async function changed() {
    const id = ++visit
    root.setAttribute('data-checking-vault', '')
    if (doc.hidden) return
    try {
      await verify()
      if (id === visit) root.removeAttribute('data-checking-vault')
    } catch (error) {
      if (id === visit) invalidate(error)
    }
  }
  doc.addEventListener('visibilitychange', changed)
  if (doc.hidden) changed()
  return () => {
    visit++
    doc.removeEventListener('visibilitychange', changed)
    root.removeAttribute('data-checking-vault')
  }
}

// Keep the display choice independent of a slow, rejected or superseded write.
export function maskState(state, event) {
  switch (event.type) {
    case 'init':
      return { hidden: event.hidden, pending: false }
    case 'toggle':
      return { hidden: !state.hidden, pending: true }
    case 'writing':
      return { ...state, pending: false }
    default:
      return state
  }
}
