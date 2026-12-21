/**
 * Storage wrapper for the Bookmark Later extension.
 * Data is kept in chrome.storage.local on this machine only.
 * Every failure is turned into a StorageError with a clear message.
 */
const STORAGE_KEY = 'bookmarks'
const VIDEOS_KEY = 'youtubeVideos'

export class StorageError extends Error {
  constructor(message) {
    super(message)
    this.name = 'StorageError'
  }
}

async function readList(key, label) {
  try {
    const data = await chrome.storage.local.get(key)
    const list = data[key]
    return Array.isArray(list) ? list : []
  } catch (error) {
    console.error(`[Bookmark Later] Failed to read ${label}:`, error)
    throw new StorageError(`Could not read ${label}. Browser storage is unavailable.`)
  }
}

async function writeList(key, value, label, message) {
  try {
    await chrome.storage.local.set({ [key]: Array.isArray(value) ? value : [] })
  } catch (error) {
    console.error(`[Bookmark Later] Failed to write ${label}:`, error)
    throw new StorageError(message)
  }
}

/**
 * Read saved tabs. Returns [] when nothing is stored yet.
 * @returns {Promise<Array>}
 */
export async function getBookmarks() {
  return readList(STORAGE_KEY, 'saved tabs')
}

/**
 * Write the full saved-tab list.
 * @param {Array} bookmarks
 * @returns {Promise<void>}
 */
export async function saveBookmarks(bookmarks) {
  return writeList(
    STORAGE_KEY,
    bookmarks,
    'saved tabs',
    'Could not save. Browser storage is full or unavailable.'
  )
}

/**
 * Read saved YouTube videos. Returns [] when nothing is stored yet.
 * The old "bookmarks" key is never touched, so existing data stays safe.
 * @returns {Promise<Array>}
 */
export async function getVideos() {
  return readList(VIDEOS_KEY, 'saved videos')
}

/**
 * Write the full saved-video list.
 * @param {Array} videos
 * @returns {Promise<void>}
 */
export async function saveVideos(videos) {
  return writeList(
    VIDEOS_KEY,
    videos,
    'saved videos',
    'Could not save. Browser storage is full or unavailable.'
  )
}
