// Only control messages cross tabs. Never echo a received lock back to peers.
export function connectTabs(host, receive, name = 'dsh-totp') {
  const dispatch = (kind) => {
    if (kind === 'lock' || kind === 'changed') receive(kind)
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
