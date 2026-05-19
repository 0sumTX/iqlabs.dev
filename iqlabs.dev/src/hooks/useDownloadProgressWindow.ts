import { useCallback, useMemo, useRef, useState } from 'react'

import type { DownloadCallbacks } from '@/lib/download-session'

const MIN_VISIBLE_PERCENT = 5
const MAX_LOG_LINES = 200

export function useDownloadProgressWindow() {
  const [isOpen, setIsOpen] = useState(false)
  const [percent, setPercent] = useState(0)
  const [logs, setLogs] = useState<string[]>([])
  const [jobId, setJobId] = useState<string | null>(null)
  const lastProgressRef = useRef<string | null>(null)

  const resetLogs = useCallback((initial?: string[]) => {
    setLogs(initial ?? [])
    lastProgressRef.current = null
  }, [])

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => {
      if (prev[prev.length - 1] === line) return prev
      const next = [...prev, line]
      if (next.length > MAX_LOG_LINES) {
        return next.slice(next.length - MAX_LOG_LINES)
      }
      return next
    })
  }, [])

  const show = useCallback(() => {
    setIsOpen(true)
    setPercent((prev) => (prev >= MIN_VISIBLE_PERCENT ? prev : MIN_VISIBLE_PERCENT))
  }, [])

  const hide = useCallback(() => {
    setIsOpen(false)
    setPercent(0)
  }, [])

  const markComplete = useCallback(() => {
    appendLog('[download] completed')
    setPercent(100)
    setTimeout(() => {
      setIsOpen(false)
      setPercent(0)
      setJobId(null)
    }, 600)
  }, [appendLog])

  const startDirectDownload = useCallback(
    (label?: string) => {
      resetLogs(label ? [`[direct] ${label}`] : [])
      setJobId(null)
      show()
    },
    [resetLogs, show]
  )

  const callbacks = useMemo<DownloadCallbacks>(
    () => ({
      onStart: () => {
        show()
        setJobId(null)
        lastProgressRef.current = null
        setPercent((prev) => (prev >= MIN_VISIBLE_PERCENT ? prev : MIN_VISIBLE_PERCENT))
      },
      onSuccess: () => {
        appendLog('[download] response received')
      },
      onFailure: (message) => {
        appendLog(
          `[download] failed${message ? `: ${message}` : ''}`
        )
        hide()
      },
      onProgress: (percentValue, etaSeconds) => {
        const clamped = Math.max(MIN_VISIBLE_PERCENT, Math.min(100, percentValue))
        setPercent(clamped)

        const roundedPercent = Number.isFinite(percentValue) ? percentValue.toFixed(1) : '0.0'
        let etaLabel = '...'
        if (typeof etaSeconds === 'number' && Number.isFinite(etaSeconds)) {
          etaLabel = etaSeconds < 10 ? `${etaSeconds.toFixed(1)}s` : `${Math.round(etaSeconds)}s`
        }
        const line = `[replay] ${roundedPercent}% | ETA: ${etaLabel}`
        if (lastProgressRef.current !== line) {
          lastProgressRef.current = line
          appendLog(line)
        }
      },
    }),
    [appendLog, hide, show]
  )

  return {
    isOpen,
    percent,
    logs,
    jobId,
    show,
    hide,
    markComplete,
    startDirectDownload,
    appendLog,
    callbacks,
  }
}

export default useDownloadProgressWindow
