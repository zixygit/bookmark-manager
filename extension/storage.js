/**
 * Storage wrapper for the Bookmark Later extension.
 * Data is kept in chrome.storage.local on this machine only.
 * Every failure is turned into a StorageError with a clear message.
 */
const STORAGE_KEY = 'bookmarks'

export class StorageError extends Error {
  constructor(message) {
    super(message)
    this.name = 'StorageError'
  }
}

/**
 * Read saved bookmarks. Returns [] when nothing is stored yet.
 * @returns {Promise<Array>}
 */
export async function getBookmarks() {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY)
    const list = data[STORAGE_KEY]
    return Array.isArray(list) ? list : []
  } catch (error) {
    console.error('[Bookmark Later] Failed to read storage:', error)
    throw new StorageError('Could not read saved tabs. Browser storage is unavailable.')
  }
}

/**
 * Write the full bookmark list.
 * @param {Array} bookmarks
 * @returns {Promise<void>}
 */
export async function saveBookmarks(bookmarks) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY]: bookmarks })
  } catch (error) {
    console.error('[Bookmark Later] Failed to write storage:', error)
    throw new StorageError('Could not save. Browser storage is full or unavailable.')
  }
}
