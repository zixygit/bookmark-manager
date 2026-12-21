/**
 * Bookmark Later – dashboard (options page).
 *
 * Two views: "Saved tabs" and "YouTube". View, search, sort, edit, complete,
 * delete and reopen saved tabs and videos, and see upcoming reminders.
 * Backup and restore live in one small dialog. Data stays in
 * chrome.storage.local on this machine.
 */
import {
  filterAndSortBookmarks,
  upcomingReminders,
  updateBookmark,
  deleteBookmark,
  formatSavedDate,
  formatReminderTime,
  formatFullReminder,
  readableUrl,
} from './lib/bookmarkLater.js'
import { filterAndSortVideos, setYouTubeWatched, removeYouTubeVideo } from './lib/youtube.js'
import { buildBackup, parseBackup, mergeBackups, toBookmarksHtml } from './lib/backup.js'
import { getBookmarks, saveBookmarks, getVideos, saveVideos } from './storage.js'
import { el, createFavicon } from './ui.js'

const THEME_KEY = 'bookmark-theme'
const TAB_SORTS = ['newest', 'oldest', 'title', 'reminder']
const VIDEO_SORTS = ['newest', 'oldest', 'title', 'channel']

const state = {
  bookmarks: [],
  videos: [],
  view: 'tabs',
  query: '',
  tabStatus: 'all',
  videoStatus: 'all',
  sort: 'newest',
  editingId: null,
  toastTimer: null,
  theme: 'light',
}

const dom = {
  count: document.getElementById('count'),
  themeToggle: document.getElementById('theme-toggle'),
  openBackup: document.getElementById('open-backup'),
  tabTabs: document.getElementById('tab-tabs'),
  tabVideos: document.getElementById('tab-videos'),
  tabCountTabs: document.getElementById('tab-count-tabs'),
  tabCountVideos: document.getElementById('tab-count-videos'),
  remindersSection: document.getElementById('reminders-section'),
  reminderList: document.getElementById('reminder-list'),
  noReminders: document.getElementById('no-reminders'),
  search: document.getElementById('search'),
  tabsFilters: document.getElementById('tabs-filters'),
  videoFilters: document.getElementById('video-filters'),
  sort: document.getElementById('sort'),
  list: document.getElementById('saved-list'),
  videoList: document.getElementById('video-list'),
  emptyState: document.getElementById('empty-state'),
  emptyIconTabs: document.getElementById('empty-icon-tabs'),
  emptyIconVideos: document.getElementById('empty-icon-videos'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDesc: document.getElementById('empty-desc'),
  emptyAction: document.getElementById('empty-action'),
  backupDialog: document.getElementById('backup-dialog'),
  backupSummary: document.getElementById('backup-summary'),
  exportJson: document.getElementById('export-json'),
  exportHtml: document.getElementById('export-html'),
  importBtn: document.getElementById('import-json'),
  importFile: document.getElementById('import-file'),
  backupClose: document.getElementById('backup-close'),
  toast: document.getElementById('toast'),
}

init()

async function init() {
  initTheme()

  dom.search.addEventListener('input', () => {
    state.query = dom.search.value
    render()
  })
  dom.sort.addEventListener('change', () => {
    state.sort = dom.sort.value
    render()
  })
  wireFilters(dom.tabsFilters, (status) => {
    state.tabStatus = status
  })
  wireFilters(dom.videoFilters, (status) => {
    state.videoStatus = status
  })
  dom.tabTabs.addEventListener('click', () => switchView('tabs'))
  dom.tabVideos.addEventListener('click', () => switchView('videos'))
  dom.emptyAction.addEventListener('click', clearFilters)
  dom.themeToggle.addEventListener('click', toggleTheme)

  dom.openBackup.addEventListener('click', openBackup)
  dom.backupClose.addEventListener('click', closeBackup)
  dom.exportJson.addEventListener('click', handleExportJson)
  dom.exportHtml.addEventListener('click', handleExportHtml)
  dom.importBtn.addEventListener('click', () => dom.importFile.click())
  dom.importFile.addEventListener('change', handleImportFile)
  dom.backupDialog.addEventListener('click', (event) => {
    if (event.target === dom.backupDialog) closeBackup()
  })

  document.addEventListener('keydown', handleKeydown)

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return
    let changed = false
    if (changes.bookmarks) {
      state.bookmarks = Array.isArray(changes.bookmarks.newValue) ? changes.bookmarks.newValue : []
      changed = true
    }
    if (changes.youtubeVideos) {
      state.videos = Array.isArray(changes.youtubeVideos.newValue) ? changes.youtubeVideos.newValue : []
      changed = true
    }
    if (changed) render()
  })

  try {
    state.bookmarks = await getBookmarks()
  } catch (error) {
    showToast(error.message, 'error')
  }
  try {
    state.videos = await getVideos()
  } catch (error) {
    showToast(error.message, 'error')
  }
  render()
}

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

