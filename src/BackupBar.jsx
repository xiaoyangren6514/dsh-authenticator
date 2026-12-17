import React from 'react'
import { backupStatus } from './inventory.js'
import { Icon, useT } from './components.jsx'

export function formatBackupTime(at, locale) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat(locale.startsWith('zh') ? 'zh-CN' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

export function backupLabel(data, t, locale) {
  const status = backupStatus(data)
  if (status.state === 'current') {
    return {
      status,
      title: `${t('backupCurrent')} · ${formatBackupTime(status.at, locale)}`,
      detail: t('backupCurrentHelp'),
    }
  }
  if (status.state === 'stale') {
    return {
      status,
      title: `${t('backupStale')} · ${t('lastBackup')} ${formatBackupTime(status.at, locale)}`,
      detail: t('backupStaleHelp'),
    }
  }
  return { status, title: t('backupNever'), detail: t('backupNeverHelp') }
}

export function BackupBar({ data, locale, onExport }) {
  const t = useT(),
    copy = backupLabel(data, t, locale)
  if (copy.status.state === 'empty') return null
  return (
    <footer className="bs-backupBar" data-state={copy.status.state}>
      <span className="bs-backupIcon" aria-hidden="true">
        <Icon name={copy.status.state === 'current' ? 'check' : 'download'} size={17} />
      </span>
      <div className="bs-backupCopy">
        <strong>{copy.title}</strong>
        <small>{copy.detail}</small>
      </div>
      <button type="button" onClick={onExport}>
        <Icon name="download" />
        {t('export')}
      </button>
    </footer>
  )
}
