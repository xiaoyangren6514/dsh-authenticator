import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { messages } from '../src/strings.js'

const text = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
test('built client, manifest, patch and locale resources agree', async () => {
  const pkg = JSON.parse(await text('package.json'))
  const lock = JSON.parse(await text('package-lock.json'))
  assert.equal(pkg.version, '0.2.3')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.deepEqual(lock.packages[''].engines, pkg.engines)
  const client = await text(pkg.exports['./client'])
  assert.ok(client.startsWith(`window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)}`))
  assert.ok((await text(pkg.dsh.bundle.patch)).includes('name: ' + pkg.name))
  assert.doesNotMatch(client, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|eval)\s*\(/)
  assert.doesNotMatch(client, /@deepseek-ai\/dsh-client-/)
  assert.match(await text(pkg.exports['./icon']), /<svg .*viewBox="0 0 36 36"/)
  for (const lang of ['zh', 'en']) {
    const meta = JSON.parse(await text(`locale/${lang}.json`)).meta
    assert.equal(messages[lang].title, meta.title)
    assert.ok(meta.description)
    assert.ok(messages[lang].qrNotTotp)
    assert.ok(messages[lang].passkeyQr)
    for (const key of [
      'defaultMask',
      'scopePartial',
      'scopePartialHelp',
      'scopeVolume',
      'scopeVolumeHelp',
      'scopeMissingLabel',
      'volumeLabel',
      'scopeLockedBlocked',
      'appearanceFallbackNote',
      'badScope',
      'autoUnlock',
      'autoUnlockHelp',
      'autoUnlockFailed',
    ])
      assert.ok(messages[lang][key], `${lang}/${key}`)
    assert.ok(Object.values(messages[lang]).every(Boolean))
    for (const file of [
      'main.jsx',
      'editor.jsx',
      'components.jsx',
      'review.jsx',
      'BackupBar.jsx',
      'feedback.js',
      'otp.js',
      'vault.js',
      'backup-scope.js',
      'recovery.js',
    ]) {
      const code = await text('src/' + file)
      for (const [, key] of code.matchAll(/\b(?:t|report|Problem)\(\s*['"](\w+)['"]/g))
        assert.ok(messages[lang][key], `${lang}/${key}`)
    }
  }
})
