import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BACKUP_APP,
  BACKUP_VERSION,
  buildBackup,
  escapeHtml,
  mergeBackups,
  parseBackup,
  toBookmarksHtml,
} from '../extension/lib/backup.js'
import { createSavedTab } from '../extension/lib/bookmarkLater.js'
import { createYouTubeVideo } from '../extension/lib/youtube.js'

const ID = 'dQw4w9WgXcQ'
const tab = (overrides = {}) => ({
  ...createSavedTab(
    { url: 'https://example.com/page', title: 'Example page', favIconUrl: 'https://example.com/favicon.ico' },
    { now: 100 }
  ),
  ...overrides,
})
const video = (overrides = {}) => ({
  ...createYouTubeVideo(
    {
      url: `https://www.youtube.com/watch?v=${ID}`,
      title: 'Saved video',
      channel: 'Code Channel',
      thumbnail: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`,
    },
    { now: 200 }
  ),
  ...overrides,
})

test('buildBackup keeps tabs and videos in a versioned file', () => {
  const backup = buildBackup({ tabs: [tab()], videos: [video()], exportedAt: Date.UTC(2026, 11, 21) })
  assert.equal(backup.app, BACKUP_APP)
  assert.equal(backup.version, BACKUP_VERSION)
  assert.equal(backup.exportedAt, '2026-12-21T00:00:00.000Z')
  assert.equal(backup.tabs.length, 1)
  assert.equal(backup.youtubeVideos.length, 1)
  assert.notEqual(backup.tabs[0], undefined)
  assert.equal(backup.tabs[0].title, 'Example page')
})

test('backup round trip: build, stringify, parse', () => {
  const backup = buildBackup({ tabs: [tab()], videos: [video()] })
  const parsed = parseBackup(JSON.stringify(backup))
  assert.equal(parsed.ok, true)
  assert.equal(parsed.data.tabs.length, 1)
  assert.equal(parsed.data.videos.length, 1)
  assert.equal(parsed.data.skipped, 0)
  assert.equal(parsed.data.videos[0].videoId, ID)
})

test('parseBackup rejects missing, broken and foreign files with clear errors', () => {
  assert.equal(parseBackup('').ok, false)
  assert.match(parseBackup('').error, /empty/i)

  const broken = parseBackup('{not json')
  assert.equal(broken.ok, false)
  assert.match(broken.error, /valid JSON/i)

  assert.match(parseBackup('[]').error, /not a Bookmark Later backup/i)
  assert.match(parseBackup(JSON.stringify({ app: 'other-app', version: 1 })).error, /not a Bookmark Later backup/i)

  const newer = parseBackup(JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION + 1 }))
  assert.equal(newer.ok, false)
  assert.match(newer.error, /newer version/i)

  const badVersion = parseBackup(JSON.stringify({ app: BACKUP_APP, version: 'one' }))
  assert.equal(badVersion.ok, false)

  const badTabs = parseBackup(JSON.stringify({ app: BACKUP_APP, version: 1, tabs: 'nope' }))
  assert.equal(badTabs.ok, false)
  assert.match(badTabs.error, /damaged/i)
})

test('parseBackup cleans valid items and skips invalid or duplicate ones', () => {
  const parsed = parseBackup(
    {
      app: BACKUP_APP,
      version: 1,
      tabs: [
        tab(),
        { url: 'javascript:alert(1)', title: 'Bad scheme' },
        { title: 'No URL' },
        'not an object',
        tab({ id: undefined, url: 'https://www.example.org/', favicon: 'javascript:x', notes: 'x'.repeat(900) }),
      ],
      youtubeVideos: [
        video(),
        video(), // duplicate video ID
        { url: 'https://example.com/not-a-video', title: 'Bad' },
        { url: 'https://youtu.be/aaaaaaaaaaa', videoId: 'aaaaaaaaaaa', title: '', watched: true },
      ],
    },
    { now: 9999 }
  )
  assert.equal(parsed.ok, true)
  assert.equal(parsed.data.tabs.length, 2)
  assert.equal(parsed.data.videos.length, 2)
  assert.equal(parsed.data.skipped, 5)
  assert.equal(parsed.data.tabs[1].favicon, '')
  assert.equal(parsed.data.tabs[1].notes.length, 500)
  assert.ok(parsed.data.tabs[1].id)
  assert.equal(parsed.data.tabs[1].url, 'https://www.example.org/')
  assert.equal(parsed.data.videos[1].title, 'YouTube video')
  assert.equal(parsed.data.videos[1].watched, true)
})

test('mergeBackups keeps existing items and adds only new ones', () => {
  const existingTab = tab({ id: 't1', url: 'https://example.com/page' })
  const existingVideo = video()
  const incoming = {
    tabs: [
      { ...tab(), id: 'copy', url: 'https://www.example.com/page/' }, // duplicate of existing (www + slash)
      { ...tab(), id: 't1', url: 'https://new.example.com/a', title: 'New page' }, // clashing id
      { ...tab(), id: 't3', url: 'https://another.example.com', title: 'Another page' },
    ],
    videos: [video(), video({ videoId: 'aaaaaaaaaaa', id: 'yt-aaaaaaaaaaa', url: 'https://youtu.be/aaaaaaaaaaa', title: 'New video' })],
  }
  const merged = mergeBackups([existingTab], [existingVideo], incoming)
  assert.equal(merged.addedTabs, 2)
  assert.equal(merged.addedVideos, 1)
  assert.equal(merged.skippedTabs, 1)
  assert.equal(merged.skippedVideos, 1)
  assert.equal(merged.tabs.length, 3)
  assert.equal(merged.tabs[0], existingTab)
  assert.notEqual(merged.tabs[1].id, 't1')
  assert.equal(merged.videos[0], existingVideo)
  assert.equal(merged.videos[1].videoId, 'aaaaaaaaaaa')
})

test('mergeBackups works with empty or missing incoming data', () => {
  const merged = mergeBackups([tab()], [], {})
  assert.equal(merged.tabs.length, 1)
  assert.equal(merged.videos.length, 0)
  assert.equal(merged.addedTabs, 0)
})

test('escapeHtml escapes characters that could break the bookmarks file', () => {
  assert.equal(escapeHtml(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;')
})

test('toBookmarksHtml writes a Netscape bookmark file with both folders', () => {
  const html = toBookmarksHtml(
    [tab({ title: 'A <b>title</b>', notes: 'note & more' }), { url: 'javascript:bad', title: 'Bad' }],
    [video({ title: 'Saved video', channel: 'Code Channel' })]
  )
  assert.ok(html.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>'))
  assert.match(html, /<H3>Saved tabs<\/H3>/)
  assert.match(html, /<H3>YouTube – Save for Later<\/H3>/)
  assert.match(html, /HREF="https:\/\/example\.com\/page"/)
  assert.match(html, /A &lt;b&gt;title&lt;\/b&gt;/)
  assert.match(html, /<DD>note &amp; more/)
  assert.match(html, new RegExp(`HREF="https://www.youtube.com/watch\\?v=${ID}"`))
  assert.match(html, /Saved video – Code Channel/)
  assert.doesNotMatch(html, /javascript:bad/)
  assert.ok(html.trimEnd().endsWith('</DL><p>'))
})

test('toBookmarksHtml works with no items', () => {
  const html = toBookmarksHtml()
  assert.match(html, /NETSCAPE-Bookmark-file-1/)
  assert.doesNotMatch(html, /<DT><A/)
})