function initTheme() {
  let theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored) theme = JSON.parse(stored)
  } catch {
    // Keep the OS preference.
  }
  applyTheme(theme)
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark')
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(state.theme))
  } catch {
    // Theme just won't persist.
  }
}

function applyTheme(theme) {
  state.theme = theme
  document.documentElement.setAttribute('data-theme', theme)
  dom.themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')
}

/* ------------------------------------------------------------------ */
/* Views, filters and rendering                                        */
/* ------------------------------------------------------------------ */

function wireFilters(container, onPick) {
  container.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-status]')
    if (!button) return
    onPick(button.dataset.status)
    syncFilterButtons()
    render()
  })
}

function syncFilterButtons() {
  for (const button of dom.tabsFilters.querySelectorAll('button[data-status]')) {
    button.setAttribute('aria-pressed', String(button.dataset.status === state.tabStatus))
  }
  for (const button of dom.videoFilters.querySelectorAll('button[data-status]')) {
    button.setAttribute('aria-pressed', String(button.dataset.status === state.videoStatus))
  }
}

function switchView(view) {
  if (view !== 'tabs' && view !== 'videos') return
  state.view = view
  state.editingId = null
  render()
}

function render() {
  const activeTabs = state.bookmarks.filter((b) => !b.completed).length
  const unwatched = state.videos.filter((v) => !v.watched).length

  dom.count.textContent =
    state.view === 'videos'
      ? `${state.videos.length} saved · ${unwatched} to watch`
      : `${state.bookmarks.length} saved · ${activeTabs} to revisit`
  dom.tabCountTabs.textContent = String(state.bookmarks.length)
  dom.tabCountVideos.textContent = String(state.videos.length)
  dom.tabTabs.setAttribute('aria-selected', String(state.view === 'tabs'))
  dom.tabVideos.setAttribute('aria-selected', String(state.view === 'videos'))

  dom.remindersSection.hidden = state.view !== 'tabs'
  dom.tabsFilters.hidden = state.view !== 'tabs'
  dom.videoFilters.hidden = state.view !== 'videos'

  const allowed = state.view === 'tabs' ? TAB_SORTS : VIDEO_SORTS
  for (const option of dom.sort.options) option.hidden = !allowed.includes(option.value)
  if (!allowed.includes(state.sort)) {
    state.sort = 'newest'
    dom.sort.value = 'newest'
  }
  dom.search.placeholder =
    state.view === 'videos' ? 'Search title, channel or URL…' : 'Search title, URL or notes…'

  syncFilterButtons()

  if (state.view === 'tabs') {
    renderReminders()
    renderList()
  } else {
    renderVideoList()
  }
}

function updateEmpty({ icon, title, desc, showAction }) {
  dom.emptyState.hidden = false
  dom.emptyIconTabs.hidden = icon !== 'tabs'
  dom.emptyIconVideos.hidden = icon !== 'videos'
  dom.emptyTitle.textContent = title
  dom.emptyDesc.textContent = desc
  dom.emptyAction.hidden = !showAction
  dom.list.hidden = true
  dom.videoList.hidden = true
}

function renderReminders() {
  const now = Date.now()
  const reminders = upcomingReminders(state.bookmarks)

  dom.reminderList.replaceChildren(
    ...reminders.map((bookmark) => {
      const overdue = bookmark.reminderAt <= now
      const li = el('li', `reminder-item${overdue ? ' is-overdue' : ''}`)

      const text = el('div', 'reminder-text')
      const title = el('button', 'reminder-title', bookmark.title || bookmark.url)
      title.type = 'button'
      title.title = 'Open this saved page in a new tab'
      title.addEventListener('click', () => openBookmark(bookmark.url))
      text.appendChild(title)

      const when = el(
        'span',
        'reminder-when',
        `${overdue ? 'Overdue' : formatReminderTime(bookmark.reminderAt, now)} · ${formatFullReminder(bookmark.reminderAt)}`
      )
      text.appendChild(when)
      li.appendChild(text)

      const open = el('button', 'btn-secondary btn-small', 'Open')
      open.type = 'button'
      open.addEventListener('click', () => openBookmark(bookmark.url))
      li.appendChild(open)

      return li
    })
  )
  dom.noReminders.hidden = reminders.length > 0
}

