import { useState, useEffect } from 'react'
import { useLocalStorage } from './useLocalStorage'

const THEME_STORAGE_KEY = 'bookmark-theme'

/**
 * useTheme – Dark/light theme toggle persisted to localStorage.
 * Defaults to the user's OS preference on first visit.
 *
 * @returns {Object} { theme, toggleTheme }
 */
export function useTheme() {
  const [theme, setTheme, isAvailable] = useLocalStorage(THEME_STORAGE_KEY, getInitialTheme())

  // Apply theme to <html> data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Listen for OS theme changes (only if user hasn't set a preference)
  useEffect(() => {
    if (!isAvailable) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e) => {
      // Only update on system change if no explicit preference stored
      const stored = localStorage.getItem(THEME_STORAGE_KEY)
      if (!stored) setTheme(e.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [isAvailable, setTheme])

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark')

  return { theme, toggleTheme }
}

function getInitialTheme() {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)
    if (stored) return JSON.parse(stored)
  } catch {
    // Fall through to OS preference
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
