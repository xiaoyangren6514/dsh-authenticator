import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import semver from 'semver'

const root = new URL('../', import.meta.url)
const read = (relative) => readFile(new URL(relative, root), 'utf8')
const json = async (relative) => JSON.parse(await read(relative))
const exists = async (relative) => access(new URL(relative, root))

test('release manifest identifies the public package and required files', async () => {
  const pkg = await json('package.json')
  const lock = await json('package-lock.json')
  assert.equal(pkg.name, 'dsh-authenticator')
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.packages[''].name, pkg.name)
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.equal(pkg.version, '0.2.3')
  assert.equal(pkg.private, undefined)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'fly <longquankey@126.com>')
  assert.equal(pkg.homepage, 'https://github.com/xiaoyangren6514/dsh-authenticator#readme')
  assert.equal(pkg.repository?.url, 'git+https://github.com/xiaoyangren6514/dsh-authenticator.git')
  assert.equal(pkg.bugs?.url, 'https://github.com/xiaoyangren6514/dsh-authenticator/issues')
  assert.equal(pkg.publishConfig?.access, 'public')
  assert.equal(pkg.scripts?.prepublishOnly, 'npm run check')
  for (const keyword of [
    'dsh',
    'dsh-plugin',
    'totp',
    '2fa',
    'mfa',
    'authenticator',
    '验证器',
    '动态口令',
    'bluesec',
    'otpauth',
    'one-time-password',
    'qr-code',
    '蓝秒验证器',
    '动态验证码',
    '双因素验证',
    '多因素验证',
    '两步验证',
    '一次性密码',
    '二维码',
    '安全令牌',
  ])
    assert.ok(pkg.keywords.includes(keyword), keyword)
  for (const entry of [
    'LICENSE',
    'README.md',
    'README.zh.md',
    'CHANGELOG.md',
    'SECURITY.md',
    'CONTRIBUTING.md',
    'docs/DETAIL.md',
    'docs/DETAIL.zh.md',
    'docs/preview.svg',
    'docs/preview.png',
    'docs/PUBLISHING.md',
    'docs/marketplace-listing.md',
    'marketplace/index.json',
    'marketplace/icon.svg',
    '.github/workflows/ci.yml',
  ]) {
    await exists(entry)
    if (
      entry === 'LICENSE' ||
      entry.startsWith('README') ||
      entry === 'CHANGELOG.md' ||
      entry === 'SECURITY.md'
    )
      assert.ok(pkg.files.includes(entry), `package files missing ${entry}`)
  }
  assert.equal(new Set(pkg.keywords).size, pkg.keywords.length)
  assert.equal(pkg.engines.dsh, '>=0.3.0-rc.3 <0.5.0-0')
  const patch = await read('cordis.patch.yml')
  assert.match(patch, new RegExp(`name: ${pkg.name}`))
  assert.match(patch, /id: dsh-authenticator/)
  assert.match(await read('LICENSE'), /MIT License[\s\S]*Copyright \(c\) 2026 fly\n/)
  assert.match(await read('CHANGELOG.md'), /## \[0\.2\.3\]/)
  const workflow = await read('.github/workflows/ci.yml')
  assert.match(workflow, /node-version: \[22, 24\]/)
  assert.match(workflow, /npm test/)
})

test('DSH compatibility range covers 0.3.x and 0.4.x prereleases but excludes all 0.5.0 prereleases', async () => {
  const pkg = await json('package.json')
  const options = { includePrerelease: true }
  for (const version of [
    '0.3.0-rc.3',
    '0.3.0-rc.5',
    '0.3.0',
    '0.4.0-alpha.1',
    '0.4.0-beta.1',
    '0.4.0-rc.1',
    '0.4.0',
    '0.4.1-alpha.1',
    '0.4.1',
    '0.4.2-alpha.1',
    '0.4.2',
    '0.4.9',
  ])
    assert.ok(semver.satisfies(version, pkg.engines.dsh, options), version)
  for (const version of [
    '0.3.0-rc.2',
    '0.5.0-0',
    '0.5.0-alpha.0',
    '0.5.0-alpha.1',
    '0.5.0-beta.1',
    '0.5.0-rc.1',
    '0.5.0',
    '0.5.1',
    '1.0.0',
  ])
    assert.ok(!semver.satisfies(version, pkg.engines.dsh, options), version)
})

