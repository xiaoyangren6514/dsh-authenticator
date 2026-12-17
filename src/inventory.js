const keys = [
  'issuer',
  'account',
  'secret',
  'algorithm',
  'digits',
  'period',
  'pinned',
  'note',
  'group',
  'icon',
  'tone',
]
const canonical = (row) => keys.map((key) => row?.[key] ?? (key === 'pinned' ? false : ''))

export function signatureOf(items) {
  const text = JSON.stringify(items.map(canonical))
  let a = 0x811c9dc5,
    b = 0x9e3779b9
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 0x01000193) >>> 0
    b = Math.imul(b ^ code, 0x85ebca6b) >>> 0
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')
}

export function backupStatus(data) {
  if (!data?.items?.length) return { state: 'empty', at: 0 }
  const at = Number.isFinite(data.lastBackupAt) && data.lastBackupAt > 0 ? data.lastBackupAt : 0
  if (!at) return { state: 'never', at: 0 }
  const current =
    typeof data.backupSignature === 'string' && data.backupSignature === signatureOf(data.items)
  return { state: current ? 'current' : 'stale', at }
}

export function markBackedUp(data, at = Date.now()) {
  return { ...data, lastBackupAt: at, backupSignature: signatureOf(data.items) }
}
