import { LAYOUTS, SORTS } from './catalog.js'

export function preferencesOf(data) {
  return {
    layout: LAYOUTS.includes(data?.layout) ? data.layout : 'cards',
    sort: SORTS.includes(data?.sort) ? data.sort : 'name',
  }
}

export function withPreferences(data, patch) {
  return { ...data, ...preferencesOf(data), ...patch }
}
