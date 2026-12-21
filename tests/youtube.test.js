import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanText,
  createYouTubeVideo,
  filterAndSortVideos,
  isYouTubeShortUrl,
  isYouTubeVideoUrl,
  parseYouTubeVideoId,
  removeYouTubeVideo,
  saveYouTubeVideo,
  setYouTubeWatched,
  youTubeShortUrl,
  youTubeThumbnailUrl,
  youTubeWatchUrl,
} from '../extension/lib/youtube.js'

const ID = 'dQw4w9WgXcQ'
const video = (overrides = {}) => ({
  url: `https://www.youtube.com/watch?v=${ID}`,
  title: 'A useful video about JavaScript',
  channel: 'Code Channel',
  thumbnail: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`,
  ...overrides,
})

test('parseYouTubeVideoId handles watch, short share, Shorts, embed and live links', () => {
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}`), ID)
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}&t=42s&list=PL123`), ID)
  assert.equal(parseYouTubeVideoId(`https://youtu.be/${ID}?si=abc`), ID)
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/shorts/${ID}`), ID)
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/shorts/${ID}?feature=share`), ID)
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/embed/${ID}`), ID)
  assert.equal(parseYouTubeVideoId(`https://www.youtube.com/live/${ID}?si=x`), ID)
  assert.equal(parseYouTubeVideoId(`https://m.youtube.com/watch?v=${ID}`), ID)
  assert.equal(parseYouTubeVideoId(`https://music.youtube.com/watch?v=${ID}`), ID)
})

test('parseYouTubeVideoId rejects non-video links, bad ids and non-web schemes', () => {
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/'), '')
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/@somechannel'), '')
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/results?search_query=cats'), '')
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=short'), '')
  assert.equal(parseYouTubeVideoId('https://example.com/watch?v=dQw4w9WgXcQ'), '')
  assert.equal(parseYouTubeVideoId('javascript:alert(1)'), '')
  assert.equal(parseYouTubeVideoId('not a url'), '')
  assert.equal(parseYouTubeVideoId(''), '')
  assert.equal(parseYouTubeVideoId(undefined), '')
})

test('YouTube URL helpers build canonical links and thumbnails', () => {
  assert.equal(isYouTubeVideoUrl(`https://youtu.be/${ID}`), true)
  assert.equal(isYouTubeVideoUrl('https://example.com/video'), false)
  assert.equal(isYouTubeShortUrl(`https://www.youtube.com/shorts/${ID}`), true)
  assert.equal(isYouTubeShortUrl(`https://www.youtube.com/watch?v=${ID}`), false)
  assert.equal(youTubeWatchUrl(ID), `https://www.youtube.com/watch?v=${ID}`)
  assert.equal(youTubeShortUrl(ID), `https://www.youtube.com/shorts/${ID}`)
  assert.equal(youTubeThumbnailUrl(ID), `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`)
})

test('cleanText collapses spaces and cuts long text with an ellipsis', () => {
  assert.equal(cleanText('  Hello   world  ', 50), 'Hello world')
  assert.equal(cleanText('', 50), '')
  const long = cleanText('a'.repeat(250), 200)
  assert.equal(long.length, 200)
  assert.ok(long.endsWith('…'))
})

test('createYouTubeVideo stores title, url, video ID, thumbnail, channel and time', () => {
  const saved = createYouTubeVideo(video(), { now: 1234 })
  assert.equal(saved.id, `yt-${ID}`)
  assert.equal(saved.videoId, ID)
  assert.equal(saved.url, `https://www.youtube.com/watch?v=${ID}`)
  assert.equal(saved.title, 'A useful video about JavaScript')
  assert.equal(saved.channel, 'Code Channel')
  assert.equal(saved.thumbnail, `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`)
  assert.equal(saved.savedAt, 1234)
  assert.equal(saved.watched, false)
  assert.equal(saved.watchedAt, null)
  assert.equal(saved.isShort, false)
})

test('createYouTubeVideo handles Shorts links and missing data', () => {
  const short = createYouTubeVideo(
    { url: `https://www.youtube.com/shorts/${ID}`, title: '  Short   clip  ' },
    { now: 5 }
  )
  assert.equal(short.isShort, true)
  assert.equal(short.title, 'Short clip')
  assert.equal(short.channel, '')
  assert.equal(short.thumbnail, `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`)
  assert.equal(short.url, `https://www.youtube.com/watch?v=${ID}`)

  const bare = createYouTubeVideo({ url: `https://youtu.be/${ID}` }, { now: 6 })
  assert.equal(bare.title, 'YouTube video')
  assert.equal(bare.thumbnail, `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`)

  const longTitle = createYouTubeVideo(video({ title: 'x'.repeat(300) }), { now: 7 })
  assert.ok(longTitle.title.length <= 200)
  assert.ok(longTitle.title.endsWith('…'))

  assert.equal(createYouTubeVideo({ url: 'https://example.com' }), null)
  assert.equal(createYouTubeVideo(null), null)
})