function renderList() {
  const filtered = filterAndSortBookmarks(state.bookmarks, {
    query: state.query,
    status: state.tabStatus,
    sort: state.sort,
  })

  dom.list.replaceChildren(...filtered.map(renderCard))

  if (filtered.length === 0) {
    const hasAny = state.bookmarks.length > 0
    updateEmpty({
      icon: 'tabs',
      title: hasAny ? 'No saved tabs match your search or filter' : 'No saved tabs yet',
      desc: hasAny
        ? 'Try a different search, or clear the filters to see all saved tabs.'
        : 'Click the Bookmark Later button in your browser toolbar, tick the tab you want to save, and click Bookmark Later. Saved tabs show up here.',
      showAction: hasAny,
    })
    return
  }

  dom.emptyState.hidden = true
  dom.list.hidden = false
  dom.videoList.hidden = true
}

function renderCard(bookmark) {
  const card = el('article', `bookmark-card later-card${bookmark.completed ? ' is-completed' : ''}`)

  const top = el('div', 'card-top')
  top.appendChild(createFavicon(bookmark.favicon, bookmark.title || bookmark.url))
  if (bookmark.completed) {
    top.appendChild(el('span', 'status-chip', 'Completed'))
  }
  card.appendChild(top)

  if (state.editingId === bookmark.id) {
    card.appendChild(renderEditForm(bookmark))
    return card
  }

  const title = el('a', 'card-title', bookmark.title || bookmark.url)
  title.href = bookmark.url
  title.target = '_blank'
  title.rel = 'noopener noreferrer'
  title.title = 'Open in a new tab'
  card.appendChild(title)

  card.appendChild(el('span', 'card-url', readableUrl(bookmark.url)))

  if (bookmark.notes) {
    card.appendChild(el('p', 'card-notes', bookmark.notes))
  }

  const meta = el('div', 'card-meta')
  meta.appendChild(el('span', 'card-time', `Saved ${formatSavedDate(bookmark.createdAt)}`))
  if (bookmark.reminderAt) {
    const overdue = bookmark.reminderAt <= Date.now() && !bookmark.completed
    const label = bookmark.completed ? 'Reminder' : overdue ? 'Reminder overdue' : 'Reminder'
    meta.appendChild(
      el(
        'span',
        `card-reminder${overdue ? ' is-overdue' : ''}`,
        `${label} · ${formatFullReminder(bookmark.reminderAt)} (${formatReminderTime(bookmark.reminderAt)})`
      )
    )
  }
  card.appendChild(meta)

  const actions = el('div', 'card-actions')

  const edit = el('button', 'btn-secondary btn-small', 'Edit')
  edit.type = 'button'
  edit.setAttribute('aria-label', `Edit ${bookmark.title || bookmark.url}`)
  edit.addEventListener('click', () => {
    state.editingId = bookmark.id
    renderList()
  })
  actions.appendChild(edit)

  const toggle = el('button', 'btn-secondary btn-small', bookmark.completed ? 'Reopen' : 'Mark done')
  toggle.type = 'button'
  toggle.setAttribute('aria-label', `${bookmark.completed ? 'Reopen' : 'Mark as done'} ${bookmark.title || bookmark.url}`)
  toggle.addEventListener('click', () => handleToggleCompleted(bookmark))
  actions.appendChild(toggle)

  const remove = el('button', 'btn-danger btn-small', 'Delete')
  remove.type = 'button'
  remove.setAttribute('aria-label', `Delete ${bookmark.title || bookmark.url}`)
  remove.addEventListener('click', () => handleDelete(bookmark))
  actions.appendChild(remove)

  card.appendChild(actions)
  return card
}

