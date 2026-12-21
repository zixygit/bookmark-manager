/**
 * Bookmark Later – YouTube "Save for Later" pure logic.
 *
 * No chrome.* APIs and no DOM here, so the Node test suite covers it directly.
 * The content script on youtube.com and the dashboard both follow this shape.
 */
import { fuzzyScore } from './search.js'

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/
const MAX_TITLE_LENGTH = 200
const MAX_CHANNEL_LENGTH = 120

/**
 * Extract an 11-character YouTube video ID from a URL.
 * Supports watch URLs, youtu.be links, Shorts, embeds and live links.
 *
 * @param {string} url
 * @returns {string} Video ID, or '' when the URL is not a YouTube video
 */
export function parseYouTubeVideoId(url) {
  if (typeof url !== 'string' || !url.trim()) return ''
  let parsed
  try {
    parsed = new URL(url.trim())
  } catch {
    return ''
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''

  const host = parsed.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '')
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || ''
    return VIDEO_ID_PATTERN.test(id) ? id : ''
  }
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return ''

  if (parsed.pathname === '/watch') {
    const id = parsed.searchParams.get('v') || ''
    return VIDEO_ID_PATTERN.test(id) ? id : ''
  }
  const match = parsed.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/)
  if (match && VIDEO_ID_PATTERN.test(match[2])) return match[2]
  return ''
}

/**
 * True when the URL is a YouTube Shorts link.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isYouTubeShortUrl(url) {
  try {
    const parsed = new URL(String(url).trim())
    return /^\/shorts\/[A-Za-z0-9_-]{11}/.test(parsed.pathname)
  } catch {
    return false
  }
}

/**
 * True when the URL points to a saveable YouTube video.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isYouTubeVideoUrl(url) {
  return Boolean(parseYouTubeVideoId(url))
}

/** Standard watch URL for a video ID. */
export function youTubeWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`
}

/** Shorts URL for a video ID. */
export function youTubeShortUrl(videoId) {
  return `https://www.youtube.com/shorts/${videoId}`
}

/** Default thumbnail for a video ID. */
export function youTubeThumbnailUrl(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
}

/**
 * Clean a title or channel name: collapse spaces and cut very long text.
 *
 * @param {string} value
 * @param {number} maxLength
 * @returns {string}
 */
export function cleanText(value, maxLength) {
  const clean = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return ''
  if (clean.length <= maxLength) return clean
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`
}

function pickThumbnail(thumbnail, videoId) {
  const icon = typeof thumbnail === 'string' ? thumbnail.trim() : ''
  if (/^https?:\/\//i.test(icon)) return icon
  return youTubeThumbnailUrl(videoId)
}

/**
 * Build a saved-video record from card data.
 *
 * @param {Object} card - { url, videoId?, title, channel, thumbnail, isShort? }
 * @param {Object} [options] - { now }
 * @returns {Object|null} Saved-video record, or null when the URL is not a video
 */
export function createYouTubeVideo(card, { now = Date.now() } = {}) {
  const url = String(card?.url || '').trim()
  const videoId = VIDEO_ID_PATTERN.test(card?.videoId || '')
    ? card.videoId
    : parseYouTubeVideoId(url)
  if (!videoId) return null

  const isShort = Boolean(card?.isShort) || isYouTubeShortUrl(url)
  return {
    id: `yt-${videoId}`,
    videoId,
    url: youTubeWatchUrl(videoId),
    title: cleanText(card?.title, MAX_TITLE_LENGTH) || 'YouTube video',
    channel: cleanText(card?.channel, MAX_CHANNEL_LENGTH),
    thumbnail: pickThumbnail(card?.thumbnail, videoId),
    isShort,
    savedAt: now,
    watched: false,
    watchedAt: null,
  }
}

/**
 * Save a video into the list. A video that is already saved is not added a
 * second time: the existing record is returned with status 'duplicate'.
 *
 * @param {Array} videos
 * @param {Object} card
 * @param {Object} [options] - { now }
 * @returns {{videos: Array, result: {status: string, video?: Object, error?: string}}}
 */
export function saveYouTubeVideo(videos, card, options = {}) {
  const list = Array.isArray(videos) ? videos : []
  const video = createYouTubeVideo(card, options)
  if (!video) {
    return { videos: list, result: { status: 'invalid', error: 'This is not a YouTube video.' } }
  }

  const existing = list.find((item) => item && item.videoId === video.videoId)
  if (existing) {
    return { videos: list, result: { status: 'duplicate', video: existing } }
  }

  return { videos: [video, ...list], result: { status: 'created', video } }
}

/**
 * Remove one saved video by record id or video ID. Returns a new array.
 */
export function removeYouTubeVideo(videos, idOrVideoId) {
  return (Array.isArray(videos) ? videos : []).filter(
    (video) => video && video.id !== idOrVideoId && video.videoId !== idOrVideoId
  )
}

/**
 * Mark a saved video as watched or not watched.
 *
 * @param {Array} videos
 * @param {string} id
 * @param {boolean} watched
 * @param {number} [now]
 * @returns {{videos: Array, updated: Object|null}}
 */
export function setYouTubeWatched(videos, id, watched, now = Date.now()) {
  const list = Array.isArray(videos) ? videos : []
  const index = list.findIndex((video) => video && (video.id === id || video.videoId === id))
  if (index === -1) return { videos: list, updated: null }
  const next = {
    ...list[index],
    watched: Boolean(watched),
    watchedAt: watched ? now : null,
  }
  const copy = list.slice()
  copy[index] = next
  return { videos: copy, updated: next }
}

/**
 * Search, filter and sort saved videos for the dashboard.
 *
 * @param {Array} videos
 * @param {Object} [options] - { query, status: 'all'|'unwatched'|'watched', sort: 'newest'|'oldest'|'title'|'channel' }
 * @returns {Array}
 */
export function filterAndSortVideos(videos, { query = '', status = 'all', sort = 'newest' } = {}) {
  const list = (Array.isArray(videos) ? videos : []).filter(Boolean)
  const needle = String(query || '').trim()

  const filtered = list.filter((video) => {
    if (status === 'unwatched' && video.watched) return false
    if (status === 'watched' && !video.watched) return false
    if (!needle) return true
    const haystack = `${video.title || ''}\n${video.channel || ''}\n${video.url || ''}`
    return fuzzyScore(haystack, needle) > 0
  })

  const indexed = filtered.map((video, index) => ({ video, index }))
  switch (sort) {
    case 'oldest':
      indexed.sort((x, y) => (x.video.savedAt || 0) - (y.video.savedAt || 0) || y.index - x.index)
      break
    case 'title':
      indexed.sort(
        (x, y) =>
          String(x.video.title || '').localeCompare(String(y.video.title || '')) ||
          x.index - y.index
      )
      break
    case 'channel':
      indexed.sort(
        (x, y) =>
          String(x.video.channel || '').localeCompare(String(y.video.channel || '')) ||
          (y.video.savedAt || 0) - (x.video.savedAt || 0) ||
          x.index - y.index
      )
      break
    case 'newest':
    default:
      indexed.sort((x, y) => (y.video.savedAt || 0) - (x.video.savedAt || 0) || x.index - y.index)
      break
  }
  return indexed.map((entry) => entry.video)
}
