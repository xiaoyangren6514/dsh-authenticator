import React, { useEffect, useMemo, useState } from 'react'
import { badges, canMove, manualOrder, moveAccount, previewRestore, sameNames } from './accounts.js'
import { Icon, Passwords, useT } from './components.jsx'
import { totp, secondsLeft } from './otp.js'

function identityLabel(row, badge = row.note) {
  return [row.issuer, row.account, row.group, badge].filter(Boolean).join(' · ')
}

export function Identity({ row, badge }) {
  const t = useT()
  return (
    <span>
      <strong>{identityLabel(row, badge)}</strong>
      <small>
        {row.algorithm} · {row.digits} {t('digits')} · {row.period}s
        {row.pinned ? ` · ${t('pinned')}` : ''}
      </small>
    </span>
  )
}

function Proof({ row, now, masked }) {
  const t = useT(),
    [result, set] = useState(null),
    [show, setShow] = useState(!masked)
  const frame = Math.floor(now / row.period)
  useEffect(() => {
    if (!show) return
    let active = true
    totp(row, frame * row.period)
      .then((code) => {
        if (active) set({ frame, code })
      })
      .catch(() => {
        if (active) set({ frame, error: true })
      })
    return () => {
      active = false
    }
  }, [show, frame, row])
  return (
    <div className="bs-proof">
      {show && result?.error ? (
        <span role="alert">{t('clockError')}</span>
      ) : (
        <output>{show && result?.frame === frame ? result.code : '•'.repeat(row.digits)}</output>
      )}
      <span>{secondsLeft(row.period, now)}s</span>
      <button type="button" onClick={() => setShow(!show)}>
        {t(show ? 'hide' : 'show')}
      </button>
    </div>
  )
}

export function NameReview({ items, candidate, save, now, masked, cancel }) {
  const t = useT(),
    [replaceId, setTarget] = useState('')
  const matches = sameNames(items, candidate),
    labels = badges(items)
  const editing = items.some((a) => a.id === candidate.id)
  return (
    <form
      className="bs-stack"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        save({ replaceId, note: fields.get('note'), verified: fields.has('verified') })
      }}
    >
      <p>{t('sameNameHelp')}</p>
      <Identity row={candidate} />
      <div className="bs-preview">
        {matches.map((row) => (
          <section key={row.id}>
            <Identity row={row} badge={labels.get(row.id)} />
          </section>
        ))}
      </div>
      {!editing && (
        <label>
          {t('action')}
          <select value={replaceId} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{t('keepBoth')}</option>
            {matches.map((row) => (
              <option key={row.id} value={row.id}>
                {t('replaceKey')} · {labels.get(row.id) || row.issuer || row.account}
              </option>
            ))}
          </select>
        </label>
      )}
      {replaceId ? (
        <section key={replaceId} className="bs-stack bs-confirm">
          <p>{t('verifyHint')}</p>
          <Proof row={candidate} now={now} masked={masked} />
          <label className="bs-choice">
            <input type="checkbox" name="verified" required />
            {t('verifyNew')}
          </label>
        </section>
      ) : (
        <label>
          {t('distinctNote')}
          <textarea name="note" maxLength={200} rows={2} defaultValue={candidate.note || ''} required />
        </label>
      )}
      <div className="bs-line">
        <button type="button" onClick={cancel}>
          {t('cancel')}
        </button>
        <button className={replaceId ? 'bs-danger' : 'bs-primary'}>
          {t(replaceId ? 'replaceKey' : 'save')}
        </button>
      </div>
    </form>
  )
}