function renderEditForm(bookmark) {
  const form = el('form', 'edit-form')

  const titleLabel = el('label', 'field')
  titleLabel.appendChild(el('span', 'field-label', 'Title'))
  const titleInput = document.createElement('input')
  titleInput.type = 'text'
  titleInput.className = 'edit-title'
  titleInput.value = bookmark.title || ''
  titleInput.maxLength = 200
  titleInput.required = true
  titleLabel.appendChild(titleInput)
  form.appendChild(titleLabel)

  const notesLabel = el('label', 'field')
  notesLabel.appendChild(el('span', 'field-label', 'Notes'))
  const notesInput = document.createElement('textarea')
  notesInput.rows = 2
  notesInput.className = 'edit-notes'
  notesInput.value = bookmark.notes || ''
  notesInput.maxLength = 500
  notesLabel.appendChild(notesInput)
  form.appendChild(notesLabel)

  const actions = el('div', 'card-actions')
  const save = el('button', 'btn-primary btn-small', 'Save changes')
  save.type = 'submit'
  const cancel = el('button', 'btn-secondary btn-small', 'Cancel')
  cancel.type = 'button'
  cancel.addEventListener('click', () => {
    state.editingId = null
    renderList()
  })
  actions.append(save, cancel)
  form.appendChild(actions)

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const newTitle = titleInput.value.trim()
    if (!newTitle) {
      showToast('Title cannot be empty.', 'error')
      titleInput.focus()
      return
    }
    handleUpdate(bookmark.id, { title: newTitle, notes: notesInput.value })
  })

  requestAnimationFrame(() => {
    if (state.editingId === bookmark.id) titleInput.focus()
  })
  return form
}

/* ------------------------------------------------------------------ */
/* YouTube view                                                        */
/* ------------------------------------------------------------------ */

function renderVideoList() {
  const filtered = filterAndSortVideos(state.videos, {
    query: state.query,
    status: state.videoStatus,
    sort: state.sort,
  })

  dom.videoList.replaceChildren(...filtered.map(renderVideoCard))

  if (filtered.length === 0) {
    const hasAny = state.videos.length > 0
    updateEmpty({
      icon: 'videos',
      title: hasAny ? 'No saved videos match your search or filter' : 'No saved videos yet',
      desc: hasAny
        ? 'Try a different search, or clear the filters to see all saved videos.'
        : 'Open YouTube and click "Save for Later" on any video card. It works on the Home feed, search results and the watch page. Saved videos show up here.',
      showAction: hasAny,
    })
    return
  }

  dom.emptyState.hidden = true
  dom.videoList.hidden = false
  dom.list.hidden = true
}

