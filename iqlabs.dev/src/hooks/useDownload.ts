import { useCallback } from 'react'

import { downloadSession, type DownloadCallbacks } from '@/lib/download-session'

type DownloadResult = Awaited<ReturnType<typeof downloadSession>>

const activeDownloads = new Map<string, Promise<DownloadResult>>()

export const useDownload = () => {
  const download = useCallback(
    async (sessionPubkey: string, callbacks?: DownloadCallbacks) => {
      const existing = activeDownloads.get(sessionPubkey)
      if (existing) {
        return existing
      }

      const task: Promise<DownloadResult> = (async () => {
        try {
          return await downloadSession(sessionPubkey, callbacks)
        } finally {
          activeDownloads.delete(sessionPubkey)
        }
      })()

      activeDownloads.set(sessionPubkey, task)
      return task
    },
    []
  )

  return { download }
}

export default useDownload
