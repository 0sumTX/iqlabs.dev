import { useCallback, useMemo, useState } from 'react'
import { Button, Frame, Window, GroupBox, WindowHeader } from 'react95'
import { useAuth } from '@/components/providers/auth-provider'
import apiClientV2, { type ManagedUploadRegistryEntry } from '@/lib/api-client-v2'
import useDownload from '@/hooks/useDownload'
import useDownloadProgressWindow from '@/hooks/useDownloadProgressWindow'
import sounds from '@/lib/soundEffects'
import { toast } from 'sonner'
import { AuthModal } from '@/components/account/auth-modal'
import { useWalletDialog } from '@/components/providers/wallet-dialog-provider'
import DownloadProgressWindow from '../components/download-progress-window'
import { LoadingBar } from '@/components/ui/loading-bar'

const METAPLEX_ACCOUNT_OVERHEAD = 0.003306
const METAPLEX_PER_BYTE = 0.00000696
const PINOCCHIO_BYTE_COST = 0.00000232
const PINOCCHIO_CHUNK_BYTES = 600

interface UploadSummary {
  pda: string
  size: number
  chunkCount: number
  method: string
  status: string
  createdAt: string
}

interface StatsSummary {
  totalFiles: number
  totalBytes: number
  filesByMethod: Record<string, { count: number; bytes: number }>
  uploads: UploadSummary[]
}

