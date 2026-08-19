import { useState, useEffect } from 'react'
import { useBookmarks } from './hooks/useBookmarks'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { BookmarkForm } from './components/BookmarkForm'
import { BookmarkGrid } from './components/BookmarkGrid'
import { EmptyState } from './components/EmptyState'

export default function App() {
  const {
    bookmarks,
    allBookmarks,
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
    totalCount,
  } = useBookmarks()

  const [importMessage, setImportMessage] = useState('')

  const handleAdd = (url, title, tags) => {
    return addBookmark(url, title, tags)
  }

  const handleDelete = (id) => {
    deleteBookmark(id)
  }

  const handleImport = async (file) => {
    const result = await importBookmarks(file)
    if (result.success) {
      setImportMessage(`Imported ${result.added} bookmark${result.added !== 1 ? 's' : ''}${result.skipped ? `, skipped ${result.skipped} duplicate${result.skipped !== 1 ? 's' : ''}` : ''}`)
    } else {
      setImportMessage(`Import failed: ${result.error}`)
    }
    setTimeout(() => setImportMessage(''), 4000)
  }

  const handleUndo = () => {
    undoDelete()
  }

  const handleClearFilters = () => {
    setSearchQuery('')
    setActiveTag(null)
  }

  // Auto-dismiss undo toast after its timeout fires inside the hook
  useEffect(() => {
    if (recentlyDeleted) {
      // Toast auto-removes when hook clears recentlyDeleted
    }
  }, [recentlyDeleted])

  const hasFilter = searchQuery || activeTag

  return (
    <div className="app">
      <Header
        count={totalCount}
        onImport={handleImport}
        onExport={exportBookmarks}
      />

      <BookmarkForm
        onAdd={handleAdd}
        isDuplicate={isDuplicate}
        disabled={!isStorageAvailable}
      />

      <div className="main-layout">
        <Sidebar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          tags={allTags}
          activeTag={activeTag}
          setActiveTag={setActiveTag}
          totalCount={totalCount}
          storageAvailable={isStorageAvailable}
        />

        <main className="content">
          {bookmarks.length === 0 ? (
            <EmptyState
              hasBookmarks={allBookmarks.length > 0}
              searchQuery={searchQuery}
              activeTag={activeTag}
              onClearFilters={handleClearFilters}
            />
          ) : (
            <BookmarkGrid
              bookmarks={bookmarks}
              onDelete={handleDelete}
              onUpdateTags={updateTags}
            />
          )}
        </main>
      </div>

      {/* Undo toast */}
      {recentlyDeleted && (
        <div className="toast" role="status" aria-live="polite">
          <span>Bookmark deleted</span>
          <button className="toast-btn" onClick={handleUndo}>Undo</button>
        </div>
      )}

      {/* Import result toast */}
      {importMessage && !recentlyDeleted && (
        <div className="toast" role="status" aria-live="polite">
          <span>{importMessage}</span>
        </div>
      )}
    </div>
  )
}
