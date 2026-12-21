import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REMINDER_PRESETS,
  isBookmarkableUrl,
  normalizeUrl,
  readableUrl,
  pickFavicon,
  computeReminderTime,
  createSavedTab,
  saveTabToBookmarks,
  updateBookmark,
  deleteBookmark,
  dueReminders,
  markReminderNotified,
  upcomingReminders,
  filterAndSortBookmarks,
  formatReminderTime,
  formatFullReminder,
  formatSavedDate,
} from '../extension/lib/bookmarkLater.js'

const HOUR = 60 * 60 * 1000
const pad = (n) => String(n).padStart(2, '0')
const toLocalInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

const tab = (overrides = {}) => ({
  url: 'https://example.com/page',
  title: 'Example page',
  favIconUrl: 'https://example.com/favicon.ico',
  ...overrides,
})

test('REMINDER_PRESETS contains save now, 1 hour, tomorrow and custom', () => {
  assert.deepEqual(
    REMINDER_PRESETS.map((p) => p.value),
    ['now', '1h', 'tomorrow', 'custom']
  )
})

test('isBookmarkableUrl accepts only http and https pages', () => {
  assert.equal(isBookmarkableUrl('https://example.com'), true)
  assert.equal(isBookmarkableUrl('http://localhost:3000/app'), true)
  assert.equal(isBookmarkableUrl('  https://example.com/a?b=1  '), true)
  assert.equal(isBookmarkableUrl('chrome://extensions'), false)
  assert.equal(isBookmarkableUrl('chrome-extension://abc/popup.html'), false)
  assert.equal(isBookmarkableUrl('edge://settings'), false)
  assert.equal(isBookmarkableUrl('about:blank'), false)
  assert.equal(isBookmarkableUrl('file:///C:/notes.html'), false)
  assert.equal(isBookmarkableUrl('javascript:alert(1)'), false)
  assert.equal(isBookmarkableUrl('not a url'), false)
  assert.equal(isBookmarkableUrl(''), false)
  assert.equal(isBookmarkableUrl(undefined), false)
})

test('normalizeUrl ignores trailing slash, host case and protocol case but keeps query case', () => {
  assert.equal(normalizeUrl('https://Example.com/'), 'https://example.com')
  assert.equal(normalizeUrl('https://example.com/path/'), 'https://example.com/path')
  assert.equal(
    normalizeUrl('https://example.com/watch?v=AbC123'),
    'https://example.com/watch?v=AbC123'
  )
  assert.notEqual(
    normalizeUrl('https://example.com/watch?v=AbC123'),
    normalizeUrl('https://example.com/watch?v=abc123')
  )
  assert.equal(normalizeUrl('not a url'), 'not a url')
})

test('readableUrl shows host, path and query', () => {
  assert.equal(readableUrl('https://example.com/'), 'example.com')
  assert.equal(readableUrl('https://example.com/docs/page?x=1'), 'example.com/docs/page?x=1')
  assert.equal(readableUrl('not a url'), 'not a url')
})

test('pickFavicon keeps http(s) and data:image icons only', () => {
  assert.equal(pickFavicon({ favIconUrl: 'https://example.com/icon.png' }), 'https://example.com/icon.png')
  assert.equal(pickFavicon({ favIconUrl: 'data:image/png;base64,AAAA' }), 'data:image/png;base64,AAAA')
  assert.equal(pickFavicon({ favIconUrl: 'chrome://favicon/' }), '')
  assert.equal(pickFavicon({}), '')
  assert.equal(pickFavicon(null), '')
})

test('computeReminderTime: save now means no reminder', () => {
  assert.deepEqual(computeReminderTime('now', 1000), { ok: true, reminderAt: null })
  assert.deepEqual(computeReminderTime(undefined, 1000), { ok: true, reminderAt: null })
})

test('computeReminderTime: 1 hour adds one hour', () => {
  const now = 1_700_000_000_000
  assert.deepEqual(computeReminderTime('1h', now), { ok: true, reminderAt: now + HOUR })
})

test('computeReminderTime: tomorrow is 9:00 local time on the next day', () => {
  const now = new Date(2026, 11, 20, 15, 30, 0, 0).getTime()
  const expected = new Date(2026, 11, 21, 9, 0, 0, 0).getTime()
  assert.deepEqual(computeReminderTime('tomorrow', now), { ok: true, reminderAt: expected })
})

