/**
 * Bookmark Later – pure, browser-independent logic.
 *
 * Used by the extension pages (popup, dashboard, background worker) and by
 * the Node test suite. Nothing in this file touches chrome.* APIs or the DOM.
 */
import { suggestTitleFromUrl } from './utils.js'
import { fuzzyScore } from './search.js'

const HOUR_MS = 60 * 60 * 1000

export const REMINDER_PRESETS = [
  { value: 'now', label: 'Save now' },
  { value: '1h', label: 'Remind me in 1 hour' },
  { value: 'tomorrow', label: 'Remind me tomorrow (9:00)' },
  { value: 'custom', label: 'Choose a custom date and time' },
]

/**
 * Only regular web pages can be saved. Browser pages (chrome://, edge://,
 * about:, chrome-extension://, file://, …) and empty URLs are rejected.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isBookmarkableUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Normalize a URL for duplicate detection. Protocol and host are compared
 * case-insensitively, a leading "www." and a trailing slash on the path are
 * ignored, and the query string and hash keep their case (video IDs and tokens
 * are case-sensitive).
 *
 * @param {string} url
 * @returns {string}
 */
export function normalizeUrl(url) {
  try {
    const u = new URL(String(url).trim())
    const path = u.pathname.replace(/\/+$/, '')
    const host = u.host.toLowerCase().replace(/^www\./, '')
    return `${u.protocol}//${host}${path}${u.search}${u.hash}`
  } catch {
    return String(url).trim().toLowerCase()
  }
}

/**
 * Short, readable form of a URL for display (host + path + query).
 *
 * @param {string} url
 * @returns {string}
 */
export function readableUrl(url) {
  try {
    const u = new URL(url)
    const rest = `${u.pathname === '/' ? '' : u.pathname}${u.search}`
    return `${u.host}${rest}`
  } catch {
    return String(url)
  }
}

/**
 * Return a usable favicon URL from a tab, or an empty string.
 * Only http(s) and data:image icons are kept. No external favicon service
 * is called, so no browsing data leaves the machine.
 *
 * @param {Object} tab
 * @returns {string}
 */
