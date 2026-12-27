import test from 'node:test'
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import { createQrDecoder, decodePixels } from '../src/qr.js'

class FakeWorker {
  constructor(url) {
    this.url = url
    this.posts = []
    this.terminated = false
    FakeWorker.current = this
  }
  postMessage(message, transfer) {
    this.posts.push({ message, transfer })
  }
  terminate() {
    this.terminated = true
  }
  reply(data) {
    this.onmessage?.({ data })
  }
}

function harness(WorkerClass = FakeWorker) {
  const events = []
  class FakeBlob {
    constructor(parts, options) {
      this.parts = parts
      this.type = options.type
    }
  }
  const URL = {
    createObjectURL(blob) {
      events.push(['create', blob.parts[0], blob.type])
      return 'blob:qr-test'
    },
    revokeObjectURL(url) {
      events.push(['revoke', url])
    },
  }
  return {
    events,
    decoder: createQrDecoder({
      Worker: WorkerClass,
      Blob: FakeBlob,
      URL,
      source: '/* synthetic worker source */',
    }),
  }
}

const blankImage = (width = 8, height = 8) => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
})

function textImage(text) {
  const { modules } = QRCode.create(text)
  const scale = 5,
    margin = 4,
    width = (modules.size + margin * 2) * scale
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const row = Math.floor(y / scale) - margin,
        col = Math.floor(x / scale) - margin
      if (row >= 0 && col >= 0 && row < modules.size && col < modules.size && modules.get(row, col)) {
        data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3)
      }
    }
  }
  return { width, height: width, data }
}

test('worker decoder posts transferable pixels and resolves only the matching response', async () => {
  const { decoder, events } = harness()
  assert.equal(decoder.usesWorker, true)
  assert.deepEqual(events, [['create', '/* synthetic worker source */', 'application/javascript']])
  const worker = FakeWorker.current
  assert.equal(worker.url, 'blob:qr-test')
  const firstImage = blankImage(3, 2)
  const first = decoder.decode(firstImage)
  const second = decoder.decode(blankImage(2, 2))
  assert.equal(worker.posts.length, 2)
  const firstPost = worker.posts[0]
  assert.equal(firstPost.message.width, 3)
  assert.equal(firstPost.message.height, 2)
  assert.equal(firstPost.message.robust, false)
  assert.notEqual(firstPost.message.buffer, firstImage.data.buffer)
  assert.deepEqual(new Uint8ClampedArray(firstPost.message.buffer), firstImage.data)
  assert.equal(firstPost.transfer.length, 1)
  assert.equal(firstPost.transfer[0], firstPost.message.buffer)
  assert.ok(firstImage.data.byteLength > 0)
  const [post1, post2] = worker.posts
  worker.reply({ id: post2.message.id, text: 'second' })
  worker.reply({ id: post1.message.id, text: 'first' })
  assert.equal(await second, 'second')
  assert.equal(await first, 'first')
  const noMatch = decoder.decode(blankImage())
  worker.reply({ id: 9999, text: 'stale' })
  worker.reply({ id: worker.posts.at(-1).message.id, text: 123 })
  assert.equal(await noMatch, null)
  decoder.dispose()
  decoder.dispose()
  assert.equal(worker.terminated, true)
  assert.deepEqual(events.at(-1), ['revoke', 'blob:qr-test'])
})

test('dispose resolves in-flight work without late delivery and prevents new requests', async () => {
  const { decoder, events } = harness()
  const pending = decoder.decode(blankImage())
  const worker = FakeWorker.current
  decoder.dispose()
  assert.equal(await pending, null)
  assert.equal(worker.terminated, true)
  assert.equal(decoder.usesWorker, false)
  assert.equal(await decoder.decode(blankImage()), null)
  assert.equal(worker.posts.length, 1)
  assert.equal(events.filter(([kind]) => kind === 'revoke').length, 1)
})

