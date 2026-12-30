import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { messages } from './strings.js'
import {
  Text,
  Card,
  Dial,
  Icon,
  Tool,
  Modal,
  Passwords,
  Secret,
  useT,
  BrandMark,
} from './components.jsx'
import { Editor } from './editor.jsx'
import { Problem, check } from './otp.js'
import {
  badges,
  groupOptions,
  planRestore,
  resolveName,
  retainIds,
  sameNames,
  visibleAccounts,
} from './accounts.js'
import { prepareRestore } from './recovery.js'
import { canReplaceScope } from './backup-scope.js'
import {
  connectTabs,
  maskState,
  notifyChanged,
  peerMessageAction,
  sameAccountSnapshot,
  watchVisibility,
} from './privacy.js'
import { Identity, NameReview, RestoreReview, OrderDialog } from './review.jsx'
import { preferencesOf, withPreferences } from './preferences.js'
import { markBackedUp } from './inventory.js'
import { BackupBar } from './BackupBar.jsx'
import { createSessionStore } from './session.js'
import * as vault from './vault.js'
import css from './style.css'

const seconds = () => Math.floor(Date.now() / 1000)
// Stable runtime panel and locale identifiers keep existing local panel state and vault discoverable.
const feature = 'dsh-totp'
export const inject = ['slots', 'locale']
export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(feature, messages))
  const sessions = createSessionStore()
  const auto = { attempted: false, suppressed: false }
  ctx.effect(() => {
    const clear = () => sessions.clear()
    window.addEventListener('pagehide', clear)
    return () => {
      window.removeEventListener('pagehide', clear)
      sessions.clear()
    }
  })
  const t = ctx.locale.bind(feature)
  function Panel({ usePanelInfo }) {
    const active = usePanelInfo((info) => info.activePanelId === feature)
    const locale = useSyncExternalStore(
      (fn) => ctx.locale.subscribe(fn),
      () => ctx.locale.getSnapshot(),
    )
    if (!active) return null
    return (
      <Text.Provider value={t}>
        <section className="bs-root" lang={locale.active}>
          <style>{css}</style>
          <App locale={locale.active} sessions={sessions} auto={auto} />
        </section>
      </Text.Provider>
    )
  }
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: feature }, Panel))
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: feature, order: 30, label: () => t('title') },
      ({ size }) => <Icon name="clock" size={size} />,
    ),
  )
}

function Alert({ message }) {
  const t = useT(),
    ref = useRef()
  useEffect(() => {
    const alert = ref.current
    if (!message || !alert) return
    const area = alert.closest('dialog,form')
    const name = {
      badKey: 'secret',
      duplicate: 'secret',
      badName: 'issuer',
      badURI: 'uri',
      conflict: 'uri',
      badFile: 'file',
      weak: 'password',
      mismatch: 'repeat',
      confirmErase: 'confirm',
      distinctNote: 'note',
      differentPassword: 'password',
      verifyNew: 'verified',
      badGroup: 'group',
      badNote: 'note',
    }[message]
    const field =
      message === 'decrypt'
        ? area?.querySelector('[name=backup],[name=current],[name=password]')
        : name && area?.querySelector(`[name=${name}]`)
    if (field) {
      field.setAttribute('aria-invalid', 'true')
      field.setAttribute('aria-describedby', alert.id)
    }
    ;(field || alert).focus()
    alert.scrollIntoView({ block: 'nearest' })
    return () => {
      if (field) {
        field.removeAttribute('aria-invalid')
        field.removeAttribute('aria-describedby')
      }
    }
  }, [message])
  return message ? (
    <p id="bs-error" ref={ref} tabIndex={-1} role="alert" className="bs-error">
      {t(message)}
    </p>
  ) : null
}
function BackupFields() {
  const t = useT()
  return (
    <>
      <label>
        {t('file')}
        <input type="file" name="file" required accept=".bluesec,application/octet-stream" />
      </label>
      <Secret name="backup" label={t('backupPass')} maxLength={4096} />
    </>
  )
}
async function readBackup({ file, backup }) {
  check(file?.size && file.size <= vault.MAX_BACKUP_READ, 'badFile')
  return vault.inspectBackupFile(new Uint8Array(await file.arrayBuffer()), backup)
}
function download(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `BlueSec-${new Date().toISOString().slice(0, 10)}.bluesec`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function Gate({ existing, submit, open, busy, error }) {
  const t = useT()
  return (
    <div className="bs-gate">
      <div className="bs-intro">
        <Dial />
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
      </div>
      <form className="bs-stack" key={existing ? 'unlock' : 'new'} onSubmit={submit} autoComplete="off">
        <h2>{t(existing ? 'welcome' : 'create')}</h2>
        <fieldset disabled={busy} className="bs-stack">
          {existing ? <Secret label={t('password')} name="password" autoFocus /> : <Passwords />}
          <Alert message={error} />
          <button className="bs-primary" type="submit">
            <Icon name="lock" />
            {t(existing ? 'unlock' : 'start')}
          </button>
          {existing ? (
            <button type="button" className="bs-link" onClick={() => open('restore')}>
              {t('forgot')} {t('restore')}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => open('restore')}>
                <Icon name="restore" />
                {t('restore')}
              </button>
              <small>{t('reminder')}</small>
            </>
          )}
        </fieldset>
      </form>
    </div>
  )
}

