export const ACCOUNT_ICONS = Object.freeze([
  'code',
  'cloud',
  'mail',
  'chat',
  'server',
  'database',
  'shield',
  'wallet',
  'globe',
  'terminal',
])
export const TONE_COUNT = 6
export const GROUP_MAX = 24
export const LAYOUTS = Object.freeze(['cards', 'compact'])
export const SORTS = Object.freeze(['name', 'issuer', 'manual'])

export function iconFor(item) {
  if (ACCOUNT_ICONS.includes(item?.icon)) return item.icon
  const text = `${item?.issuer || ''} ${item?.account || ''}`.normalize('NFKC').toLowerCase()
  const tokens =
    /(^|[^a-z0-9])(code|cloud|mail|chat|server|database|shield|wallet|globe|terminal)(?=$|[^a-z0-9])/
  const direct = text.match(tokens)
  if (direct) return direct[2]
  const rules = [
    ['code', /github|gitlab|gitea|gitee|bitbucket|codeberg|sourceforge|gitbucket/],
    [
      'cloud',
      /aws|amazon web|azure|google cloud|cloudflare|aliyun|alibaba cloud|tencent cloud|huawei cloud|oracle cloud|digitalocean|heroku|vercel|netlify|railway|fly\.io|阿里云|腾讯云|华为云/,
    ],
    ['mail', /gmail|google|outlook|hotmail|microsoft|protonmail|proton|icloud|yahoo|邮箱|邮件|mail/],
    [
      'chat',
      /slack|discord|telegram|wechat|weixin|whatsapp|feishu|lark|dingtalk|teams|mattermost|微信|飞书|钉钉/,
    ],
    ['server', /server|ssh|vpn|linux|ubuntu|debian|docker|kubernetes|k8s|nginx|ec2|服务器|主机/],
    ['database', /postgres|postgresql|mysql|mongodb|redis|supabase|firebase|neon|database|数据库/],
    ['shield', /1password|bitwarden|okta|auth0|keycloak|vault|密码管理/],
    ['wallet', /stripe|paypal|coinbase|binance|bank|wise|revolut|银行|支付|钱包/],
  ]
  for (const [icon, pattern] of rules) if (pattern.test(text)) return icon
  return /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/.test(text) ? 'globe' : ''
}

export function toneFor(item) {
  if (Number.isInteger(item?.tone) && item.tone >= 0 && item.tone < TONE_COUNT) return item.tone
  const name = `${item?.issuer || ''} ${item?.account || ''}`.normalize('NFKC').trim().toLowerCase()
  let hash = 0
  for (const char of name) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0
  return hash % TONE_COUNT
}

export function serviceMeta(item) {
  return { icon: iconFor(item), tone: toneFor(item) }
}