test('computeReminderTime: custom future time is accepted', () => {
  const now = new Date(2026, 11, 20, 15, 30, 0, 0).getTime()
  const future = new Date(2026, 11, 20, 18, 45, 0, 0)
  assert.deepEqual(computeReminderTime('custom', now, toLocalInput(future)), {
    ok: true,
    reminderAt: future.getTime(),
  })
})

test('computeReminderTime: custom time in the past or invalid is rejected', () => {
  const now = new Date(2026, 11, 20, 15, 30, 0, 0).getTime()
  const past = new Date(2026, 11, 20, 15, 29, 0, 0)
  const pastResult = computeReminderTime('custom', now, toLocalInput(past))
  assert.equal(pastResult.ok, false)
  assert.match(pastResult.error, /past/i)

  const missing = computeReminderTime('custom', now, '')
  assert.equal(missing.ok, false)

  const invalid = computeReminderTime('custom', now, 'not-a-date')
  assert.equal(invalid.ok, false)

  assert.equal(computeReminderTime('weird', now).ok, false)
})

test('createSavedTab stores title, url, icon, saved time, notes and reminder', () => {
  const now = 1_700_000_000_000
  const reminderAt = now + HOUR
  const saved = createSavedTab(tab(), { notes: '  read later  ', reminderAt, now })
  assert.equal(saved.url, 'https://example.com/page')
  assert.equal(saved.title, 'Example page')
  assert.equal(saved.favicon, 'https://example.com/favicon.ico')
  assert.equal(saved.createdAt, now)
  assert.equal(saved.notes, 'read later')
  assert.equal(saved.reminderAt, reminderAt)
  assert.equal(saved.reminderNotified, false)
  assert.equal(saved.completed, false)
  assert.ok(saved.id)
})

test('createSavedTab falls back when title or favicon is missing', () => {
  const saved = createSavedTab({ url: 'https://www.github.com/user/repo', title: '   ' }, { now: 5 })
  assert.equal(saved.title, 'Github')
  assert.equal(saved.favicon, '')
  assert.equal(saved.reminderAt, null)
})

test('saveTabToBookmarks creates a new entry', () => {
  const { bookmarks, result } = saveTabToBookmarks([], tab(), { notes: 'keep', now: 100 })
  assert.equal(result.status, 'created')
  assert.equal(bookmarks.length, 1)
  assert.equal(bookmarks[0].notes, 'keep')
  assert.equal(bookmarks[0].createdAt, 100)
})

test('saveTabToBookmarks handles the same URL twice without a second entry', () => {
  const first = saveTabToBookmarks([], tab(), { now: 100 })
  const second = saveTabToBookmarks(first.bookmarks, tab({ url: 'https://example.com/page/' }), { now: 200 })
  assert.equal(second.result.status, 'duplicate')
  assert.equal(second.bookmarks.length, 1)
  assert.equal(second.bookmarks, first.bookmarks)
})

test('saveTabToBookmarks updates an existing entry when new notes or reminder are given', () => {
  const first = saveTabToBookmarks([], tab(), { now: 100 })
  const withNotes = saveTabToBookmarks(first.bookmarks, tab(), { notes: 'new note', now: 200 })
  assert.equal(withNotes.result.status, 'updated')
  assert.equal(withNotes.bookmarks.length, 1)
  assert.equal(withNotes.bookmarks[0].notes, 'new note')

  const withReminder = saveTabToBookmarks(withNotes.bookmarks, tab(), { reminderAt: 500, now: 300 })
  assert.equal(withReminder.result.status, 'updated')
  assert.equal(withReminder.bookmarks[0].reminderAt, 500)
  assert.equal(withReminder.bookmarks[0].reminderNotified, false)

  const sameAgain = saveTabToBookmarks(withReminder.bookmarks, tab(), { reminderAt: 500, now: 400 })
  assert.equal(sameAgain.result.status, 'duplicate')
})

test('saveTabToBookmarks rejects browser pages with a clear error', () => {
  const { bookmarks, result } = saveTabToBookmarks([], tab({ url: 'chrome://settings' }), { now: 100 })
  assert.equal(result.status, 'ineligible')
  assert.equal(bookmarks.length, 0)
  assert.ok(result.error)
})

