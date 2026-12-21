/**
 * Bookmark Later – backup, restore and HTML export logic.
 *
 * Pure functions only: the dashboard passes the current lists in and gets
 * ready-to-save data back. Importing never deletes existing bookmarks.
 */
import { normalizeUrl } from './bookmarkLater.js'
import {
  cleanText,
  isYouTubeShortUrl,
  parseYouTubeVideoId,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
} from './youtube.js'

export const BACKUP_APP = 'bookmark-later'
export const BACKUP_VERSION = 1

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isHttpUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return false
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
const safeIcon = (value) => {
  const icon = typeof value === 'string' ? value.trim() : ''
  return /^https?:\/\//i.test(icon) || /^data:image\//i.test(icon) ? icon : ''
}
const numberOr = (value, fallback) => (Number.isFinite(value) ? value : fallback)
const timestampOrNull = (value) => (Number.isFinite(value) ? value : null)

/**
 * Build a backup object that holds every saved tab and YouTube video.
 *
 * @param {Object} data - { tabs, videos, exportedAt }
 * @returns {Object}
 */
export function buildBackup({ tabs = [], videos = [], exportedAt = Date.now() } = {}) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date(exportedAt).toISOString(),
    tabs: (Array.isArray(tabs) ? tabs : []).filter(isObject).map((tab) => ({ ...tab })),
    youtubeVideos: (Array.isArray(videos) ? videos : []).filter(isObject).map((video) => ({ ...video })),
  }
}

function sanitizeTab(raw, index, now) {
  if (!isObject(raw) || !isHttpUrl(raw.url)) return null
  const url = raw.url.trim()
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `imported-${now}-${index}`,
    url,
    title: cleanText(raw.title, 200) || url,
    favicon: safeIcon(raw.favicon),
    createdAt: numberOr(raw.createdAt, now),
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 500) : '',
    reminderAt: timestampOrNull(raw.reminderAt),
    reminderNotified: Boolean(raw.reminderNotified),
    completed: Boolean(raw.completed),
    completedAt: timestampOrNull(raw.completedAt),
  }
}

function sanitizeVideo(raw, now) {
  if (!isObject(raw)) return null
  const videoId = parseYouTubeVideoId(raw.url) || (typeof raw.videoId === 'string' && /^[A-Za-z0-9_-]{11}$/.test(raw.videoId) ? raw.videoId : '')
  if (!videoId) return null
  const thumbnail = safeIcon(raw.thumbnail) || youTubeThumbnailUrl(videoId)
  const watched = Boolean(raw.watched)
  return {
    id: `yt-${videoId}`,
    videoId,
    url: youTubeWatchUrl(videoId),
    title: cleanText(raw.title, 200) || 'YouTube video',
    channel: cleanText(raw.channel, 120),
    thumbnail,
    isShort: Boolean(raw.isShort) || isYouTubeShortUrl(raw.url),
    savedAt: numberOr(raw.savedAt, now),
    watched,
    watchedAt: watched ? timestampOrNull(raw.watchedAt) : null,
  }
}

/**
 * Read and check a backup file or object.
 *
 * @param {string|Object} input - JSON text or already parsed object
 * @param {Object} [options] - { now }
 * @returns {{ok: boolean, error?: string, data?: Object}}
 */
export function parseBackup(input, { now = Date.now() } = {}) {
  let raw = input
  if (typeof input === 'string') {
    if (!input.trim()) return { ok: false, error: 'The backup file is empty.' }
    try {
      raw = JSON.parse(input)
    } catch {
      return { ok: false, error: 'This file is not valid JSON.' }
    }
  }
  if (!isObject(raw)) return { ok: false, error: 'This file is not a Bookmark Later backup.' }
  if (raw.app !== BACKUP_APP) {
    return { ok: false, error: 'This file is not a Bookmark Later backup.' }
  }
  if (!Number.isFinite(raw.version) || raw.version < 1) {
    return { ok: false, error: 'This backup has no valid version.' }
  }
  if (raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of Bookmark Later.' }
  }
  if (raw.tabs !== undefined && !Array.isArray(raw.tabs)) {
    return { ok: false, error: 'The backup file is damaged: tabs must be a list.' }
  }
  if (raw.youtubeVideos !== undefined && !Array.isArray(raw.youtubeVideos)) {
    return { ok: false, error: 'The backup file is damaged: youtubeVideos must be a list.' }
  }

  const rawTabs = Array.isArray(raw.tabs) ? raw.tabs : []
  const rawVideos = Array.isArray(raw.youtubeVideos) ? raw.youtubeVideos : []
  const tabs = []
  let skipped = 0

  for (let i = 0; i < rawTabs.length; i++) {
    const tab = sanitizeTab(rawTabs[i], i, now)
    if (tab) tabs.push(tab)
    else skipped++
  }

  const videos = []
  const seenVideoIds = new Set()
  for (const item of rawVideos) {
    const video = sanitizeVideo(item, now)
    if (!video) {
      skipped++
      continue
    }
    if (seenVideoIds.has(video.videoId)) {
      skipped++
      continue
    }
    seenVideoIds.add(video.videoId)
    videos.push(video)
  }

  return {
    ok: true,
    data: {
      tabs,
      videos,
      skipped,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
    },
  }
}

