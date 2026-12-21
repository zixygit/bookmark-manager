/**
 * Bookmark Later – small, dependency-free search helpers.
 *
 * The dashboard uses these for both saved tabs and saved YouTube videos.
 * Every query word must match in one of three ways:
 * 1. It is a substring of the text (best score).
 * 2. Its letters appear in order inside one word (for example "gthb" in "github").
 * 3. It is within one edit of a word in the text (catches small typos).
 */

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function isSubsequence(needle, haystack) {
  let i = 0
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack[j] === needle[i]) i++
  }
  return i === needle.length
}

/**
 * True when a and b differ by at most one added, removed or changed letter.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function withinOneEdit(a, b) {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    edits++
    if (edits > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  if (i < a.length || j < b.length) edits++
  return edits <= 1
}

function tokenScore(token, haystack, words) {
  if (haystack.includes(token)) return haystack.startsWith(token) ? 120 : 100
  if (token.length >= 2 && words.some((word) => isSubsequence(token, word))) return 50
  if (
    token.length >= 4 &&
    words.some((word) => word.length >= 3 && withinOneEdit(token, word))
  ) {
    return 30
  }
  return 0
}

/**
 * Score how well a query matches a text. Returns 0 when any query word does
 * not match. An empty query returns 1 so every item is kept.
 *
 * @param {string} text
 * @param {string} query
 * @returns {number}
 */
export function fuzzyScore(text, query) {
  const q = normalize(query).trim()
  if (!q) return 1
  const haystack = normalize(text)
  if (!haystack) return 0
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean)
  const tokens = q.split(/\s+/).filter(Boolean)
  let total = 0
  for (const token of tokens) {
    const score = tokenScore(token, haystack, words)
    if (score === 0) return 0
    total += score
  }
  return total
}

/**
 * True when the query matches the text. Used for simple yes/no checks.
 *
 * @param {string} text
 * @param {string} query
 * @returns {boolean}
 */
export function matchesQuery(text, query) {
  return fuzzyScore(text, query) > 0
}
