/**
 * Small DOM helpers shared by the popup and the dashboard.
 */

/**
 * Create an element with a class name and optional text.
 * Text is always set with textContent, so page titles cannot inject HTML.
 */
export function el(tag, className = '', text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/**
 * Favicon image with a letter-avatar fallback when the icon is missing
 * or fails to load.
 */
export function createFavicon(iconUrl, fallbackText) {
  const letter = (String(fallbackText || '').trim()[0] || '?').toUpperCase()

  const makeFallback = () => {
    const div = document.createElement('span')
    div.className = 'favicon-fallback'
    div.setAttribute('aria-hidden', 'true')
    div.textContent = letter
    return div
  }

  if (!iconUrl || !/^(https?:|data:image\/)/i.test(iconUrl)) return makeFallback()

  const img = document.createElement('img')
  img.className = 'favicon'
  img.alt = ''
  img.src = iconUrl
  img.addEventListener('error', () => img.replaceWith(makeFallback()), { once: true })
  return img
}
