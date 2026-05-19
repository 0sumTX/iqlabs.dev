import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ProgressBar, Window, WindowContent, WindowHeader } from 'react95'

type DownloadProgressWindowProps = {
  open: boolean
  percent: number
  jobId?: string | null
  logs?: string[]
}

export function DownloadProgressWindow({ open, percent, jobId, logs = [] }: DownloadProgressWindowProps) {
  const [mounted, setMounted] = useState(false)
  const [logContainer, setLogContainer] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!logContainer) return
    logContainer.scrollTop = logContainer.scrollHeight
  }, [logContainer, logs])

  if (!mounted || !open) return null

  const clamped = Math.max(0, Math.min(100, Math.floor(percent)))

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
    >
      <Window
        style={{
          fontFamily: "'bitArray-A2', monospace",
          width: 380,
          maxWidth: '100%',
          backgroundColor: 'white',
        }}
      >
        <WindowHeader className="flex justify-between items-center text-sm">
          <span style={{ fontFamily: "'bitArray-A2', monospace" }}>downloading</span>
        </WindowHeader>
        <WindowContent className="w-full">
          <div className="w-full flex items-center justify-center p-3">
            <div className="flex items-center justify-center">
              <img
                src="/assets/q_download.gif"
                alt="Downloading animation"
                style={{ maxWidth: '100%', height: 'auto' }}
              />
            </div>
          </div>
          <div className="mt-4 w-full">
            <ProgressBar variant="tile" value={clamped} style={{ width: '100%' }} />
          </div>
          {jobId ? (
            <div className="mt-2 text-xs" style={{ fontFamily: "'bitArray-A2', monospace" }}>
              job: {jobId}
            </div>
          ) : null}
          <div
            ref={setLogContainer}
            className="mt-3 h-32 overflow-y-auto bg-black text-green-200 text-xs p-2"
            style={{ fontFamily: "'bitArray-A2', monospace" }}
          >
            {logs.length > 0 ? (
              logs.slice(-100).map((line, idx) => (
                <div key={`${idx}-${line.slice(0, 12)}`}>{line}</div>
              ))
            ) : (
              <div style={{ opacity: 0.65 }}>loading the logs..</div>
            )}
          </div>
        </WindowContent>
      </Window>
    </div>,
    document.body
  )
}

export default DownloadProgressWindow
