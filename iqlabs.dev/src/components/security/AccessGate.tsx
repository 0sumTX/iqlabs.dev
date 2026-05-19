import { useCallback, useEffect, useMemo, useState, type ReactNode, FormEvent } from 'react'
const freemasonBadge = '/assets/brain_green.png'
const iqSpin = '/assets/iq_spin.gif'
const solanaBadge = '/assets/solternetwhite.png'

const STORAGE_KEY = 'iq_prelaunch_token'
const ACCESS_TOKEN = (import.meta.env.VITE_ACCESS_TOKEN ?? '').trim()
// Soft gate completely disabled
const GATE_ENABLED = false

type AccessGateProps = {
  children: ReactNode
}

export function AccessGate({ children }: AccessGateProps) {
  const [tokenInput, setTokenInput] = useState('')
  const [error, setError] = useState('')
  const [allowed, setAllowed] = useState(() => !GATE_ENABLED)
  const [hydrated, setHydrated] = useState(() => !GATE_ENABLED)
  const [enteredApp, setEnteredApp] = useState(() => !GATE_ENABLED)
  const [statsFetched, setStatsFetched] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [networkStats, setNetworkStats] = useState({ totalFiles: 0, totalBytes: 0 })

  useEffect(() => {
    if (!GATE_ENABLED) return
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored && stored === ACCESS_TOKEN) {
      setAllowed(true)
    }
    setHydrated(true)
  }, [])

  const threatMessage = useMemo(() => {
    const phrases = [
      'unauthorized telemetry engaged',
      'activity routed to night desk',
      'trace beacon primed',
      'counter-intrusion sweep deployed',
    ]
    return phrases[Math.floor(Math.random() * phrases.length)]
  }, [error])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!tokenInput.trim()) {
      setError('Provide the issued access token.')
      return
    }
    if (tokenInput.trim() === ACCESS_TOKEN) {
      try {
        window.localStorage.setItem(STORAGE_KEY, ACCESS_TOKEN)
      } catch {
        // ignore storage failures
      }
      setAllowed(true)
      setError('')
      return
    }
    setError(`Invalid token recorded • ${threatMessage}`)
  }

  const handleEnterConsole = () => {
    if (!allowed) {
      setError('Provide the issued access token first.')
      return
    }
    setEnteredApp(true)
  }

  const handleClearCredentials = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
    setAllowed(false)
    setEnteredApp(false)
    setTokenInput('')
    setStatsFetched(false)
    setStatsError(null)
    setNetworkStats({ totalFiles: 0, totalBytes: 0 })
  }

  const formatBytes = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return '0 B'
    }
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
    const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
    const value = bytes / Math.pow(1024, idx)
    return `${value.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`
  }

  const fetchLandingStats = useCallback(async () => {
    setStatsLoading(true)
    setStatsError(null)
    try {
      const envUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim()
      const baseUrl = envUrl && envUrl.length > 0 ? envUrl.replace(/\/+$/, '') : 'http://localhost:8080'
      const response = await fetch(`${baseUrl}/gallery/stats`, {
        credentials: 'include',
      })
      if (!response.ok) {
        throw new Error(`Backend returned ${response.status}`)
      }
      const data = await response.json()
      const totalBytes =
        typeof data.totalStorageBytes === 'number'
          ? data.totalStorageBytes
          : Number(data.totalStorageBytes ?? 0)
      const totalFiles = Number(data.totalCount ?? 0)
      setNetworkStats({
        totalFiles: Number.isFinite(totalFiles) ? totalFiles : 0,
        totalBytes: Number.isFinite(totalBytes) ? totalBytes : 0,
      })
    } catch (err) {
      console.error('[AccessGate] Failed to load network stats', err)
      setStatsError('Failed to load storage metrics.')
      setNetworkStats({ totalFiles: 0, totalBytes: 0 })
    } finally {
      setStatsLoading(false)
      setStatsFetched(true)
    }
  }, [])

  useEffect(() => {
    if (enteredApp) {
      return
    }
    if (statsFetched || statsLoading) {
      return
    }
    fetchLandingStats()
  }, [enteredApp, statsFetched, statsLoading, fetchLandingStats])

  const handleRefreshStats = () => {
    setStatsFetched(false)
  }

  if (!GATE_ENABLED) {
    return <>{children}</>
  }

  const renderLogos = () => (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-8 sm:gap-[4rem]">
      <img
        src={freemasonBadge}
        alt="Directive Emblem"
        className="w-28 h-28 sm:w-40 sm:h-40 object-contain select-none"
        draggable={false}
      />
      <img
        src={iqSpin}
        alt="IQ Labs rotating mark"
        className="w-28 h-28 sm:w-40 sm:h-40 object-contain select-none"
        draggable={false}
      />
      <img
        src={solanaBadge}
        alt="Solana emblem"
        className="w-28 h-28 sm:w-40 sm:h-40 object-contain select-none"
        draggable={false}
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  )

  const renderBanner = () => (
    <div className="inline-flex items-center justify-center px-8 py-4 border border-green-500/60 bg-[#020502] shadow-[0_0_40px_rgba(0,255,90,0.2)]">
      <span className="text-2xl sm:text-4xl tracking-[0.45em] text-green-100 font-semibold">
        ACCESS RESTRICTED
      </span>
    </div>
  )

  const renderShell = (content: ReactNode) => (
    <div className="fixed inset-0 z-[1000] overflow-hidden bg-black text-green-100 font-['bitArray-A2',monospace]">
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background:
            'repeating-linear-gradient(0deg, rgba(0, 255, 0, 0.05), rgba(0, 255, 0, 0.05) 1px, transparent 1px, transparent 3px)',
        }}
      />
      <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 260px rgba(0,0,0,0.92)' }} />
      <div className="absolute inset-0 crt-flicker bg-gradient-to-b from-transparent via-transparent to-[rgba(0,0,0,0.35)]" />

      <div className="relative z-[1005] h-full flex items-center justify-center px-4 lg:px-12 py-8">
        <div className="w-full max-w-5xl space-y-8 text-center">{content}</div>
      </div>
    </div>
  )

  const landingContent = (
    <>
      {renderLogos()}
      {renderBanner()}

      <div className="space-y-2 max-w-xl mx-auto">
        <p className="text-[10px] tracking-[0.35em] uppercase text-green-400">
          Network Access // Pinocchio Storage Mesh
        </p>
        <p className="text-[11px] sm:text-sm leading-relaxed text-green-50">
          Live metrics sampled from Stats.exe. Thousands of encrypted payloads are synchronized across the IQ mesh in
          real time.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-left">
        <div className="border border-green-700/70 bg-black/30 p-5 space-y-1">
          <p className="text-[10px] tracking-[0.35em] uppercase text-green-500">Network Storage</p>
          <p className="text-2xl sm:text-3xl text-green-100">
            {statsLoading && !statsFetched ? 'Loading…' : formatBytes(networkStats.totalBytes)}
          </p>
          <p className="text-xs text-green-500">Aggregate encrypted bytes persisted across download-safe PDAs.</p>
        </div>
        <div className="border border-green-700/70 bg-black/30 p-5 space-y-1">
          <p className="text-[10px] tracking-[0.35em] uppercase text-green-500">Total Uploads</p>
          <p className="text-2xl sm:text-3xl text-green-100">
            {statsLoading && !statsFetched
              ? '—'
              : networkStats.totalFiles.toLocaleString('en-US', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-xs text-green-500">Managed sessions finalized via Pinocchio hybrid flow.</p>
        </div>
      </div>
      {statsError && (
        <p className="text-xs text-red-300">
          {statsError}{' '}
          <button onClick={handleRefreshStats} className="underline underline-offset-4 hover:text-red-200">
            retry
          </button>
        </p>
      )}

      {allowed ? (
        <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 text-sm uppercase tracking-[0.35em]">
          <button
            type="button"
            onClick={handleEnterConsole}
            className="w-full sm:w-auto border border-green-500/70 bg-[#041105] px-6 py-3 text-green-100 hover:bg-[#062209] transition-colors shadow-[0_0_25px_rgba(0,255,90,0.2)]"
          >
            ENTER CONSOLE
          </button>
          <button
            type="button"
            onClick={handleRefreshStats}
            disabled={statsLoading}
            className="w-full sm:w-auto border border-green-500/40 bg-transparent px-6 py-3 text-green-200 hover:bg-[#021805] transition-colors disabled:opacity-50"
          >
            {statsLoading && !statsFetched ? 'FETCHING…' : 'REFRESH METRICS'}
          </button>
          <button
            type="button"
            onClick={handleClearCredentials}
            className="w-full sm:w-auto border border-green-900/60 bg-transparent px-6 py-3 text-green-600 hover:text-green-300 transition-colors"
          >
            CLEAR TOKEN
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-lg mx-auto text-left">
          <label className="text-[10px] tracking-[0.35em] text-green-400 uppercase">Access Token</label>
          <div className="border border-green-700/70 bg-[#031203]">
            <input
              autoFocus
              type="password"
              autoComplete="off"
              placeholder="••••••••••••••"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              className="w-full bg-transparent px-4 py-4 text-green-100 tracking-[0.35em] caret-green-300 focus:outline-none focus:ring-2 focus:ring-green-400/25"
              style={{
                WebkitBoxShadow: '0 0 0px 1000px #031203 inset',
                WebkitTextFillColor: '#d1ffd1',
                backgroundColor: '#031203',
              }}
            />
          </div>
          <button
            type="submit"
            className={`w-full bg-[#010b03] border border-green-600/70 px-6 py-4 text-lg tracking-[0.45em] text-green-100 uppercase shadow-[0_0_25px_rgba(0,255,90,0.25)] hover:bg-[#031105] transition-colors ${
              tokenInput.trim() ? 'opacity-100' : 'opacity-80'
            }`}
          >
            AUTHORIZE
          </button>
          <div className="text-[10px] tracking-[0.3em] text-green-500 uppercase text-center">
            {error ? `⚠ ${error.toUpperCase()}` : '[ Awaiting authorization token ]'}
          </div>
        </form>
      )}

      {!allowed && (
        <div className="text-[10px] uppercase tracking-[0.3em] text-green-700 hover:text-green-400 transition-colors">
          <button type="button" onClick={handleClearCredentials}>
            [ CLEAR STORED TOKEN ]
          </button>
        </div>
      )}

      <div className="min-h-[2.5rem] flex items-center justify-center text-[10px] tracking-[0.35em] text-green-500 uppercase">
        {allowed ? '[ Mesh synchronized — Awaiting operator input ]' : '[ Authorization required ]'}
      </div>
    </>
  )

  if (!hydrated) {
    return renderShell(
      <div className="text-xs text-green-300 font-mono tracking-[0.35em] uppercase">Initializing access gate…</div>,
    )
  }

  if (!enteredApp) {
    return renderShell(landingContent)
  }

  return <>{children}</>
}
