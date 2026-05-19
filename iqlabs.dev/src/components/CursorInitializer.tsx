import { useEffect, useRef } from 'react'
import { useCursorManager } from '@/hooks/useCursorManager'

/**
 * Global component that initializes and maintains the custom cursor
 * Place this at the root of your app to ensure cursor persists across page loads
 */
export function CursorInitializer() {
  const cursorManager = useCursorManager()
  const intervalRef = useRef<number | null>(null)

  useEffect(() => {
    // Aggressively monitor and reapply cursor
    const reapplyCursor = () => {
      const selectedCursor = localStorage.getItem('selectedCursor') || 'default'
      const expectedClass = `cursor-${selectedCursor}`

      // Apply to both html and body elements for maximum persistence
      const elements = [document.documentElement, document.body]

      elements.forEach(element => {
        // Check if cursor class is missing or incorrect
        if (!element.classList.contains(expectedClass)) {
          // Remove all cursor classes
          element.classList.remove('cursor-default', 'cursor-green', 'cursor-scimitar')
          // Add correct class
          element.classList.add(expectedClass)

          // Store in data attribute
          element.setAttribute('data-cursor', selectedCursor)
        }

        // Remove any inline cursor styles that browser might have added
        if (element.style.cursor) {
          element.style.removeProperty('cursor')
        }
      })
    }

    // Initial application
    reapplyCursor()

    // MutationObserver to watch for body style/class changes
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes' &&
            (mutation.attributeName === 'style' || mutation.attributeName === 'class')) {
          requestAnimationFrame(reapplyCursor)
          break
        }
      }
    })

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['style', 'class']
    })

    // Set up aggressive polling to catch any cursor resets
    intervalRef.current = window.setInterval(reapplyCursor, 100)

    // Also listen to events that definitely reset cursor
    const events = [
      'mouseenter',
      'mouseover',
      'mousemove',
      'mousedown',
      'mouseup',
      'click',
      'focus',
      'blur',
      'visibilitychange'
    ]

    const handleEvent = () => {
      requestAnimationFrame(reapplyCursor)
    }

    events.forEach(event => {
      window.addEventListener(event, handleEvent, { passive: true })
      document.addEventListener(event, handleEvent, { passive: true })
    })

    // Watch for visibility changes
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        reapplyCursor()
      }
    })

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
      observer.disconnect()
      events.forEach(event => {
        window.removeEventListener(event, handleEvent)
        document.removeEventListener(event, handleEvent)
      })
    }
  }, [cursorManager])

  // This component doesn't render anything
  return null
}