export function StatsTab() {
  const statsText = String.raw`   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
   ░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
   ░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
   ░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
   ░████████████████████████████████░░██████████████████████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░███████████████████████████████████████████████████████░░█████████████████████░   
   ░███████████████████████████████░ ░██████████████████████████████████████████████████████░ ░░░░░░░░░░░░░░░░░░░░░░░░██████████████████████████████████████████████████████░ ░█████████████████████░   
   ░████████████████░░░░░░░░░░░░░░░░ ░███████████████░░░░████████████████░░░░███████████████░ ██████████████████████░░███████████████░░░░████████████████░░░░███████████████░ ░░░░░░████████████████░   
   ░███████████████░               ░░░░░░███████████░░   ░██████████████░░   ░███████████░░░░░██████████████████████░░░░░███████████░░   ░██████████████░░░░░░███████████░░░░       ░████████████░░░    
   ░████████████████░░░░           ░██░░░░░░████████░    ░██████████████░    ░████████░░░░░░██████████████████████████░░░░░░░███████░░   ░██████████████░░░█░░████████░░░░          ░████████░░░░       
   ░█████████████████████░░░░░     ░█████░░ ░░░░████░    ░██████████████░    ░████░░░░░░██████████████████████████████████░░░░░░████░░   ░██████████████░░░█░░████░░░░░░░░░░░░      ░█████░░░           
   ░██████████████████████████░░░░ ░█░░░░       ░░░█░    ░██████████████░    ░█░░░░░░████████████████████████████████████████░░ ░░░██░   ░██████████████░░░█░░█░░░░░░█████████░░░░░ ░█░░░░              
   ░██████████████████████████████░░░░░            ░░    ░██████████████░    ░░   ░██████████████░░░░░░░░░░░░░░░░██████████████    ░░    ░██████████████░░░█░░░░░░█████████████████░░░░░                
   ░███████████████████████████████████░░░░░             ░██████████████░         ░██████████████░              ░█████████████░          ░██████████████░░░██░██████████████████████████░░░░░           
    ░░░░████████████████████████████████████░░░░░        ░██████████████░         ░██████████████░              ░█████████████░          ░██████████████░░░██████████████████████████████████░░░░░      
        ░░░░░████████████████████████████████████░░░     ░██████████████░         ░██████████████░░░░░░░░░░░░░░░░█████████████░          ░██████████████░░░░░░████████████████████████████████████░░░   
             ░░░░░█████████████████████████████████░     ░██████████████░         ░███████████████████████████████████████████░          ░██████████████░░    ░░░░░█████████████████████████████████░   
                ░░░░░░░████████████████████████████░     ░██████████████░         ░███████████████████████████████████████████░          ░██████████████░░       ░░░░░░░████████████████████████████░   
            ░░░░███░   ░░░░░███████████████████████░     ░██████████████░         ░███████████████████████████████████████████░          ░██████████████░░   ░░░░███░   ░░░░░███████████████████████░   
         ░░░███████░        ░░░░░██████████████████░     ░██████████████░         ░███████████████████████████████████████████░          ░██████████████░░░░░███████░        ░░░░░██████████████████░   
     ░░░░██████████░             ░░░███████████████░     ░██████████████░         ░███████████████████████████████████████████░          ░██████████████░░░█████████░             ░░░███████████████░   
   ░░░█████████████░░░░░░░░░░░░░░░░░███████████████░     ░██████████████░         ░██████████████░░░░░░░░░░░░░░░░█████████████░          ░██████████████░░░█████████░░░░░░░░░░░░░░░░░███████████████░   
   ░███████████████████████████████████████████████░     ░██████████████░         ░██████████████░              ░█████████████░          ░██████████████░░░█████████████████████████████████████████░   
   ░███████████████████████████████████████████████░     ░██████████████░         ░██████████████░              ░█████████████░          ░██████████████░░░████████████████████████████████████████░░   
    ░░░░███████████████████████████████████████░░░░      ░██████████████░         ░██████████████░              ░█████████████░          ░██████████████░░░█████████████████████████████████████░░░     
        ░░░░███████████████████████████████░░░░          ░██████████████░         ░██████████████░              ░██████████████          ░██████████████░░░░░███████████████████████████████░░░░        
            ░░░█████████████████████████░░░              ░██████████████░         ░░█████████████░              ░█████████████░          ░██████████████░░   ░░░█████████████████████████░░░            
               ░░░░█████████████████░░░░                 ░██████████████░           ░░░██████████░              ░██████████░░░           ░██████████████░░      ░░░░█████████████████░░░░               
                   ░░░░░░░░░░░░░░░░░                     ░░░░░░░░░░░░░░░░              ░░░░██████░              ░██████░░░░              ░░░░░░░░░░░░░░░░           ░░░░░░░░░░░░░░░░░                   
                                                                                           ░░░███░              ░██░░░░                                                                                 
                                                                                              ░░░░              ░░░                                                                                     
`
  const auth = useAuth()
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
  const [stats, setStats] = useState<StatsSummary>({
    totalFiles: 0,
    totalBytes: 0,
    filesByMethod: {},
    uploads: [],
  })
  const [loading, setLoading] = useState(false)
  const [hasFetched, setHasFetched] = useState(false)
  const [showAccessPrompt, setShowAccessPrompt] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const { openWalletDialog } = useWalletDialog()
  const [error, setError] = useState<string | null>(null)
  const [downloadingPda, setDownloadingPda] = useState<string | null>(null)

  const estimateBytes = useCallback((entry: ManagedUploadRegistryEntry): number => {
    if (typeof entry.sizeBytes === 'number' && entry.sizeBytes > 0) {
      return entry.sizeBytes
    }
    if (typeof entry.chunkCount === 'number' && entry.chunkCount > 0) {
      return entry.chunkCount * PINOCCHIO_CHUNK_BYTES
    }
    return 0
  }, [])

  const handleDownload = useCallback(async (pda: string) => {
    try {
      sounds.confirm()
      setDownloadingPda(pda)
      startDirectDownload(`session ${pda.slice(0, 8)}`)
      appendDownloadLog('[direct] requesting session data')
      appendDownloadLog('[direct] reading chunk data directly from storage...')
      const result = await download(pda, downloadCallbacks)
      appendDownloadLog(
        `[direct] received ${formatBytes(result.size)} (${result.extension || 'bin'})`
      )
      appendDownloadLog('[direct] saving file to disk...')
      const url = URL.createObjectURL(result.blob)
      const link = document.createElement('a')
      link.href = url
      const fallback = `${pda.substring(0, 8)}.${result.extension || 'bin'}`
      link.download = result.filename || fallback
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(url), 1_000)
      finishDownloadWindow()
    } catch (error) {
      console.error('[Stats] Download failed', error)
      const message = error instanceof Error ? error.message : 'Failed to download session data'
      toast.error(message)
      appendDownloadLog(`[error] ${message}`)
      hideDownloadWindow()
    } finally {
      setDownloadingPda(null)
    }
  }, [appendDownloadLog, download, downloadCallbacks, finishDownloadWindow, hideDownloadWindow, startDirectDownload])

  const ensureAccess = useCallback(() => {
    if (auth.isAuthenticated) return true
    setShowAccessPrompt(true)
    setAuthMode('login')
    setAuthModalOpen(true)
    return false
  }, [auth.isAuthenticated])

  const fetchUserStats = useCallback(async () => {
    setHasFetched(true)

    if (!auth.isAuthenticated) {
      setError('Sign in to view managed upload analytics.')
      setStats({ totalFiles: 0, totalBytes: 0, filesByMethod: {}, uploads: [] })
      setShowAccessPrompt(true)
      setAuthMode('login')
      setAuthModalOpen(true)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const result = await apiClientV2.listManagedUploadRegistry({ limit: 200, offset: 0 })

      const uploads: UploadSummary[] = result.uploads
        .map((entry) => {
          const bytes = estimateBytes(entry)
          const chunkCount = entry.chunkCount ?? (bytes > 0 ? Math.max(1, Math.ceil(bytes / PINOCCHIO_CHUNK_BYTES)) : 0)
          return {
            pda: entry.sessionPubkey,
            size: bytes,
            chunkCount,
            method: (entry.uploadMethod || 'pinocchio').toUpperCase(),
            status: entry.status,
            createdAt: entry.createdAt,
          }
        })
        .filter((upload) => upload.size > 0)

      const filesByMethod: StatsSummary['filesByMethod'] = {}
      let totalBytes = 0

      uploads.forEach((upload) => {
        totalBytes += upload.size
        if (!filesByMethod[upload.method]) {
          filesByMethod[upload.method] = { count: 0, bytes: 0 }
        }
        filesByMethod[upload.method].count += 1
        filesByMethod[upload.method].bytes += upload.size
      })

      setStats({
        totalFiles: uploads.length,
        totalBytes,
        filesByMethod,
        uploads,
      })
    } catch (err: any) {
      console.error('[Stats] Error:', err)
      setError(err?.message ?? 'Failed to load stats')
      setStats({ totalFiles: 0, totalBytes: 0, filesByMethod: {}, uploads: [] })
    } finally {
      setLoading(false)
    }
  }, [auth.isAuthenticated, estimateBytes])

  const handleFetchStats = () => {
    sounds.click()
    if (!ensureAccess()) return
    fetchUserStats()
  }

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`
  }

  const pinocchioCostSOL = stats.totalBytes * PINOCCHIO_BYTE_COST
  const metaplexCostSOL = stats.totalFiles * METAPLEX_ACCOUNT_OVERHEAD + stats.totalBytes * METAPLEX_PER_BYTE
  const savingsSOL = metaplexCostSOL - pinocchioCostSOL
  const savingsPercent = metaplexCostSOL > 0 ? (savingsSOL / metaplexCostSOL) * 100 : 0
  const savingsUSD = savingsSOL * 200

  const methodEntries = useMemo(
    () => Object.entries(stats.filesByMethod).sort((a, b) => b[1].bytes - a[1].bytes),
    [stats.filesByMethod]
  )

  const accessPrompt = showAccessPrompt && !auth.isAuthenticated ? (
    <div className="max-w-3xl mx-auto px-4 py-4">
      <Frame variant="well" className="p-4 space-y-3" style={{ backgroundColor: 'rgba(0,0,0,0.65)', color: '#d1ffd1', fontFamily: "'bitArray-A2', monospace" }}>
        <div>Sign in or connect a wallet to fetch managed upload analytics.</div>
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

  if (loading) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <div className="w-full px-2 sm:px-4 py-4 sm:py-8">
        <div className="terminal-container rounded-none p-4 sm:p-12 text-center">
          <div
            className="text-xl sm:text-2xl font-bold mb-4 stats-title"
            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
          >
            &gt; CALCULATING_STATS_
          </div>
          <div className="text-sm sm:text-lg" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}>
            Crunching managed upload metadata...
          </div>
          <div className="flex justify-center mt-4">
            <LoadingBar size="lg" />
          </div>
        </div>

        <style>{`
          .terminal-container {
            background: rgba(0, 0, 0, 0.85);
            border: 2px solid #d1ffd1;
            box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
          }
        `}</style>
      </div>
      </>
    )
  }

  if (!hasFetched) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <div className="w-full px-1 sm:px-4 py-2 sm:py-8">
        <GroupBox label="stats" className="rounded-none p-2 sm:p-12">
          <WindowHeader className="text-lg sm:text-2xl font-bold mb-4 stats-title">&gt; STATS_IDLE_</WindowHeader>
          <div style={{ width: '100%', overflowX: 'auto', display: 'flex', justifyContent: 'center' }}>
            <pre className={"ascii-font"}
              style={{
                whiteSpace: 'pre',
                height: 'auto',

                marginTop: 10,
                fontSize: 'clamp(2px, 0.5vw, 5px)',
                color: '#2fff2f',
                position: 'relative',
              }}
            >
                      {statsText}
            </pre>
          </div>
          <div
            className="text-sm sm:text-lg mb-6"
            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}
          >
            Fetch analytics directly from managed uploads.
          </div>
          {error && (
            <div className="text-sm text-red-300 mb-6" style={{ fontFamily: "'bitArray-A2', monospace" }}>
              {error}
            </div>
          )}
          <Button
            onClick={handleFetchStats}
            className="px-3 sm:px-6 py-2 sm:py-3 border-2 border-[#a1ffa1] bg-transparent hover:bg-[#d1ffd1] hover:text-black transition-all rounded-none text-xs sm:text-base"
          >
            &gt; {auth.isAuthenticated ? 'FETCH_STATS' : 'SIGN_IN_REQUIRED'}
          </Button>
        </GroupBox>

        <style>{`
          .terminal-container {
            background: rgba(0, 0, 0, 0.85);
            border: 2px solid #d1ffd1;
            box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
          }
        `}</style>
      </div>
      </>
    )
  }

  if (stats.totalFiles === 0) {
    return (
      <>
      {authModal}
      {downloadOverlay}
      {accessPrompt}
      <div className="w-full px-1 sm:px-4 py-2 sm:py-8">
        <GroupBox label="File not found" className="rounded-none p-2 sm:p-12 text-center">
          <WindowHeader className="text-lg sm:text-2xl font-bold mb-4 stats-title">&gt; NO_DATA_YET_</WindowHeader>
          <div className="text-sm sm:text-lg" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}>
            Upload with the managed wallet to generate analytics.
          </div>
          <Button
            onClick={handleFetchStats}
            className="mt-4 sm:mt-6 px-3 sm:px-6 py-2 sm:py-3 border-2 border-[#a1ffa1] bg-transparent hover:bg-[#d1ffd1] hover:text-black transition-all rounded-none text-xs sm:text-base"
          >
            &gt; REFRESH_STATS
          </Button>
        </GroupBox>
      </div>
      </>
    )
  }

  return (
    <>
    {authModal}
    {downloadOverlay}
    {accessPrompt}
    <div className="w-full px-1 sm:px-4 py-2 sm:py-8">
      <GroupBox label="Your Storage" className="p-1 sm:p-4 md:p-8">
        <WindowHeader className="text-xl sm:text-2xl md:text-3xl font-bold mb-4 sm:mb-8 stats-title">&gt; STORAGE_ANALYTICS</WindowHeader>

        {/* Main storage display - simplified */}
        <div className="mb-6 sm:mb-8 text-center p-4 sm:p-6" style={{ background: 'rgba(209, 255, 209, 0.05)', border: '1px solid rgba(209, 255, 209, 0.3)' }}>
          <div className="text-xs sm:text-sm mb-2 opacity-70" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            TOTAL_STORAGE:
          </div>
          <div className="text-sm sm:text-base mb-3 opacity-80" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            {stats.totalFiles} Managed Uploads
          </div>
          <div className="text-2xl sm:text-4xl md:text-6xl font-bold stats-big-number px-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            {formatBytes(stats.totalBytes)}
          </div>
        </div>

        <div className="window grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-8">
          <Window>
            <WindowHeader className="text-xs sm:text-sm">SAVED</WindowHeader>
            <div className="rounded-none p-3 sm:p-6 text-center">
              <div className="text-2xl sm:text-3xl md:text-4xl font-bold mb-2">${savingsUSD.toFixed(2)}</div>
              <div style={{ fontSize: 'clamp(10px, 2vw, 14px)', marginTop: '4px' }}>
                2000x cheaper than rent
              </div>
            </div>
          </Window>
          <Window>
            <WindowHeader className="text-xs sm:text-sm">TOTAL FILES</WindowHeader>
            <div className="rounded-none p-3 sm:p-6 text-center">
              <div className="text-2xl sm:text-3xl md:text-4xl font-bold mb-2">{stats.totalFiles}</div>
              <div style={{ fontSize: 'clamp(10px, 2vw, 14px)', marginTop: '4px' }}>Managed uploads</div>
            </div>
          </Window>
          <Window>
            <WindowHeader className="text-xs sm:text-sm">DATA CHUNKS</WindowHeader>
            <div className="rounded-none p-3 sm:p-6 text-center">
              <div className="text-2xl sm:text-3xl md:text-4xl font-bold mb-2">{Math.ceil(stats.totalBytes / PINOCCHIO_CHUNK_BYTES)}</div>
              <div style={{ fontSize: 'clamp(10px, 2vw, 14px)', marginTop: '4px' }}>Stored onchain</div>
            </div>
          </Window>
        </div>

        {/* Method Breakdown - simplified */}
        <div className="mb-6 sm:mb-8">
          <div className="text-xs sm:text-sm mb-2 opacity-70" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            METHOD_BREAKDOWN:
          </div>
          <div
            className="p-3 sm:p-4 space-y-3"
            style={{ background: 'rgba(209, 255, 209, 0.05)', border: '1px solid rgba(209, 255, 209, 0.3)' }}
          >
            <span
              className="text-xs block mb-3 opacity-60"
              style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(11px, 2vw, 14px)' }}
            >
              Storage usage by managed upload method
            </span>
            {methodEntries.map(([method, data]) => {
              const percent = (data.bytes / stats.totalBytes) * 100
              return (
                <div key={method}>
                  <div
                    className="flex justify-between mb-1 text-xs sm:text-sm"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(12px, 2vw, 16px)' }}
                  >
                    <span>
                      [{method}] ({data.count})
                    </span>
                    <span className="ml-2">{formatBytes(data.bytes)}</span>
                  </div>
                  <div className="w-full h-3 bg-black border border-[#a1ffa1] rounded-none overflow-hidden">
                    <div
                      className="h-full bg-[#d1ffd1]"
                      style={{
                        width: `${percent}%`,
                        boxShadow: '0 0 10px rgba(0, 255, 0, 0.6)',
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Managed Uploads List - simplified */}
        <div>
          <div className="text-xs sm:text-sm mb-2 opacity-70" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            MANAGED_UPLOADS:
          </div>
          <div className="p-3 sm:p-4" style={{ background: 'rgba(209, 255, 209, 0.05)', border: '1px solid rgba(209, 255, 209, 0.3)' }}>
          <span
            className="text-xs block mb-4 opacity-60"
            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(11px, 2vw, 14px)' }}
          >
            Latest managed uploads with estimated storage usage
          </span>
          <div className="space-y-2">
            {stats.uploads.map((upload, index) => (
              <div
                key={upload.pda}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-2 sm:p-3 bg-black border border-[#a1ffa1] rounded-none hover:bg-[rgba(0,255,0,0.05)] transition-colors gap-2"
              >
                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 overflow-hidden">
                  <span
                    className="text-xs sm:text-sm font-mono flex-shrink-0"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.5, fontSize: 'clamp(10px, 2vw, 14px)' }}
                  >
                    #{index + 1}
                  </span>
                  <span
                    className="text-xs px-1 sm:px-2 py-1 border border-[#a1ffa1] bg-[rgba(0,255,0,0.1)] flex-shrink-0"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(8px, 1.5vw, 12px)' }}
                  >
                    {upload.method}
                  </span>
                  <span
                    className="text-xs px-1 sm:px-2 py-1 border border-[#a1ffa1] bg-[rgba(0,255,0,0.1)] hidden sm:inline-block"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                  >
                    {upload.status.toUpperCase()}
                  </span>
                  <span
                    className="text-xs sm:text-sm font-mono truncate"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(10px, 2vw, 16px)' }}
                  >
                    {upload.pda}
                  </span>
                </div>

                <div className="flex items-center gap-1 sm:gap-2 sm:ml-3 flex-shrink-0">
                  <span
                    className="text-xs px-1 sm:px-2 py-1 border border-[#a1ffa1] bg-[rgba(0,255,0,0.1)]"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', fontSize: 'clamp(8px, 1.5vw, 12px)' }}
                  >
                    {formatBytes(upload.size)} • {upload.chunkCount} chunks
                  </span>
                  <button
                    onClick={() => navigator.clipboard.writeText(upload.pda)}
                    className="p-1 sm:p-2 hover:bg-[rgba(0,255,0,0.1)] transition-colors"
                    title="Copy PDA"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <rect x="2" y="2" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
                      <rect x="4" y="4" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
                    </svg>
                  </button>
                  <a
                    href={`https://solscan.io/account/${upload.pda}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 sm:p-2 hover:bg-[rgba(0,255,0,0.1)] transition-colors"
                    title="View on Solscan"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <circle cx="6" cy="6" r="4" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
                      <path d="M9 9 L14 14" stroke="#d1ffd1" strokeWidth="1.5" strokeLinecap="square" />
                    </svg>
                  </a>
                  <Button
                    size="xs"
                    className="px-2 sm:px-3"
                    onClick={() => handleDownload(upload.pda)}
                    disabled={downloadingPda === upload.pda}
                  >
                    {downloadingPda === upload.pda ? 'Downloading…' : 'Download'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      </GroupBox>

      <style>{`
        .terminal-container {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
        }

        .stats-title {
          text-shadow: 0 0 5px rgba(0, 255, 0, 0.3);
        }

        @media (min-width: 640px) {
          .stats-title {
            text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
          }
        }

        .stats-big-number {
          text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
        }

        @media (min-width: 640px) {
          .stats-big-number {
            text-shadow: 0 0 20px rgba(0, 255, 0, 0.8);
          }
        }
      `}</style>
    </div>
    </>
  )
}
