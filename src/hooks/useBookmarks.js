import { useState, useCallback, useMemo, useEffect } from 'react'
import { useLocalStorage } from './useLocalStorage'

/**
 * useBookmarks – Full bookmark CRUD with tags, search, import/export, undo.
 *
 * @typedef {Object} Bookmark
 * @property {string} id - unique identifier (timestamp + random)
 * @property {string} url - bookmark URL
 * @property {string} title - bookmark title
 * @property {string[]} tags - array of tag strings
 * @property {string} favicon - favicon URL (Google's favicon service)
 * @property {number} createdAt - Unix timestamp
 *
 * @returns {Object} API for managing bookmarks
 */
export function useBookmarks() {
  const [bookmarks, setBookmarks, isStorageAvailable] = useLocalStorage('bookmarks', [])
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTag, setActiveTag] = useState(null)
  const [recentlyDeleted, setRecentlyDeleted] = useState(null)

  // Extract unique tags from all bookmarks
  const allTags = useMemo(() => {
    const tagSet = new Set()
    bookmarks.forEach(b => b.tags?.forEach(t => tagSet.add(t)))
    return Array.from(tagSet).sort()
  }, [bookmarks])

  // Normalize URL for comparison (strip trailing slash, lowercase)
  const normalizeUrl = (url) => {
    try {
      const u = new URL(url.trim())
      // Remove trailing slash from pathname for consistency
      const path = u.pathname.replace(/\/+$/, '') || '/'
      return `${u.protocol}//${u.host}${path}`.toLowerCase()
    } catch {
      return url.trim().toLowerCase()
    }
  }

  // Check if URL already exists
  const isDuplicate = useCallback((url) => {
    const normalized = normalizeUrl(url)
    return bookmarks.some(b => normalizeUrl(b.url) === normalized)
  }, [bookmarks])

  // Add a new bookmark
  const addBookmark = useCallback((url, title, tags = []) => {
    const normalizedUrl = normalizeUrl(url)
    if (isDuplicate(url)) {
      return { success: false, error: 'Duplicate URL' }
    }

    const newBookmark = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      url: url.trim(),
      title: title.trim() || url,
      tags: tags.map(t => t.trim()).filter(Boolean),
      favicon: `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=32`,
      createdAt: Date.now(),
    }

    setBookmarks(prev => [newBookmark, ...prev])
    return { success: true, bookmark: newBookmark }
  }, [isDuplicate, setBookmarks])

  // Delete bookmark with undo support
  const deleteBookmark = useCallback((id) => {
    const bookmark = bookmarks.find(b => b.id === id)
    if (!bookmark) return

    // Store for undo
    setRecentlyDeleted({ bookmark, timeout: setTimeout(() => setRecentlyDeleted(null), 5000) })

    setBookmarks(prev => prev.filter(b => b.id !== id))
  }, [bookmarks, setBookmarks])

  // Undo the last delete
  const undoDelete = useCallback(() => {
    if (!recentlyDeleted) return false

    clearTimeout(recentlyDeleted.timeout)
    setBookmarks(prev => [recentlyDeleted.bookmark, ...prev])
    setRecentlyDeleted(null)
    return true
  }, [recentlyDeleted, setBookmarks])

  // Update bookmark tags
  const updateTags = useCallback((id, tags) => {
    setBookmarks(prev => prev.map(b =>
      b.id === id ? { ...b, tags: tags.map(t => t.trim()).filter(Boolean) } : b
    ))
  }, [setBookmarks])

  // Export bookmarks as JSON
  const exportBookmarks = useCallback(() => {
    const data = JSON.stringify(bookmarks, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `bookmarks-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [bookmarks])

  // Import bookmarks from JSON file
  const importBookmarks = useCallback((file) => {
    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const imported = JSON.parse(e.target.result)
          if (!Array.isArray(imported)) {
            resolve({ success: false, error: 'Invalid format' })
            return
          }

          // Validate and normalize imported bookmarks
          const valid = imported.filter(b => b.url && typeof b.url === 'string')
          let added = 0
          let skipped = 0

          setBookmarks(prev => {
            const normalizedPrev = new Set(prev.map(b => normalizeUrl(b.url)))
            const merged = [...prev]

            valid.forEach(b => {
              const normalized = normalizeUrl(b.url)
              if (normalizedPrev.has(normalized)) {
                skipped++
              } else {
                merged.push({
                  id: b.id || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  url: b.url,
                  title: b.title || b.url,
                  tags: Array.isArray(b.tags) ? b.tags : [],
                  favicon: b.favicon || `https://www.google.com/s2/favicons?domain=${new URL(b.url).hostname}&sz=32`,
                  createdAt: b.createdAt || Date.now(),
                })
                normalizedPrev.add(normalized)
                added++
              }
            })

            return merged
          })

          resolve({ success: true, added, skipped })
        } catch (err) {
          resolve({ success: false, error: 'Parse error' })
        }
      }
      reader.readAsText(file)
    })
  }, [setBookmarks])

  // Filter bookmarks by search + tag
  const filteredBookmarks = useMemo(() => {
    return bookmarks.filter(b => {
      const matchesSearch = !searchQuery ||
        b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.url.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesTag = !activeTag || b.tags.includes(activeTag)
      return matchesSearch && matchesTag
    })
  }, [bookmarks, searchQuery, activeTag])

  return {
    bookmarks: filteredBookmarks,
    allBookmarks: bookmarks,
    allTags,
    searchQuery,
    setSearchQuery,
    activeTag,
    setActiveTag,
    addBookmark,
    deleteBookmark,
    undoDelete,
    updateTags,
    exportBookmarks,
    importBookmarks,
    isDuplicate,
    isStorageAvailable,
    recentlyDeleted,
    totalCount: bookmarks.length,
  }
}