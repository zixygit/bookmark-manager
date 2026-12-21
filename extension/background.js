/**
 * Bookmark Later – background service worker.
 *
 * Reminders:
 * - A periodic alarm (every minute) catches overdue reminders, including ones
 *   that became due while the browser was closed.
 * - One-shot alarms wake the worker at the exact reminder time.
 * - A bookmark is marked as notified only after its notification is shown,
 *   so the same reminder never fires twice.
 */
import { dueReminders, markReminderNotified } from './lib/bookmarkLater.js'
import { getBookmarks, saveBookmarks } from './storage.js'

const CHECK_ALARM = 'bookmark-later:check'
const REMINDER_ALARM_PREFIX = 'bookmark-later:reminder:'
const NOTIFICATION_PREFIX = 'bookmark-later:'
const PERIOD_MINUTES = 1

function ensurePeriodicAlarm() {
  chrome.alarms
    .get(CHECK_ALARM)
    .then((alarm) => {
      if (!alarm) {
        chrome.alarms.create(CHECK_ALARM, { delayInMinutes: PERIOD_MINUTES, periodInMinutes: PERIOD_MINUTES })
      }
    })
    .catch((error) => console.error('[Bookmark Later] Could not set up reminder alarm:', error))
}

async function syncReminderAlarms() {
  try {
    const bookmarks = await getBookmarks()
    const alarms = await chrome.alarms.getAll()
    const existing = alarms.filter((alarm) => alarm.name.startsWith(REMINDER_ALARM_PREFIX))
    await Promise.all(existing.map((alarm) => chrome.alarms.clear(alarm.name)))

    const now = Date.now()
    for (const bookmark of bookmarks) {
      if (bookmark.reminderAt && !bookmark.completed && !bookmark.reminderNotified) {
        chrome.alarms.create(`${REMINDER_ALARM_PREFIX}${bookmark.id}`, {
          when: Math.max(bookmark.reminderAt, now + 1000),
        })
      }
    }
  } catch (error) {
    console.error('[Bookmark Later] Could not sync reminder alarms:', error)
  }
}

// Serialize reminder checks so one reminder is never shown by two checks at once.
let checkChain = Promise.resolve()

function scheduleReminderCheck() {
  checkChain = checkChain
    .then(checkDueReminders)
    .catch((error) => console.error('[Bookmark Later] Reminder check failed:', error))
  return checkChain
}

async function checkDueReminders() {
  let bookmarks
  try {
    bookmarks = await getBookmarks()
  } catch (error) {
    return
  }

  const due = dueReminders(bookmarks, Date.now())
  if (due.length === 0) return

  const notifiedIds = []
  for (const bookmark of due) {
    try {
      await chrome.notifications.create(`${NOTIFICATION_PREFIX}${bookmark.id}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: 'Bookmark Later',
        message: bookmark.title || bookmark.url,
        contextMessage: 'Reminder: time to revisit this saved page',
        buttons: [{ title: 'Open page' }],
        priority: 2,
      })
      notifiedIds.push(bookmark.id)
    } catch (error) {
      console.error('[Bookmark Later] Could not show reminder:', error)
    }
  }
  if (notifiedIds.length === 0) return

  try {
    const latest = await getBookmarks()
    const marked = markReminderNotified(latest, notifiedIds, Date.now())
    await saveBookmarks(marked)
  } catch (error) {
    console.error('[Bookmark Later] Could not mark reminders as sent:', error)
  }
}

async function openBookmarkFromNotification(notificationId) {
  const bookmarkId = notificationId.slice(NOTIFICATION_PREFIX.length)
  try {
    const bookmarks = await getBookmarks()
    const bookmark = bookmarks.find((b) => b.id === bookmarkId)
    if (bookmark?.url) {
      await chrome.tabs.create({ url: bookmark.url })
    }
  } catch (error) {
    console.error('[Bookmark Later] Could not open saved page:', error)
  } finally {
    chrome.notifications.clear(notificationId)
  }
}

chrome.runtime.onInstalled.addListener(() => {
  ensurePeriodicAlarm()
  syncReminderAlarms()
  scheduleReminderCheck()
})

chrome.runtime.onStartup.addListener(() => {
  ensurePeriodicAlarm()
  syncReminderAlarms()
  scheduleReminderCheck()
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CHECK_ALARM) {
    scheduleReminderCheck()
  } else if (alarm.name.startsWith(REMINDER_ALARM_PREFIX)) {
    // Marking a reminder as sent changes storage, which runs syncReminderAlarms.
    scheduleReminderCheck()
  }
})

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes.bookmarks) return
  syncReminderAlarms()
  scheduleReminderCheck()
})

chrome.notifications.onClicked.addListener((notificationId) => {
  if (notificationId.startsWith(NOTIFICATION_PREFIX)) {
    openBookmarkFromNotification(notificationId)
  }
})

chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
  if (notificationId.startsWith(NOTIFICATION_PREFIX) && buttonIndex === 0) {
    openBookmarkFromNotification(notificationId)
  }
})
