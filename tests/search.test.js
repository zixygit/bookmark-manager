import test from 'node:test'
import assert from 'node:assert/strict'
import { fuzzyScore, matchesQuery, withinOneEdit } from '../extension/lib/search.js'

test('fuzzyScore: an empty query matches everything', () => {
  assert.equal(fuzzyScore('anything', ''), 1)
  assert.equal(fuzzyScore('', '   '), 1)
  assert.equal(matchesQuery('anything', ''), true)
})

test('fuzzyScore: every query word must match and bigger scores come first', () => {
  const exact = fuzzyScore('GitHub profile', 'github')
  const gap = fuzzyScore('GitHub profile', 'gthb')
  assert.ok(exact > gap)
  assert.ok(gap > 0)
  assert.equal(fuzzyScore('GitHub profile', 'github zzzzz'), 0)
  assert.equal(fuzzyScore('', 'github'), 0)
})

test('fuzzyScore: matches words in any order and ignores case and accents', () => {
  assert.ok(fuzzyScore('User guide', 'GUIDE user') > 0)
  assert.ok(fuzzyScore('Café notes', 'cafe') > 0)
})

test('fuzzyScore: allows one small typo in words of four or more letters', () => {
  assert.ok(fuzzyScore('User guide', 'gude') > 0)
  assert.ok(fuzzyScore('Google Docs', 'gogle') > 0)
  assert.ok(fuzzyScore('User guide', 'guxyz') === 0)
})

test('withinOneEdit checks insert, delete and change of one letter', () => {
  assert.equal(withinOneEdit('guide', 'guide'), true)
  assert.equal(withinOneEdit('guide', 'guides'), true)
  assert.equal(withinOneEdit('guide', 'gude'), true)
  assert.equal(withinOneEdit('guide', 'gudie'), false) // two changes (swap)
  assert.equal(withinOneEdit('guide', 'guxyz'), false)
})
