/**
 * Bookmark Later – toolbar popup.
 *
 * Shows the current tab and the other open tabs in this window. The current
 * tab is selected by default, so saving it takes one click. Other tabs can be
 * ticked and saved without switching to them, and tabs are never closed.
 */
import {
  REMINDER_PRESETS,
  isBookmarkableUrl,
  computeReminderTime,
  saveTabToBookmarks,
  formatReminderTime,
  readableUrl,
} from './lib/bookmarkLater.js'
import { getBookmarks, saveBookmarks } from './storage.js'
import { createFavicon } from './ui.js'

const state = { tabs: [], selected: new Set(), saving: false }

const els = {
  list: document.getElementById('tab-list'),
  noTabs: document.getElementById('no-tabs'),
  search: document.getElementById('tab-search'),
  notes: document.getElementById('notes'),
  preset: document.getElementById('reminder-preset'),
  customField: document.getElementById('custom-time-field'),
  customTime: document.getElementById('custom-time'),
  save: document.getElementById('save-button'),
  count: document.getElementById('selected-count'),
  message: document.getElementById('message'),
  dashboard: document.getElementById('open-dashboard'),
}

fillReminderOptions()
init()

function fillReminderOptions() {
  els.preset.replaceChildren(
    ...REMINDER_PRESETS.map((preset) => {
      const option = document.createElement('option')
      option.value = preset.value
      option.textContent = preset.label
      return option
    })
  )
  els.preset.value = 'now'
}

async function init() {
  try {
    await getBookmarks()
  } catch (error) {
    showMessage(error.message, 'error')
  }

  let tabs = []
  try {
    tabs = await chrome.tabs.query({ currentWindow: true })
  } catch (error) {
    showMessage('Could not read the open tabs.', 'error')
  }

  state.tabs = tabs
    .map((tab) => ({
      id: tab.id,
      title: (tab.title || '').trim(),
      url: (tab.url || '').trim(),
      favIconUrl: tab.favIconUrl || '',
      active: Boolean(tab.active),
      bookmarkable: isBookmarkableUrl(tab.url),
    }))
    .sort((a, b) => Number(b.active) - Number(a.active))

  const current = state.tabs.find((tab) => tab.active && tab.bookmarkable)
  if (current) state.selected.add(current.id)

  renderTabs()
  updateFooter()

  els.search.addEventListener('input', renderTabs)
  els.preset.addEventListener('change', () => {
    els.customField.hidden = els.preset.value !== 'custom'
    if (!els.customField.hidden) els.customTime.focus()
  })
  els.save.addEventListener('click', handleSave)
  els.dashboard.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') })
  })
  els.save.title = 'Save selected tabs (Ctrl+Enter)'
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!els.save.disabled) els.save.click()
    }
  })
}

function renderTabs() {
  const query = els.search.value.trim().toLowerCase()
  const visible = state.tabs.filter((tab) => {
    if (!query) return true
    return tab.title.toLowerCase().includes(query) || tab.url.toLowerCase().includes(query)
  })

  els.list.replaceChildren(...visible.map(renderTabItem))
  els.noTabs.hidden = visible.length > 0
}

function renderTabItem(tab) {
  const li = document.createElement('li')
  li.className = 'tab-item'
  if (tab.active) li.classList.add('is-current')
  if (!tab.bookmarkable) li.classList.add('is-ineligible')
  if (state.selected.has(tab.id)) li.classList.add('is-selected')

  const label = document.createElement('label')
  label.className = 'tab-label'

  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'
  checkbox.className = 'tab-checkbox'
  checkbox.checked = state.selected.has(tab.id)
  checkbox.disabled = !tab.bookmarkable
  checkbox.setAttribute('aria-label', `Select ${tab.title || readableUrl(tab.url) || 'this tab'}`)
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) state.selected.add(tab.id)
    else state.selected.delete(tab.id)
    li.classList.toggle('is-selected', checkbox.checked)
    updateFooter()
  })
  label.appendChild(checkbox)
  label.appendChild(createFavicon(tab.favIconUrl, tab.title || tab.url))

  const text = document.createElement('span')
  text.className = 'tab-text'

  const title = document.createElement('span')
  title.className = 'tab-title'
  title.textContent = tab.title || 'Untitled tab'
  text.appendChild(title)

  const url = document.createElement('span')
  url.className = 'tab-url'
  url.textContent = tab.bookmarkable ? readableUrl(tab.url) : 'Browser page — cannot be bookmarked'
  text.appendChild(url)

  label.appendChild(text)
  li.appendChild(label)

  if (tab.active) {
    const badge = document.createElement('span')
    badge.className = 'tab-badge'
    badge.textContent = 'Current'
    li.appendChild(badge)
  }

  return li
}

