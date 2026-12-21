/**
 * Bookmark Later – YouTube "Save for Later" button.
 *
 * Adds a small button to video cards on YouTube (Home feed, Watch page
 * sidebar, Search results, channel grids and Shorts shelves). One click saves
 * the video to chrome.storage.local under the same data shape as the
 * dashboard. Clicking a saved button removes the video again.
 *
 * This is a classic content script, so it does not use imports.
 */
;(() => {
  const STORAGE_KEY = 'youtubeVideos'
  const BUTTON_CLASS = 'bm-yt-save'
  const CARD_SELECTOR = [
    'ytd-rich-item-renderer',
    'ytd-compact-video-renderer',
    'ytd-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-video-renderer',
    'ytd-reel-item-renderer',
    'yt-lockup-view-model',
  ].join(', ')
  const COMPACT_CARDS = 'ytd-compact-video-renderer, ytd-reel-item-renderer, yt-lockup-view-model'
  const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/
  const VIDEO_HREF_PATTERN = /(?:\/watch\?[^#]*\b(?:v=([A-Za-z0-9_-]{11}))|\/shorts\/([A-Za-z0-9_-]{11}))/

  const savedIds = new Set()
  const pending = new Set()
  let scanTimer = null
  let toastTimer = null
  let toastNode = null

  /* ---------------------------------------------------------------- */
  /* Card parsing                                                     */
  /* ---------------------------------------------------------------- */

  function videoInfoFromCard(card) {
    const anchors = card.querySelectorAll('a[href]')
    let videoId = ''
    let isShort = false
    let link = null

    for (const anchor of anchors) {
      const href = anchor.getAttribute('href') || ''
      const match = href.match(VIDEO_HREF_PATTERN)
      if (!match) continue
      videoId = match[1] || match[2] || ''
      if (!VIDEO_ID_PATTERN.test(videoId)) {
        videoId = ''
        continue
      }
      isShort = Boolean(match[2])
      link = anchor
      break
    }
    if (!videoId) return null

    const titleEl = card.querySelector(
      '#video-title, #video-title-link, h3 a span, h3 span, .yt-lockup-metadata-view-model__title, .yt-lockup-metadata-view-model-wiz__title'
    )
    let title = clean(titleEl ? titleEl.textContent : '')
    if (!title && link) title = clean(link.getAttribute('title') || link.getAttribute('aria-label') || '')
    if (!title) {
      const titled = card.querySelector('a#thumbnail[title]')
      if (titled) title = clean(titled.getAttribute('title') || '')
    }
    if (!title) title = 'YouTube video'
    if (title.length > 200) title = `${title.slice(0, 197).trimEnd()}…`

    const channelEl = card.querySelector(
      '#channel-name, ytd-channel-name, .ytd-video-meta-block #text, .yt-content-metadata-view-model__metadata-text, .yt-content-metadata-view-model-wiz__metadata-text'
    )
    let channel = ''
    if (channelEl) {
      channel = clean(channelEl.textContent)
      // Channel chips can include a "Verified" label; keep the first line only.
      channel = channel.split('\n')[0].trim()
    }
    if (!channel) {
      const channelLink = card.querySelector('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"]')
      if (channelLink) channel = clean(channelLink.textContent)
    }
    if (channel.length > 120) channel = `${channel.slice(0, 119).trimEnd()}…`

    const img = (link && link.querySelector('img')) || card.querySelector('img')
    let thumbnail = (img && img.getAttribute('src')) || ''
    if (!/^https?:\/\//i.test(thumbnail)) {
      thumbnail = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
    }

    return { videoId, isShort, title, channel, thumbnail }
  }

  function clean(value) {
    return String(value || '').replace(/\s+/g, ' ').trim()
  }

  /* ---------------------------------------------------------------- */
  /* Button                                                           */
  /* ---------------------------------------------------------------- */

  function setButtonState(button, saved) {
    const compact = button.dataset.compact === 'true'
    button.classList.toggle('is-saved', saved)
    button.setAttribute('aria-pressed', String(saved))
    button.title = saved ? 'Saved for later. Click to remove.' : 'Save this video for later'
    button.setAttribute('aria-label', saved ? 'Remove from Save for Later' : 'Save this video for later')
    button.textContent = saved ? (compact ? 'Saved' : '✓ Saved') : compact ? '+ Save' : '+ Save for Later'
  }

  function applyStateToButtons(videoId, saved) {
    for (const button of document.querySelectorAll(`.${BUTTON_CLASS}[data-video-id="${cssEscape(videoId)}"]`)) {
      setButtonState(button, saved)
    }
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value)
    return String(value).replace(/["\\]/g, '\\$&')
  }

  function createButton(info, card) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = BUTTON_CLASS
    button.dataset.videoId = info.videoId
    button.dataset.bmYt = '1'
    if (card.matches(COMPACT_CARDS)) button.dataset.compact = 'true'
    setButtonState(button, savedIds.has(info.videoId))
    button.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      toggleSave(info, button)
    })
    return button
  }

  function enhanceCard(card) {
    if (!card || card.nodeType !== 1) return
    if (card.hasAttribute('data-bm-yt-card')) return
    if (card.parentElement && card.parentElement.closest(CARD_SELECTOR)) return

    const info = videoInfoFromCard(card)
    if (!info) return

    card.setAttribute('data-bm-yt-card', '1')
    card.classList.add('bm-yt-host')
    const button = createButton(info, card)
    card.appendChild(button)
  }

  /* ---------------------------------------------------------------- */
  /* Save / remove                                                    */
  /* ---------------------------------------------------------------- */

  async function readVideos() {
    const data = await chrome.storage.local.get(STORAGE_KEY)
    return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : []
  }

  async function toggleSave(info, button) {
    if (pending.has(info.videoId)) return
    pending.add(info.videoId)
    button.disabled = true
    try {
      const videos = await readVideos()
      const existing = videos.findIndex((video) => video && video.videoId === info.videoId)

      if (existing !== -1) {
        const next = videos.filter((_, index) => index !== existing)
        await chrome.storage.local.set({ [STORAGE_KEY]: next })
        savedIds.delete(info.videoId)
        applyStateToButtons(info.videoId, false)
        showToast('Removed from saved videos')
      } else {
        const now = Date.now()
        const video = {
          id: `yt-${info.videoId}`,
          videoId: info.videoId,
          url: `https://www.youtube.com/watch?v=${info.videoId}`,
          title: info.title,
          channel: info.channel,
          thumbnail: info.thumbnail,
          isShort: Boolean(info.isShort),
          savedAt: now,
          watched: false,
          watchedAt: null,
        }
        const next = [video, ...videos.filter((item) => item && item.videoId !== info.videoId)]
        await chrome.storage.local.set({ [STORAGE_KEY]: next })
        savedIds.add(info.videoId)
        applyStateToButtons(info.videoId, true)
        showToast('Saved for later')
      }
    } catch (error) {
      console.error('[Bookmark Later] Could not save video:', error)
      showToast('Could not save. Browser storage is unavailable.', true)
    } finally {
      pending.delete(info.videoId)
      button.disabled = false
    }
  }

  function syncFromStorage(value) {
    savedIds.clear()
    if (Array.isArray(value)) {
      for (const video of value) {
        if (video && video.videoId) savedIds.add(video.videoId)
      }
    }
    for (const button of document.querySelectorAll(`.${BUTTON_CLASS}[data-video-id]`)) {
      setButtonState(button, savedIds.has(button.dataset.videoId))
    }
  }

  /* ---------------------------------------------------------------- */
  /* Toast                                                            */
  /* ---------------------------------------------------------------- */

  function showToast(text, isError) {
    if (!toastNode) {
      toastNode = document.createElement('div')
      toastNode.className = 'bm-yt-toast'
      toastNode.setAttribute('role', 'status')
      toastNode.setAttribute('aria-live', 'polite')
      document.body.appendChild(toastNode)
    }
    toastNode.textContent = text
    toastNode.classList.toggle('is-error', Boolean(isError))
    toastNode.classList.add('is-visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      if (toastNode) toastNode.classList.remove('is-visible')
    }, 2200)
  }

  /* ---------------------------------------------------------------- */
  /* Scanning (SPA navigation + infinite scroll)                      */
  /* ---------------------------------------------------------------- */

  function scan() {
    const cards = document.querySelectorAll(CARD_SELECTOR)
    for (const card of cards) enhanceCard(card)
  }

  function scheduleScan() {
    if (scanTimer) return
    scanTimer = setTimeout(() => {
      scanTimer = null
      scan()
    }, 120)
  }

  function startObserver() {
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type !== 'childList') continue
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue
          if (node.matches(CARD_SELECTOR) || node.querySelector(CARD_SELECTOR)) {
            scheduleScan()
            return
          }
        }
      }
    })
    observer.observe(document.documentElement, { childList: true, subtree: true })
  }

  async function init() {
    startObserver()

    window.addEventListener('yt-navigate-finish', scheduleScan)
    window.addEventListener('yt-page-data-updated', scheduleScan)
    document.addEventListener('yt-navigate-finish', scheduleScan)

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return
      syncFromStorage(changes[STORAGE_KEY].newValue)
    })

    try {
      syncFromStorage(await readVideos())
    } catch (error) {
      console.error('[Bookmark Later] Could not read saved videos:', error)
    }
    scheduleScan()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true })
  } else {
    init()
  }
})()
