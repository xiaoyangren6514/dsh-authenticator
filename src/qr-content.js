// Classify known non-TOTP QR payloads without storing or displaying their contents.
export function qrKind(text) {
  if (typeof text !== 'string') return ''
  const value = text.trim()
  if (/^fido:/i.test(value)) return 'passkey'
  if (/^otpauth-migration:\/\//i.test(value)) return 'migration'
  if (/^otpauth:\/\/hotp\//i.test(value)) return 'hotp'
  return ''
}