function updateFooter() {
  const count = state.tabs.filter((tab) => state.selected.has(tab.id) && tab.bookmarkable).length
  els.count.textContent = `${count} tab${count === 1 ? '' : 's'} selected`
  els.save.disabled = count === 0 || state.saving
  els.save.textContent = state.saving ? 'Saving…' : count > 0 ? `Bookmark Later (${count})` : 'Bookmark Later'
  updateNotesField(count)
}

function updateNotesField(count) {
  if (count > 1) {
    els.notes.disabled = true
    els.notes.placeholder = 'Notes can be added when one tab is selected'
  } else {
    els.notes.disabled = false
    els.notes.placeholder = 'Why are you saving this page?'
  }
}

async function handleSave() {
  if (state.saving) return
  hideMessage()

  const selectedTabs = state.tabs.filter((tab) => state.selected.has(tab.id) && tab.bookmarkable)
  if (selectedTabs.length === 0) {
    showMessage('Select at least one tab to save.', 'error')
    return
  }

  const reminder = computeReminderTime(els.preset.value, Date.now(), els.customTime.value)
  if (!reminder.ok) {
    showMessage(reminder.error, 'error')
    return
  }

  state.saving = true
  updateFooter()

  let bookmarks
  try {
    bookmarks = await getBookmarks()
  } catch (error) {
    state.saving = false
    updateFooter()
    showMessage(error.message, 'error')
    return
  }

  const counts = { created: 0, updated: 0, duplicate: 0, ineligible: 0 }
  // One note belongs to one tab. Saving several tabs at once leaves notes empty
  // so the same text is never copied into every tab.
  const notes = selectedTabs.length === 1 ? els.notes.value : ''
  for (const tab of selectedTabs) {
    const outcome = saveTabToBookmarks(bookmarks, tab, {
      notes,
      reminderAt: reminder.reminderAt,
      now: Date.now(),
    })
    bookmarks = outcome.bookmarks
    counts[outcome.result.status] = (counts[outcome.result.status] || 0) + 1
  }

  try {
    await saveBookmarks(bookmarks)
  } catch (error) {
    state.saving = false
    updateFooter()
    showMessage(error.message, 'error')
    return
  }

  state.saving = false
  els.notes.value = ''
  els.customTime.value = ''
  els.preset.value = 'now'
  els.customField.hidden = true
  updateFooter()

  const parts = []
  if (counts.created) parts.push(`Saved ${counts.created} tab${counts.created === 1 ? '' : 's'} for later`)
  if (counts.updated) parts.push(`updated ${counts.updated} already saved tab${counts.updated === 1 ? '' : 's'}`)
  if (counts.duplicate) parts.push(`${counts.duplicate} ${counts.duplicate === 1 ? 'was' : 'were'} already saved`)
  let text = `${parts.join(' · ')}.`
  if (reminder.reminderAt) text += ` Reminder set ${formatReminderTime(reminder.reminderAt)}.`
  showMessage(text, 'success')
}

function showMessage(text, kind) {
  els.message.textContent = text
  els.message.className = `later-message ${kind}`
  els.message.hidden = false
}

function hideMessage() {
  els.message.hidden = true
  els.message.textContent = ''
}