test('saveTabToBookmarks still works when the tab closes before saving', () => {
  // The popup saves a snapshot of the tab, so a closed tab keeps its data.
  const snapshot = tab({ title: 'Closed tab title' })
  const { bookmarks, result } = saveTabToBookmarks([], snapshot, { now: 100 })
  assert.equal(result.status, 'created')
  assert.equal(bookmarks[0].title, 'Closed tab title')
})

test('updateBookmark edits title and notes', () => {
  const { bookmarks } = saveTabToBookmarks([], tab(), { now: 100 })
  const id = bookmarks[0].id
  const updated = updateBookmark(bookmarks, id, { title: '  New title  ', notes: '  note  ' }, 200)
  assert.equal(updated.updated.title, 'New title')
  assert.equal(updated.updated.notes, 'note')
  assert.equal(updated.bookmarks[0].title, 'New title')
  // Original array is not mutated.
  assert.equal(bookmarks[0].title, 'Example page')
})

test('updateBookmark restores a suggested title when title is blank', () => {
  const saved = createSavedTab(tab(), { now: 100 })
  const updated = updateBookmark([saved], saved.id, { title: '   ' }, 200)
  assert.equal(updated.updated.title, 'Example')
})

test('updateBookmark changes and clears the reminder', () => {
  const saved = createSavedTab(tab(), { now: 100, reminderAt: 500 })
  const notified = markReminderNotified([saved], [saved.id], 600)
  assert.equal(notified[0].reminderNotified, true)

  const rescheduled = updateBookmark(notified, saved.id, { reminderAt: 900 }, 700)
  assert.equal(rescheduled.updated.reminderAt, 900)
  assert.equal(rescheduled.updated.reminderNotified, false)

  const cleared = updateBookmark(notified, saved.id, { reminderAt: null }, 700)
  assert.equal(cleared.updated.reminderAt, null)
})

test('updateBookmark marks completed and reopens', () => {
  const saved = createSavedTab(tab(), { now: 100 })
  const done = updateBookmark([saved], saved.id, { completed: true }, 300)
  assert.equal(done.updated.completed, true)
  assert.equal(done.updated.completedAt, 300)

  const reopened = updateBookmark(done.bookmarks, saved.id, { completed: false }, 400)
  assert.equal(reopened.updated.completed, false)
  assert.equal(reopened.updated.completedAt, null)
})

test('updateBookmark ignores unknown ids', () => {
  const res = updateBookmark([], 'missing', { title: 'x' })
  assert.equal(res.updated, null)
  assert.deepEqual(res.bookmarks, [])
})

test('deleteBookmark removes one entry and keeps the others', () => {
  const a = createSavedTab(tab({ url: 'https://a.example.com' }), { now: 1, id: 'a' })
  const b = createSavedTab(tab({ url: 'https://b.example.com' }), { now: 2, id: 'b' })
  const next = deleteBookmark([a, b], 'a')
  assert.deepEqual(next.map((x) => x.id), ['b'])
  assert.equal([a, b].length, 2)
})

test('dueReminders returns only due, active, un-notified reminders', () => {
  const base = { notes: '', favicon: '', completed: false, reminderNotified: false }
  const list = [
    { ...base, id: 'due', url: 'https://a.com', title: 'Due', createdAt: 1, reminderAt: 100 },
    { ...base, id: 'overdue', url: 'https://b.com', title: 'Overdue', createdAt: 2, reminderAt: 50, reminderNotified: true },
    { ...base, id: 'future', url: 'https://c.com', title: 'Future', createdAt: 3, reminderAt: 5000 },
    { ...base, id: 'done', url: 'https://d.com', title: 'Done', createdAt: 4, reminderAt: 100, completed: true },
    { ...base, id: 'none', url: 'https://e.com', title: 'No reminder', createdAt: 5, reminderAt: null },
  ]
  const due = dueReminders(list, 1000)
  assert.deepEqual(due.map((b) => b.id), ['due'])
})

test('an overdue reminder fires once after the browser restarts', () => {
  const saved = createSavedTab(tab(), { now: 100, reminderAt: 500 })
  // Browser was closed at 500; it opens again much later.
  const later = 10_000
  const due = dueReminders([saved], later)
  assert.equal(due.length, 1)
  const marked = markReminderNotified([saved], due.map((b) => b.id), later)
  assert.equal(marked[0].reminderNotified, true)
  assert.equal(marked[0].reminderNotifiedAt, later)
  // Next check does not show it again.
  assert.equal(dueReminders(marked, later + 1000).length, 0)
})

