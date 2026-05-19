import { useCallback, useEffect, useMemo, useState } from 'react'
import { useWallet } from '@solana/wallet-adapter-react'
import { EmptyState } from '../components/empty-state'
import { SkeletonGrid } from '../components/skeleton-card'
import apiClientV2, { type ManagedUploadRegistryEntry, type SelfUploadRegistryEntry } from '@/lib/api-client-v2'
import useDownload from '@/hooks/useDownload'
import useDownloadProgressWindow from '@/hooks/useDownloadProgressWindow'
import sounds from '@/lib/soundEffects'
import { formatFileSize } from '@/lib/file-utils'
import { Button, Frame, TextInput, WindowHeader } from 'react95'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers/auth-provider'
import { AuthModal } from '@/components/account/auth-modal'
import { useWalletDialog } from '@/components/providers/wallet-dialog-provider'
import DownloadProgressWindow from '../components/download-progress-window'
// import {
//
//   WinImageSelfExtractor,
//
// } from 'react-old-icons'

const CACHE_TTL_MS = 120_000
const CACHE_KEY_PREFIX = 'iq_my_uploads_cache'

type MyUploadsTabProps = {
  onRequestUpload?: () => void
}

type UnifiedUpload = {
  key: string
  mode: 'managed' | 'self'
  sessionPubkey: string
  createdAt: string | null
  status: string
  chunkCount: number | null
  sizeBytes: number | null
  uploadMethod: string | null
}

