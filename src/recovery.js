import { check } from './otp.js'
import { finishRestore } from './accounts.js'
import { passwordCheck, derive, empty } from './vault.js'
import { canReplaceScope } from './backup-scope.js'

// The locked path never deletes or decrypts the previous record. The caller
// writes the sealed replacement with the original revision in a single transaction.
export async function prepareRestore({ plan, choices, fields, session, record }) {
  if (!session) check(canReplaceScope(plan?.scope), 'scopeLockedBlocked')
  const items = finishRestore(plan, choices, fields.has('names'))
  if (session) return { next: { ...session.data, items }, keys: session.keys }
  check(!record || fields.has('replace'), 'replaceWarning')
  const password = fields.get('password')
  passwordCheck(password, fields.get('repeat'))
  return { next: { ...empty, items, masked: true }, keys: await derive(password) }
}
