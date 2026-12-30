import React, { useEffect, useRef, useState } from 'react'
import { createQrDecoder, readImagePixels } from './qr.js'
import { defaults, parseURI, validate, check, Problem } from './otp.js'
import { Icon, Secret, useT } from './components.jsx'
import { clipboardImage } from './clipboard.js'
import { qrKind } from './qr-content.js'

const ICON_CHOICES = [
  ['code', 'iconCode'],
  ['cloud', 'iconCloud'],
  ['mail', 'iconMail'],
  ['chat', 'iconChat'],
  ['server', 'iconServer'],
  ['database', 'iconDatabase'],
  ['shield', 'iconShield'],
  ['wallet', 'iconWallet'],
  ['globe', 'iconGlobe'],
  ['terminal', 'iconTerminal'],
]
const TONE_CHOICES = [
  [0, 'tone1'],
  [1, 'tone2'],
  [2, 'tone3'],
  [3, 'tone4'],
  [4, 'tone5'],
  [5, 'tone6'],
]

function Scanner({ accept, report, pastedFile, onPasted }) {
  const t = useT(),
    video = useRef(),
    decoder = useRef(null),
    [camera, setCamera] = useState(false),
    [working, setWorking] = useState(false)
  const callbacks = useRef({ accept, report }),
    live = useRef(false),
    run = useRef(0),
    workingRef = useRef(false)
  callbacks.current = { accept, report }
  function setWork(next) {
    workingRef.current = next
    if (live.current) setWorking(next)
  }
  function cancelRead() {
    run.current++
    decoder.current?.cancelPending()
    report('')
    setWork(false)
  }
  useEffect(() => {
    decoder.current = createQrDecoder()
    return () => {
      decoder.current?.dispose()
      decoder.current = null
    }
  }, [])
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  async function read(file) {
    if (!file || workingRef.current) return
    const id = ++run.current
    setWork(true)
    report('')
    let image
    try {
      check(
        ['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && file.size <= 8 * 1024 * 1024,
        'badImage',
      )
      image = await createImageBitmap(file)
      if (!live.current || id !== run.current) return
      const pixels = readImagePixels(image, image.width, image.height)
      image.close()
      image = null
      const value = await decoder.current?.decode(pixels, { robust: true, timeoutMs: 6000 })
      if (!live.current || id !== run.current) return
      check(value, 'unreadable')
      accept(value)
    } catch (e) {
      if (live.current && id === run.current) report(e instanceof Problem ? e.message : 'unreadable')
    } finally {
      image?.close()
      if (live.current && id === run.current) setWork(false)
    }
  }
  useEffect(() => {
    if (!pastedFile) return
    onPasted?.()
    setCamera(false)
    read(pastedFile)
  }, [pastedFile])
  useEffect(() => {
    if (!camera) return
    let closed = false,
      stream,
      timer
    function stop() {
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
    function fail() {
      stop()
      if (!closed) {
        setCamera(false)
        callbacks.current.report('cameraError')
      }
    }
    async function start() {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (closed) return stop()
      const v = video.current
      v.srcObject = stream
      await v.play()
      async function tick() {
        if (closed) return
        try {
          let text = null
          if (v.readyState >= 2 && v.videoWidth > 0) {
            const pixels = readImagePixels(v, v.videoWidth, v.videoHeight)
            text = await decoder.current?.decode(pixels, { timeoutMs: 1500 })
            if (closed) return
          }
          if (text) {
            stop()
            setCamera(false)
            callbacks.current.accept(text)
          } else timer = setTimeout(() => tick().catch(fail), 225)
        } catch {
          fail()
        }
      }
      tick().catch(fail)
    }
    const hide = () => {
      if (document.hidden) setCamera(false)
    }
    document.addEventListener('visibilitychange', hide)
    start().catch(fail)
    return () => {
      closed = true
      stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [camera])
  return (
    <>
      {camera ? (
        <video ref={video} muted playsInline />
      ) : (
        <>
          <label
            className="bs-drop"
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
            }}
            onDrop={(e) => {
              e.preventDefault()
              e.stopPropagation()
              read(e.dataTransfer.files[0])
            }}
          >
            <input
              type="file"
              disabled={working}
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                read(e.target.files[0])
                e.target.value = ''
              }}
            />
            <Icon name="qr" size={38} />
            {t(working ? 'busy' : 'drop')}
            <small>{t('imgHint')}</small>
          </label>
          {working && (
            <div className="bs-line">
              <progress aria-label={t('busy')} />
              <button type="button" onClick={cancelRead}>
                {t('cancel')}
              </button>
            </div>
          )}
        </>
      )}
      <button
        type="button"
        disabled={working}
        onClick={() => {
          report('')
          setCamera(!camera)
        }}
      >
        <Icon name="camera" />
        {t(camera ? 'stop' : 'camera')}
      </button>
    </>
  )
}

