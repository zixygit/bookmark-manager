/**
 * Bookmark Later – Saved Tabs dashboard (options page).
 *
 * View, search, sort, edit, complete, delete and reopen saved tabs, and see
 * upcoming reminders. Data stays in chrome.storage.local on this machine.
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
import { getBookmarks, saveBookmarks } from './storage.js'
import { el, createFavicon } from './ui.js'

const THEME_KEY = 'bookmark-theme'
const state = {
  bookmarks: [],
  query: '',
  status: 'all',
  sort: 'newest',
  editingId: null,
  toastTimer: null,
}

const dom = {
  count: document.getElementById('count'),
  themeToggle: document.getElementById('theme-toggle'),
  reminderList: document.getElementById('reminder-list'),
  noReminders: document.getElementById('no-reminders'),
  search: document.getElementById('search'),
  statusFilters: document.getElementById('status-filters'),
  sort: document.getElementById('sort'),
  list: document.getElementById('saved-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDesc: document.getElementById('empty-desc'),
  emptyAction: document.getElementById('empty-action'),
  toast: document.getElementById('toast'),
}

init()

async function init() {
  initTheme()

  dom.search.addEventListener('input', () => {
    state.query = dom.search.value
    renderList()
  })
  dom.sort.addEventListener('change', () => {
    state.sort = dom.sort.value
    renderList()
  })
  dom.statusFilters.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-status]')
    if (!button) return
    state.status = button.dataset.status
    syncFilterButtons()
    renderList()
  })
  dom.emptyAction.addEventListener('click', clearFilters)
  dom.themeToggle.addEventListener('click', toggleTheme)

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.bookmarks) return
    state.bookmarks = Array.isArray(changes.bookmarks.newValue) ? changes.bookmarks.newValue : []
    render()
  })

  try {
    state.bookmarks = await getBookmarks()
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
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function render() {
  const total = state.bookmarks.length
  const active = state.bookmarks.filter((b) => !b.completed).length
  dom.count.textContent = `${total} saved · ${active} to revisit`
  renderReminders()
  renderList()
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
    status: state.status,
    sort: state.sort,
  })

  dom.list.replaceChildren(...filtered.map(renderCard))

  const hasAny = state.bookmarks.length > 0
  const isEmpty = filtered.length === 0
  dom.emptyState.hidden = !isEmpty
  dom.list.hidden = isEmpty

  if (isEmpty) {
    dom.emptyTitle.textContent = hasAny ? 'No saved tabs match your search or filter' : 'No saved tabs yet'
    dom.emptyDesc.textContent = hasAny
      ? 'Try a different search, or clear the filters to see all saved tabs.'
      : 'Click the Bookmark Later button in your browser toolbar, tick the tab you want to save, and click Bookmark Later. Saved tabs show up here.'
    dom.emptyAction.hidden = !hasAny
  }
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

  requestAnimationFrame(() => titleInput.focus())
  return form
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

function openBookmark(url) {
  chrome.tabs.create({ url })
}

function clearFilters() {
  state.query = ''
  state.status = 'all'
  dom.search.value = ''
  dom.sort.value = 'newest'
  state.sort = 'newest'
  syncFilterButtons()
  renderList()
  dom.search.focus()
}

function syncFilterButtons() {
  for (const button of dom.statusFilters.querySelectorAll('button[data-status]')) {
    button.setAttribute('aria-pressed', String(button.dataset.status === state.status))
  }
}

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