/**
 * Add imported items to the existing lists. Existing items and their order are
 * kept. Duplicates (same URL for tabs, same video ID for videos) are skipped.
 *
 * @param {Array} existingTabs
 * @param {Array} existingVideos
 * @param {{tabs: Array, videos: Array}} incoming
 * @returns {{tabs: Array, videos: Array, addedTabs: number, addedVideos: number, skippedTabs: number, skippedVideos: number}}
 */
export function mergeBackups(existingTabs, existingVideos, incoming = {}) {
  const tabs = Array.isArray(existingTabs) ? existingTabs.filter(Boolean) : []
  const videos = Array.isArray(existingVideos) ? existingVideos.filter(Boolean) : []

  const tabUrls = new Set(tabs.map((tab) => normalizeUrl(tab.url)))
  const tabIds = new Set(tabs.map((tab) => tab.id))
  const addedTabs = []
  let skippedTabs = 0

  for (const tab of Array.isArray(incoming.tabs) ? incoming.tabs : []) {
    if (!tab || typeof tab.url !== 'string') {
      skippedTabs++
      continue
    }
    const key = normalizeUrl(tab.url)
    if (tabUrls.has(key)) {
      skippedTabs++
      continue
    }
    let id = tab.id
    if (!id || tabIds.has(id)) id = `${id || 'imported'}-copy-${addedTabs.length + 1}`
    while (tabIds.has(id)) id = `${id}-x`
    tabIds.add(id)
    tabUrls.add(key)
    addedTabs.push({ ...tab, id })
  }

  const videoIds = new Set(videos.map((video) => video.videoId))
  const addedVideos = []
  let skippedVideos = 0
  for (const video of Array.isArray(incoming.videos) ? incoming.videos : []) {
    if (!video || !video.videoId) {
      skippedVideos++
      continue
    }
    if (videoIds.has(video.videoId)) {
      skippedVideos++
      continue
    }
    videoIds.add(video.videoId)
    addedVideos.push({ ...video })
  }

  return {
    tabs: [...tabs, ...addedTabs],
    videos: [...videos, ...addedVideos],
    addedTabs: addedTabs.length,
    addedVideos: addedVideos.length,
    skippedTabs,
    skippedVideos,
  }
}

/**
 * Escape text for safe use in HTML.
 *
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Build a Netscape bookmark file. Chrome, Edge, Firefox and Safari can import
 * this file as normal browser bookmarks.
 *
 * @param {Array} tabs
 * @param {Array} videos
 * @returns {string}
 */
export function toBookmarksHtml(tabs = [], videos = []) {
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmark Later</TITLE>',
    '<H1>Bookmark Later</H1>',
    '<DL><p>',
  ]

  const tabItems = (Array.isArray(tabs) ? tabs : []).filter((tab) => tab && isHttpUrl(tab.url))
  if (tabItems.length > 0) {
    lines.push('  <DT><H3>Saved tabs</H3>')
    lines.push('  <DL><p>')
    for (const tab of tabItems) {
      const added = Math.floor((Number.isFinite(tab.createdAt) ? tab.createdAt : Date.now()) / 1000)
      lines.push(
        `    <DT><A HREF="${escapeHtml(tab.url.trim())}" ADD_DATE="${added}">${escapeHtml(tab.title || tab.url)}</A>`
      )
      if (tab.notes) lines.push(`    <DD>${escapeHtml(tab.notes)}`)
    }
    lines.push('  </DL><p>')
  }

  const videoItems = (Array.isArray(videos) ? videos : []).filter((video) => video && isHttpUrl(video.url))
  if (videoItems.length > 0) {
    lines.push('  <DT><H3>YouTube – Save for Later</H3>')
    lines.push('  <DL><p>')
    for (const video of videoItems) {
      const added = Math.floor((Number.isFinite(video.savedAt) ? video.savedAt : Date.now()) / 1000)
      const title = video.channel ? `${video.title} – ${video.channel}` : video.title || video.url
      lines.push(
        `    <DT><A HREF="${escapeHtml(video.url.trim())}" ADD_DATE="${added}">${escapeHtml(title)}</A>`
      )
    }
    lines.push('  </DL><p>')
  }

  lines.push('</DL><p>')
  return `${lines.join('\n')}\n`
}
