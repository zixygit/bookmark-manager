/**
 * URL validation – supports http, https, and bare domains (auto-prefixed https://).
 * Intellectual derivation of the <url> element.
 *
 * Shared by the web app (via src/utils.js) and the Bookmark Later extension.
 *
 * @param {string} url - Raw URL input
 * @returns {Object} { valid, url, error }
 */
export function validateUrl(url) {
  if (!url || !url.trim()) {
    return { valid: false, error: 'URL is required' }
  }

  let normalized = url.trim()

  // Auto-prefix https:// if no protocol provided
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = 'https://' + normalized
  }

  try {
    const parsed = new URL(normalized)
    // Must have a valid hostname with at least one dot (not a bare word)
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, error: 'Invalid hostname' }
    }
    // Reject obviously bad characters
    if (/\s/.test(parsed.hostname)) {
      return { valid: false, error: 'URL cannot contain spaces' }
    }
    return { valid: true, url: normalized }
  } catch {
    return { valid: false, error: 'Malformed URL' }
  }
}

/**
 * Extract a suggested title from a URL's hostname.
 * Since browser CORS prevents fetching arbitrary page <title> without a backend,
 * we derive a readable title from the domain (e.g. "github.com" → "GitHub").
 *
 * @param {string} url - Valid URL
 * @returns {string} Suggested title
 */
export function suggestTitleFromUrl(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '')
    // Convert "example.co.uk" → "Example" by taking the SLD
    const parts = hostname.split('.')
    const sld = parts.length >= 2 ? parts[parts.length - 2] : parts[0]
    return sld.charAt(0).toUpperCase() + sld.slice(1)
  } catch {
    return url
  }
}

/**
 * Format a timestamp into a relative "time ago" string.
 *
 * @param {number} timestamp - Unix ms timestamp
 * @returns {string} "5m ago", "3h ago", "2d ago", or date
 */
export function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}
