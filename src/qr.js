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

export function createQrDecoder(options = {}) {
  const HostWorker = options.Worker === undefined ? globalThis.Worker : options.Worker
  const HostURL = options.URL === undefined ? globalThis.URL : options.URL
  const HostBlob = options.Blob === undefined ? globalThis.Blob : options.Blob
  const source = options.source === undefined ? embeddedWorkerSource() : options.source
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
  function failWorker() {
    const waiting = [...pending.values()]
    pending.clear()
    retire()
    for (const request of waiting) request.resolve(localResult(request.image, request.robust))
  }
  function settle(value) {
    const waiting = [...pending.values()]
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
    return new Promise((resolve, reject) => {
      const id = next++
      try {
        const buffer = image.data.slice().buffer
        pending.set(id, { resolve, reject, image, robust })
        worker.postMessage({ id, width: image.width, height: image.height, buffer, robust }, [buffer])
      } catch {
        pending.delete(id)
        resolve(localResult(image, robust))
      }
    })
  }
  function dispose() {
    if (disposed) return
    disposed = true
    settle(null)
    retire()
  }
  return {
    decode,
    dispose,
    get usesWorker() {
      return Boolean(worker)
    },
  }
}
