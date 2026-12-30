// Keep an unlocked session in page memory while React panels unmount and remount.
// This module never writes keys or decrypted data to storage.
export function createSessionStore({ now = Date.now, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let current = null
  let timer = null

  const idleMs = (data) =>
    (Number.isFinite(data?.idle) && data.idle > 0 ? data.idle : 5) * 60000

  function stopTimer() {
    if (timer !== null) {
      cancel(timer)
      timer = null
    }
  }

  function clear() {
    stopTimer()
    current = null
  }

  function expired() {
    return !current || now() < current.touched || now() - current.touched >= idleMs(current.data)
  }

  function arm() {
    stopTimer()
    if (!current) return
    const remaining = Math.max(0, idleMs(current.data) - (now() - current.touched))
    timer = schedule(() => {
      timer = null
      if (expired()) clear()
    }, remaining)
  }

  function get() {
    if (current && expired()) clear()
    return current
  }

  function remember({ keys, data, revision, lock } = {}) {
    current = { keys, data, revision, lock, touched: now() }
    arm()
    return current
  }

  function touch() {
    if (!current || expired()) {
      clear()
      return
    }
    current.touched = now()
    arm()
  }

  // Refresh committed vault data without treating peer activity as local user activity.
  function update(data, revision) {
    if (!current) return false
    const rearm = idleMs(current.data) !== idleMs(data)
    current.data = data
    current.revision = revision
    if (rearm) arm()
    return true
  }

  return { remember, get, touch, update, clear }
}
