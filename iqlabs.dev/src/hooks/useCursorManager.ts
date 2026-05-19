import { useEffect, useState, useCallback } from 'react'

export type CursorType = 'default' | 'green' | 'scimitar'

export interface CursorData {
  id: CursorType
  name: string
  price: number
  cursorStyle: string
  description: string
}

export const CURSORS: Record<CursorType, CursorData> = {
  default: {
    id: 'default',
    name: 'DEFAULT',
    price: 0,
    cursorStyle: 'auto',
    description: 'Standard cursor',
  },
  green: {
    id: 'green',
    name: 'NEON_GREEN',
    price: 50,
    cursorStyle: `url('/assets/cursor-neon-green.svg') 0 0, auto`,
    description: 'Neon green cursor',
  },
  scimitar: {
    id: 'scimitar',
    name: 'DRAGON_SCIMITAR',
    price: 150,
    cursorStyle: `url('/assets/cursor-scim.png?v=5') 0 0, auto`,
    description: 'Legendary dragon scimitar',
  },
}

interface CursorManagerState {
  selectedCursor: CursorType
  unlockedCursors: CursorType[]
  totalZoPoints: number
}

export function useCursorManager() {
  const [state, setState] = useState<CursorManagerState>({
    selectedCursor: 'default',
    unlockedCursors: ['default'],
    totalZoPoints: 0,
  })

  // Load state from localStorage on mount
  useEffect(() => {
    loadState()
  }, [])

  // Apply cursor whenever it changes
  useEffect(() => {
    applyCursor(state.selectedCursor)
  }, [state.selectedCursor])

  const loadState = useCallback(() => {
    try {
      const selectedCursor = (localStorage.getItem('selectedCursor') as CursorType) || 'default'
      const unlockedCursors = JSON.parse(localStorage.getItem('unlockedCursors') || '["default"]')
      const totalZoPoints = parseInt(localStorage.getItem('totalZoPoints') || '0')

      setState({
        selectedCursor,
        unlockedCursors,
        totalZoPoints,
      })

      // Immediately apply the cursor
      applyCursor(selectedCursor)
    } catch (error) {
      console.error('Failed to load cursor state:', error)
    }
  }, [])

  const applyCursor = useCallback((cursorType: CursorType) => {
    const cursor = CURSORS[cursorType]
    if (!cursor) return

    // Preload cursor image if it's the scimitar
    if (cursorType === 'scimitar') {
      const img = new Image()
      img.src = '/assets/cursor-scim.png?v=5'
    }

    // Preload green cursor SVG
    if (cursorType === 'green') {
      const img = new Image()
      img.src = '/assets/cursor-neon-green.svg'
    }

    // Apply to both html and body for maximum persistence
    const elements = [document.documentElement, document.body]

    elements.forEach(element => {
      // Remove existing cursor classes
      element.classList.remove('cursor-default', 'cursor-green', 'cursor-scimitar')

      // Add new cursor class - this is the primary mechanism
      element.classList.add(`cursor-${cursorType}`)

      // Store in a data attribute for reference
      element.setAttribute('data-cursor', cursorType)

      // Remove inline styles entirely - let CSS classes handle it
      // This prevents inline styles from being reset by browser
      element.style.removeProperty('cursor')
    })
  }, [])

  const selectCursor = useCallback((cursorType: CursorType) => {
    if (!state.unlockedCursors.includes(cursorType)) {
      return { success: false, message: 'Cursor not unlocked' }
    }

    localStorage.setItem('selectedCursor', cursorType)
    setState(prev => ({ ...prev, selectedCursor: cursorType }))
    applyCursor(cursorType)

    return { success: true, message: 'Cursor equipped!' }
  }, [state.unlockedCursors, applyCursor])

  const unlockCursor = useCallback((cursorType: CursorType) => {
    const cursor = CURSORS[cursorType]
    if (!cursor) {
      return { success: false, message: 'Invalid cursor' }
    }

    // Check if already unlocked
    if (state.unlockedCursors.includes(cursorType)) {
      return { success: false, message: 'Already unlocked' }
    }

    // Check if user has enough points
    if (state.totalZoPoints < cursor.price) {
      return { success: false, message: 'Not enough ZO points' }
    }

    // Deduct points
    const newTotalZoPoints = state.totalZoPoints - cursor.price
    localStorage.setItem('totalZoPoints', newTotalZoPoints.toString())

    // Add to unlocked cursors
    const newUnlockedCursors = [...state.unlockedCursors, cursorType]
    localStorage.setItem('unlockedCursors', JSON.stringify(newUnlockedCursors))

    // Auto-equip the newly unlocked cursor
    localStorage.setItem('selectedCursor', cursorType)

    setState({
      selectedCursor: cursorType,
      unlockedCursors: newUnlockedCursors,
      totalZoPoints: newTotalZoPoints,
    })

    applyCursor(cursorType)

    return { success: true, message: `${cursor.name} unlocked and equipped!` }
  }, [state, applyCursor])

  const isUnlocked = useCallback((cursorType: CursorType) => {
    return state.unlockedCursors.includes(cursorType)
  }, [state.unlockedCursors])

  const canAfford = useCallback((cursorType: CursorType) => {
    const cursor = CURSORS[cursorType]
    return state.totalZoPoints >= cursor.price
  }, [state.totalZoPoints])

  return {
    selectedCursor: state.selectedCursor,
    unlockedCursors: state.unlockedCursors,
    totalZoPoints: state.totalZoPoints,
    selectCursor,
    unlockCursor,
    isUnlocked,
    canAfford,
    loadState,
  }
}
