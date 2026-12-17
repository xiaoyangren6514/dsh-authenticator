import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { messages } from './strings.js'
import { Text, Card, Dial, Icon, Tool, Modal, Passwords, Secret, useT } from './components.jsx'
import { Editor } from './editor.jsx'
import { Problem, check, merge } from './otp.js'
import * as vault from './vault.js'
import css from './style.css'

const seconds = () => Math.floor(Date.now() / 1000)
const feature = 'dsh-totp'
export const inject = ['slots', 'locale']
export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(feature, messages))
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
          <App />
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
  check(file?.size && file.size <= vault.MAX, 'badFile')
  return vault.recover(new Uint8Array(await file.arrayBuffer()), backup)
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
            <button type="button" className="bs-link" onClick={() => open('reset')}>
              {t('forgot')}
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

function Settings({ data, save, open }) {
  const t = useT()
  return (
    <>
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

function App() {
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
    [toast, setToast] = useState(''),
    [now, setNow] = useState(seconds)
  const epoch = useRef(0),
    working = useRef(false),
    last = useRef(Date.now()),
    channel = useRef(),
    timeout = useRef(),
    search = useRef()
  const panel = useRef(),
    data = session?.data
  function notice(text) {
    clearTimeout(timeout.current)
    setToast(text)
    timeout.current = setTimeout(() => setToast(''), 2400)
  }
  function resetFilter() {
    setQuery('')
    setFilter(false)
  }
  function open(page = '', token = null) {
    setModal(page)
    setItem(token)
    report('')
  }
  const lock = useCallback(async (message = '') => {
    const id = ++epoch.current
    clearTimeout(timeout.current)
    working.current = false
    setBusy(false)
    setToast('')
    setLoaded(false)
    setSession(null)
    setFatal('')
    open()
    resetFilter()
    report(message)
    try {
      check(window.isSecureContext && window.crypto?.subtle && window.indexedDB, 'insecure')
      const latest = await vault.load()
      if (epoch.current === id) {
        setRecord(latest)
        setLoaded(true)
      }
    } catch (e) {
      if (epoch.current === id) setFatal(e instanceof Problem ? e.message : 'storage')
    }
  }, [])
  useEffect(() => {
    lock()
    if (window.BroadcastChannel) {
      channel.current = new BroadcastChannel(feature)
      channel.current.onmessage = () => lock('stale')
    }
    const hide = () => lock()
    window.addEventListener('pagehide', hide)
    return () => {
      epoch.current++
      channel.current?.close()
      clearTimeout(timeout.current)
      window.removeEventListener('pagehide', hide)
    }
  }, [lock])
  useEffect(() => {
    if (!data) return
    const expired = () => Date.now() - last.current >= data.idle * 60000 || Date.now() < last.current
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
      if (
        e.key === '/' &&
        !modal &&
        search.current &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      ) {
        e.preventDefault()
        search.current.focus()
      }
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
  }, [data?.idle, modal, lock])
  useEffect(() => {
    if (data) panel.current?.focus({ preventScroll: true })
  }, [!!data])

  async function perform(fn) {
    if (working.current) return
    const id = epoch.current,
      alive = () => epoch.current === id
    working.current = true
    setBusy(true)
    report('')
    try {
      await fn(alive)
    } catch (e) {
      if (!alive()) return
      const message = e instanceof Problem ? e.message : 'fail'
      if (message === 'stale') lock(message)
      else report(message)
    } finally {
      if (alive()) {
        working.current = false
        setBusy(false)
      }
    }
  }
  function enter(keys, data) {
    last.current = Date.now()
    setNow(seconds())
    setSession({ keys, data })
    open()
    resetFilter()
  }
  async function commit(alive, next, keys, message, stay = false) {
    if (!alive()) return
    const saved = await vault.save(record, next, keys)
    if (!alive()) return
    setRecord(saved)
    channel.current?.postMessage('changed')
    if (!session) enter(keys, next)
    else {
      setSession({ keys, data: next })
      if (!stay) open()
    }
    if (message) notice(message)
  }
  function save(next, stay = false) {
    perform((alive) => commit(alive, next, session.keys, stay ? '' : t('done'), stay))
  }
  function submit(e) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget))
    perform(async (alive) => {
      const { password, repeat, current, confirm } = values
      if (modal === 'reset') {
        check(confirm === 'DELETE', 'confirmErase')
        await vault.erase(record)
        if (alive()) {
          channel.current?.postMessage('changed')
          lock()
        }
      } else if (modal === 'restore') {
        if (!session) vault.passwordCheck(password, repeat)
        const list = await readBackup(values),
          base = data || vault.empty,
          items = merge(base.items, list)
        const count = items.length - base.items.length
        check(count > 0, 'duplicate')
        await commit(
          alive,
          { ...base, items },
          session?.keys || (await vault.derive(password)),
          `${t('imported')} ${count}`,
        )
        if (alive()) resetFilter()
      } else if (modal === 'export') {
        vault.passwordCheck(password, repeat)
        await vault.unlock(record, current)
        if (!alive()) return
        const bytes = await vault.backup(data.items, password)
        if (alive()) {
          download(bytes)
          open()
          notice(t('exported'))
        }
      } else if (modal === 'change') {
        vault.passwordCheck(password, repeat)
        await vault.unlock(record, current)
        await commit(alive, data, await vault.derive(password), t('done'))
      } else if (record) {
        const unlocked = await vault.unlock(record, password)
        if (alive()) enter(unlocked.keys, unlocked.data)
      } else {
        vault.passwordCheck(password, repeat)
        await commit(alive, vault.empty, await vault.derive(password))
      }
    })
  }
  function upsert(value) {
    perform(async (alive) => {
      check(!data.items.some((a) => a.secret === value.secret && a.id !== value.id), 'duplicate')
      const items = item ? data.items.map((a) => (a.id === item.id ? value : a)) : [value, ...data.items]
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
  const shown = data?.items
    .filter(
      (a) =>
        (!filter || a.pinned) &&
        `${a.issuer} ${a.account}`.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        `${a.issuer} ${a.account}`.localeCompare(`${b.issuer} ${b.account}`),
    )
  const modalAction = { reset: 'erase', change: 'save', export: 'download', restore: 'merge' }
  return (
    <>
      {busy && !modal && <progress aria-label={t('busy')} />}
      {!data ? (
        <Gate existing={!!record} submit={submit} open={open} busy={busy} error={!modal && error} />
      ) : (
        <div ref={panel} tabIndex={-1} className="bs-content">
          <header className="bs-line">
            <div className="bs-title">
              <h1>{t('title')}</h1>
              <small>
                <Icon name="lock" size={13} />
                {t('local')}
              </small>
            </div>
            {!!data.items.length && (
              <Tool
                name={data.masked ? 'hide' : 'eye'}
                label={t(data.masked ? 'show' : 'hide')}
                onClick={() => save({ ...data, masked: !data.masked }, true)}
              />
            )}
            <Tool name="lock" label={t('lock')} onClick={() => lock()} />
            <Tool name="settings" label={t('settings')} onClick={() => open('settings')} />
            {!!data.items.length && (
              <button className="bs-primary" onClick={() => open('add')}>
                <Icon name="plus" />
                {t('add')}
              </button>
            )}
          </header>
          {!modal && <Alert message={error} />}
          {data.items.length ? (
            <>
              <div className="bs-line bs-searchbar">
                <div className="bs-search">
                  <Icon name="search" />
                  <input
                    ref={search}
                    aria-label={t('search')}
                    placeholder={t('search')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query ? (
                    <Tool name="close" label={t('clear')} onClick={() => setQuery('')} />
                  ) : (
                    <kbd>/</kbd>
                  )}
                </div>
                <div className="bs-tabs">
                  {['all', 'pinned'].map((key, i) => (
                    <button key={key} aria-pressed={filter === !!i} onClick={() => setFilter(!!i)}>
                      {t(key)} {data.items.filter((a) => !i || a.pinned).length}
                    </button>
                  ))}
                </div>
              </div>
              {shown.length ? (
                <>
                  <div className="bs-grid">
                    {shown.map((a) => (
                      <Card
                        key={a.id}
                        item={a}
                        mask={data.masked}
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
        </div>
      )}
      {modal && (
        <Modal key={modal} title={t(modal)} close={() => open()} busy={busy}>
          {modal === 'settings' && (
            <Settings data={data} save={(next) => save(next, true)} open={open} />
          )}
          {['edit', 'add'].includes(modal) && (
            <Editor item={item} submit={upsert} report={report} remove={() => open('remove', item)} />
          )}
          {modal === 'remove' && (
            <>
              <strong>
                {item.issuer} {item.account}
              </strong>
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
                  <p>{t(session ? 'importHelp' : 'firstRestore')}</p>
                  <BackupFields />
                  {!session && <Passwords label="newPass" />}
                </>
              )}
              <button type="submit" className={modal === 'reset' ? 'bs-danger' : 'bs-primary'}>
                {t(modalAction[modal])}
              </button>
            </form>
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
