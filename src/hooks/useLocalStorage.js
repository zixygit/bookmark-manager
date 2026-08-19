import { useState, useEffect } from 'react'

/**
 * useLocalStorage – Persist state to localStorage with error handling.
 *
 * @param {string} key - localStorage key
 * @param {*} initialValue - Default value if nothing stored
 * @returns {[value, setValue, isAvailable]} - state, setter, storage-availability flag
 */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    // Try to read from localStorage on mount
    try {
      const item = localStorage.getItem(key)
      return item ? JSON.parse(item) : initialValue
    } catch (error) {
      console.warn(`[useLocalStorage] Failed to read "${key}":`, error)
      return initialValue
    }
  })

  const [isAvailable, setIsAvailable] = useState(true)

  // Check availability on mount
  useEffect(() => {
    try {
      const test = '__storage_test__'
      localStorage.setItem(test, test)
      localStorage.removeItem(test)
      setIsAvailable(true)
    } catch {
      setIsAvailable(false)
    }
  }, [])

  // Write to localStorage whenever value changes
  useEffect(() => {
    if (!isAvailable) return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      console.warn(`[useLocalStorage] Failed to write "${key}":`, error)
    }
  }, [key, value, isAvailable])

  return [value, setValue, isAvailable]
}