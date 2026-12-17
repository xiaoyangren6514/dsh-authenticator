import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'

const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const worker = await build({
  entryPoints: ['src/qr-worker.js'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2022',
  platform: 'browser',
  minify: true,
  legalComments: 'none',
})
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  outfile: 'client.js',
  format: 'cjs',
  target: 'es2022',
  external: ['react'],
  loader: { '.css': 'text' },
  minify: true,
  define: { __QR_WORKER_SOURCE__: JSON.stringify(worker.outputFiles[0].text) },
  banner: {
    js: `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory(require){const module={exports:{}};`,
  },
  footer: { js: 'return module.exports;}});' },
})
const license = await readFile('node_modules/jsqr/LICENSE', 'utf8')
await writeFile('NOTICE.txt', `jsQR 1.4.0 — https://github.com/cozmo/jsQR\n\n${license.trimEnd()}\n`)
