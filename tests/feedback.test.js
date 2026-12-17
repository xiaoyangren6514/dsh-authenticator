import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createCopyFeedback } from '../src/feedback.js'

function card(t, now) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now })
  const marks = [],
    notices = [],
    writes = []
  const feedback = createCopyFeedback((frame) => marks.push(frame))
  const copy = (write = (text) => writes.push(text)) =>
    feedback.copy({
      code: '012345',
      frame: 1,
      period: 30,
      write,
      notify: (...args) => notices.push(args),
    })
  return { marks, notices, writes, copy, cancel: feedback.cancel, clock: t.mock.timers }
}

test('a fresh copy marks only its frame for 1500 ms and reports an absolute deadline', async (t) => {
  const { copy, writes, marks, notices, clock } = card(t, 30000)
  await copy()
  assert.deepEqual(writes, ['012345'])
  assert.deepEqual(notices, [['copied', 60000]])
  clock.tick(1499)
  assert.equal(marks.at(-1), 1)
  clock.tick(1)
  assert.equal(marks.at(-1), null)
})

test('warning is based on completion time, including exactly five seconds left', async (t) => {
  const { copy, notices, clock } = card(t, 54999)
  const pending = copy()
  clock.tick(1)
  await pending
  assert.deepEqual(notices, [['soon', 60000]])
})

test('a check shown in the last millisecond clears at rollover', async (t) => {
  const { copy, notices, marks, clock } = card(t, 59999)
  await copy()
  assert.deepEqual(notices, [['soon', 60000]])
  assert.equal(marks.at(-1), 1)
  clock.tick(1)
  assert.equal(marks.at(-1), null)
})

test('crossing the boundary while writing prompts a retry and prevents another stale write', async (t) => {
  const { copy, writes, marks, notices, clock } = card(t, 59999)
  const pending = copy()
  clock.tick(1)
  await pending
  await copy()
  assert.deepEqual(writes, ['012345'])
  assert.deepEqual(notices, [['expired'], ['expired']])
  assert.ok(marks.every((frame) => frame === null))
})

test('a clock jump to an earlier frame cannot report success', async (t) => {
  const { copy, notices, marks, clock } = card(t, 30000)
  const pending = copy()
  clock.setTime(29999)
  await pending
  assert.deepEqual(notices, [['clockError']])
  assert.equal(marks.at(-1), null)
})

test('an unavailable clipboard clears previous success', async (t) => {
  const { copy, notices, marks } = card(t, 30000)
  await copy()
  await copy(() => {
    throw new Error('unavailable')
  })
  assert.deepEqual(notices.at(-1), ['denied'])
  assert.equal(marks.at(-1), null)
})

test('changing accounts or unmounting cancels timers and both pending outcomes', async (t) => {
  const { copy, cancel, marks, notices, clock } = card(t, 30000)
  await copy()
  cancel()
  const count = marks.length
  clock.tick(2000)
  assert.equal(marks.length, count)
  for (const write of [() => Promise.resolve(), () => Promise.reject(new Error('denied'))]) {
    const pending = copy(write)
    cancel()
    const before = marks.length
    await pending
    assert.equal(marks.length, before)
  }
  assert.deepEqual(notices, [['copied', 60000]])
})

test('a stale completion cannot overwrite feedback from a later copy', async (t) => {
  const { copy, notices, marks } = card(t, 30000)
  const first = Promise.withResolvers()
  const pending = copy(() => first.promise)
  await copy()
  first.reject(new Error('denied'))
  await pending
  assert.deepEqual(notices, [['copied', 60000]])
  assert.equal(marks.at(-1), 1)
})

function luminance(rgb) {
  const [r, g, b] = rgb.map((byte) => {
    const c = byte / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

test('countdown and badge meet 4.5:1 against the card in both default themes', async (t) => {
  const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8')
  const rule = (name) => css.match(new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`))[1]
  const root = rule('bs-root')
  assert.match(root, /--layer:\s*var\(--dsw-alias-bg-layer-1\)/)
  assert.match(root, /--ink:\s*var\(--dsw-alias-label-primary\)/)
  assert.match(root, /--blue:\s*var\(--dsw-alias-brand-primary\)/)
  assert.match(rule('bs-card'), /background:\s*var\(--layer\)/)
  assert.match(rule('bs-count'), /font-size:\s*13px/)
  assert.match(rule('bs-count'), /color:\s*var\(--blue\)/)
  assert.match(rule('bs-badge'), /color:\s*var\(--ink\)/)
  const mix = rule('bs-warn').match(
    /color:\s*color-mix\(in srgb,\s*var\(--dsw-alias-state-warn-primary\) (\d+)%,\s*var\(--ink\)\)/,
  )
  assert.ok(mix, 'expected warning color mixed with primary text in sRGB')
  const weight = Number(mix[1]) / 100
  // DSH 0.3.0-rc.3 design-platform.css uses the same RGB for brand and primary text.
  const amber = [245, 158, 11]
  for (const [theme, ink, layer] of [
    ['light', [15, 17, 21], [255, 255, 255]],
    ['dark', [249, 250, 251], [35, 35, 36]],
  ]) {
    const warn = amber.map((c, i) => c * weight + ink[i] * (1 - weight))
    for (const [state, rgb] of Object.entries({ normal: ink, warn })) {
      const fg = luminance(rgb),
        bg = luminance(layer)
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
      t.diagnostic(`${theme} ${state} ${ratio.toFixed(2)}:1`)
      assert.ok(ratio >= 4.5, `${theme} ${state} ${ratio}:1`)
    }
  }
})