export function pickFavicon(tab) {
  const icon = typeof tab?.favIconUrl === 'string' ? tab.favIconUrl.trim() : ''
  if (/^https?:\/\//i.test(icon) || /^data:image\//i.test(icon)) return icon
  return ''
}

/**
 * Convert a reminder preset (or custom date/time value) into a timestamp.
 *
 * @param {string} preset - 'now' | '1h' | 'tomorrow' | 'custom'
 * @param {number} [now] - Current time in ms
 * @param {string} [customValue] - Value from an <input type="datetime-local">
 * @returns {{ok: boolean, reminderAt?: number|null, error?: string}}
 */
export function computeReminderTime(preset, now = Date.now(), customValue = '') {
  switch (preset || 'now') {
    case 'now':
      return { ok: true, reminderAt: null }
    case '1h':
      return { ok: true, reminderAt: now + HOUR_MS }
    case 'tomorrow': {
      const date = new Date(now)
      date.setDate(date.getDate() + 1)
      date.setHours(9, 0, 0, 0)
      return { ok: true, reminderAt: date.getTime() }
    }
    case 'custom': {
      if (!customValue) {
        return { ok: false, error: 'Choose a date and time for the reminder.' }
      }
      const ms = new Date(customValue).getTime()
      if (Number.isNaN(ms)) {
        return { ok: false, error: 'That date and time is not valid.' }
      }
      if (ms <= now) {
        return { ok: false, error: 'Reminder time is in the past. Pick a future time, or choose Save now.' }
      }
      return { ok: true, reminderAt: ms }
    }
    default:
      return { ok: false, error: 'Unknown reminder choice.' }
  }
}

/**
 * Build a saved-tab record from a browser tab snapshot.
 *
 * @param {Object} tab - { url, title, favIconUrl }
 * @param {Object} [options] - { notes, reminderAt, now, id }
 * @returns {Object} Bookmark Later record
 */
export function createSavedTab(tab, { notes = '', reminderAt = null, now = Date.now(), id } = {}) {
  const url = String(tab?.url || '').trim()
  const title = String(tab?.title || '').trim() || suggestTitleFromUrl(url)
  return {
    id: id || `later-${now}-${Math.random().toString(36).slice(2, 9)}`,
    url,
    title,
    favicon: pickFavicon(tab),
    createdAt: now,
    notes: String(notes || '').trim(),
    reminderAt: reminderAt ?? null,
    reminderNotified: false,
    completed: false,
    completedAt: null,
  }
}

/**
 * Save a tab snapshot into the bookmark list.
 *
 * Duplicate URLs do not create a second entry. If the new save has notes or a
 * reminder, the existing entry is updated instead; otherwise the result is
 * 'duplicate' and nothing changes.
 *
 * @param {Array} bookmarks
 * @param {Object} tab - { url, title, favIconUrl }
 * @param {Object} [options] - { notes, reminderAt, now }
 * @returns {{bookmarks: Array, result: {status: string, bookmark?: Object, error?: string}}}
 */
export function saveTabToBookmarks(bookmarks, tab, options = {}) {
  const url = String(tab?.url || '').trim()
  const list = Array.isArray(bookmarks) ? bookmarks : []

  if (!isBookmarkableUrl(url)) {
    return {
      bookmarks: list,
      result: { status: 'ineligible', url, title: String(tab?.title || ''), error: 'This page cannot be bookmarked.' },
    }
  }

  const now = options.now ?? Date.now()
  const notes = String(options.notes || '').trim()
  const reminderAt = options.reminderAt ?? null
  const normalized = normalizeUrl(url)
  const index = list.findIndex((b) => normalizeUrl(b.url) === normalized)

  if (index !== -1) {
    const existing = list[index]
    const next = { ...existing }
    let changed = false

    if (notes && notes !== (existing.notes || '')) {
      next.notes = notes
      changed = true
    }
    if (reminderAt && reminderAt !== existing.reminderAt) {
      next.reminderAt = reminderAt
      next.reminderNotified = false
      next.reminderNotifiedAt = null
      // A new reminder reopens a done tab so the reminder can fire.
      next.completed = false
      next.completedAt = null
      changed = true
    }
    if (!existing.title && String(tab?.title || '').trim()) {
      next.title = String(tab.title).trim()
      changed = true
    }
    if (!existing.favicon && pickFavicon(tab)) {
      next.favicon = pickFavicon(tab)
      changed = true
    }

    if (!changed) {
      return { bookmarks: list, result: { status: 'duplicate', bookmark: existing } }
    }

    const copy = list.slice()
    copy[index] = next
    return { bookmarks: copy, result: { status: 'updated', bookmark: next } }
  }

  const bookmark = createSavedTab(tab, { notes, reminderAt, now })
  return { bookmarks: [bookmark, ...list], result: { status: 'created', bookmark } }
}

/**
 * Update one saved tab. Supported changes: title, notes, reminderAt, completed.
 * Changing the reminder clears the "already notified" flag so it fires again.
 *
 * @param {Array} bookmarks
 * @param {string} id
 * @param {Object} changes
 * @param {number} [now]
 * @returns {{bookmarks: Array, updated: Object|null}}
 */
export function updateBookmark(bookmarks, id, changes = {}, now = Date.now()) {
  const list = Array.isArray(bookmarks) ? bookmarks : []
  const index = list.findIndex((b) => b.id === id)
  if (index === -1) return { bookmarks: list, updated: null }

  const existing = list[index]
  const next = { ...existing }

  if (typeof changes.title === 'string') {
    next.title = changes.title.trim() || suggestTitleFromUrl(existing.url)
  }
  if (typeof changes.notes === 'string') {
    next.notes = changes.notes.trim()
  }
  if (Object.prototype.hasOwnProperty.call(changes, 'reminderAt')) {
    next.reminderAt = changes.reminderAt ?? null
    next.reminderNotified = false
    next.reminderNotifiedAt = null
  }
  if (typeof changes.completed === 'boolean') {
    next.completed = changes.completed
    next.completedAt = changes.completed ? now : null
  }

  const copy = list.slice()
  copy[index] = next
  return { bookmarks: copy, updated: next }
}

/**
 * Remove one saved tab. Returns a new array.
 */
export function deleteBookmark(bookmarks, id) {
  return (Array.isArray(bookmarks) ? bookmarks : []).filter((b) => b.id !== id)
}

/**
 * Reminders that are due and were not shown yet.
 * Completed tabs and already-notified tabs are skipped, so overdue reminders
 * fire once (for example after the browser was closed) and never twice.
 *
 * @param {Array} bookmarks
 * @param {number} now
 * @returns {Array}
 */
export function dueReminders(bookmarks, now = Date.now()) {
  return (Array.isArray(bookmarks) ? bookmarks : []).filter(
    (b) => b.reminderAt != null && b.reminderAt <= now && !b.completed && !b.reminderNotified
  )
}

/**
 * Mark reminders as shown. Returns a new array.
 */
export function markReminderNotified(bookmarks, ids, now = Date.now()) {
  const set = ids instanceof Set ? ids : new Set(ids)
  return (Array.isArray(bookmarks) ? bookmarks : []).map((b) =>
    set.has(b.id) ? { ...b, reminderNotified: true, reminderNotifiedAt: now } : b
  )
}

/**
 * Active (not completed) saved tabs that still have a reminder to show, soonest
 * first. A reminder that was already shown and is past due is hidden, so the
 * dashboard list stays clean after the notification fires.
 */
export function upcomingReminders(bookmarks, now = Date.now()) {
  return (Array.isArray(bookmarks) ? bookmarks : [])
    .filter(
      (b) =>
        b.reminderAt != null &&
        !b.completed &&
        !(b.reminderNotified && b.reminderAt <= now)
    )
    .sort((a, b) => a.reminderAt - b.reminderAt)
}

/**
 * Search, filter and sort saved tabs for the dashboard.
 *
 * @param {Array} bookmarks
 * @param {Object} [options] - { query, status: 'all'|'active'|'completed', sort: 'newest'|'oldest'|'title'|'reminder' }
 * @returns {Array}
 */
export function filterAndSortBookmarks(bookmarks, { query = '', status = 'all', sort = 'newest' } = {}) {
  const needle = String(query || '').trim()

  const filtered = (Array.isArray(bookmarks) ? bookmarks : []).filter((b) => {
    if (status === 'active' && b.completed) return false
    if (status === 'completed' && !b.completed) return false
    if (!needle) return true
    const haystack = `${b.title || ''}\n${b.url || ''}\n${b.notes || ''}`
    return fuzzyScore(haystack, needle) > 0
  })

  // Sort index-based pairs so ties stay stable and deterministic. Tabs saved
  // in the same click share one timestamp; "oldest" then shows the reverse of
  // the "newest" order instead of a random order.
  const indexed = filtered.map((bookmark, index) => ({ bookmark, index }))
  switch (sort) {
    case 'oldest':
      indexed.sort(
        (x, y) => (x.bookmark.createdAt || 0) - (y.bookmark.createdAt || 0) || y.index - x.index
      )
      break
    case 'title':
      indexed.sort(
        (x, y) =>
          String(x.bookmark.title || '').localeCompare(String(y.bookmark.title || '')) ||
          x.index - y.index
      )
      break
    case 'reminder':
      indexed.sort((x, y) => {
        const ra = x.bookmark.reminderAt ?? Number.POSITIVE_INFINITY
        const rb = y.bookmark.reminderAt ?? Number.POSITIVE_INFINITY
        if (ra !== rb) return ra - rb
        return (y.bookmark.createdAt || 0) - (x.bookmark.createdAt || 0) || x.index - y.index
      })
      break
    case 'newest':
    default:
      indexed.sort(
        (x, y) => (y.bookmark.createdAt || 0) - (x.bookmark.createdAt || 0) || x.index - y.index
      )
      break
  }
  return indexed.map((x) => x.bookmark)
}

/**
 * Human readable "when" for a reminder, relative to now.
 * Examples: "in 2 hours", "in 3 days", "5 minutes ago".
 */
export function formatReminderTime(reminderAt, now = Date.now()) {
  if (reminderAt == null) return ''
  const diff = reminderAt - now
  const absMs = Math.abs(diff)

  // Round to the nearest unit so "1 hour from now, a few milliseconds ago"
  // still reads "in 1 hour" instead of "in 59 minutes".
  let span
  if (absMs < 60000) {
    span = 'less than a minute'
  } else {
    const minutes = Math.round(absMs / 60000)
    if (minutes < 60) {
      span = `${minutes} minute${minutes === 1 ? '' : 's'}`
    } else {
      const hours = Math.round(absMs / 3600000)
      if (hours < 24) {
        span = `${hours} hour${hours === 1 ? '' : 's'}`
      } else {
        const days = Math.round(absMs / (24 * 60 * 60 * 1000))
        span = `${days} day${days === 1 ? '' : 's'}`
      }
    }
  }
  return diff >= 0 ? `in ${span}` : `${span} ago`
}

/**
 * Full local date and time, e.g. "21 Dec 2026, 09:00".
 */
export function formatFullReminder(reminderAt) {
  if (reminderAt == null) return ''
  try {
    return new Date(reminderAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return new Date(reminderAt).toLocaleString()
  }
}

/**
 * Local date and time a tab was saved.
 */
export function formatSavedDate(timestamp) {
  if (timestamp == null) return ''
  try {
    return new Date(timestamp).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return new Date(timestamp).toLocaleString()
  }
}
