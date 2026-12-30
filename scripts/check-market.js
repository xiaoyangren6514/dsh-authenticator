// Optional maintainer check using the installed DSH reader. No profile changes.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import pkg from '../package.json' with { type: 'json' }

const installation = process.env.DSH_INSTALL_DIR
assert.ok(installation, 'Set DSH_INSTALL_DIR to the installed @deepseek-ai/dsh directory')
const dsh = createRequire(resolve(installation, 'package.json'))
const { parseMarketIndex, marketInstallTarget } = await import(
  pathToFileURL(dsh.resolve('@deepseek-ai/dsh-plugin-market-index'))
)
// Installed DSH ships its Discover search implementation as a compiled module (verified with 0.4.1-alpha.1).
const market = dirname(dsh.resolve('@deepseek-ai/dsh-plugin-market/package.json'))
const { MarketSearch } = await import(pathToFileURL(resolve(market, 'lib/types/search.js')))
const source = new URL('../marketplace/index.json', import.meta.url)
const index = parseMarketIndex(
  JSON.parse(await readFile(source, 'utf8')),
  'https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json',
)
const plugin = index.plugins.find((entry) => entry.name === pkg.name)
assert.ok(plugin)
const version = plugin.versions.find((entry) => entry.version === pkg.version)
assert.ok(version)
const { spec } = marketInstallTarget(plugin.name, version)
assert.equal(spec, `${pkg.name}@${pkg.version}`)
const search = new MarketSearch(index)
const queries = [
  'TOTP', 'MFA', '2FA', '2FA / MFA', 'OTP', 'authenticator', '身份验证器', '动态口令',
  '动态验证码', '双因素认证', '双因素验证', '多因素认证', '多因素验证', '二次验证',
  '两步验证', '验证器', '安全令牌', '蓝秒', '蓝秒验证器', 'BlueSec', 'BlueSec Authenticator',
  '验证码', '二维码', 'otpauth', '一次性密码', '加密备份',
]
for (const text of queries) {
  const hits = await search.select({ text, sort: { kind: 'relevance' } })
  assert.ok(hits.some((hit) => hit.name === pkg.name), `Missing search result for ${text}`)
}
console.log(`${spec} passed all ${queries.length} Discover queries`)