export function MyUploadsTab({ onRequestUpload }: MyUploadsTabProps) {
  const { download } = useDownload()
  const {
    isOpen: downloadWindowOpen,
    percent: downloadPercent,
    logs: downloadLogs,
    jobId: downloadJobId,
    hide: hideDownloadWindow,
    markComplete: finishDownloadWindow,
    startDirectDownload,
    appendLog: appendDownloadLog,
    callbacks: downloadCallbacks,
  } = useDownloadProgressWindow()
  const auth = useAuth()
  const { openWalletDialog } = useWalletDialog()
  const filesText = String.raw`                                                                                                                                                                                                        
 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                    
 ░██████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░░                 
 ░█████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░               
 ░███████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░░            
 ░██████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░          
 ░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░░       
 ░███████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░     
 ░█████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░░░  
 ░█████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░
 ░█████████████████░                                                                                                                                                                                    
 ░█████████████████░                 ░░░░░░░░░░░░░░░░░░░   ░░░░░░░░░░░░░░░░░░░         ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░         
 ░█████████████████░                 ░█████████████████░   ░██████████████████░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░███████████████████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░█████████████████░░░░░░░░░░░░░░░░░░░░████████████████░░░░███████░░░░░░░░░░░░░░░░░░░░████████████████░░░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░█████████████████░                  ░████████████░░░░░░░████████░░░                ░████████████░░░░            
 ░█████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░███░   ░█████████████████░░        ░█████████████████░                  ░█████████░░░░░░███████████████░░░░░           ░█████████░░░░               
 ░██████████████████████████████████████████████░░░░███░   ░█████████████████░░        ░█████████████████░                  ░█████░░░░░░░███████████████████████░░░░░      ░██████░░░                   
 ░████████████████████████████████████████████░░░░█████░   ░█████████████████░░        ░█████████████████░░░░░░░░░░░░░░     ░██░░░░   ░██████████████████████████████░░░░░ ░██░░░░                      
 ░██████████████████████████████████████████░░░░███████░   ░█████████████████░░        ░██████████████████████████████░     ░░░       ░███████████████████████████████████░░█░░                         
 ░████████████████████████████████████████░░░░█████████░   ░█████████████████░░        ░██████████████████████████████░               ░█████████████████████████████████████░██░░░░░                    
 ░█████████████████████████████████████░░░░░███████████░   ░█████████████████░░        ░██████████████████████████████░               ░░█████░░░░███████████████████████████████████░░░░░               
 ░█████████████████░░░░░░░░░░░░░░░░░░░░░░░█████████████░   ░█████████████████░░        ░██████████████████████████████░                 ░░░░░░░░░████████████████████████████████████████░░░░░          
 ░█████████████████░                 ░░████████████████░   ░█████████████████░░        ░██████████████████████████████░                  ░░░░██░░░████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░██████████████████████████████░               ░░░██████░  ░░░░░███████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░██████████████████████████████░           ░░░░█████████░     ░░░░░░░██████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░█████████████████░░░░░░░░░░░░░░        ░░░█████████████░  ░░░███░   ░░░░░█████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░█████████████████░                   ░░████████████████░░░██████░        ░░░░░████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░░        ░█████████████████░                  ░██████████████████░░███████░             ░░░░░███████████████████░         
 ░█████████████████░                 ░█████████████████░   ░█████████████████░         ░░░░░░░░░░░░░░████░                  ░██████████████████░░███████░                  ░██████████████████░         
 ░█████████████████░                 ░█████████████████░   ░██████████████████░░░░░░░░░░░░░░░░░░░░░░ ░███░░░░░░░░░░░░░░░░░░░░██████████████████░░███████░░░░░░░░░░░░░░░░░░░░██████████████████░         
 ░█████████████████░                 ░█████████████████░   ░███████████████████████████████████████░ ░█████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░███████████████████████████████████████░ ░█████████████████████████████████████████░░█████████████████████████████████████████████░         
 ░█████████████████░                 ░█████████████████░   ░░░░████████████████████████████████████░ ░██████████████████████████████████████░░░░░██████████████████████████████████████████░░░          
 ░█████████████████░                 ░█████████████████░       ░░░░████████████████████████████████░ ░██████████████████████████████████░░░░░░░████████████████████████████████████████░░░░             
 ░█████████████████░                 ░█████████████████░           ░░░█████████████████████████████░ ░███████████████████████████████░░░     ░░░░███████████████████████████████████░░░                 
 ░█████████████████░                 ░█████████████████░              ░░░░█████████████████████████░ ░███████████████████████████░░░░            ░░░░███████████████████████████░░░░                    
 ░█████████████████░                 ░█████████████████░                  ░░░██████████████████████░  ░░░████████████████████░░░░                   ░░░░████████████████████░░░░                        
 ░█████████████████░                 ░░░░░░░░░░░░░░░░░░░                     ░░░░░░░░░░░░░░░░░░░░░░░     ░░░░░░░░░░░░░░░░░░░░░                          ░░░░░░░░░░░░░░░░░░░░░                           
░██████████████████░                                                                                                                                                                                    
░██████████████████░                                                                                                                                                                                    
 ░░░███████████████░                                                                                                                                                                                    
    ░░░░░░█████████░                                                                                                                                                                                    
          ░░░░░████░                                                                                                                                                                                    
               ░░░░░                                                                                                                                                                                    
                                                                                                                                                                                                        
                                                                                                                                                                                                        `
const { publicKey } = useWallet()
  const [showAccessPrompt, setShowAccessPrompt] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [managedUploads, setManagedUploads] = useState<ManagedUploadRegistryEntry[]>([])
  const [managedLoading, setManagedLoading] = useState(false)
  const [selfUploads, setSelfUploads] = useState<SelfUploadRegistryEntry[]>([])
  const [selfLoading, setSelfLoading] = useState(false)
  const [managedFetched, setManagedFetched] = useState(false)
  const [selfFetched, setSelfFetched] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [managedError, setManagedError] = useState<string | null>(null)
  const [selfError, setSelfError] = useState<string | null>(null)

  const cacheKey = useMemo(() => {
    const authKey = auth.user?.id || 'guest'
    const walletKey = publicKey?.toBase58() || 'no-wallet'
    return `${CACHE_KEY_PREFIX}:${authKey}:${walletKey}`
  }, [auth.user?.id, publicKey])

  const loadCache = useCallback(() => {
    if (!cacheKey || typeof window === 'undefined') return null
    try {
      const raw = window.localStorage.getItem(cacheKey)
      if (!raw) return null
      const parsed = JSON.parse(raw) as {
        ts?: number
        managed?: ManagedUploadRegistryEntry[]
        self?: SelfUploadRegistryEntry[]
      }
      if (!parsed?.ts || Date.now() - parsed.ts > CACHE_TTL_MS) return null
      return parsed
    } catch {
      return null
    }
  }, [cacheKey])

  const saveCache = useCallback(
    (managed: ManagedUploadRegistryEntry[], self: SelfUploadRegistryEntry[]) => {
      if (!cacheKey || typeof window === 'undefined') return
      try {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({
            ts: Date.now(),
            managed,
            self,
          })
        )
      } catch {
        // ignore storage failures
      }
    },
    [cacheKey]
  )

  const fetchManagedUploads = useCallback(async () => {
    if (!auth.isAuthenticated || managedLoading) {
      return
    }

    setManagedLoading(true)
    setManagedError(null)

    try {
      const result = await apiClientV2.listManagedUploadRegistry({ limit: 100, offset: 0 })
      setManagedUploads(result.uploads)
      setManagedFetched(true)
      saveCache(result.uploads, selfUploads)
    } catch (fetchError) {
      console.error('[MyUploads] Managed fetch error:', fetchError)
      const message = fetchError instanceof Error ? fetchError.message : 'Failed to load managed uploads'
      setManagedError(message)
      setManagedUploads([])
    } finally {
      setManagedLoading(false)
      setManagedFetched(true)
    }
  }, [auth.isAuthenticated, managedLoading])

  const fetchSelfUploads = useCallback(async () => {
    if (!publicKey || selfLoading) {
      return
    }

    setSelfLoading(true)
    setSelfError(null)

    try {
      const result = await apiClientV2.listSelfUploadRegistry({
        payerPubkey: publicKey.toBase58(),
        limit: 100,
        offset: 0,
      })
      setSelfUploads(result.uploads)
      setSelfFetched(true)
      saveCache(managedUploads, result.uploads)
    } catch (fetchError) {
      console.error('[MyUploads] Self registry error:', fetchError)
      const message = fetchError instanceof Error ? fetchError.message : 'Failed to load self-signed uploads'
      setSelfError(message)
      setSelfUploads([])
    } finally {
      setSelfLoading(false)
      setSelfFetched(true)
    }
  }, [publicKey, selfLoading])

  const handleLoadFiles = () => {
    sounds.click()
    const canViewManaged = auth.isAuthenticated
    const canViewSelf = Boolean(publicKey)

    if (!canViewManaged && !canViewSelf) {
      setShowAccessPrompt(true)
      setAuthMode('login')
      setAuthModalOpen(true)
      return
    }

    if (canViewManaged && !managedLoading) {
      void fetchManagedUploads().finally(() => {
        if (canViewSelf && !selfLoading) {
          void fetchSelfUploads()
        }
      })
    } else if (canViewSelf && !selfLoading) {
      void fetchSelfUploads()
    }
  }

