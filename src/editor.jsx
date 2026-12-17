import React, { useEffect, useRef, useState } from 'react'
import { decodePixels } from './qr.js'
import { defaults, parseURI, validate, check, Problem } from './otp.js'
import { Icon, Secret, useT } from './components.jsx'

function decodeImage(source, w, h) {
  const scale = Math.min(1, 1600 / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return decodePixels(image)
}

function Scanner({ accept, report }) {
  const t = useT(),
    video = useRef(),
    [camera, setCamera] = useState(false),
    [working, setWorking] = useState(false)
  const callbacks = useRef({ accept, report }),
    live = useRef(false)
  callbacks.current = { accept, report }
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  async function read(file) {
    if (!file || working) return
    setWorking(true)
    report('')
    let image
    try {
      check(
        ['image/png', 'image/jpeg', 'image/webp'].includes(file.type) && file.size <= 8 * 1024 * 1024,
        'badImage',
      )
      image = await createImageBitmap(file)
      if (!live.current) return
      const value = decodeImage(image, image.width, image.height)
      check(value, 'unreadable')
      accept(value)
    } catch (e) {
      if (live.current) report(e instanceof Problem ? e.message : 'unreadable')
    } finally {
      image?.close()
      if (live.current) setWorking(false)
    }
  }
  useEffect(() => {
    if (camera) return
    const paste = (e) => {
      const file = e.clipboardData?.files[0]
      if (file) {
        e.preventDefault()
        e.stopPropagation()
        read(file)
      }
    }
    document.addEventListener('paste', paste, true)
    return () => document.removeEventListener('paste', paste, true)
  })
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
      function tick() {
        if (closed) return
        try {
          const text = v.readyState >= 2 && decodeImage(v, v.videoWidth, v.videoHeight)
          if (text) {
            stop()
            setCamera(false)
            callbacks.current.accept(text)
          } else timer = setTimeout(tick, 225)
        } catch {
          fail()
        }
      }
      tick()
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
          {working && <progress />}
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

export function Editor({ item, submit, remove, report }) {
  const t = useT(),
    [mode, setMode] = useState('manual'),
    [parsed, setParsed] = useState(null)
  const [candidate, setCandidate] = useState(null),
    [draft, setDraft] = useState(null),
    [uri, setUri] = useState('')
  const initial = item || draft || parsed || defaults
  function switchTo(next) {
    if (next === mode) return
    setCandidate(null)
    report('')
    setMode(next)
  }
  function review(value) {
    setParsed(value)
    setDraft(null)
    setCandidate(null)
    setUri('')
    setMode('manual')
    report('')
  }
  function accept(text) {
    try {
      const value = parseURI(text)
      if (draft || parsed) {
        setCandidate(value)
        report('')
      } else review(value)
    } catch (e) {
      report(e instanceof Problem ? e.message : 'badURI')
    }
  }
  function handle(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (mode === 'link') return accept(data.uri)
    try {
      const value = validate({
        ...data,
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
        <div className="bs-tabs">
          {['manual', 'scan', 'link'].map((k) => (
            <button key={k} aria-pressed={mode === k} onClick={() => switchTo(k)}>
              {t(k)}
            </button>
          ))}
        </div>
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
        <Scanner accept={accept} report={report} />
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
                <input
                  name="note"
                  maxLength={80}
                  defaultValue={initial.note || ''}
                  placeholder={t('noteExample')}
                />
              </label>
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