test('DSH compatibility evaluator agrees with the declared range', async (t) => {
  const { pathToFileURL } = await import('node:url')
  const path = await import('node:path')
  let url
  if (process.env.DSH_INSTALL_DIR) {
    const { createRequire } = await import('node:module')
    const dsh = createRequire(path.resolve(process.env.DSH_INSTALL_DIR, 'package.json'))
    url = pathToFileURL(dsh.resolve('@deepseek-ai/dsh-app-boot')).href
  } else {
    try {
      url = import.meta.resolve('@deepseek-ai/dsh-app-boot')
    } catch {
      t.skip('@deepseek-ai/dsh-app-boot is not installed')
      return
    }
  }
  const { evaluatePluginCompatibility } = await import(url)
  const pkg = await json('package.json')
  for (const runtime of [
    '0.3.0-rc.3',
    '0.4.0-alpha.1',
    '0.4.0-rc.1',
    '0.4.0',
    '0.4.1-alpha.1',
    '0.4.1',
    '0.4.2-alpha.1',
    '0.4.2',
    '0.4.9',
  ])
    assert.equal(evaluatePluginCompatibility(pkg, {}, runtime), undefined, runtime)
  for (const runtime of ['0.3.0-rc.2', '0.5.0-alpha.1', '0.5.0-rc.1', '0.5.0'])
    assert.ok(evaluatePluginCompatibility(pkg, {}, runtime)?.requirements['engines.dsh'], runtime)
})

test('localized descriptions and plugin detail documents meet DSH metadata rules', async () => {
  const terms = {
    en: ['MFA', '2FA', 'TOTP', 'encrypted', 'backup'],
    zh: ['MFA', '2FA', 'TOTP', '加密', '备份'],
  }
  const detailPaths = []
  for (const lang of ['en', 'zh']) {
    const meta = (await json(`locale/${lang}.json`)).meta
    assert.ok(meta.title)
    for (const term of terms[lang]) assert.ok(meta.description.includes(term), `${lang}/${term}`)
    assert.match(meta.description, /(?:sidebar|侧栏)/)
    assert.equal(meta.detail, lang === 'zh' ? 'docs/DETAIL.zh.md' : 'docs/DETAIL.md')
    const document = (await read(meta.detail)).trim()
    assert.equal(document.split('\n').length, 1)
    const image = /^!\[([^\]]+)\]\((preview\.svg)\)$/.exec(document)
    assert.ok(image, 'detail document must contain one local preview image')
    assert.ok(image[1].trim().length > 12)
    const imagePath = path.posix.join(path.posix.dirname(meta.detail), image[2])
    detailPaths.push(imagePath)
    const svg = await read(imagePath)
    assert.match(
      svg,
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="640" height="360" viewBox="0 0 640 360"/,
    )
    assert.doesNotMatch(svg, /<(?:text|script|style|foreignObject|image)\b/i)
    assert.doesNotMatch(svg, /\bon[a-z]+\s*=/i)
    assert.doesNotMatch(svg.replace('xmlns="http://www.w3.org/2000/svg"', ''), /https?:\/\//)
    assert.ok(Buffer.byteLength(svg) < 1024 * 1024)
  }
  assert.deepEqual(detailPaths, ['docs/preview.svg', 'docs/preview.svg'])
  const png = await readFile(new URL('docs/preview.png', root))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 1280)
  assert.equal(png.readUInt32BE(20), 720)
  assert.ok(png.length < 2 * 1024 * 1024)
})

