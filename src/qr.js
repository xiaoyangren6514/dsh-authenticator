import { decodePixels } from './qr-core.js'

export { decodePixels }

export function readImagePixels(source, width, height) {
  const scale = Math.min(1, 1600 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas unavailable')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

function embeddedWorkerSource() {
  return typeof __QR_WORKER_SOURCE__ === 'string' ? __QR_WORKER_SOURCE__ : ''
}

export const WORKER_TIMEOUT_MS = 6000

export function createQrDecoder(options = {}) {
  const HostWorker = options.Worker === undefined ? globalThis.Worker : options.Worker
  const HostURL = options.URL === undefined ? globalThis.URL : options.URL
  const HostBlob = options.Blob === undefined ? globalThis.Blob : options.Blob
  const source = options.source === undefined ? embeddedWorkerSource() : options.source
  const defaultTimeoutMs =
    Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : WORKER_TIMEOUT_MS
  let worker = null
  let objectUrl = null
  let disposed = false
  let next = 1
  const pending = new Map()

  function retire() {
    if (worker) {
      worker.onmessage = null
      worker.onerror = null
      worker.onmessageerror = null
      try {
        worker.terminate()
      } catch {}
      worker = null
    }
    if (objectUrl) {
      try {
        HostURL.revokeObjectURL(objectUrl)
      } catch {}
      objectUrl = null
    }
  }
  function localResult(image, robust = false) {
    try {
      return decodePixels(image, robust) ?? null
    } catch {
      return null
    }
  }
  function clearTimers() {
    for (const request of pending.values()) clearTimeout(request.timer)
  }
  function failWorker(value, useLocal = true) {
    const waiting = [...pending.values()]
    clearTimers()
    pending.clear()
    retire()
    for (const request of waiting) request.resolve(useLocal ? localResult(request.image, request.robust) : value)
  }
  function settle(value) {
    const waiting = [...pending.values()]
    clearTimers()
    pending.clear()
    for (const request of waiting) request.resolve(value)
  }
  if (HostWorker && HostURL?.createObjectURL && source) {
    try {
      objectUrl = HostURL.createObjectURL(new HostBlob([source], { type: 'application/javascript' }))
      worker = new HostWorker(objectUrl)
      worker.onmessage = (event) => {
        const message = event.data || {}
        const request = pending.get(message.id)
        if (!request) return
        clearTimeout(request.timer)
        pending.delete(message.id)
        request.resolve(typeof message.text === 'string' ? message.text : null)
      }
      worker.onerror = (event) => {
        event?.preventDefault?.()
        failWorker()
      }
      worker.onmessageerror = () => {
        failWorker()
      }
    } catch {
      retire()
    }
  }

  function decode(image, options = {}) {
    if (disposed) return Promise.resolve(null)
    const robust = options.robust === true
    if (!worker) return Promise.resolve(localResult(image, robust))
    const timeoutMs =
      Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : defaultTimeoutMs
    return new Promise((resolve) => {
      const id = next++
      let timer = null
      try {
        const buffer = image.data.slice().buffer
        timer = setTimeout(() => {
          if (pending.has(id)) failWorker()
        }, timeoutMs)
        pending.set(id, { resolve, image, robust, timer })
        worker.postMessage({ id, width: image.width, height: image.height, buffer, robust }, [buffer])
      } catch {
        if (timer) clearTimeout(timer)
        pending.delete(id)
        resolve(localResult(image, robust))
      }
    })
  }
  function cancelPending() {
    if (!pending.size) return false
    failWorker(null, false)
    return true
  }
  function dispose() {
    if (disposed) return
    disposed = true
    settle(null)
    retire()
  }
  return {
    decode,
    cancelPending,
    dispose,
    get usesWorker() {
      return Boolean(worker)
    },
  }
}