function Settings({ data, save, open, onDefaultMask, autoUnlock, onAutoUnlock }) {
  const t = useT()
  return (
    <>
      <label className="bs-choice">
        <input
          type="checkbox"
          checked={data.masked}
          onChange={(e) => onDefaultMask(e.target.checked)}
        />
        <span>{t('defaultMask')}</span>
      </label>
      <label className="bs-choice">
        <input
          type="checkbox"
          checked={autoUnlock}
          onChange={(e) => onAutoUnlock(e.target.checked)}
        />
        <span>{t('autoUnlock')}</span>
      </label>
      <small>{t('autoUnlockHelp')}</small>
      <label>
        {t('idle')}
        <select value={data.idle} onChange={(e) => save({ ...data, idle: Number(e.target.value) })}>
          {vault.idleOptions.map((v) => (
            <option key={v} value={v}>
              {v} {t('minutes')}
            </option>
          ))}
        </select>
      </label>
      <small>{t('away')}</small>
      {['change', 'export', 'restore'].map((key, index) => (
        <button
          className="bs-menu"
          key={key}
          disabled={key === 'export' && !data.items.length}
          onClick={() => open(key)}
        >
          <Icon name={['key', 'download', 'restore'][index]} />
          {t(key)}
          <Icon name="arrow" />
        </button>
      ))}
      <small>{t('reminder')}</small>
      <small>{t('clock')}</small>
    </>
  )
}

