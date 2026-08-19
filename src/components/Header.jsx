import { useTheme } from '../hooks/useTheme'

/**
 * Header – App title, bookmark count, theme toggle, and import/export buttons.
 *
 * @param {Object} props
 * @param {number} props.count - Total bookmark count
 * @param {Function} props.onImport - Import handler (receives File)
 * @param {Function} props.onExport - Export handler
 */
export function Header({ count, onImport, onExport }) {
  const { theme, toggleTheme } = useTheme()

  const handleImportClick = () => {
    document.getElementById('import-file-input').click()
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) onImport(file)
    e.target.value = '' // reset so same file can be re-imported
  }

  return (
    <header className="header">
      <div className="header-brand">
        <div className="logo" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 100 100">
            <rect width="100" height="100" rx="16" fill="currentColor" />
            <path d="M25 30h50v8H25zm0 16h50v8H25zm0 16h35v8H25z" fill="white" opacity="0.9" />
            <circle cx="70" cy="65" r="18" fill="#818cf8" />
            <path d="M63 65l6 6 12-12" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div>
          <h1 className="header-title">Bookmarks</h1>
          <span className="header-count">{count} saved</span>
        </div>
      </div>

      <div className="header-actions">
        <input
          id="import-file-input"
          type="file"
          accept="application/json"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <button className="btn-icon" onClick={handleImportClick} title="Import bookmarks (JSON)" aria-label="Import">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </button>
        <button className="btn-icon" onClick={onExport} title="Export bookmarks (JSON)" aria-label="Export" disabled={count === 0}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </button>
        <button className="btn-icon" onClick={toggleTheme} title="Toggle theme" aria-label="Toggle dark mode">
          {theme === 'dark' ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
      </div>
    </header>
  )
}
