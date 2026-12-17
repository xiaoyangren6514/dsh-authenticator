import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'

await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  outfile: 'client.js',
  format: 'cjs',
  target: 'es2022',
  external: ['react'],
  loader: { '.css': 'text' },
  minify: true,
  banner: {
    js: `window.__ModuleLoader__.load({id:'dsh-totp',factory(require){const module={exports:{}};`,
  },
  footer: { js: 'return module.exports;}});' },
})
const license = await readFile('node_modules/jsqr/LICENSE', 'utf8')
await writeFile('NOTICE.txt', `jsQR 1.4.0 — https://github.com/cozmo/jsQR\n\n${license.trimEnd()}\n`)