function App({ locale, sessions, auto }) {
  const t = useT(),
    [loaded, setLoaded] = useState(false),
    [fatal, setFatal] = useState(''),
    [record, setRecord] = useState(),
    [session, setSession] = useState(null)
  const [modal, setModal] = useState(''),
    [item, setItem] = useState(null),
    [error, report] = useState(''),
    [busy, setBusy] = useState(false)
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState(false),
    [groupFilter, setGroupFilter] = useState('*'),
    [toast, setToast] = useState(''),
    [now, setNow] = useState(seconds)
  const epoch = useRef(0),
    working = useRef(false),
    last = useRef(Date.now()),
    channel = useRef(),
    timeout = useRef(),
    search = useRef()
  const panel = useRef(),
    data = session?.data,
    stateRef = useRef(),
    pendingPrefs = useRef(false),
    refreshingPrefs = useRef(false),
    peerRefreshRef = useRef(null)
  stateRef.current = { session, record, modal, busy }
  const [mask, dispatchMask] = useReducer(maskState, { hidden: true, pending: false })
  const [autoUnlock, setAutoUnlock] = useState(false)
  const autoUnlockBusy = useRef(false)
  const [plan, setPlan] = useState(null)
  const labels = useMemo(() => badges(data?.items || []), [data?.items])
  const prefs = useMemo(() => preferencesOf(data), [data?.layout, data?.sort])
  const { layout, sort } = prefs
  const groups = useMemo(() => groupOptions(data?.items || [], locale), [data?.items, locale])
  const activeGroup =
    groupFilter !== '*' && groups.some((group) => group.key === groupFilter) ? groupFilter : '*'
  const shown = useMemo(
    () =>
      visibleAccounts(data?.items || [], {
        query,
        pinnedOnly: filter,
        group: activeGroup,
        sort,
        locale,
      }),
    [data?.items, query, filter, activeGroup, sort, locale],
  )
  const hasGroups = groups.length > 0 && (groups.length > 1 || groups[0].key !== 'none')
  useEffect(() => {
    if (data && groupFilter !== '*' && !groups.some((group) => group.key === groupFilter)) {
      setGroupFilter('*')
    }
  }, [data, groupFilter, groups])
  const generation = epoch.current
  function notice(text, validUntilMs = Infinity) {
    if (generation !== epoch.current) return
    clearTimeout(timeout.current)
    setToast(text)
    timeout.current = setTimeout(
      () => setToast(''),
      Math.min(2400, Math.max(0, validUntilMs - Date.now())),
    )
  }
  function resetFilter() {
    setQuery('')
    setFilter(false)
    setGroupFilter('*')
  }
  function open(page = '', token = null) {
    if (page !== 'preview') setPlan(null)
    setModal(page)
    setItem(token)
    report('')
  }
  const showGate = useCallback(async (message = '') => {
    const id = ++epoch.current
    channel.current?.acknowledgeLock()
    pendingPrefs.current = false
    clearTimeout(timeout.current)
    working.current = false
    setBusy(false)
    setToast('')
    setLoaded(false)
    setSession(null)
    dispatchMask({ type: 'init', hidden: true })
    setFatal('')
    open()
    resetFilter()
    report(message)
    try {
      check(window.isSecureContext && window.crypto?.subtle && window.indexedDB, 'insecure')
      const latest = await vault.load()
      if (epoch.current === id) {
        setRecord(latest && { revision: latest.revision })
        setLoaded(true)
      }
    } catch (e) {
      if (epoch.current === id) setFatal(e instanceof Problem ? e.message : 'storage')
    }
  }, [])
  const lock = useCallback(async (message = '') => {
    auto.suppressed = true
    sessions.clear()
    await showGate(message)
  }, [auto, sessions, showGate])
  const resume = useCallback(async () => {
    const id = ++epoch.current
    const cached = sessions.get()
    if (!cached) {
      clearTimeout(timeout.current)
      working.current = false
      setBusy(false)
      setToast('')
      setFatal('')
      report('')
      open()
      resetFilter()
      if (!auto.attempted && !auto.suppressed) {
        auto.attempted = true
        try {
          check(window.isSecureContext && window.crypto?.subtle && window.indexedDB, 'insecure')
          const result = await vault.autoUnlock()
          if (epoch.current !== id) return
          if (result.enabled) setAutoUnlock(true)
          if (result.session) {
            check(!channel.current?.missedLock(), 'remoteLock')
            const { keys, data, revision } = result.session
            setRecord({ revision })
            enter(keys, data, revision)
            setLoaded(true)
            return
          }
          await showGate(result.enabled ? 'autoUnlockFailed' : '')
          return
        } catch (e) {
          if (epoch.current !== id) return
          await showGate(e instanceof Problem ? e.message : 'storage')
          return
        }
      }
      auto.attempted = true
      await showGate('')
      return
    }
    auto.attempted = true
    channel.current?.acknowledgeLock()
    clearTimeout(timeout.current)
    working.current = false
    setBusy(false)
    setToast('')
    setFatal('')
    report('')
    open()
    resetFilter()
    try {
      check(window.isSecureContext && window.crypto?.subtle && window.indexedDB, 'insecure')
      const latest = await vault.load()
      check(latest, 'stale')
      let nextData = cached.data
      if (latest.revision !== cached.revision) {
        check(cached.lock === channel.current?.marker(), 'remoteLock')
        const fresh = await vault.decodeWithKeys(latest, cached.keys)
        check(cached.lock === channel.current?.marker(), 'remoteLock')
        check(sameAccountSnapshot(cached.data, fresh.data), 'stale')
        nextData = { ...fresh.data, items: retainIds(cached.data.items, fresh.data.items) }
      } else check(cached.lock === channel.current?.marker(), 'remoteLock')
      const current = sessions.get()
      if (!current) {
        if (epoch.current === id) await showGate('')
        return
      }
      if (current !== cached) throw new Problem('stale')
      if (epoch.current !== id) return
      const idle = Number.isFinite(nextData.idle) && nextData.idle > 0 ? nextData.idle : vault.empty.idle
      if (Date.now() - cached.touched >= idle * 60000 || Date.now() < cached.touched) {
        sessions.clear()
        if (epoch.current === id) await showGate('')
        return
      }
      if (latest.revision !== cached.revision) sessions.update(nextData, latest.revision)
      last.current = cached.touched
      setRecord({ revision: latest.revision })
      setSession({ keys: cached.keys, data: nextData })
      dispatchMask({ type: 'init', hidden: nextData.masked })
      setNow(seconds())
      setLoaded(true)
    } catch (e) {
      if (epoch.current !== id) return
      sessions.clear()
      await showGate(e instanceof Problem ? e.message : 'storage')
    }
  }, [auto, sessions, showGate])
  const refreshFromPeer = useCallback(async () => {
    const snap = stateRef.current
    if (!snap.session) {
      if (refreshingPrefs.current) {
        pendingPrefs.current = true
        return false
      }
      if (working.current || snap.busy) {
        pendingPrefs.current = true
        return false
      }
      const id = epoch.current
      refreshingPrefs.current = true
      try {
        const latest = await vault.load()
        if (epoch.current !== id || stateRef.current.session) return true
        const revision = latest?.revision
        if (revision !== stateRef.current.record?.revision) {
          setRecord(latest ? { revision } : undefined)
        }
        return true
      } finally {
        refreshingPrefs.current = false
        if (pendingPrefs.current && !working.current && !stateRef.current.busy) {
          pendingPrefs.current = false
          queueMicrotask(() => peerRefreshRef.current?.())
        }
      }
    }
    if (!snap.record) return true
    if (refreshingPrefs.current) {
      pendingPrefs.current = true
      return false
    }
    const id = epoch.current,
      base = snap.session
    refreshingPrefs.current = true
    try {
      const latest = await vault.load()
      if (epoch.current !== id || stateRef.current.session !== base) return true
      check(latest, 'stale')
      if (channel.current?.missedLock()) throw new Problem('remoteLock')
      if (latest.revision === stateRef.current.record?.revision) return true
      const fresh = await vault.decodeWithKeys(latest, base.keys)
      const current = stateRef.current
      if (epoch.current !== id || current.session !== base) return true
      if (channel.current?.missedLock()) throw new Problem('remoteLock')
      // Only preference/metadata changes may refresh an unlocked tab. Account or key changes
      // keep the existing cross-tab lock semantics.
      check(sameAccountSnapshot(base.data, fresh.data), 'stale')
      if (working.current || current.busy) {
        pendingPrefs.current = true
        return false
      }
      const nextData = { ...fresh.data, items: retainIds(base.data.items, fresh.data.items) }
      const idle = Number.isFinite(nextData.idle) && nextData.idle > 0 ? nextData.idle : vault.empty.idle
      if (Date.now() - last.current >= idle * 60000 || Date.now() < last.current) {
        void lock()
        return true
      }
      setRecord({ revision: latest.revision })
      setSession((prev) => (prev === base ? { ...prev, data: nextData } : prev))
      sessions.update(nextData, latest.revision)
      return true
    } finally {
      refreshingPrefs.current = false
      if (pendingPrefs.current && !working.current && !stateRef.current.busy) {
        pendingPrefs.current = false
        queueMicrotask(() => peerRefreshRef.current?.())
      }
    }
  }, [lock, sessions])
  const requestPeerRefresh = useCallback(() => {
    refreshFromPeer().catch((e) => {
      const message = e instanceof Problem ? e.message : 'storage'
      if (['stale', 'storage', 'remoteLock'].includes(message)) {
        pendingPrefs.current = false
        void lock(message)
      }
    })
  }, [lock, refreshFromPeer])
  peerRefreshRef.current = requestPeerRefresh
  useEffect(() => {
    channel.current = connectTabs(window, (kind) => {
      const action = peerMessageAction(kind)
      if (action === 'lock') void lock('remoteLock')
      else if (action === 'stale') void lock('stale')
      else if (action === 'refresh') requestPeerRefresh()
    })
    const hide = () => lock()
    window.addEventListener('pagehide', hide)
    resume()
    return () => {
      epoch.current++
      peerRefreshRef.current = null
      pendingPrefs.current = false
      channel.current?.close()
      clearTimeout(timeout.current)
      window.removeEventListener('pagehide', hide)
    }
  }, [lock, resume, requestPeerRefresh])
  useLayoutEffect(() => {
    if (!loaded) return
    const root = panel.current?.closest('.bs-root')
    if (!root) return
    return watchVisibility(
      document,
      root,
      async () => {
        check(!channel.current?.missedLock(), 'remoteLock')
        await refreshFromPeer()
      },
      (error) => lock(error instanceof Problem ? error.message : 'storage'),
    )
  }, [loaded, lock, refreshFromPeer])
  useEffect(() => {
    if (!data && !plan) return
    const expired = () =>
      Date.now() - last.current >= (data?.idle ?? vault.empty.idle) * 60000 || Date.now() < last.current
    const tick = () => {
      if (expired()) lock()
      else setNow(seconds())
    }
    const activity = (e) => {
      if (expired()) {
        e.preventDefault()
        e.stopPropagation()
        lock()
        return
      }
      last.current = Date.now()
      sessions.touch()
    }
    const root = panel.current?.closest('.bs-root')
    const events = ['pointerdown', 'keydown', 'wheel', 'input']
    events.forEach((name) => root?.addEventListener(name, activity, true))
    const timer = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    tick()
    return () => {
      events.forEach((name) => root?.removeEventListener(name, activity, true))
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [data?.idle, lock, plan, sessions])
  useEffect(() => {
    if (data) panel.current?.focus({ preventScroll: true })
  }, [!!data])
  useEffect(() => {
    // Temporary reveal state lives only in this page. Persisted default changes go through Settings.
    if (mask.pending) dispatchMask({ type: 'writing' })
  }, [mask.pending])
  useEffect(() => {
    if (modal !== 'settings') return
    let active = true
    vault.loadRememberedKeys()
      .then((saved) => {
        if (active) setAutoUnlock(Boolean(saved))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [modal])
  useEffect(() => {
    if (!busy && !working.current && pendingPrefs.current && (data || record)) {
      pendingPrefs.current = false
      requestPeerRefresh()
    }
  }, [busy, data, record, requestPeerRefresh])

  async function perform(fn) {
    if (working.current) return
    const id = epoch.current,
      alive = () => epoch.current === id
    working.current = true
    setBusy(true)
    report('')
    try {
      check(!channel.current?.missedLock(), 'remoteLock')
      await fn(alive)
    } catch (e) {
      if (!alive()) return
      const message = e instanceof Problem ? e.message : 'fail'
      if (['stale', 'storage', 'remoteLock'].includes(message)) lock(message)
      else report(message)
    } finally {
      if (alive()) {
        working.current = false
        setBusy(false)
      }
    }
  }
  function enter(keys, data, revision) {
    last.current = Date.now()
    setNow(seconds())
    setSession({ keys, data })
    sessions.remember({ keys, data, revision, lock: channel.current?.marker() })
    dispatchMask({ type: 'init', hidden: data.masked })
    open()
    resetFilter()
  }
  async function commit(alive, next, keys, message, stay = false, notify = 'changed') {
    if (!alive()) return
    const saved = await vault.save(record, next, keys)
    notifyChanged(window, channel.current, notify)
    try {
      await vault.refreshRememberedKeys(keys)
    } catch {}
    if (!alive()) return
    setRecord({ revision: saved.revision })
    if (!session) enter(keys, next, saved.revision)
    else {
      setSession({ keys, data: next })
      sessions.remember({ keys, data: next, revision: saved.revision, lock: channel.current?.marker() })
      if (!stay) open()
    }
    if (message) notice(message)
  }
  function save(next, stay = false, notify = 'changed') {
    perform((alive) =>
      commit(
        alive,
        { ...next, masked: next.masked ?? mask.hidden },
        session.keys,
        stay ? '' : t('done'),
        stay,
        notify,
      ),
    )
  }
  function changeLayout(next) {
    if (next === layout) return
    save(withPreferences(data, { layout: next }), true, 'prefs')
  }
  function changeSort(next) {
    if (next === sort) return
    save(withPreferences(data, { sort: next }), true, 'prefs')
  }
  function changeDefaultMask(hidden) {
    dispatchMask({ type: 'init', hidden })
    if (data && hidden !== data.masked) save({ ...data, masked: hidden }, true, 'prefs')
  }
  async function changeAutoUnlock(next) {
    if (autoUnlockBusy.current || !session) return
    autoUnlockBusy.current = true
    const previous = autoUnlock
    setAutoUnlock(next)
    try {
      if (next) await vault.rememberKeys(session.keys)
      else await vault.clearRememberedKeys()
    } catch (e) {
      setAutoUnlock(previous)
      report(e instanceof Problem ? e.message : 'storage')
    } finally {
      autoUnlockBusy.current = false
    }
  }
  function saveOrder(nextItems) {
    perform(async (alive) => {
      await commit(alive, withPreferences(data, { items: nextItems }), session.keys, t('done'), true)
      if (alive()) open()
    })
  }
  function handleKeys(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return
    if (e.key === '/' && search.current) {
      e.preventDefault()
      search.current.focus()
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault()
      open('add')
    }
  }
  function restore(choices, fields) {
    perform(async (alive) => {
      const { next, keys } = await prepareRestore({ plan, choices, fields, session, record })
      await commit(alive, next, keys, `${t('restored')} ${next.items.length}`)
      if (alive()) resetFilter()
    })
  }
  function submit(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    perform(async (alive) => {
      const { password, repeat, current, confirm } = values
      if (modal === 'reset') {
        check(confirm === 'DELETE', 'confirmErase')
        await vault.erase(record)
        setAutoUnlock(false)
        notifyChanged(window, channel.current)
        if (alive()) lock()
      } else if (modal === 'restore') {
        const inspected = await readBackup(values)
        if (!alive()) return
        check(!!session || canReplaceScope(inspected.scope), 'scopeLockedBlocked')
        last.current = Date.now()
        setPlan(
          planRestore(data?.items || [], inspected.items, {
            scope: inspected.scope,
            notes: inspected.notes,
          }),
        )
        open('preview')
      } else if (modal === 'export') {
        await vault.exportBackup(record, values, alive, (bytes) => {
          check(!channel.current?.missedLock(), 'remoteLock')
          download(bytes)
        })
        if (!alive()) return
        const next = markBackedUp(withPreferences({ ...data }, {}), Date.now())
        await commit(alive, next, session.keys, t('exported'), true, 'prefs')
        if (alive()) open()
      } else if (modal === 'change') {
        vault.passwordCheck(password, repeat)
        await vault.unlock(record, current)
        if (!alive()) return
        await commit(alive, data, await vault.derive(password), t('done'))
      } else if (record) {
        let unlocked,
          revision = record.revision
        try {
          unlocked = await vault.unlock(record, password)
        } catch (e) {
          if (!(e instanceof Problem) || e.message !== 'stale') throw e
          const latest = await vault.load()
          check(latest, 'stale')
          unlocked = await vault.unlock(latest, password)
          revision = latest.revision
        }
        check(!channel.current?.missedLock(), 'remoteLock')
        if (alive()) {
          setRecord({ revision })
          enter(unlocked.keys, unlocked.data, revision)
          void vault.refreshRememberedKeys(unlocked.keys).catch(() => {})
        }
      } else {
        vault.passwordCheck(password, repeat)
        await commit(alive, vault.empty, await vault.derive(password))
      }
    })
  }
  function upsert(value, resolution) {
    perform(async (alive) => {
      check(!data.items.some((a) => a.secret === value.secret && a.id !== value.id), 'duplicate')
      if (!resolution && sameNames(data.items, value).length) {
        open('nameReview', value)
        return
      }
      const items = resolveName(data.items, value, resolution)
      await commit(alive, { ...data, items }, session.keys, t('done'))
      if (alive()) resetFilter()
    })
  }
  if (fatal)
    return (
      <div className="bs-center">
        <Alert message={fatal} />
        <button onClick={() => lock()}>{t('retry')}</button>
      </div>
    )
  if (!loaded) return <progress aria-label={t('busy')} />
  const modalAction = { reset: 'erase', change: 'save', export: 'download', restore: 'inspectBackup' }
  const groupHints = [
    ...new Set([
      ...groups.filter((group) => group.label).map((group) => group.label),
      t('groupWork'),
      t('groupPersonal'),
      t('groupServers'),
    ]),
  ]
  return (
    <>
      {busy && !modal && <progress aria-label={t('busy')} />}
      {!data ? (
        <div ref={panel} className="bs-gate-wrapper">
          <Gate existing={!!record} submit={submit} open={open} busy={busy} error={!modal && error} />
        </div>
      ) : (
        <div ref={panel} tabIndex={-1} className="bs-content" onKeyDown={handleKeys}>
          <header className="bs-line bs-topbar">
            <div className="bs-title">
              <BrandMark />
              <div className="bs-titleCopy">
                <h1>{t('title')}</h1>
                <small>
                  <Icon name="lock" size={13} />
                  {t('local')}
                </small>
              </div>
            </div>
            <div className="bs-headerActions">
              {!!data.items.length && (
                <Tool
                  name={mask.hidden ? 'eye' : 'hide'}
                  label={t(mask.hidden ? 'show' : 'hide')}
                  onClick={() => dispatchMask({ type: 'toggle' })}
                />
              )}
              <Tool
                name="lock"
                label={t('lock')}
                onClick={() => lock(channel.current?.send('lock') === false ? 'localLockOnly' : '')}
              />
              <Tool name="settings" label={t('settings')} onClick={() => open('settings')} />
              {!!data.items.length && (
                <button
                  type="button"
                  className="bs-primary bs-addButton"
                  onClick={() => open('add')}
                  aria-label={t('add')}
                  aria-keyshortcuts="N"
                  title={`${t('add')} (N)`}
                >
                  <Icon name="plus" />
                  <span>{t('add')}</span>
                </button>
              )}
            </div>
          </header>
          {!modal && <Alert message={error} />}
          {data.items.length ? (
            <>
              <div className="bs-toolbar">
                <div className="bs-search">
                  <Icon name="search" />
                  <input
                    ref={search}
                    aria-label={t('search')}
                    aria-keyshortcuts="/"
                    placeholder={t('search')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && query) {
                        e.preventDefault()
                        setQuery('')
                      }
                    }}
                  />
                  {query ? (
                    <Tool name="close" label={t('clear')} onClick={() => setQuery('')} />
                  ) : (
                    <kbd>/</kbd>
                  )}
                </div>
                <div className="bs-viewTools">
                  <div className="bs-seg" role="group" aria-label={t('view')}>
                    <button
                      type="button"
                      aria-pressed={layout === 'cards'}
                      disabled={busy}
                      onClick={() => changeLayout('cards')}
                    >
                      <Icon name="grid" size={16} />
                      {t('cards')}
                    </button>
                    <button
                      type="button"
                      aria-pressed={layout === 'compact'}
                      disabled={busy}
                      onClick={() => changeLayout('compact')}
                    >
                      <Icon name="list" size={16} />
                      {t('compact')}
                    </button>
                  </div>
                  <label className="bs-sort">
                    <span>{t('sort')}</span>
                    <select value={sort} disabled={busy} onChange={(e) => changeSort(e.target.value)}>
                      <option value="name">{t('sortName')}</option>
                      <option value="issuer">{t('sortIssuer')}</option>
                      <option value="manual">{t('sortManual')}</option>
                    </select>
                  </label>
                  {sort === 'manual' && (
                    <button
                      type="button"
                      className="bs-orderButton"
                      onClick={() => open('order')}
                      disabled={busy || data.items.length < 2}
                    >
                      <Icon name="sort" size={16} />
                      {t('order')}
                    </button>
                  )}
                </div>
              </div>
              <div className="bs-filters">
                <div className="bs-tabs" role="group" aria-label={t('filter')}>
                  <button type="button" aria-pressed={!filter} onClick={() => setFilter(false)}>
                    {t('all')} {data.items.length}
                  </button>
                  <button type="button" aria-pressed={filter} onClick={() => setFilter(true)}>
                    {t('pinned')} {data.items.filter((a) => a.pinned).length}
                  </button>
                </div>
                {hasGroups && (
                  <div className="bs-groups" role="group" aria-label={t('groupFilter')}>
                    <button
                      type="button"
                      className="bs-chip"
                      aria-pressed={activeGroup === '*'}
                      onClick={() => setGroupFilter('*')}
                    >
                      {t('allGroups')}
                    </button>
                    {groups.map((group) => (
                      <button
                        type="button"
                        className="bs-chip"
                        key={group.key}
                        aria-pressed={activeGroup === group.key}
                        onClick={() => setGroupFilter(group.key)}
                      >
                        {group.label || t('ungrouped')} {group.count}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {shown.length ? (
                <>
                  <div className={layout === 'compact' ? 'bs-compact-list' : 'bs-grid'}>
                    {shown.map((a) => (
                      <Card
                        key={a.id}
                        item={a}
                        compact={layout === 'compact'}
                        mask={mask.hidden}
                        badge={labels.get(a.id)}
                        busy={busy}
                        now={now}
                        notice={notice}
                        onPin={() =>
                          save(
                            {
                              ...data,
                              items: data.items.map((row) =>
                                row === a ? { ...a, pinned: !a.pinned } : row,
                              ),
                            },
                            true,
                          )
                        }
                        onEdit={() => open('edit', a)}
                      />
                    ))}
                  </div>
                  <small className="bs-tip">{t('tip')}</small>
                </>
              ) : (
                <div className="bs-center">
                  <p>{t('nothing')}</p>
                  <button onClick={resetFilter}>{t('resetFilter')}</button>
                </div>
              )}
            </>
          ) : (
            <div className="bs-center">
              <Dial />
              <h2>{t('empty')}</h2>
              <p>{t('emptyHelp')}</p>
              <button className="bs-primary" onClick={() => open('add')}>
                <Icon name="plus" />
                {t('add')}
              </button>
              <button className="bs-link" onClick={() => open('restore')}>
                {t('restore')}
              </button>
            </div>
          )}
          {!!data.items.length && (
            <BackupBar data={data} locale={locale} onExport={() => open('export')} />
          )}
        </div>
      )}
      {modal && (
        <Modal key={modal} title={t(modal)} close={() => open()} busy={busy}>
          {modal === 'settings' && (
            <Settings
              data={data}
              save={(next) => save(next, true, 'prefs')}
              open={open}
              onDefaultMask={changeDefaultMask}
              autoUnlock={autoUnlock}
              onAutoUnlock={changeAutoUnlock}
            />
          )}
          {['edit', 'add'].includes(modal) && (
            <Editor
              item={item}
              submit={upsert}
              report={report}
              remove={() => open('remove', item)}
              groupHints={groupHints}
            />
          )}
          {modal === 'order' && (
            <OrderDialog items={data.items} onSave={saveOrder} cancel={() => open()} />
          )}
          {modal === 'nameReview' && (
            <NameReview
              items={data.items}
              candidate={item}
              now={now}
              masked={mask.hidden}
              save={(resolution) => upsert(item, resolution)}
              cancel={() => open()}
            />
          )}
          {modal === 'preview' && plan && (
            <RestoreReview
              plan={plan}
              locked={!session}
              replace={!!record && !session && canReplaceScope(plan.scope)}
              submit={restore}
              cancel={() => open()}
            />
          )}
          {modal === 'remove' && (
            <>
              <Identity row={item} badge={labels.get(item.id)} />
              <p>{t('removeText')}</p>
              <div className="bs-line">
                <button onClick={() => open('edit', item)}>{t('cancel')}</button>
                <button
                  className="bs-danger"
                  onClick={() =>
                    perform((alive) =>
                      commit(
                        alive,
                        { ...data, items: data.items.filter((a) => a.id !== item.id) },
                        session.keys,
                        t('removed'),
                      ),
                    )
                  }
                >
                  {t('remove')}
                </button>
              </div>
            </>
          )}
          {modalAction[modal] && (
            <form className="bs-stack" onSubmit={submit} autoComplete="off">
              {modal === 'reset' && (
                <>
                  <p>{t('resetText')}</p>
                  <label>
                    {t('confirmErase')}
                    <input required name="confirm" />
                  </label>
                </>
              )}
              {modal === 'change' && (
                <>
                  <Secret label={t('current')} name="current" />
                  <Passwords label="newPass" />
                </>
              )}
              {modal === 'export' && (
                <>
                  <p>{t('exportHelp')}</p>
                  <Secret label={t('password')} name="current" />
                  <Passwords label="backupPass" />
                </>
              )}
              {modal === 'restore' && (
                <>
                  <p>{t(session ? 'importHelp' : record ? 'recoverLocked' : 'firstRestore')}</p>
                  <BackupFields />
                </>
              )}
              <button type="submit" className={modal === 'reset' ? 'bs-danger' : 'bs-primary'}>
                {t(modalAction[modal])}
              </button>
            </form>
          )}
          {modal === 'restore' && !session && record && (
            <button type="button" className="bs-link bs-danger" onClick={() => open('reset')}>
              {t('reset')}
            </button>
          )}
          <Alert message={error} />
          {busy && <progress aria-label={t('busy')} />}
        </Modal>
      )}
      {toast && (
        <div className="bs-toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