test('saveYouTubeVideo saves once and treats the same video as a duplicate', () => {
  const first = saveYouTubeVideo([], video(), { now: 100 })
  assert.equal(first.result.status, 'created')
  assert.equal(first.videos.length, 1)

  const second = saveYouTubeVideo(first.videos, video({ title: 'Different title copy' }), { now: 200 })
  assert.equal(second.result.status, 'duplicate')
  assert.equal(second.videos.length, 1)
  assert.equal(second.videos[0].title, 'A useful video about JavaScript')
  assert.equal(second.videos, first.videos)

  const third = saveYouTubeVideo(
    first.videos,
    { url: `https://youtu.be/${ID}`, title: 'Share link' },
    { now: 300 }
  )
  assert.equal(third.result.status, 'duplicate')
  assert.equal(third.videos.length, 1)

  const invalid = saveYouTubeVideo([], { url: 'https://example.com' })
  assert.equal(invalid.result.status, 'invalid')
  assert.equal(invalid.videos.length, 0)
})

test('saveYouTubeVideo puts the newest video first', () => {
  const other = 'aaaaaaaaaaa'
  const first = saveYouTubeVideo([], video(), { now: 100 })
  const second = saveYouTubeVideo(first.videos, video({ url: `https://www.youtube.com/watch?v=${other}` }), { now: 200 })
  assert.equal(second.videos.length, 2)
  assert.equal(second.videos[0].videoId, other)
})

test('removeYouTubeVideo removes by record id or video ID without changing the original', () => {
  const first = saveYouTubeVideo([], video(), { now: 100 })
  const other = { ...createYouTubeVideo(video({ url: `https://youtu.be/aaaaaaaaaaa` }), { now: 200 }) }
  const list = [first.videos[0], other]

  assert.deepEqual(removeYouTubeVideo(list, `yt-${ID}`).map((v) => v.videoId), ['aaaaaaaaaaa'])
  assert.deepEqual(removeYouTubeVideo(list, 'aaaaaaaaaaa').map((v) => v.videoId), [ID])
  assert.equal(list.length, 2)
})

test('setYouTubeWatched marks a video watched and reopens it', () => {
  const saved = createYouTubeVideo(video(), { now: 100 })
  const watched = setYouTubeWatched([saved], saved.id, true, 500)
  assert.equal(watched.updated.watched, true)
  assert.equal(watched.updated.watchedAt, 500)
  assert.equal(saved.watched, false)

  const reopened = setYouTubeWatched(watched.videos, saved.id, false, 600)
  assert.equal(reopened.updated.watched, false)
  assert.equal(reopened.updated.watchedAt, null)

  assert.equal(setYouTubeWatched([saved], 'missing', true).updated, null)
})

test('filterAndSortVideos filters by watched state and searches title, channel and URL', () => {
  const a = { ...createYouTubeVideo(video({ title: 'Learn Rust fast', channel: 'Ferris Talks' }), { now: 10 }), watched: true }
  const b = createYouTubeVideo(video({ url: 'https://youtu.be/aaaaaaaaaaa', title: 'Cooking pasta', channel: 'Chef Mario' }), { now: 20 })
  const list = [a, b]

  assert.deepEqual(filterAndSortVideos(list, { status: 'all' }).map((v) => v.videoId), ['aaaaaaaaaaa', ID])
  assert.deepEqual(filterAndSortVideos(list, { status: 'unwatched' }).map((v) => v.title), ['Cooking pasta'])
  assert.deepEqual(filterAndSortVideos(list, { status: 'watched' }).map((v) => v.title), ['Learn Rust fast'])
  assert.deepEqual(filterAndSortVideos(list, { query: 'ferris' }).map((v) => v.title), ['Learn Rust fast'])
  assert.deepEqual(filterAndSortVideos(list, { query: 'pasta' }).map((v) => v.title), ['Cooking pasta'])
  assert.equal(filterAndSortVideos(list, { query: 'nothing here' }).length, 0)
})

test('filterAndSortVideos sorts by date, title and channel', () => {
  const a = createYouTubeVideo(video({ title: 'Bravo', channel: 'Zeta' }), { now: 10 })
  const b = createYouTubeVideo(video({ url: 'https://youtu.be/aaaaaaaaaaa', title: 'Alpha', channel: 'Alpha Channel' }), { now: 30 })
  const c = createYouTubeVideo(video({ url: 'https://youtu.be/bbbbbbbbbbb', title: 'Charlie', channel: 'Mike' }), { now: 20 })
  const list = [a, b, c]

  assert.deepEqual(filterAndSortVideos(list, { sort: 'newest' }).map((v) => v.title), ['Alpha', 'Charlie', 'Bravo'])
  assert.deepEqual(filterAndSortVideos(list, { sort: 'oldest' }).map((v) => v.title), ['Bravo', 'Charlie', 'Alpha'])
  assert.deepEqual(filterAndSortVideos(list, { sort: 'title' }).map((v) => v.title), ['Alpha', 'Bravo', 'Charlie'])
  assert.deepEqual(filterAndSortVideos(list, { sort: 'channel' }).map((v) => v.channel), ['Alpha Channel', 'Mike', 'Zeta'])
})
