import { useCallback, useRef } from 'react';

export function useDraggable() {
  const cleanupRef = useRef<(() => void) | null>(null);

  const setupDragging = useCallback((windowElement: HTMLDivElement | null) => {
    // Cleanup previous instance
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }

    if (!windowElement) return;

    const header = windowElement.querySelector('[data-drag-handle]') as HTMLElement;
    if (!header) return;

    let isDragging = false;
    let currentX: number;
    let currentY: number;
    let initialX: number;
    let initialY: number;

    const dragStart = (e: MouseEvent) => {
      // Don't drag if clicking on buttons
      if ((e.target as HTMLElement).tagName === 'BUTTON') return;

      // Get the current computed position
      const rect = windowElement.getBoundingClientRect();
      initialX = e.clientX - rect.left;
      initialY = e.clientY - rect.top;

      // Remove centering transform immediately on first drag
      if (windowElement.style.transform) {
        windowElement.style.left = `${rect.left}px`;
        windowElement.style.top = `${rect.top}px`;
        windowElement.style.transform = 'none';
      }

      isDragging = true;
      header.style.cursor = 'grabbing';
    };

    const drag = (e: MouseEvent) => {
      if (!isDragging) return;
      e.preventDefault();

      currentX = e.clientX - initialX;
      currentY = e.clientY - initialY;

      windowElement.style.left = `${currentX}px`;
      windowElement.style.top = `${currentY}px`;
    };

    const dragEnd = () => {
      isDragging = false;
      header.style.cursor = 'move';
    };

    header.addEventListener('mousedown', dragStart);
    document.addEventListener('mousemove', drag);
    document.addEventListener('mouseup', dragEnd);

    // Set initial cursor
    header.style.cursor = 'move';

    // Store cleanup function
    cleanupRef.current = () => {
      header.removeEventListener('mousedown', dragStart);
      document.removeEventListener('mousemove', drag);
      document.removeEventListener('mouseup', dragEnd);
    };
  }, []);

  return setupDragging;
}