export function RestoreReview({ plan, locked, replace, submit, cancel }) {
  const t = useT(),
    [choices, setChoices] = useState({})
  const result = useMemo(() => previewRestore(plan, choices), [plan, choices])
  const labels = useMemo(() => badges(result.items), [result])
  const changed = plan.added + result.updated
  return (
    <form
      autoComplete="off"
      className="bs-stack"
      onSubmit={(e) => {
        e.preventDefault()
        submit(choices, new FormData(e.currentTarget))
      }}
    >
      <p>
        {t('verifiedBackup')} · {t('added')} {plan.added} · {t('skipped')} {plan.duplicates} ·{' '}
        {t('variants')} {plan.conflicts}
      </p>
      {(plan.scope?.kind === 'partial' || plan.scope?.kind === 'volume') && (
        <div className="bs-scopeNote" data-scope={plan.scope.kind} role="note">
          <strong>{t(plan.scope.kind === 'partial' ? 'scopePartial' : 'scopeVolume')}</strong>
          <p>{t(plan.scope.kind === 'partial' ? 'scopePartialHelp' : 'scopeVolumeHelp')}</p>
          {plan.scope.kind === 'partial' ? (
            <small>
              {t('scopeMissingLabel')}: {plan.scope.missingTokens}
            </small>
          ) : (
            <small>
              {t('volumeLabel')}: {plan.scope.volumeIndex} / {plan.scope.volumeCount}
            </small>
          )}
        </div>
      )}
      {plan.notes?.appearanceItems > 0 && (
        <p className="bs-appearanceNote" role="status">
          {t('appearanceFallbackNote', { count: plan.notes.appearanceItems })}
        </p>
      )}
      {plan.notes?.textFallbackItems > 0 && (
        <p className="bs-appearanceNote" role="status">
          {t('legacyTextNote', { count: plan.notes.textFallbackItems })}
        </p>
      )}
      {plan.conflicts > 0 && <p>{t('chooseVariant')}</p>}
      {plan.rows.length > 0 ? (
        <div className="bs-preview">
          {plan.rows.map(({ current, options }, i) => (
            <section key={i}>
              {options.length === 1 ? (
                <Identity row={options[0]} badge={labels.get(options[0].id)} />
              ) : (
                options.map((row, j) => (
                  <label key={row.id} className="bs-choice">
                    <input
                      type="radio"
                      required
                      name={`variant-${i}`}
                      checked={choices[i] === j}
                      onChange={() => setChoices({ ...choices, [i]: j })}
                    />
                    <span>
                      <small>{t(row === current ? 'localVersion' : 'backupVersion')}</small>
                      <Identity row={row} />
                    </span>
                  </label>
                ))
              )}
            </section>
          ))}
        </div>
      ) : (
        <p>{t('noChanges')}</p>
      )}
      {result.collisions.length > 0 && (
        <section className="bs-stack bs-confirm">
          <div className="bs-preview">
            {result.collisions.map((row) => (
              <Identity key={row.id} row={row} badge={labels.get(row.id)} />
            ))}
          </div>
          <label className="bs-choice">
            <input type="checkbox" key={JSON.stringify(choices)} required name="names" />
            {t('confirmNames')}
          </label>
        </section>
      )}
      {locked && <Passwords label="newPass" />}
      {replace && (
        <label className="bs-choice bs-confirm">
          <input type="checkbox" name="replace" required />
          {t('replaceWarning')}
        </label>
      )}
      <div className="bs-line">
        <button type="button" onClick={cancel}>
          {t('cancel')}
        </button>
        <button
          disabled={!!result.unresolved || !changed}
          className={replace ? 'bs-danger' : 'bs-primary'}
        >
          {t(replace ? 'replaceVault' : locked ? 'restore' : 'merge')}
        </button>
      </div>
    </form>
  )
}

export function OrderDialog({ items, onSave, cancel }) {
  const t = useT(),
    [initial] = useState(() => manualOrder(items)),
    [draft, setDraft] = useState(initial),
    labels = useMemo(() => badges(draft), [draft])
  const changed = draft.some((row, index) => row.id !== initial[index]?.id)
  return (
    <div className="bs-stack">
      <p>{t('orderHelp')}</p>
      <ol className="bs-orderList">
        {draft.map((row) => (
          <li key={row.id}>
            <Identity row={row} badge={labels.get(row.id)} />
            <span className="bs-orderActions">
              <button
                type="button"
                className="bs-tool"
                aria-label={`${t('moveUp')} ${identityLabel(row, labels.get(row.id))}`}
                title={t('moveUp')}
                disabled={!canMove(draft, row.id, -1)}
                onClick={() => setDraft(moveAccount(draft, row.id, -1))}
              >
                <Icon name="up" />
              </button>
              <button
                type="button"
                className="bs-tool"
                aria-label={`${t('moveDown')} ${identityLabel(row, labels.get(row.id))}`}
                title={t('moveDown')}
                disabled={!canMove(draft, row.id, 1)}
                onClick={() => setDraft(moveAccount(draft, row.id, 1))}
              >
                <Icon name="down" />
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="bs-line">
        <button type="button" onClick={cancel}>
          {t('cancel')}
        </button>
        <button type="button" className="bs-primary" disabled={!changed} onClick={() => onSave(draft)}>
          {t('saveOrder')}
        </button>
      </div>
    </div>
  )
}