export function Editor({ item, submit, remove, report, groupHints = [] }) {
  const t = useT(),
    [mode, setMode] = useState('manual'),
    [parsed, setParsed] = useState(null)
  const [candidate, setCandidate] = useState(null),
    [draft, setDraft] = useState(null),
    [uri, setUri] = useState(''),
    [pastedFile, setPastedFile] = useState(null)
  const initial = item || draft || parsed || defaults
  const toneValue = initial.tone === undefined ? 'auto' : String(initial.tone)
  function switchTo(next) {
    if (next === mode) return
    setCandidate(null)
    report('')
    setMode(next)
  }
  useEffect(() => {
    if (item) return
    const paste = (e) => {
      const file = clipboardImage(e.clipboardData)
      if (!file) return
      e.preventDefault()
      e.stopPropagation()
      report('')
      setCandidate(null)
      setMode('scan')
      setPastedFile(file)
    }
    document.addEventListener('paste', paste, true)
    return () => document.removeEventListener('paste', paste, true)
  }, [item])
  function review(value) {
    setParsed(value)
    setDraft(null)
    setCandidate(null)
    setUri('')
    setMode('manual')
    report('')
  }
  function accept(text, fromQr = false) {
    if (fromQr && qrKind(text) === 'passkey') {
      report('passkeyQr')
      return
    }
    try {
      const value = parseURI(text)
      if (draft || parsed) {
        setCandidate(value)
        report('')
      } else review(value)
    } catch (e) {
      const message = e instanceof Problem ? e.message : 'badURI'
      report(fromQr && message === 'badURI' ? 'qrNotTotp' : message)
    }
  }
  function handle(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (mode === 'link') return accept(data.uri)
    try {
      const tone = data.tone === 'auto' ? undefined : Number(data.tone)
      const value = validate({
        ...data,
        group: data.group || undefined,
        icon: data.icon === 'auto' ? undefined : data.icon,
        tone,
        secret: item?.secret ?? data.secret,
        period: Number(data.period),
        digits: Number(data.digits),
        pinned: initial.pinned,
      })
      submit({ ...value, id: item?.id || crypto.randomUUID() })
    } catch (e) {
      report(e instanceof Problem ? e.message : 'fail')
    }
  }
  return (
    <>
      {!item && (
        <>
          <div className="bs-tabs">
            {['manual', 'scan', 'link'].map((k) => (
              <button key={k} aria-pressed={mode === k} onClick={() => switchTo(k)}>
                {t(k)}
              </button>
            ))}
          </div>
          <small>{t('pasteHint')}</small>
        </>
      )}
      {candidate ? (
        <>
          <strong>
            {candidate.issuer} {candidate.account}
          </strong>
          <p>{t('draftWarning')}</p>
          <div className="bs-line">
            <button onClick={() => switchTo('manual')}>{t('keepDraft')}</button>
            <button className="bs-primary" onClick={() => review(candidate)}>
              {t('replaceDraft')}
            </button>
          </div>
        </>
      ) : mode === 'scan' ? (
        <Scanner
          accept={(text) => accept(text, true)}
          report={report}
          pastedFile={pastedFile}
          onPasted={() => setPastedFile(null)}
        />
      ) : (
        <form
          key={mode}
          className="bs-stack"
          onSubmit={handle}
          autoComplete="off"
          onChange={(e) => {
            if (item) return
            if (mode === 'link') setUri(e.target.value)
            else setDraft(Object.fromEntries(new FormData(e.currentTarget)))
          }}
        >
          {mode === 'link' ? (
            <>
              <Secret
                name="uri"
                label={t('uri')}
                defaultValue={uri}
                placeholder="otpauth://totp/…"
                maxLength={4096}
              />
              <button className="bs-primary">{t('parse')}</button>
            </>
          ) : (
            <>
              {parsed && <p>{t('review')}</p>}
              <label>
                {t('issuer')}
                <input name="issuer" maxLength={80} defaultValue={initial.issuer} placeholder="GitHub" />
              </label>
              <label>
                {t('account')}
                <input
                  name="account"
                  maxLength={80}
                  defaultValue={initial.account}
                  placeholder="name@example.com"
                />
              </label>
              <label>
                {t('note')}
                <textarea
                  name="note"
                  maxLength={200}
                  rows={2}
                  defaultValue={initial.note || ''}
                  placeholder={t('noteExample')}
                />
              </label>
              <div className="bs-appearance">
                <label>
                  {t('group')}
                  <input
                    name="group"
                    list="bs-group-options"
                    maxLength={24}
                    defaultValue={initial.group || ''}
                    placeholder={t('groupExample')}
                  />
                </label>
                <label>
                  {t('icon')}
                  <select name="icon" defaultValue={initial.icon || 'auto'}>
                    <option value="auto">{t('iconAuto')}</option>
                    {ICON_CHOICES.map(([value, key]) => (
                      <option key={value} value={value}>
                        {t(key)}
                      </option>
                    ))}
                  </select>
                </label>
                <datalist id="bs-group-options">
                  {[...new Set(groupHints)].map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <fieldset className="bs-tones">
                  <legend>{t('tone')}</legend>
                  <div className="bs-toneRow">
                    <label className="bs-toneOption bs-toneAuto" title={t('toneAuto')}>
                      <input
                        type="radio"
                        name="tone"
                        value="auto"
                        defaultChecked={toneValue === 'auto'}
                      />
                      <span className="bs-toneAutoLabel">{t('toneAuto')}</span>
                    </label>
                    {TONE_CHOICES.map(([value, key]) => (
                      <label key={key} className={`bs-toneOption bs-tone${value}`} title={t(key)}>
                        <input
                          type="radio"
                          name="tone"
                          value={String(value)}
                          defaultChecked={toneValue === String(value)}
                        />
                        <span className="bs-dot" aria-hidden="true" />
                        <span className="bs-sr">{t(key)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              {item ? (
                <small>{t('keep')}</small>
              ) : (
                <Secret
                  name="secret"
                  label={t('secret')}
                  maxLength={1024}
                  defaultValue={initial.secret}
                  placeholder="A–Z, 2–7"
                />
              )}
              <details open={!!parsed || !!item}>
                <summary>{t('advanced')}</summary>
                <div className="bs-params">
                  <label>
                    {t('algorithm')}
                    <select name="algorithm" defaultValue={initial.algorithm}>
                      {['SHA1', 'SHA256', 'SHA512'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t('digits')}
                    <select name="digits" defaultValue={initial.digits}>
                      {[6, 7, 8].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t('period')}
                    <input
                      required
                      name="period"
                      type="number"
                      min={5}
                      max={300}
                      defaultValue={initial.period}
                    />
                  </label>
                </div>
              </details>
              <div className="bs-line">
                {item && (
                  <button type="button" className="bs-link bs-danger" onClick={remove}>
                    {t('remove')}
                  </button>
                )}
                <button type="submit" className="bs-primary">
                  {t('save')}
                </button>
              </div>
            </>
          )}
        </form>
      )}
    </>
  )
}
