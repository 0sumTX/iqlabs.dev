import apiClientV2 from './api-client-v2'

export interface DownloadCallbacks {
  onStart?: () => void
  onSuccess?: () => void
  onFailure?: (message?: string) => void
  onProgress?: (percent: number, etaSeconds?: number | null) => void
}

export async function downloadSession(
  sessionPubkey: string,
  callbacks?: DownloadCallbacks
) {
  callbacks?.onStart?.()
  try {
    const result = await apiClientV2.downloadSessionWithMetadata(sessionPubkey, callbacks)
    callbacks?.onSuccess?.()
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    callbacks?.onFailure?.(message)
    throw error
  }
}