test('upcomingReminders lists active reminders soonest first', () => {
  const list = [
    { ...createSavedTab(tab({ url: 'https://a.com' }), { now: 1, id: 'late', reminderAt: 900 }) },
    { ...createSavedTab(tab({ url: 'https://b.com' }), { now: 2, id: 'soon', reminderAt: 300 }) },
    { ...updateBookmark([createSavedTab(tab({ url: 'https://c.com' }), { now: 3, id: 'done', reminderAt: 100 })], 'done', { completed: true }).updated },
    { ...createSavedTab(tab({ url: 'https://d.com' }), { now: 4, id: 'none', reminderAt: null }) },
  ]
  assert.deepEqual(upcomingReminders(list).map((b) => b.id), ['soon', 'late'])
})

test('filterAndSortBookmarks searches title, URL and notes', () => {
  const list = [
    createSavedTab(tab({ url: 'https://docs.example.com/guide', title: 'User guide' }), { now: 3, id: 'guide' }),
    createSavedTab(tab({ url: 'https://news.example.com/today', title: 'Daily news' }), { now: 2, id: 'news', notes: 'read at lunch' }),
    createSavedTab(tab({ url: 'https://github.com/zixygit', title: 'GitHub profile' }), { now: 1, id: 'gh' }),
  ]

  assert.deepEqual(filterAndSortBookmarks(list, { query: 'guide' }).map((b) => b.id), ['guide'])
  assert.deepEqual(filterAndSortBookmarks(list, { query: 'GITHUB.COM' }).map((b) => b.id), ['gh'])
  assert.deepEqual(filterAndSortBookmarks(list, { query: 'lunch' }).map((b) => b.id), ['news'])
  assert.equal(filterAndSortBookmarks(list, { query: 'nothing matches' }).length, 0)
})

test('filterAndSortBookmarks filters by status', () => {
  const done = { ...createSavedTab(tab(), { now: 2, id: 'done' }), completed: true }
  const active = createSavedTab(tab({ url: 'https://active.example.com' }), { now: 1, id: 'active' })
  const list = [done, active]

  assert.deepEqual(filterAndSortBookmarks(list, { status: 'all' }).map((b) => b.id), ['done', 'active'])
  assert.deepEqual(filterAndSortBookmarks(list, { status: 'active' }).map((b) => b.id), ['active'])
  assert.deepEqual(filterAndSortBookmarks(list, { status: 'completed' }).map((b) => b.id), ['done'])
})

test('filterAndSortBookmarks sorts by date, title and reminder', () => {
  const a = createSavedTab(tab({ url: 'https://a.com', title: 'Bravo' }), { now: 10, id: 'a', reminderAt: 500 })
  const b = createSavedTab(tab({ url: 'https://b.com', title: 'Alpha' }), { now: 30, id: 'b' })
  const c = createSavedTab(tab({ url: 'https://c.com', title: 'Charlie' }), { now: 20, id: 'c', reminderAt: 100 })
  const list = [a, b, c]

  assert.deepEqual(filterAndSortBookmarks(list, { sort: 'newest' }).map((x) => x.id), ['b', 'c', 'a'])
  assert.deepEqual(filterAndSortBookmarks(list, { sort: 'oldest' }).map((x) => x.id), ['a', 'c', 'b'])
  assert.deepEqual(filterAndSortBookmarks(list, { sort: 'title' }).map((x) => x.id), ['b', 'a', 'c'])
  // Reminder sort: soonest reminder first, tabs without a reminder last.
  assert.deepEqual(filterAndSortBookmarks(list, { sort: 'reminder' }).map((x) => x.id), ['c', 'a', 'b'])
})

test('sort is deterministic when several tabs share the same saved time', () => {
  const a = createSavedTab(tab({ url: 'https://a.com' }), { now: 100, id: 'a' })
  const b = createSavedTab(tab({ url: 'https://b.com' }), { now: 100, id: 'b' })
  assert.deepEqual(filterAndSortBookmarks([a, b], { sort: 'newest' }).map((x) => x.id), ['a', 'b'])
  assert.deepEqual(filterAndSortBookmarks([a, b], { sort: 'oldest' }).map((x) => x.id), ['b', 'a'])
})