function renderVideoCard(video) {
  const card = el('article', `bookmark-card video-card${video.watched ? ' is-watched' : ''}`)

  const thumb = el('a', 'video-thumb')
  thumb.href = video.url
  thumb.target = '_blank'
  thumb.rel = 'noopener noreferrer'
  thumb.title = 'Open on YouTube in a new tab'
  thumb.setAttribute('aria-label', `Open ${video.title || 'video'} on YouTube`)

  const makeFallback = () => {
    const span = el('span', 'video-thumb-fallback', '▶')
    span.setAttribute('aria-hidden', 'true')
    return span
  }
  if (video.thumbnail) {
    const img = document.createElement('img')
    img.className = 'video-thumb-img'
    img.alt = ''
    img.loading = 'lazy'
    img.src = video.thumbnail
    img.addEventListener('error', () => img.replaceWith(makeFallback()), { once: true })
    thumb.appendChild(img)
  } else {
    thumb.appendChild(makeFallback())
  }
  if (video.isShort) thumb.appendChild(el('span', 'video-short-chip', 'Short'))
  card.appendChild(thumb)

  const body = el('div', 'video-body')
  if (video.watched) {
    const top = el('div', 'card-top')
    top.appendChild(el('span', 'status-chip', 'Watched'))
    body.appendChild(top)
  }

  const title = el('a', 'card-title', video.title || 'YouTube video')
  title.href = video.url
  title.target = '_blank'
  title.rel = 'noopener noreferrer'
  title.title = video.title || video.url
  body.appendChild(title)

  body.appendChild(el('span', 'video-channel', video.channel || 'YouTube'))

  const meta = el('div', 'card-meta')
  meta.appendChild(el('span', 'card-time', `Saved ${formatSavedDate(video.savedAt)}`))
  if (video.watched && video.watchedAt) {
    meta.appendChild(el('span', 'card-time', `Watched ${formatSavedDate(video.watchedAt)}`))
  }
  body.appendChild(meta)

  const actions = el('div', 'card-actions')

  const open = el('button', 'btn-secondary btn-small', 'Open')
  open.type = 'button'
  open.setAttribute('aria-label', `Open ${video.title || 'video'} on YouTube`)
  open.addEventListener('click', () => openBookmark(video.url))
  actions.appendChild(open)

  const toggle = el('button', 'btn-secondary btn-small', video.watched ? 'Mark unwatched' : 'Mark watched')
  toggle.type = 'button'
  toggle.setAttribute(
    'aria-label',
    `${video.watched ? 'Mark as unwatched' : 'Mark as watched'} ${video.title || 'video'}`
  )
  toggle.addEventListener('click', () => handleToggleWatched(video))
  actions.appendChild(toggle)

  const remove = el('button', 'btn-danger btn-small', 'Delete')
  remove.type = 'button'
  remove.setAttribute('aria-label', `Delete ${video.title || 'video'}`)
  remove.addEventListener('click', () => handleDeleteVideo(video))
  actions.appendChild(remove)

  body.appendChild(actions)
  card.appendChild(body)
  return card
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

async function persist(next) {
  try {
    await saveBookmarks(next)
    state.bookmarks = next
    render()
    return true
  } catch (error) {
    showToast(error.message, 'error')
    return false
  }
}

async function persistVideos(next) {
  try {
    await saveVideos(next)
    state.videos = next
    render()
    return true
  } catch (error) {
    showToast(error.message, 'error')
    return false
  }
}

async function handleUpdate(id, changes) {
  const { bookmarks } = updateBookmark(state.bookmarks, id, changes)
  const ok = await persist(bookmarks)
  if (!ok) return
  state.editingId = null
  renderList()
  showToast('Bookmark updated.', 'success')
}

async function handleToggleCompleted(bookmark) {
  const { bookmarks } = updateBookmark(state.bookmarks, bookmark.id, { completed: !bookmark.completed })
  const ok = await persist(bookmarks)
  if (ok) {
    showToast(bookmark.completed ? 'Moved back to saved tabs.' : 'Marked as done.', 'success')
  }
}

async function handleDelete(bookmark) {
  const next = deleteBookmark(state.bookmarks, bookmark.id)
  const ok = await persist(next)
  if (!ok) return
  if (state.editingId === bookmark.id) state.editingId = null
  showToast('Bookmark deleted.', 'success', {
    label: 'Undo',
    onClick: async () => {
      if (state.bookmarks.some((b) => b.id === bookmark.id)) return
      const restored = await persist([bookmark, ...state.bookmarks])
      if (restored) showToast('Bookmark restored.', 'success')
    },
  })
}

async function handleToggleWatched(video) {
  const { videos } = setYouTubeWatched(state.videos, video.id, !video.watched)
  const ok = await persistVideos(videos)
  if (ok) {
    showToast(video.watched ? 'Moved back to your watch list.' : 'Marked as watched.', 'success')
  }
}

async function handleDeleteVideo(video) {
  const index = state.videos.findIndex((v) => v.id === video.id)
  const next = removeYouTubeVideo(state.videos, video.id)
  const ok = await persistVideos(next)
  if (!ok) return
  showToast('Video deleted.', 'success', {
    label: 'Undo',
    onClick: async () => {
      if (state.videos.some((v) => v.id === video.id)) return
      const restored = state.videos.slice()
      restored.splice(Math.min(Math.max(index, 0), restored.length), 0, video)
      const done = await persistVideos(restored)
      if (done) showToast('Video restored.', 'success')
    },
  })
}

function openBookmark(url) {
  chrome.tabs.create({ url })
}

function clearQuery() {
  state.query = ''
  dom.search.value = ''
  render()
}

function clearFilters() {
  state.query = ''
  state.tabStatus = 'all'
  state.videoStatus = 'all'
  dom.search.value = ''
  dom.sort.value = 'newest'
  state.sort = 'newest'
  syncFilterButtons()
  render()
  dom.search.focus()
}

/* ------------------------------------------------------------------ */
/* Backup and restore                                                  */
/* ------------------------------------------------------------------ */

function openBackup() {
  const tabCount = state.bookmarks.length
  const videoCount = state.videos.length
  dom.backupSummary.textContent = `${tabCount} saved tab${tabCount === 1 ? '' : 's'} and ${videoCount} saved video${videoCount === 1 ? '' : 's'} will be included.`
  if (typeof dom.backupDialog.showModal === 'function') dom.backupDialog.showModal()
  else dom.backupDialog.setAttribute('open', '')
}

function closeBackup() {
  if (typeof dom.backupDialog.close === 'function' && dom.backupDialog.open) dom.backupDialog.close()
  else dom.backupDialog.removeAttribute('open')
}

function dateStamp(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function download(filename, text, type) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function handleExportJson() {
  const backup = buildBackup({ tabs: state.bookmarks, videos: state.videos })
  download(`bookmark-later-backup-${dateStamp()}.json`, JSON.stringify(backup, null, 2), 'application/json')
  showToast(`Backup saved: ${backup.tabs.length} tabs and ${backup.youtubeVideos.length} videos.`, 'success')
}

function handleExportHtml() {
  download(`bookmark-later-bookmarks-${dateStamp()}.html`, toBookmarksHtml(state.bookmarks, state.videos), 'text/html')
  showToast('Bookmarks file saved. Import it in your browser.', 'success')
}

async function handleImportFile() {
  const file = dom.importFile.files && dom.importFile.files[0]
  dom.importFile.value = ''
  if (!file) return

  try {
    if (file.size > 10 * 1024 * 1024) {
      showToast('That file is too large to be a backup.', 'error')
      return
    }
    const parsed = parseBackup(await file.text())
    if (!parsed.ok) {
      showToast(parsed.error, 'error')
      return
    }
    const merged = mergeBackups(state.bookmarks, state.videos, parsed.data)
    await saveBookmarks(merged.tabs)
    await saveVideos(merged.videos)
    state.bookmarks = merged.tabs
    state.videos = merged.videos
    render()
    closeBackup()
    const skipped = merged.skippedTabs + merged.skippedVideos + parsed.data.skipped
    const parts = [
      `Imported ${merged.addedTabs} tab${merged.addedTabs === 1 ? '' : 's'}`,
      `${merged.addedVideos} video${merged.addedVideos === 1 ? '' : 's'}`,
    ]
    let message = `${parts.join(' and ')}.`
    if (skipped > 0) message += ` ${skipped} duplicate or invalid item${skipped === 1 ? '' : 's'} skipped.`
    showToast(message, 'success')
  } catch (error) {
    showToast(error.message || 'Could not import that file.', 'error')
  }
}

/* ------------------------------------------------------------------ */
/* Keyboard shortcuts                                                  */
/* ------------------------------------------------------------------ */

function handleKeydown(event) {
  const target = event.target
  const tag = target && target.tagName ? target.tagName : ''
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || Boolean(target && target.isContentEditable)
  const dialogOpen = dom.backupDialog.open

  if (event.key === 'Escape' && !dialogOpen) {
    if (target === dom.search) {
      if (state.query) {
        event.preventDefault()
        clearQuery()
      } else {
        dom.search.blur()
      }
      return
    }
    if (typing) return
    if (state.query) {
      event.preventDefault()
      clearQuery()
    }
    return
  }

  if (typing || dialogOpen || event.ctrlKey || event.metaKey || event.altKey) return

  if (event.key === '/') {
    event.preventDefault()
    dom.search.focus()
    if (typeof dom.search.select === 'function') dom.search.select()
  } else if (event.key === '1') {
    switchView('tabs')
  } else if (event.key === '2') {
    switchView('videos')
  } else if (event.key === 'b' || event.key === 'B') {
    event.preventDefault()
    openBackup()
  }
}

/* ------------------------------------------------------------------ */
/* Toast                                                               */
/* ------------------------------------------------------------------ */

function showToast(text, kind = 'success', action) {
  clearTimeout(state.toastTimer)
  dom.toast.className = `toast toast-${kind}`
  dom.toast.replaceChildren(el('span', '', text))
  if (action) {
    const button = el('button', 'toast-btn', action.label)
    button.type = 'button'
    button.addEventListener('click', () => {
      hideToast()
      action.onClick()
    })
    dom.toast.appendChild(button)
  }
  dom.toast.hidden = false
  state.toastTimer = setTimeout(hideToast, action ? 7000 : 4000)
}

function hideToast() {
  clearTimeout(state.toastTimer)
  dom.toast.hidden = true
  dom.toast.replaceChildren()
}
