import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createCopyFeedback } from './feedback.js'
import { secondsLeft, totp } from './otp.js'
import { passwordHint } from './vault.js'
import { serviceMeta } from './catalog.js'

export const Text = React.createContext(null)
export const useT = () => useContext(Text)
const paths = {
  clock: 'M12 3a9 9 0 1 0 7.8 4.5 M12 12l4-8 M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  lock: 'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 15v2',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l6 6',
  copy: 'M9 9h11v12H9zM15 6V3H4v12h2',
  check: 'm4 12 5 5L20 6',
  eye: 'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'm3 3 18 18M9 5q7-3 13 7l-2 3M6 6q-2 2-4 6 6 10 15 6M10 10a3 3 0 0 0 4 4',
  pin: 'm14 3 7 7-3 1-4 4v4l-9-9h4l4-4zM4 20l6-6',
  edit: 'm4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20H4zM14 6l4 4',
  settings:
    'M3 7h3m6 0h9M3 17h10m6 0h2M12 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0M19 17a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  restore: 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
  qr: 'M3 9V3h6v6zM15 9V3h6v6zM3 21v-6h6v6zM14 14h3v3h4v4M14 19v2M21 14v.5',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  arrow: 'm9 6 6 6-6 6',
  key: 'M13 11a5 5 0 1 0-2-2l-8 8v4h4v-3h3v-3h2zM16 7h.1',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M4 6h16M4 12h16M4 18h16',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  code: 'm9 8-5 4 5 4m6-8 5 4-5 4',
  cloud: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1 .5 9z',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  chat: 'M4 5h16v11H9l-5 4z',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.1M8 17h.1',
  database: 'M4 6c0-2 16-2 16 0s-16 2-16 0v12c0 2 16 2 16 0V6M4 12c0 2 16 2 16 0',
  shield: 'M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6z',
  wallet: 'M3 6h16a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2zM3 8V6l14-2v2M16 12h5v4h-5z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c4 4 4 14 0 18-4-4-4-14 0-18',
  terminal: 'M4 4h16v16H4zM8 9l3 3-3 3M13 15h3',
  sort: 'M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4',
}
export function Icon({ name, size = 18, filled = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
export function Tool({ name, label, active, ...props }) {
  return (
    <button
      type="button"
      className={'bs-tool' + (active ? ' bs-active' : '')}
      title={label}
      aria-label={label}
      {...props}
    >
      <Icon name={name} filled={active} />
    </button>
  )
}
export function Secret({ label, ...props }) {
  const t = useT(),
    [visible, set] = useState(false)
  return (
    <div>
      <label>
        {label}
        <span className="bs-input">
          <input
            type={visible ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            maxLength={256}
            required
            {...props}
          />
        </span>
      </label>
      <div className="bs-reveal">
        <Tool
          name={visible ? 'hide' : 'eye'}
          label={t(visible ? 'conceal' : 'reveal')}
          onClick={() => set(!visible)}
        />
      </div>
    </div>
  )
}
export function Passwords({ label = 'password' }) {
  const t = useT(),
    [predictable, setPredictable] = useState(false)
  return (
    <>
      <Secret
        label={t(label)}
        name="password"
        autoComplete="new-password"
        placeholder={t('hint')}
        onInput={(e) => setPredictable(passwordHint(e.currentTarget.value))}
      />
      {predictable && <small role="status">{t('weakHint')}</small>}
      <Secret label={t('repeat')} name="repeat" autoComplete="new-password" />
    </>
  )
}
export function BrandMark({ size = 36 }) {
  return (
    <svg
      className="bs-brandmark"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id="bs-mark-face" x1="7" y1="5" x2="32" y2="35" gradientUnits="userSpaceOnUse">
          <stop stopColor="#45bfeb" />
          <stop offset="1" stopColor="#4158df" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="17" fill="url(#bs-mark-face)" />
      <path
        d="M20 10v3M30 20h-3M20 30v-3M10 20h3"
        stroke="white"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity=".8"
      />
      <path d="M20 20 26 12" stroke="white" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="20" cy="20" r="3.2" fill="white" />
      <circle cx="20" cy="20" r="1.4" fill="#4158df" />
    </svg>
  )
}
export function Avatar({ item }) {
  const meta = serviceMeta(item)
  const name = item.issuer || item.account || '?'
  return (
    <span className={`bs-avatar bs-tone${meta.tone}`} aria-hidden="true">
      {meta.icon ? (
        <Icon name={meta.icon} size={21} />
      ) : (
        <span>{Array.from(name)[0].toUpperCase()}</span>
      )}
    </span>
  )
}
export function Dial() {
  return (
    <svg className="bs-dial" viewBox="0 0 250 208" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="bs-face" x2="0.8" y2="1">
          <stop stopColor="#45bfeb" />
          <stop offset="1" stopColor="#4158df" />
        </linearGradient>
      </defs>
      <g transform="translate(125 104)">
        <circle r="99" fill="#5279ea" opacity=".06" />
        <circle r="87" fill="#5279ea" opacity=".09" />
        <circle r="74" fill="url(#bs-face)" />
        {Array.from({ length: 60 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 6})`}
            d={i % 5 ? 'M0-65v3' : 'M0-65v8'}
            stroke="white"
            strokeWidth={i % 5 ? 1 : 2.5}
            opacity={i % 5 ? 0.55 : 1}
            strokeLinecap="round"
          />
        ))}
        <path d="M0-46a46 46 0 1 0 39.84 23" stroke="#e2f1ff" strokeWidth="6" strokeLinecap="round" />
        <path d="M0 0 23-40" stroke="white" strokeWidth="6" strokeLinecap="round" />
        <circle r="9" fill="white" />
        <circle r="4" fill="#4158df" />
      </g>
      <g transform="translate(121 135)">
        <rect width="122" height="44" rx="13" fill="#102970" opacity=".13" y="4" />
        <rect width="122" height="44" rx="13" fill="white" stroke="#e2f1ff" />
        {[18, 33, 48, 74, 89, 104].map((x) => (
          <circle key={x} cx={x} cy="22" r="4.4" fill="#4158df" />
        ))}
      </g>
    </svg>
  )
}
export function Modal({ title, close, busy, children }) {
  const ref = useRef(null),
    t = useT()
  useEffect(() => {
    const dlg = ref.current
    const previous = document.activeElement
    dlg.showModal()
    dlg.querySelector('input:not([type=file])')?.focus()
    return () => {
      if (dlg.open) dlg.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      className="bs-modal"
      aria-labelledby="bs-heading"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="bs-line">
        <h2 id="bs-heading">{title}</h2>
        <Tool name="close" label={t('close')} onClick={close} disabled={busy} />
      </div>
      <fieldset disabled={busy} className="bs-stack">
        {children}
      </fieldset>
    </dialog>
  )
}
export function Card({ item, badge, now, mask, busy, onPin, onEdit, notice, compact = false }) {
  const t = useT(),
    [value, set] = useState(null),
    [copiedFrame, mark] = useState(null),
    [feedback] = useState(() => createCopyFeedback(mark))
  const { period, issuer, account, pinned, digits } = item,
    frame = Math.floor(now / period),
    left = secondsLeft(period, now)
  const name = issuer || account,
    group = item.group || '',
    identity = [issuer, account, group, badge].filter(Boolean).join(' '),
    meta = [issuer && account ? account : '', group, badge].filter(Boolean).join(' · ')
  useEffect(() => {
    let live = true
    totp(item, frame * period)
      .then((code) => {
        if (live) set({ frame, item, code })
      })
      .catch(() => {
        if (live) set({ frame, item, failed: true })
      })
    return () => {
      live = false
    }
  }, [frame, item, period])
  useLayoutEffect(() => {
    mark(null)
    return feedback.cancel
  }, [item, feedback])
  const current = value?.frame === frame && value.item === item ? value : null
  const code = current?.code
  const shown = !code || mask ? '•'.repeat(digits) : code,
    mid = Math.floor(digits / 2)
  function copy() {
    return feedback.copy({
      code,
      frame,
      period,
      write: (text) => navigator.clipboard.writeText(text),
      notify: (key, validUntilMs) => notice(t(key), validUntilMs),
    })
  }
  return (
    <article className={'bs-card' + (compact ? ' bs-card-compact' : '')}>
      <div className="bs-card-head">
        <Avatar item={item} />
        <div className="bs-id" title={[issuer, account, group, badge].filter(Boolean).join(' · ')}>
          <strong>{name}</strong>
          {issuer && account && <small className="bs-account">{account}</small>}
          {meta && <small className="bs-compact-meta">{meta}</small>}
          {(group || badge) && (
            <div className="bs-tags">
              {group && (
                <span className="bs-tag bs-groupTag">
                  <Icon name="folder" size={13} />
                  {group}
                </span>
              )}
              {badge && <small className="bs-badge">{badge}</small>}
            </div>
          )}
        </div>
        <div className="bs-card-tools">
          <Tool
            name="pin"
            active={pinned}
            disabled={busy}
            label={`${t(pinned ? 'unpin' : 'pin')} ${identity}`}
            onClick={onPin}
          />
          <Tool name="edit" label={`${t('edit')} ${identity}`} onClick={onEdit} />
        </div>
      </div>
      <div className="bs-card-code">
        {current?.failed ? (
          <small role="alert">{t('clockError')}</small>
        ) : (
          <button
            type="button"
            className="bs-number"
            disabled={!code}
            onClick={copy}
            title={t('copy')}
            aria-label={`${t('copy')} ${identity} ${mask ? '' : shown}`}
          >
            <span>
              {shown.slice(0, mid)} {shown.slice(mid)}
            </span>
            <Icon name={code && copiedFrame === frame ? 'check' : 'copy'} />
          </button>
        )}
        <span className={'bs-count' + (left <= 5 ? ' bs-warn' : '')} title={`${t('expires')} ${left}`}>
          <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="17" opacity=".14" />
            <circle
              cx="20"
              cy="20"
              r="17"
              pathLength="100"
              strokeDasharray={`${(left * 100) / period} 100`}
            />
          </svg>
          {left}
        </span>
      </div>
    </article>
  )
}