test('marketplace index is consistent, searchable and ready for staging', async () => {
  const pkg = await json('package.json')
  const index = await json('marketplace/index.json')
  assert.equal(index.format, 1)
  assert.ok(index.title.en && index.title.zh)
  assert.equal(index.plugins.length, 1)
  const plugin = index.plugins[0]
  assert.equal(plugin.name, pkg.name)
  for (const lang of ['en', 'zh']) {
    const { meta } = await json(`locale/${lang}.json`)
    assert.equal(plugin.title[lang], meta.title)
  }
  assert.equal(plugin.author, 'fly')
  assert.equal(plugin.repository.url, pkg.homepage.split('#')[0])
  assert.equal(plugin.homepage, pkg.homepage)
  assert.deepEqual(plugin.metadata.keywords, pkg.keywords)
  assert.ok(plugin.description.en.includes('MFA') && plugin.description.en.includes('2FA'))
  assert.ok(plugin.description.zh.includes('MFA') && plugin.description.zh.includes('TOTP'))
  assert.ok(Object.hasOwn(index.metadata.categories, plugin.metadata.category))
  for (const label of plugin.metadata.labels)
    assert.ok(Object.hasOwn(index.metadata.labels, label), label)
  assert.equal(plugin.versions.length, 1)
  const version = plugin.versions[0]
  assert.equal(version.version, pkg.version)
  assert.equal(version.source.type, 'npm')
  assert.equal(version.engines.dsh, pkg.engines.dsh)
  assert.ok(Number.isInteger(version.publishTimestamp) && version.publishTimestamp > 0)
  assert.equal(plugin.icon, 'icon.svg')
  assert.equal(await read('marketplace/icon.svg'), await read('icon.svg'))
})

test('npm file list includes every runtime resource and every relative link in shipped Markdown', async () => {
  const cli = process.env.npm_execpath
  const args = ['pack', '--dry-run', '--ignore-scripts', '--json']
  const [pack] = JSON.parse(
    execFileSync(cli ? process.execPath : 'npm', cli ? [cli, ...args] : args, {
      cwd: root,
      encoding: 'utf8',
      timeout: 30000,
    }),
  )
  const packed = new Set(pack.files.map((file) => file.path))
  const pkg = await json('package.json')
  for (const target of Object.values(pkg.exports)) {
    for (const lang of target.includes('*') ? ['zh', 'en'] : ['']) {
      assert.ok(packed.has(target.slice(2).replace('*', lang)), `missing export ${target}`)
    }
  }
  for (const lang of ['zh', 'en']) {
    assert.ok(packed.has((await json(`locale/${lang}.json`)).meta.detail))
  }
  for (const file of ['LICENSE', 'NOTICE.txt', 'README.md', 'README.zh.md', 'SECURITY.md']) {
    assert.ok(packed.has(file), file)
  }
  for (const file of packed) {
    assert.doesNotMatch(file, /^(?:tests|src|node_modules|dist)\/|\.bluesec$/)
    if (!file.endsWith('.md')) continue
    for (const target of localLinks(file, await read(file))) {
      assert.ok(packed.has(target), `${file} links to missing npm file ${target}`)
    }
  }
})

function* localLinks(file, markdown) {
  for (const match of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
    const href = match[1]
    if (/^(?:https?:|mailto:|#)/.test(href)) continue
    const target = href.split('#')[0]
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file), target))
    assert.ok(!resolved.startsWith('..'), `${file}: ${href}`)
    yield resolved
  }
}

test('repository documentation links resolve and security guidance is present', async () => {
  const files = [
    'README.md',
    'README.zh.md',
    'SECURITY.md',
    'CONTRIBUTING.md',
    'marketplace/README.md',
    'docs/acceptance.md',
    'docs/PUBLISHING.md',
    'docs/marketplace-listing.md',
  ]
  for (const file of files) {
    for (const target of localLinks(file, await read(file))) await exists(target)
  }
  const security = await read('SECURITY.md')
  assert.match(security, /private vulnerability reporting/i)
  assert.match(security, /do not include real/i)
  assert.match(await read('docs/PUBLISHING.md'), /npm publish --access public/)
  assert.match(await read('marketplace/README.md'), /publishTimestamp/)
})