useEffect(() => {
  if (!auth.isAuthenticated) {
      setManagedUploads([])
      setManagedFetched(false)
      return
    }
    const cached = loadCache()
    if (cached?.managed) {
      setManagedUploads(cached.managed)
      setManagedFetched(true)
    }
    if (!managedFetched && !managedLoading) {
      fetchManagedUploads()
    }
  }, [fetchManagedUploads, auth.isAuthenticated, managedFetched, managedLoading, loadCache])

  useEffect(() => {
    if (!publicKey) {
      setSelfUploads([])
      setSelfFetched(false)
      return
    }
    const cached = loadCache()
    if (cached?.self) {
      setSelfUploads(cached.self)
      setSelfFetched(true)
    }
    if (!selfFetched && !selfLoading) {
      fetchSelfUploads()
    }
  }, [publicKey, selfFetched, selfLoading, fetchSelfUploads, loadCache])

  const formatBytes = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`
  }

  const handleDownload = async (pda: string) => {
    try {
      sounds.confirm()
      startDirectDownload(`session ${pda.slice(0, 8)}`)
      appendDownloadLog('[direct] requesting session data')
      appendDownloadLog('[direct] reading chunk data directly from storage...')
      const result = await download(pda, downloadCallbacks)
      appendDownloadLog(
        `[direct] received ${formatBytes(result.size)} (${result.extension || 'bin'})`
      )
      appendDownloadLog('[direct] saving file to disk...')
      const url = URL.createObjectURL(result.blob)
      const a = document.createElement('a')
      a.href = url
      const fallbackName = `${pda.substring(0, 8)}.${result.extension || 'bin'}`
      a.download = result.filename || fallbackName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1_000)
      finishDownloadWindow()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to download file'
      appendDownloadLog(`[error] ${message}`)
      hideDownloadWindow()
      toast.error(message)
      console.error('[MyUploads] Download error:', error)
    }
  }

  const handleOpenSolscan = (pda: string) => {
    sounds.click()
    const solscanUrl = `https://solscan.io/account/${pda}`
    window.open(solscanUrl, '_blank', 'noopener')
  }

  const walletConnected = Boolean(publicKey)
  const canViewManaged = auth.isAuthenticated
  const canViewSelf = walletConnected
  const canViewAny = canViewManaged || canViewSelf
  const waitingForManaged = canViewManaged && !managedFetched
  const waitingForSelf = canViewSelf && !selfFetched
  const loadingInitial = waitingForManaged || waitingForSelf

  useEffect(() => {
    if (canViewAny) {
      setShowAccessPrompt(false)
    }
  }, [canViewAny])

  const combinedUploads = useMemo<UnifiedUpload[]>(() => {
    const managed = managedUploads.map((upload) => ({
      key: upload.id ?? `managed-${upload.sessionPubkey}`,
      mode: 'managed' as const,
      sessionPubkey: upload.sessionPubkey,
      createdAt: upload.createdAt ?? null,
      status: typeof upload.status === 'string' ? upload.status : upload.status?.toString() ?? 'unknown',
      chunkCount: typeof upload.chunkCount === 'number' ? upload.chunkCount : null,
      sizeBytes: typeof upload.sizeBytes === 'number' ? upload.sizeBytes : null,
      uploadMethod: upload.uploadMethod ?? 'managed',
    }))

    const self = selfUploads.map((upload, index) => ({
      key: `self-${upload.sessionPubkey}-${index}`,
      mode: 'self' as const,
      sessionPubkey: upload.sessionPubkey,
      createdAt: upload.createdAt ?? upload.updatedAt ?? null,
      status: upload.status ?? 'completed',
      chunkCount: typeof upload.chunkCount === 'number' ? upload.chunkCount : null,
      sizeBytes: typeof upload.sizeBytes === 'number' ? upload.sizeBytes : null,
      uploadMethod: upload.uploadMethod ?? 'self',
    }))

    return [...managed, ...self].sort((a, b) => {
      if (!a.createdAt) return 1
      if (!b.createdAt) return -1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [managedUploads, selfUploads])

  const filteredUploads = useMemo(() => {
    const normalizedTerm = searchTerm.trim().toLowerCase()
    if (!normalizedTerm) return combinedUploads

    return combinedUploads.filter(upload =>
      upload.sessionPubkey.toLowerCase().includes(normalizedTerm) ||
      upload.status.toLowerCase().includes(normalizedTerm) ||
      (upload.uploadMethod?.toLowerCase().includes(normalizedTerm) ?? false) ||
      upload.mode.includes(normalizedTerm)
    )
  }, [combinedUploads, searchTerm])

  const isLoading = (canViewManaged && managedLoading) || (canViewSelf && selfLoading)
  const errorMessages = useMemo(
    () => [managedError, selfError].filter((msg): msg is string => Boolean(msg)),
    [managedError, selfError]
  )

  const accessPrompt = showAccessPrompt && !canViewAny ? (
    <div className="max-w-3xl mx-auto px-4 py-4">
      <Frame variant="well" className="p-4 space-y-3" style={{ backgroundColor: 'rgba(0,0,0,0.65)', color: '#d1ffd1', fontFamily: "'bitArray-A2', monospace" }}>
        <div>Sign in or connect a wallet to view your uploads.</div>
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <Button onClick={() => { setAuthMode('login'); setAuthModalOpen(true) }}>&gt; LOGIN / REGISTER</Button>
          <Button onClick={() => openWalletDialog()}>&gt; CONNECT WALLET</Button>
        </div>
      </Frame>
    </div>
  ) : null

  const authModal = (
    <AuthModal
      open={authModalOpen}
      mode={authMode}
      onClose={() => setAuthModalOpen(false)}
      onModeChange={setAuthMode}
    />
  )

  const downloadOverlay = (
    <DownloadProgressWindow
      open={downloadWindowOpen}
      percent={downloadPercent}
      logs={downloadLogs}
      jobId={downloadJobId}
    />
  )

  if (loadingInitial) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', textShadow: '0 0 10px rgba(0, 255, 0, 0.5)' }}>
            Loading Files...
          </h2>
        </div>
        <SkeletonGrid count={8} />
      </div>
      </>
    )
  }

  if (isLoading && filteredUploads.length === 0) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', textShadow: '0 0 10px rgba(0, 255, 0, 0.5)' }}>
            Loading Files...
          </h2>
        </div>
        <SkeletonGrid count={8} />
      </div>
      </>
    )
  }
  if (!canViewAny) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <EmptyState
        menu="FILES"
        icon={<pre
          className={"ascii-font"}
          style={{
            whiteSpace: 'pre',
            height: 'auto',
            fontFamily: '"bitArray-A2", monospace',
            marginTop: 10,
            fontSize: 'clamp(2px, 0.8vw, 5px)',
            color: '#2fff2f',
            position: 'relative',
            overflow: 'auto',
            maxWidth: '100%',
          }}
        >
                      {filesText}
                    </pre>}
        title="Load Files"
        description="Sign in or connect a wallet to load your uploads"
        actionLabel="Load Files"
        onAction={handleLoadFiles}
      />
      </>
    )
  }

  if (!loadingInitial && !isLoading && combinedUploads.length === 0) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <EmptyState
        menu="FILES"
        // icon={<WindowsKeyboard size={52} />}
        title="No Uploads Yet"
        icon={<pre
          className={"ascii-font"}
          style={{
            whiteSpace: 'pre',
            height: 'auto',
            fontFamily: '"bitArray-A2", monospace',
            marginTop: 10,
            fontSize: 'clamp(2px, 0.8vw, 5px)',
            color: '#2fff2f',
            position: 'relative',
            overflow: 'auto',
            maxWidth: '100%',
          }}
        >
                      {filesText}
                    </pre>}
        description="Upload your first file to get started"
        actionLabel="Upload Now"
        onAction={() => {
          sounds.click()
          onRequestUpload?.()
        }}
      />
      </>
    )
  }

  return (
    <>
    {authModal}
    {downloadOverlay}
    {accessPrompt}
    <div className="max-w-7xl mx-auto px-4 py-8">

      {/* Header with search */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
      <WindowHeader className="text-3xl font-bold" style={{ fontFamily: "'bitArray-A2', monospace", textShadow: '0 0 10px rgba(0, 255, 0, 0.5)' }}>
            My Files ({filteredUploads.length})
          </WindowHeader>
          <Button
            onClick={handleLoadFiles}
            disabled={loadingInitial || isLoading}
            className="px-6 py-3 min-h-[44px] bg-transparent hover:bg-[#d1ffd1] hover:text-black  rounded-none"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              fontSize: '16px',
            }}
          >
            Refresh
          </Button>
        </div>

        {/* Search */}
        <TextInput
          fullWidth
          className={"border-none"}
          style={{borderStyle: 'none'}}
          placeholder="Search files..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}

        ></TextInput>
        {errorMessages.map((message, index) => (
          <Frame key={`${message}-${index}`} variant="outside" className="mt-4 p-3" style={{ borderColor: '#ff7070', backgroundColor: 'rgba(255, 0, 0, 0.08)' }}>
            <div className="text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#ffbdbd' }}>
              {message}
            </div>
          </Frame>
        ))}
      </div>

      {/* Upload Grid */}
      {filteredUploads.length === 0 ? (
        <div className="text-center ">
          <div className="rounded-none p-8 inline-block">
            <div className="text-xl" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}>
              No files match your search
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filteredUploads.map((upload) => {
            const createdAtLabel = upload.createdAt ? new Date(upload.createdAt).toLocaleString() : 'Date unavailable'
            const badgeLabel = upload.mode === 'managed' ? 'MANAGED' : 'SELF-SIGNED'
            const badgeColor = upload.mode === 'managed' ? '#2fff2f' : '#66b0ff'
            return (
            <Frame
              key={upload.key}
              variant="well"
              className="w-full p-4 space-y-2"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.45)',
                borderColor: '#1d3c1d',
                display: 'block',
                width: '100%',
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs opacity-70">
                    <span>{createdAtLabel}</span>
                    <span
                      className="px-2 py-0.5 border"
                      style={{ borderColor: badgeColor, color: badgeColor }}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <div className="text-sm break-all">{upload.sessionPubkey}</div>
                  <div className="text-xs opacity-80">
                    Status: <span className="uppercase">{upload.status}</span>
                    {typeof upload.chunkCount === 'number' && ` • ${upload.chunkCount} chunks`}
                    {typeof upload.sizeBytes === 'number' && ` • ${formatFileSize(upload.sizeBytes)}`}
                    {upload.uploadMethod ? ` • ${upload.uploadMethod}` : ''}
                  </div>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <Button className="flex-1 sm:w-32" onClick={() => handleDownload(upload.sessionPubkey)}>
                    DOWNLOAD
                  </Button>
                  <Button className="flex-1 sm:w-32" onClick={() => handleOpenSolscan(upload.sessionPubkey)}>
                    SOLSCAN
                  </Button>
                </div>
              </div>
            </Frame>
          )})}
        </div>
      )}

      {/* Custom styles */}
      <style>{`
        .terminal-container {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
        }

        input::placeholder {
          color: rgba(0, 255, 0, 0.5);
        }
      `}</style>
    </div>
    </>
  )
}
