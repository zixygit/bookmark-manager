import test from 'node:test'
import assert from 'node:assert/strict'
import { validateUrl, suggestTitleFromUrl, timeAgo } from '../src/utils.js'

test('validateUrl rejects empty input', () => {
  assert.deepEqual(validateUrl(''), { valid: false, error: 'URL is required' })
  assert.deepEqual(validateUrl('   '), { valid: false, error: 'URL is required' })
  assert.deepEqual(validateUrl(undefined), { valid: false, error: 'URL is required' })
})

test('validateUrl keeps http and https URLs as they are', () => {
  assert.deepEqual(validateUrl('https://example.com'), {
    valid: true,
    url: 'https://example.com',
  })
  assert.deepEqual(validateUrl('  http://example.com/a?b=1  '), {
    valid: true,
    url: 'http://example.com/a?b=1',
  })
})

test('validateUrl adds https:// to bare domains', () => {
  assert.deepEqual(validateUrl('example.com'), {
    valid: true,
    url: 'https://example.com',
  })
  assert.deepEqual(validateUrl('docs.example.com/guide'), {
    valid: true,
    url: 'https://docs.example.com/guide',
  })
})

test('validateUrl rejects hostnames without a dot', () => {
  assert.deepEqual(validateUrl('localhost'), {
    valid: false,
    error: 'Invalid hostname',
  })
  assert.deepEqual(validateUrl('justaword'), {
    valid: false,
    error: 'Invalid hostname',
  })
})

test('validateUrl rejects malformed URLs and spaces', () => {
  assert.deepEqual(validateUrl('not a url'), {
    valid: false,
    error: 'Malformed URL',
  })
  assert.deepEqual(validateUrl('http://exa mple.com'), {
    valid: false,
    error: 'Malformed URL',
  })
})

test('suggestTitleFromUrl uses the domain name', () => {
  assert.equal(suggestTitleFromUrl('https://www.github.com/user/repo'), 'Github')
  assert.equal(suggestTitleFromUrl('https://example.com'), 'Example')
  // Unknown shapes fall back to the input string.
  assert.equal(suggestTitleFromUrl('not a url'), 'not a url')
})

test('timeAgo shows just now, minutes, hours and days', () => {
  const now = Date.now()
  assert.equal(timeAgo(now), 'just now')
  assert.equal(timeAgo(now - 5 * 60 * 1000), '5m ago')
  assert.equal(timeAgo(now - 3 * 60 * 60 * 1000), '3h ago')
  assert.equal(timeAgo(now - 2 * 24 * 60 * 60 * 1000), '2d ago')
})

test('timeAgo falls back to a date after 30 days', () => {
  const old = Date.now() - 40 * 24 * 60 * 60 * 1000
  assert.equal(timeAgo(old), new Date(old).toLocaleDateString())
})
