/**
 * Sidebar – Search box and tag filter list.
 *
 * @param {Object} props
 * @param {string} props.searchQuery
 * @param {Function} props.setSearchQuery
 * @param {Array} props.tags - All available tags
 * @param {string|null} props.activeTag - Currently selected tag
 * @param {Function} props.setActiveTag
 * @param {number} props.totalCount
 * @param {boolean} props.storageAvailable
 */
export function Sidebar({ searchQuery, setSearchQuery, tags, activeTag, setActiveTag, totalCount, storageAvailable }) {
  return (
    <aside className="sidebar">
      <div className="search-box">
        <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          placeholder="Search title or URL…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search bookmarks"
        />
      </div>

      <div className="tag-filter">
        <h3 className="sidebar-heading">Tags</h3>
        <button
          className={`tag-filter-item ${activeTag === null ? 'active' : ''}`}
          onClick={() => setActiveTag(null)}
        >
          <span>All</span>
          <span className="tag-count">{totalCount}</span>
        </button>
        {tags.length === 0 ? (
          <p className="tag-empty">No tags yet</p>
        ) : (
          tags.map(tag => (
            <button
              key={tag}
              className={`tag-filter-item ${activeTag === tag ? 'active' : ''}`}
              onClick={() => setActiveTag(tag)}
            >
              <span>{tag}</span>
            </button>
          ))
        )}
      </div>

      {!storageAvailable && (
        <div className="storage-warning">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span>LocalStorage unavailable — bookmarks won't persist after refresh</span>
        </div>
      )}
    </aside>
  )
}