test('formatReminderTime shows relative future and past times', () => {
  const now = 1_700_000_000_000
  assert.equal(formatReminderTime(now + 30 * 1000, now), 'in less than a minute')
  assert.equal(formatReminderTime(now + 5 * 60 * 1000, now), 'in 5 minutes')
  // A reminder set "in 1 hour" is a few ms under an hour when displayed.
  assert.equal(formatReminderTime(now + HOUR - 5000, now), 'in 1 hour')
  assert.equal(formatReminderTime(now + 2 * HOUR, now), 'in 2 hours')
  assert.equal(formatReminderTime(now + 23 * HOUR + 59 * 60 * 1000, now), 'in 1 day')
  assert.equal(formatReminderTime(now + 3 * 24 * HOUR, now), 'in 3 days')
  assert.equal(formatReminderTime(now - 10 * 60 * 1000, now), '10 minutes ago')
  assert.equal(formatReminderTime(null, now), '')
})

test('formatFullReminder and formatSavedDate return readable strings', () => {
  const ts = new Date(2026, 11, 21, 9, 0, 0, 0).getTime()
  assert.ok(formatFullReminder(ts).length > 0)
  assert.equal(formatFullReminder(null), '')
  assert.ok(formatSavedDate(ts).length > 0)
  assert.equal(formatSavedDate(undefined), '')
})

test('saveTabToBookmarks reopens a completed tab when a new reminder is set', () => {
  const first = saveTabToBookmarks([], tab(), { now: 100 })
  const done = updateBookmark(first.bookmarks, first.bookmarks[0].id, { completed: true }, 200)
  const again = saveTabToBookmarks(done.bookmarks, tab(), { reminderAt: 5000, now: 300 })

  assert.equal(again.result.status, 'updated')
  assert.equal(again.bookmarks[0].completed, false)
  assert.equal(again.bookmarks[0].completedAt, null)
  assert.equal(again.bookmarks[0].reminderAt, 5000)
  assert.equal(dueReminders(again.bookmarks, 6000).length, 1)
  assert.equal(upcomingReminders(again.bookmarks).length, 1)
})

test('normalizeUrl ignores a leading www. so www and bare hosts are duplicates', () => {
  assert.equal(normalizeUrl('https://www.example.com/x'), 'https://example.com/x')
  assert.equal(
    normalizeUrl('https://www.example.com/x/'),
    normalizeUrl('https://example.com/x')
  )
  const first = saveTabToBookmarks([], tab({ url: 'https://www.example.com/page' }), { now: 100 })
  const second = saveTabToBookmarks(first.bookmarks, tab({ url: 'https://example.com/page' }), { now: 200 })
  assert.equal(second.result.status, 'duplicate')
  assert.equal(second.bookmarks.length, 1)
})

test('filterAndSortBookmarks finds small typos and letter gaps', () => {
  const list = [
    createSavedTab(tab({ url: 'https://docs.example.com/guide', title: 'User guide' }), { now: 3, id: 'guide' }),
    createSavedTab(tab({ url: 'https://news.example.com/today', title: 'Daily news' }), { now: 2, id: 'news' }),
    createSavedTab(tab({ url: 'https://github.com/zixygit', title: 'GitHub profile' }), { now: 1, id: 'gh' }),
  ]

  assert.deepEqual(filterAndSortBookmarks(list, { query: 'gude' }).map((b) => b.id), ['guide'])
  assert.deepEqual(filterAndSortBookmarks(list, { query: 'gthb' }).map((b) => b.id), ['gh'])
  assert.deepEqual(filterAndSortBookmarks(list, { query: 'daily newz' }).map((b) => b.id), ['news'])
})

test('upcomingReminders hides reminders that were already shown and are past due', () => {
  const base = createSavedTab(tab(), { now: 100, reminderAt: 500 })
  const future = createSavedTab(tab({ url: 'https://future.example.com' }), { now: 200, reminderAt: 5000 })
  const sent = markReminderNotified([base], [base.id], 600)[0]
  const sentFuture = { ...future, id: 'future-sent', reminderNotified: true }

  assert.deepEqual(upcomingReminders([base], 1000).map((b) => b.id), [base.id])
  assert.deepEqual(upcomingReminders([sent, future, sentFuture], 1000).map((b) => b.id), [future.id, 'future-sent'])
  // A sent reminder stays hidden after its time has passed.
  assert.deepEqual(upcomingReminders([sent, future], 6000).map((b) => b.id), [future.id])
})