test('worker failure completes pending work locally, retires the worker and falls back', async () => {
  const { decoder, events } = harness()
  const payload = 'otpauth://totp/Worker?secret=GEZDGNBVGY3TQOJQ'
  const pending = decoder.decode(textImage(payload))
  const worker = FakeWorker.current
  let prevented = false
  worker.onerror({ preventDefault: () => (prevented = true) })
  assert.equal(await pending, payload)
  assert.equal(prevented, true)
  assert.equal(worker.terminated, true)
  assert.equal(decoder.usesWorker, false)
  assert.equal(await decoder.decode(blankImage()), null)
  assert.equal(await decoder.decode(blankImage(2, 2)), null)
  assert.equal(events.filter(([kind]) => kind === 'revoke').length, 1)
  const message = decoder.decode(blankImage())
  // The worker is gone, so this is evaluated by the local fallback synchronously.
  assert.equal(await message, null)
  assert.equal(await decoder.decode(textImage(payload)), payload)
})

test('worker construction failure falls back cleanly and unsupported environments decode locally', async () => {
  class BrokenWorker {
    constructor() {
      throw new Error('blocked')
    }
  }
  const blocked = harness(BrokenWorker)
  assert.equal(blocked.decoder.usesWorker, false)
  assert.deepEqual(blocked.events, [
    ['create', '/* synthetic worker source */', 'application/javascript'],
    ['revoke', 'blob:qr-test'],
  ])
  assert.equal(await blocked.decoder.decode(blankImage()), null)
  const local = createQrDecoder({ Worker: null })
  assert.equal(local.usesWorker, false)
  assert.equal(await local.decode(blankImage()), null)
  assert.equal(decodePixels(blankImage()), undefined)
  local.dispose()
})

test('worker protocol carries the robust flag and uses it when the worker fails', async () => {
  const { decoder } = harness()
  const pending = decoder.decode(blankImage(), { robust: true })
  const worker = FakeWorker.current
  const post = worker.posts.at(-1)
  assert.equal(post.message.robust, true)
  worker.onerror({ preventDefault() {} })
  assert.equal(await pending, null)
  assert.equal(decoder.usesWorker, false)
  const local = createQrDecoder({ Worker: null })
  assert.equal(await local.decode(blankImage(), { robust: true }), null)
  local.dispose()
})

test('an unresponsive worker times out, terminates and falls back to local decoding', async () => {
  const { decoder, events } = harness()
  const payload = 'otpauth://totp/Watchdog?secret=GEZDGNBVGY3TQOJQ'
  const worker = FakeWorker.current
  const result = await decoder.decode(textImage(payload), { timeoutMs: 20 })
  assert.equal(result, payload)
  assert.equal(worker.terminated, true)
  assert.equal(decoder.usesWorker, false)
  assert.deepEqual(events.filter(([kind]) => kind === 'revoke'), [['revoke', 'blob:qr-test']])
  // Subsequent decodes use local fallback without scheduling another worker stall.
  assert.equal(await decoder.decode(textImage(payload)), payload)
  decoder.dispose()
})

test('a normal worker reply clears its timeout so a late timer cannot retire a healthy worker', async () => {
  const { decoder, events } = harness()
  const worker = FakeWorker.current
  const pending = decoder.decode(blankImage(), { timeoutMs: 25 })
  worker.reply({ id: worker.posts[0].message.id, text: 'ok' })
  assert.equal(await pending, 'ok')
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(worker.terminated, false)
  assert.equal(decoder.usesWorker, true)
  assert.equal(events.filter(([kind]) => kind === 'revoke').length, 0)
  decoder.dispose()
})

test('cancelPending clears timers and resolves waiting work immediately while decoder stays usable', async () => {
  const { decoder } = harness()
  const payload = 'otpauth://totp/AfterCancel?secret=GEZDGNBVGY3TQOJQ'
  const worker = FakeWorker.current
  const pending = decoder.decode(textImage(payload), { timeoutMs: 6000 })
  assert.equal(decoder.cancelPending(), true)
  assert.equal(decoder.cancelPending(), false)
  assert.equal(await pending, null)
  assert.equal(worker.terminated, true)
  assert.equal(decoder.usesWorker, false)
  // Cancelled requests never resolve again and their 6s timers are gone; local decode works at once.
  assert.equal(await decoder.decode(textImage(payload)), payload)
  decoder.dispose()
  assert.equal(await decoder.decode(textImage(payload)), null)
})
