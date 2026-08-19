import { BookmarkCard } from './BookmarkCard'

/**
 * BookmarkGrid – Responsive grid of bookmark cards.
 *
 * @param {Object} props
 * @param {Array} props.bookmarks - Filtered bookmarks to display
 * @param {Function} props.onDelete
 * @param {Function} props.onUpdateTags
 */
export function BookmarkGrid({ bookmarks, onDelete, onUpdateTags }) {
  return (
    <div className="bookmark-grid">
      {bookmarks.map(bookmark => (
        <BookmarkCard
          key={bookmark.id}
          bookmark={bookmark}
          onDelete={onDelete}
          onUpdateTags={onUpdateTags}
        />
      ))}
    </div>
  )
}
