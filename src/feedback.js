export function createCopyFeedback(mark) {
  let revision = 0,
    timer

  function cancel() {
    revision++
    clearTimeout(timer)
  }

  async function copy({ code, frame, period, write, notify }) {
    cancel()
    mark(null)
    const request = revision,
      start = frame * period * 1000,
      end = start + period * 1000,
      at = Date.now()
    if (!code || at < start) return notify('clockError')
    if (at >= end) return notify('expired')
    try {
      await write(code)
    } catch {
      if (request === revision) notify('denied')
      return
    }
    // The clipboard prompt can outlive the card, the code, or a newer copy.
    if (request !== revision) return
    const completed = Date.now()
    if (completed < start) return notify('clockError')
    if (completed >= end) return notify('expired')
    const remaining = end - completed
    mark(frame)
    timer = setTimeout(() => mark(null), Math.min(1500, remaining))
    notify(remaining <= 5000 ? 'soon' : 'copied', end)
  }

  return { copy, cancel }
}
