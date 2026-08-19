import { useState, useEffect } from 'react'
import { validateUrl, suggestTitleFromUrl } from '../utils'

/**
 * BookmarkForm – Add a new bookmark with URL validation, title auto-suggest,
 * and optional tags. Shows inline validation errors and duplicate warnings.
 *
 * @param {Object} props
 * @param {Function} props.onAdd - Called with (url, title, tags[])
 * @param {Function} props.isDuplicate - Returns true if URL already saved
 * @param {boolean} props.disabled - Disable when storage is unavailable
 */
export function BookmarkForm({ onAdd, isDuplicate, disabled }) {
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [tags, setTags] = useState('')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const [suggested, setSuggested] = useState(false)

  // Validate + auto-suggest title as the user types the URL
  useEffect(() => {
    if (!url.trim()) {
      setError('')
      setWarning('')
      setSuggested(false)
      return
    }

    const result = validateUrl(url)
    if (!result.valid) {
      setError(result.error)
      setWarning('')
      return
    }

    setError('')

    // Auto-suggest a title if none manually entered
    if (!title || suggested) {
      setTitle(suggestTitleFromUrl(result.url))
      setSuggested(true)
    }

    // Duplicate warning (non-blocking)
    setWarning(isDuplicate(result.url) ? 'This URL is already saved' : '')
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = (e) => {
    e.preventDefault()
    if (disabled) return

    const result = validateUrl(url)
    if (!result.valid) {
      setError(result.error)
      return
    }

    const tagArray = tags.split(',').map(t => t.trim()).filter(Boolean)
    const res = onAdd(result.url, title, tagArray)

    if (!res.success) {
      setError(res.error)
      return
    }

    // Reset form
    setUrl('')
    setTitle('')
    setTags('')
    setError('')
    setWarning('')
    setSuggested(false)
  }

  const handleTitleFocus = () => {
    // User is editing the title — stop auto-suggesting
    if (suggested) setSuggested(false)
  }

  return (
    <form className="bookmark-form" onSubmit={handleSubmit}>
      <div className="form-row">
        <div className="input-group">
          <input
            type="text"
            placeholder="Paste a URL…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={disabled}
            aria-label="Bookmark URL"
            className={error ? 'input-error' : ''}
          />
        </div>
        <div className="input-group">
          <input
            type="text"
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={handleTitleFocus}
            disabled={disabled}
            aria-label="Bookmark title"
          />
        </div>
        <div className="input-group">
          <input
            type="text"
            placeholder="Tags (comma-separated)"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            disabled={disabled}
            aria-label="Tags"
          />
        </div>
        <button type="submit" className="btn-primary" disabled={disabled || !url.trim()}>
          Add
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {warning && !error && <p className="form-warning">{warning}</p>}
    </form>
  )
}
