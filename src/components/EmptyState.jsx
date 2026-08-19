/**
 * EmptyState – Friendly empty placeholder.
 * Differentiates "no bookmarks at all" from "no search/filter results".
 *
 * @param {Object} props
 * @param {boolean} props.hasBookmarks - Whether any bookmarks exist at all
 * @param {string} props.searchQuery
 * @param {string|null} props.activeTag
 * @param {Function} props.onClearFilters - Clear search + tag filter
 */
export function EmptyState({ hasBookmarks, searchQuery, activeTag, onClearFilters }) {
  const hasFilter = searchQuery || activeTag

  return (
    <div className="empty-state">
      <div className="empty-icon">
        {hasFilter ? (
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </svg>
        ) : (
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </div>
      <h2 className="empty-title">
        {hasFilter ? 'No bookmarks match your filters' : 'No bookmarks yet'}
      </h2>
      <p className="empty-desc">
        {hasFilter
          ? 'Try adjusting your search or clearing the tag filter.'
          : 'Paste a URL above to save your first bookmark. It stays in your browser — no account, no sync.'}
      </p>
      {hasFilter && (
        <button className="btn-secondary" onClick={onClearFilters}>
          Clear filters
        </button>
      )}
    </div>
  )
}
