import { useState } from 'react'
import { timeAgo } from '../utils'

/**
 * BookmarkCard – Single bookmark display with favicon, title, link, tags,
 * inline tag editing, and delete button.
 *
 * @param {Object} props
 * @param {Object} props.bookmark - The bookmark object
 * @param {Function} props.onDelete - Delete handler (receives id)
 * @param {Function} props.onUpdateTags - Update tags handler (receives id, tags[])
 */
export function BookmarkCard({ bookmark, onDelete, onUpdateTags }) {
  const [editingTags, setEditingTags] = useState(false)
  const [tagInput, setTagInput] = useState((bookmark.tags || []).join(', '))
  const [imgError, setImgError] = useState(false)

  const handleSaveTags = () => {
    const tagArray = tagInput.split(',').map(t => t.trim()).filter(Boolean)
    onUpdateTags(bookmark.id, tagArray)
    setEditingTags(false)
  }

  const handleTagClick = (e, tag) => {
    // Tag chips are display-only; clicking bubbles up via parent filter
    e.stopPropagation()
  }

  const displayTitle = bookmark.title || bookmark.url
  const displayUrl = (() => {
    try {
      const u = new URL(bookmark.url)
      return u.hostname + (u.pathname !== '/' ? u.pathname : '')
    } catch {
      return bookmark.url
    }
  })()

  return (
    <article className="bookmark-card">
      <div className="card-top">
        {imgError ? (
          <div className="favicon-fallback">{displayTitle.charAt(0).toUpperCase()}</div>
        ) : (
          <img
            src={bookmark.favicon}
            alt=""
            className="favicon"
            onError={() => setImgError(true)}
            loading="lazy"
          />
        )}
        <button
          className="btn-delete"
          onClick={() => onDelete(bookmark.id)}
          title="Delete bookmark"
          aria-label="Delete bookmark"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          </svg>
        </button>
      </div>

      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        className="card-title"
        title={bookmark.url}
      >
        {displayTitle}
      </a>
      <span className="card-url">{displayUrl}</span>

      <div className="card-tags">
        {editingTags ? (
          <div className="tag-edit">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onBlur={handleSaveTags}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveTags()}
              autoFocus
              placeholder="Tags (comma-separated)"
              aria-label="Edit tags"
            />
          </div>
        ) : (
          <div className="tag-chips" onClick={() => setEditingTags(true)}>
            {(bookmark.tags || []).length === 0 ? (
              <span className="tag-add-hint">+ add tags</span>
            ) : (
              bookmark.tags.map(tag => (
                <span key={tag} className="tag-chip" onClick={(e) => handleTagClick(e, tag)}>
                  {tag}
                </span>
              ))
            )}
          </div>
        )}
      </div>

      <span className="card-time">{timeAgo(bookmark.createdAt)}</span>
    </article>
  )
}
