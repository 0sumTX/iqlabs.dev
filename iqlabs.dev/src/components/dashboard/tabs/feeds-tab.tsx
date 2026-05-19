import { useCallback, useEffect, useMemo, useState } from 'react'
import { Connection, PublicKey } from '@solana/web3.js'
import apiClientV2, {
  FeedSummary,
  PolymarketBboPreview,
  PolymarketResolveResult,
  PolymarketSnapshotResult,
  TipFloorState,
} from '@/lib/api-client-v2'
import { Button, GroupBox, TextInput, Window, WindowHeader } from 'react95'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers/auth-provider'
import { AuthModal } from '@/components/account/auth-modal'
import { LoadingBar } from '@/components/ui/loading-bar'

const LABEL_FONT = { fontFamily: "'bitArray-A2', monospace" }
const LABEL_COLOR = '#CBD5E1'
const INTERACTIVE_COLOR = '#22D3EE'
const WARNING_COLOR = '#FBBF24'
const ERROR_COLOR = '#d98282'
const MIN_TEXT_SIZE = '14px'
const STEP_BOX_TEXT_SIZE = '14px'
const FEED_ORDER = ['jito-tip-floor']
const FEED_MVP_ACCOUNT_LEN = 32
const RECEIPT_FEED_ACCOUNT_LEN = 208
const RECEIPT_FEED_MAGIC = 'RCPFEED1'
const VALUE_TYPE_TIP_FLOOR = 2
const VALUE_TYPE_PM32_BBO = 3
const TEXT_DECODER = new TextDecoder()
const PUBLISH_AUTH_HINT = 'Login + create a managed wallet first (see Upload tab).'
const SNAPSHOT_HINT = 'Fetch Snapshot first to continue.'
const FEED_CARD_TEXT = { ...LABEL_FONT, color: '#141414' }
const FEED_CARD_MUTED = { ...LABEL_FONT, color: '#3a3a3a' }
const FEED_CARD_ACCENT = { ...LABEL_FONT, color: '#1b5a1b' }
const SOLSCAN_ACCOUNT_BASE = 'https://solscan.io/account'
const POLYMARKET_SNAPSHOT_TTL_MS = 60_000
const POLYMARKET_MATCH_TOLERANCE = 0.0001
const POLYMARKET_PDA_STORAGE_KEY = 'iq_polymarket_pda_cache'
const STEP_STATUS_COLORS = {
  idle: '#3a3a3a',
  loading: INTERACTIVE_COLOR,
  done: '#a1ffa1',
  error: ERROR_COLOR,
}
const STEP_STATUS_LABELS = {
  idle: 'IDLE',
  loading: 'LOADING',
  done: 'DONE',
  error: 'ERROR',
}

const formatTimestamp = (seconds: number): string => {
  if (!seconds) return '--'
  const date = new Date(seconds * 1000)
  return date.toLocaleString()
}

const computeFreshness = (feed: FeedSummary): 'fresh' | 'stale' | 'unknown' => {
  const state = feed.state
  if (!state || !state.lastTs || !state.ttlSeconds) return 'unknown'
  const now = Date.now() / 1000
  return now <= state.lastTs + state.ttlSeconds ? 'fresh' : 'stale'
}

const formatValue = (feed: FeedSummary): string => {
  const state = feed.state
  if (!state) return '--'
  if (state.valueDisplay) return state.valueDisplay
  if (state.valueU64) return state.valueU64
  return '--'
}

const SOL_PER_CU_SCALE = 1_000_000_000
const SOLANA_RPC = import.meta.env.VITE_SOLANA_RPC || 'https://api.mainnet-beta.solana.com'
const SOLANA_WS = (import.meta.env.VITE_SOLANA_WS as string | undefined)?.trim()

const formatSolPerCu = (value?: number | null): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return '--'
  const sol = value / SOL_PER_CU_SCALE
  return sol.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 9 })
}

const formatProb = (value?: number | null): string => {
  if (value === null || value === undefined || Number.isNaN(value)) return '--'
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

const formatDurationMs = (ms?: number | null): string => {
  if (ms === null || ms === undefined || Number.isNaN(ms)) return '--'
  return `${(ms / 1000).toFixed(1)}s`
}

const formatElapsedMs = (startMs?: number | null): string => {
  if (!startMs) return '--'
  const elapsed = Date.now() - startMs
  return formatDurationMs(elapsed)
}

const formatRelativeTimeMs = (timestampMs?: number | null, nowMs: number = Date.now()): string => {
  if (!timestampMs) return '--'
  const deltaSeconds = Math.max(0, Math.floor((nowMs - timestampMs) / 1000))
  if (deltaSeconds < 60) return `${deltaSeconds}s ago`
  const minutes = Math.floor(deltaSeconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ago`
}

const formatCachedTimeMs = (timestampMs?: number | null, nowMs: number = Date.now()): string => {
  if (!timestampMs) return '--'
  const deltaSeconds = Math.max(0, Math.floor((nowMs - timestampMs) / 1000))
  if (deltaSeconds < 60) return '<1m ago'
  const minutes = Math.floor(deltaSeconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ago`
}

const formatTtlRemaining = (ageMs?: number | null): string => {
  if (ageMs === null || ageMs === undefined || Number.isNaN(ageMs)) return '--'
  const remaining = Math.max(0, POLYMARKET_SNAPSHOT_TTL_MS - ageMs)
  return `${Math.ceil(remaining / 1000)}s`
}

const getPolymarketUrlError = (value: string): string | null => {
  const trimmed = value.trim()
  if (!trimmed) return 'Enter a Polymarket event or market URL.'
  const hasDomain = /polymarket\.com/i.test(trimmed)
  if (!hasDomain) return 'Use a Polymarket URL (polymarket.com/...).'
  const hasSupportedPath = /polymarket\.com\/(event|market|markets)\//i.test(trimmed)
  if (!hasSupportedPath) {
    return 'Use a Polymarket event or market URL (polymarket.com/event/... or /market/...).'
  }
  return null
}

const normalizePolymarketUrl = (value: string): string => {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  return `https://${trimmed}`
}

const decodeTipFloorData = (data: Uint8Array): TipFloorState | null => {
  if (data.length < 32) return null
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return {
    version: view.getUint32(0, true),
    unixTs: view.getUint32(4, true),
    p25: view.getUint32(8, true),
    p50: view.getUint32(12, true),
    p75: view.getUint32(16, true),
    p95: view.getUint32(20, true),
    p99: view.getUint32(24, true),
    emaP50: view.getUint32(28, true),
  }
}

type ReceiptFeedDecoded = {
  seq: string
  lastTs: number
  ttlSeconds: number
  valueType: number
  valueLen: number
  tipFloor: TipFloorState | null
  polymarket: PolymarketPdaState | null
}

type PolymarketPdaState = {
  version: number
  flags: number
  unixTs: number
  yesBid: number | null
  yesAsk: number | null
  noBid: number | null
  noAsk: number | null
}

const decodePolymarketPda = (data: Uint8Array): PolymarketPdaState | null => {
  if (data.length < 32) return null
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const version = view.getUint16(0, true)
  const flags = view.getUint16(2, true)
  const unixTs = view.getUint32(4, true)
  const yesBidRaw = view.getUint16(8, true)
  const yesAskRaw = view.getUint16(10, true)
  const noBidRaw = view.getUint16(12, true)
  const noAskRaw = view.getUint16(14, true)

  const toProb = (raw: number, missingBit: number): number | null => {
    if ((flags & (1 << missingBit)) !== 0) return null
    if (raw === 0xffff) return null
    return raw / 10_000
  }

  return {
    version,
    flags,
    unixTs,
    yesBid: toProb(yesBidRaw, 0),
    yesAsk: toProb(yesAskRaw, 1),
    noBid: toProb(noBidRaw, 2),
    noAsk: toProb(noAskRaw, 3),
  }
}

const decodeReceiptFeedAccount = (data: Uint8Array): ReceiptFeedDecoded | null => {
  if (data.length < RECEIPT_FEED_ACCOUNT_LEN) return null
  const magic = TEXT_DECODER.decode(data.slice(0, 8))
  if (magic !== RECEIPT_FEED_MAGIC) return null
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const seq = view.getBigUint64(136, true)
  const lastTs = view.getBigInt64(144, true)
  const ttlSeconds = view.getUint32(152, true)
  const valueType = view.getUint8(156)
  const valueLen = view.getUint8(157)
  const valueStart = 160
  const valueEnd = Math.min(data.length, valueStart + valueLen)
  const valueBytes = data.slice(valueStart, valueEnd)
  let tipFloor: TipFloorState | null = null
  let polymarket: PolymarketPdaState | null = null
  if (valueType === VALUE_TYPE_TIP_FLOOR && valueBytes.length >= 32) {
    tipFloor = decodeTipFloorData(valueBytes)
  }
  if (valueType === VALUE_TYPE_PM32_BBO && valueBytes.length >= 32) {
    polymarket = decodePolymarketPda(valueBytes)
  }
  return {
    seq: seq.toString(),
    lastTs: Number(lastTs),
    ttlSeconds,
    valueType,
    valueLen,
    tipFloor,
    polymarket,
  }
}

type PdaLookupResult =
  | {
      kind: 'not-found'
      address: string
    }
  | {
      kind: 'feed-mvp'
      address: string
      owner: string
      lamports: number
      dataLen: number
      tipFloor: TipFloorState | null
      polymarket: PolymarketPdaState | null
    }
  | {
      kind: 'receipt-feed'
      address: string
      owner: string
      lamports: number
      dataLen: number
      decoded: ReceiptFeedDecoded
    }
  | {
      kind: 'unknown'
      address: string
      owner: string
      lamports: number
      dataLen: number
    }
  | {
      kind: 'error'
      address: string
      message: string
    }

const getPolymarketMarketKey = (market: PolymarketResolveMarket | null): string | null => {
  if (!market?.yesToken || !market?.noToken) return null
  return `${market.yesToken}:${market.noToken}`
}

const readPolymarketPdaCache = (): Record<string, string> => {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(POLYMARKET_PDA_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Record<string, string>
  } catch {
    return {}
  }
}

const writePolymarketPdaCache = (cache: Record<string, string>) => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(POLYMARKET_PDA_STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // ignore storage failures
  }
}

const getSavedPolymarketPda = (market: PolymarketResolveMarket | null): string | null => {
  const key = getPolymarketMarketKey(market)
  if (!key) return null
  const cache = readPolymarketPdaCache()
  const pda = cache[key]
  return typeof pda === 'string' && pda.trim() ? pda : null
}

const savePolymarketPda = (market: PolymarketResolveMarket | null, pda: string): boolean => {
  const key = getPolymarketMarketKey(market)
  if (!key) return false
  const trimmed = pda.trim()
  if (!trimmed) return false
  const cache = readPolymarketPdaCache()
  cache[key] = trimmed
  writePolymarketPdaCache(cache)
  return true
}

export function FeedsTab() {
  const auth = useAuth()
  const [feeds, setFeeds] = useState<FeedSummary[]>([])
  const [feedSearch, setFeedSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState<string | null>(null)
  const [publishing, setPublishing] = useState<string | null>(null)
  const [readingPda, setReadingPda] = useState<string | null>(null)
  const [previewBySlug, setPreviewBySlug] = useState<Record<string, TipFloorState | null>>({})
  const [polymarketBySlug, setPolymarketBySlug] = useState<Record<string, PolymarketBboPreview | null>>({})
  const [fetchedAtBySlug, setFetchedAtBySlug] = useState<Record<string, string>>({})
  const [publishedPdaBySlug, setPublishedPdaBySlug] = useState<Record<string, string>>({})
  const [pdaInputBySlug, setPdaInputBySlug] = useState<Record<string, string>>({})
  const [pdaTipFloorBySlug, setPdaTipFloorBySlug] = useState<Record<string, TipFloorState | null>>({})
  const [pdaPolymarketBySlug, setPdaPolymarketBySlug] = useState<Record<string, PolymarketPdaState | null>>({})
  const [polymarketUrl, setPolymarketUrl] = useState('')
  const [polymarketUrlError, setPolymarketUrlError] = useState<string | null>(null)
  const [polymarketResolve, setPolymarketResolve] = useState<PolymarketResolveResult | null>(null)
  const [polymarketSelectedIndex, setPolymarketSelectedIndex] = useState(-1)
  const [polymarketSnapshot, setPolymarketSnapshot] = useState<PolymarketSnapshotResult | null>(null)
  const [polymarketResolving, setPolymarketResolving] = useState(false)
  const [polymarketFetching, setPolymarketFetching] = useState(false)
  const [polymarketPublishing, setPolymarketPublishing] = useState(false)
  const [polymarketSavingFeed, setPolymarketSavingFeed] = useState(false)
  const [polymarketReadingPda, setPolymarketReadingPda] = useState(false)
  const [polymarketPublishSignature, setPolymarketPublishSignature] = useState<string | null>(null)
  const [polymarketPublishCopied, setPolymarketPublishCopied] = useState(false)
  const [polymarketResolveError, setPolymarketResolveError] = useState<string | null>(null)
  const [polymarketSnapshotError, setPolymarketSnapshotError] = useState<string | null>(null)
  const [polymarketPublishError, setPolymarketPublishError] = useState<string | null>(null)
  const [polymarketReadError, setPolymarketReadError] = useState<string | null>(null)
  const [polymarketResolveStartedAt, setPolymarketResolveStartedAt] = useState<number | null>(null)
  const [polymarketResolveDurationMs, setPolymarketResolveDurationMs] = useState<number | null>(null)
  const [polymarketSnapshotStartedAt, setPolymarketSnapshotStartedAt] = useState<number | null>(null)
  const [polymarketSnapshotDurationMs, setPolymarketSnapshotDurationMs] = useState<number | null>(null)
  const [polymarketPublishStartedAt, setPolymarketPublishStartedAt] = useState<number | null>(null)
  const [polymarketPublishDurationMs, setPolymarketPublishDurationMs] = useState<number | null>(null)
  const [polymarketReadStartedAt, setPolymarketReadStartedAt] = useState<number | null>(null)
  const [polymarketReadDurationMs, setPolymarketReadDurationMs] = useState<number | null>(null)
  const [polymarketSnapshotFetchedAt, setPolymarketSnapshotFetchedAt] = useState<number | null>(null)
  const [polymarketPdaDetailsOpen, setPolymarketPdaDetailsOpen] = useState(false)
  const [polymarketNow, setPolymarketNow] = useState(() => Date.now())
  const [polymarketPdaInput, setPolymarketPdaInput] = useState<string | null>(null)
  const [polymarketPublishedPda, setPolymarketPublishedPda] = useState<string | null>(null)
  const [polymarketPdaState, setPolymarketPdaState] = useState<PolymarketPdaState | null>(null)
  const [polymarketFeedSaved, setPolymarketFeedSaved] = useState(false)
  const [pdaLookup, setPdaLookup] = useState<PdaLookupResult | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')

  const selectedPolymarketMarket = polymarketResolve?.markets[polymarketSelectedIndex] ?? null
  const hasPolymarketMarket = !!selectedPolymarketMarket?.yesToken && !!selectedPolymarketMarket?.noToken
  const polymarketPdaValue = polymarketPdaInput ?? polymarketPublishedPda ?? ''
  const hasPolymarketSnapshot = !!polymarketSnapshot
  const hasPolymarketPda = polymarketPdaValue.trim().length > 0
  const polymarketSnapshotAgeMs = polymarketSnapshot?.observedTs
    ? polymarketNow - polymarketSnapshot.observedTs * 1000
    : null
  const polymarketSnapshotIsStale = polymarketSnapshotAgeMs !== null
    && polymarketSnapshotAgeMs > POLYMARKET_SNAPSHOT_TTL_MS
  const polymarketSnapshotRelative = polymarketSnapshot?.observedTs
    ? formatRelativeTimeMs(polymarketSnapshot.observedTs * 1000, polymarketNow)
    : '--'
  const polymarketSnapshotExact = polymarketSnapshot?.observedTs
    ? formatTimestamp(polymarketSnapshot.observedTs)
    : '--'
  const polymarketSnapshotCacheLabel = polymarketSnapshotFetchedAt
    ? (polymarketNow - polymarketSnapshotFetchedAt < 10_000
      ? 'Live'
      : `Cached (${formatCachedTimeMs(polymarketSnapshotFetchedAt, polymarketNow)})`)
    : '--'
  const polymarketSnapshotTtlRemaining = polymarketSnapshotAgeMs === null
    ? '--'
    : formatTtlRemaining(polymarketSnapshotAgeMs)
  const polymarketOnchainRelative = polymarketPdaState?.unixTs
    ? formatRelativeTimeMs(polymarketPdaState.unixTs * 1000, polymarketNow)
    : '--'
  const polymarketOnchainExact = polymarketPdaState?.unixTs
    ? formatTimestamp(polymarketPdaState.unixTs)
    : '--'
  const canSavePolymarketFeed = Boolean(
    selectedPolymarketMarket?.yesToken
      && selectedPolymarketMarket?.noToken
      && polymarketPdaValue.trim()
      && !polymarketSavingFeed
  )
  const canResolvePolymarket = !polymarketResolving && !polymarketUrlError && !!polymarketUrl.trim()
  const canPolymarketSnapshot = hasPolymarketMarket && !polymarketFetching
  const canPolymarketPublish = hasPolymarketSnapshot
    && hasPolymarketMarket
    && !polymarketPublishing
  const canPolymarketReadPda = hasPolymarketPda && !polymarketReadingPda
  const showPolymarketSnapshotHint = hasPolymarketMarket && !hasPolymarketSnapshot
  const polymarketStepOneStatus = polymarketResolving
    ? 'loading'
    : (polymarketUrlError || polymarketResolveError)
      ? 'error'
      : polymarketResolve
        ? 'done'
        : 'idle'
  const polymarketStepTwoStatus = polymarketResolving
    ? 'loading'
    : polymarketResolve?.markets.length === 0
      ? 'error'
      : polymarketSelectedIndex >= 0
        ? 'done'
        : 'idle'
  const polymarketStepThreeStatus = polymarketFetching || polymarketPublishing || polymarketReadingPda
    ? 'loading'
    : polymarketSnapshotError || polymarketPublishError || polymarketReadError
      ? 'error'
      : polymarketSnapshot || polymarketPdaState
        ? 'done'
        : 'idle'
  const polymarketMarketOptions = polymarketResolve?.markets.map((market, index) => ({
    market,
    index,
  })) ?? []
  const polymarketFilteredMarkets = polymarketMarketOptions
  const polymarketMatchStatus = (() => {
    if (!polymarketSnapshot || !polymarketPdaState) return 'unknown'
    const { yesBid, yesAsk, noBid, noAsk } = polymarketPdaState
    if (yesBid === null || yesAsk === null || noBid === null || noAsk === null) {
      return 'unknown'
    }
    const valuesMatch = (
      Math.abs(polymarketSnapshot.yes.bid - yesBid) <= POLYMARKET_MATCH_TOLERANCE
      && Math.abs(polymarketSnapshot.yes.ask - yesAsk) <= POLYMARKET_MATCH_TOLERANCE
      && Math.abs(polymarketSnapshot.no.bid - noBid) <= POLYMARKET_MATCH_TOLERANCE
      && Math.abs(polymarketSnapshot.no.ask - noAsk) <= POLYMARKET_MATCH_TOLERANCE
    )
    return valuesMatch ? 'match' : 'different'
  })()
  const polymarketMatchColor = polymarketMatchStatus === 'match'
    ? '#a1ffa1'
    : polymarketMatchStatus === 'different'
      ? WARNING_COLOR
      : LABEL_COLOR

  const connection = useMemo(() => {
    return new Connection(SOLANA_RPC, {
      commitment: 'confirmed',
      wsEndpoint: SOLANA_WS || undefined,
    })
  }, [])

  const searchPda = useMemo(() => {
    const raw = feedSearch.trim()
    if (!raw) return null
    try {
      return new PublicKey(raw).toBase58()
    } catch {
      return null
    }
  }, [feedSearch])

  const loadFeeds = useCallback(async () => {
    setLoading(true)
    try {
      const list = await apiClientV2.listFeeds()
      setFeeds(list)
      return list
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load feeds'
      toast.error(message)
      return []
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadFeeds()
  }, [loadFeeds])

  useEffect(() => {
    setPdaLookup(null)
  }, [feedSearch])

  useEffect(() => {
    if (!polymarketSnapshot && !polymarketPdaState) {
      return
    }
    const interval = window.setInterval(() => {
      setPolymarketNow(Date.now())
    }, 1000)
    return () => window.clearInterval(interval)
  }, [polymarketSnapshot, polymarketPdaState])

  const renderLoading = () => <LoadingBar size="sm" />
  const renderLoadingTimer = (label: string, startedAt: number | null) => (
    <div className="flex w-full items-baseline justify-between gap-2">
      <span>{label} {renderLoading()}</span>
      <span style={{ minWidth: '4ch', textAlign: 'right' }}>{formatElapsedMs(startedAt)}</span>
    </div>
  )

  const handleRefresh = async (feed: FeedSummary) => {
    setRefreshing(feed.slug)
    try {
      const preview = await apiClientV2.refreshFeed(feed.slug)
      const fetchedAt = new Date().toLocaleString()
      setPreviewBySlug(prev => ({
        ...prev,
        [feed.slug]: preview.tipFloor,
      }))
      setPolymarketBySlug(prev => ({
        ...prev,
        [feed.slug]: preview.polymarketBbo,
      }))
      setFetchedAtBySlug(prev => ({
        ...prev,
        [feed.slug]: fetchedAt,
      }))
      if (preview.tipFloor) {
        setFeeds(prev =>
          prev.map(item => {
            if (item.slug !== feed.slug) {
              return item
            }
            const nextState = {
              seq: item.state?.seq ?? 0,
              lastTs: preview.tipFloor.unixTs,
              ttlSeconds: item.state?.ttlSeconds ?? item.ttlSeconds ?? 0,
              valueType: item.state?.valueType ?? item.valueType ?? 0,
              valueLen: item.state?.valueLen ?? item.requiredValueLen ?? 0,
              valueU64: item.state?.valueU64 ?? null,
              valueDisplay: item.state?.valueDisplay ?? null,
              tipFloor: preview.tipFloor,
            }
            return { ...item, state: nextState }
          })
        )
      }
      toast.success('Refresh complete')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Refresh failed'
      toast.error(message)
    } finally {
      setRefreshing(null)
    }
  }

  const handlePublish = async (feed: FeedSummary) => {
    if (!auth.isAuthenticated) {
      setAuthModalOpen(true)
      return
    }

    setPublishing(feed.slug)
    try {
      const publishResult = await apiClientV2.publishFeed(feed.slug)
      toast.success('Publish submitted')
      if (publishResult.feedPda) {
        setPublishedPdaBySlug(prev => ({ ...prev, [feed.slug]: publishResult.feedPda! }))
      }

      let list = await loadFeeds()
      const updatedFeed = list.find(item => item.slug === feed.slug)
      if (!updatedFeed?.state) {
        return
      }

      let nextSeq = updatedFeed.state.seq ?? 0
      let attempts = 0
      while (nextSeq < publishResult.seq && attempts < 3) {
        await new Promise(resolve => setTimeout(resolve, 1000))
        list = await loadFeeds()
        nextSeq = list.find(item => item.slug === feed.slug)?.state?.seq ?? 0
        attempts += 1
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Publish failed'
      toast.error(message)
    } finally {
      setPublishing(null)
    }
  }

  const handleResolvePolymarket = async () => {
    const normalizedUrl = normalizePolymarketUrl(polymarketUrl)
    const urlError = getPolymarketUrlError(normalizedUrl)
    if (urlError) {
      setPolymarketUrlError(urlError)
      return
    }
    setPolymarketResolveError(null)
    setPolymarketResolveDurationMs(null)
    setPolymarketSnapshotError(null)
    setPolymarketSnapshotDurationMs(null)
    setPolymarketPublishError(null)
    setPolymarketPublishDurationMs(null)
    setPolymarketReadError(null)
    setPolymarketReadDurationMs(null)
    setPolymarketPdaDetailsOpen(false)
    setPolymarketPublishSignature(null)
    setPolymarketPublishCopied(false)
    setPolymarketFeedSaved(false)
    setPolymarketResolve(null)
    setPolymarketSelectedIndex(-1)
    setPolymarketSnapshot(null)
    setPolymarketSnapshotFetchedAt(null)
    setPolymarketPublishedPda(null)
    setPolymarketPdaInput(null)
    setPolymarketPdaState(null)

    if (normalizedUrl && normalizedUrl !== polymarketUrl.trim()) {
      setPolymarketUrl(normalizedUrl)
    }
    const startedAt = Date.now()
    setPolymarketResolveStartedAt(startedAt)
    setPolymarketResolving(true)
    try {
      const resolved = await apiClientV2.resolvePolymarketUrl(normalizedUrl)
      setPolymarketResolve(resolved)
      if (resolved.markets.length > 0) {
        setPolymarketSelectedIndex(0)
        const savedPda = getSavedPolymarketPda(resolved.markets[0])
        if (savedPda) {
          setPolymarketPdaInput(savedPda)
        }
      } else {
        setPolymarketSelectedIndex(-1)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Polymarket resolve failed'
      setPolymarketResolveError(message)
      toast.error(message)
    } finally {
      setPolymarketResolving(false)
      setPolymarketResolveDurationMs(Date.now() - startedAt)
    }
  }

  const handleFetchPolymarketSnapshot = async () => {
    if (!polymarketResolve || polymarketSelectedIndex < 0) {
      toast.error('Select a Polymarket market')
      return
    }
    const market = polymarketResolve.markets[polymarketSelectedIndex]
    if (!market?.yesToken || !market?.noToken) {
      toast.error('Missing market tokens')
      return
    }
    setPolymarketSnapshotError(null)
    setPolymarketSnapshotDurationMs(null)
    const startedAt = Date.now()
    setPolymarketSnapshotStartedAt(startedAt)
    setPolymarketFetching(true)
    try {
      let snapshot: PolymarketSnapshotResult | null = null
      let lastError: unknown = null

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          snapshot = await apiClientV2.fetchPolymarketSnapshot(market.yesToken, market.noToken)
          break
        } catch (error) {
          lastError = error
          if (attempt < 1) {
            await new Promise(resolve => setTimeout(resolve, 800))
          }
        }
      }

      if (!snapshot) {
        throw lastError || new Error('Snapshot failed')
      }
      setPolymarketSnapshot(snapshot)
      setPolymarketSnapshotFetchedAt(Date.now())
      toast.success('Snapshot loaded')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Snapshot failed'
      setPolymarketSnapshotError(message)
      toast.error(message)
    } finally {
      setPolymarketFetching(false)
      setPolymarketSnapshotDurationMs(Date.now() - startedAt)
    }
  }

  const handlePolymarketPublish = async () => {
    if (!polymarketSnapshot) {
      setPolymarketPublishError('Fetch a snapshot before publishing.')
      toast.error('Fetch snapshot first')
      return
    }
    if (!selectedPolymarketMarket) {
      setPolymarketPublishError('Select a Polymarket market.')
      toast.error('Select a Polymarket market')
      return
    }
    if (!selectedPolymarketMarket?.yesToken || !selectedPolymarketMarket?.noToken) {
      setPolymarketPublishError('Missing market tokens.')
      toast.error('Missing market tokens')
      return
    }
    if (!auth.isAuthenticated) {
      setAuthModalOpen(true)
      return
    }

    const feedPda = polymarketPdaInput?.trim() ?? ''
    setPolymarketPublishError(null)
    setPolymarketPublishDurationMs(null)
    setPolymarketPublishSignature(null)
    setPolymarketPublishCopied(false)
    const startedAt = Date.now()
    setPolymarketPublishStartedAt(startedAt)
    setPolymarketPublishing(true)
    try {
      const publishResult = await apiClientV2.publishPolymarketSnapshot(
        selectedPolymarketMarket.yesToken,
        selectedPolymarketMarket.noToken,
        {
          feedPda: feedPda || undefined,
          eventSlug: selectedPolymarketMarket.eventSlug,
          eventTitle: selectedPolymarketMarket.eventTitle,
          marketId: selectedPolymarketMarket.marketId,
          question: selectedPolymarketMarket.question,
        }
      )
      toast.success('Publish submitted')
      setPolymarketPublishSignature(publishResult.signature || null)
      setPolymarketPublishCopied(false)
      if (publishResult.feedPda) {
        setPolymarketPublishedPda(publishResult.feedPda)
        if (!polymarketPdaInput?.trim()) {
          setPolymarketPdaInput(publishResult.feedPda)
        }
      }
      void loadFeeds()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Publish failed'
      setPolymarketPublishError(message)
      toast.error(message)
    } finally {
      setPolymarketPublishing(false)
      setPolymarketPublishDurationMs(Date.now() - startedAt)
    }
  }

  const handlePolymarketReadPda = async () => {
    const pda = polymarketPdaValue.trim()
    if (!pda) {
      setPolymarketReadError('Enter a PDA to read.')
      toast.error('Enter a PDA to read')
      return
    }

    setPolymarketReadError(null)
    setPolymarketReadDurationMs(null)
    const startedAt = Date.now()
    setPolymarketReadStartedAt(startedAt)
    setPolymarketReadingPda(true)
    try {
      let pubkey: PublicKey
      try {
        pubkey = new PublicKey(pda)
      } catch {
        setPolymarketReadError('PDA is not a valid public key.')
        toast.error('PDA is not a valid public key')
        return
      }
      const accountInfo = await connection.getAccountInfo(pubkey, 'confirmed')
      if (!accountInfo?.data) {
        setPolymarketReadError('PDA account not found.')
        toast.error('PDA account not found')
        return
      }
      const polymarket = decodePolymarketPda(accountInfo.data)
      if (!polymarket) {
        setPolymarketReadError('PDA data is invalid.')
        toast.error('PDA data is invalid')
        return
      }
      setPolymarketPdaState(polymarket)
      toast.success('PDA data loaded')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read PDA'
      setPolymarketReadError(message)
      toast.error(message)
    } finally {
      setPolymarketReadingPda(false)
      setPolymarketReadDurationMs(Date.now() - startedAt)
    }
  }

  const handleOpenSolscanAccount = (account: string) => {
    if (!account.trim()) return
    window.open(`${SOLSCAN_ACCOUNT_BASE}/${account}`, '_blank', 'noopener')
  }

  const handleCopyToClipboard = (value: string) => {
    if (!value.trim()) return
    navigator.clipboard.writeText(value)
  }

  const handleSavePolymarketFeed = async () => {
    if (!selectedPolymarketMarket?.yesToken || !selectedPolymarketMarket?.noToken) {
      toast.error('Select a market to save')
      return
    }
    if (!polymarketPdaValue.trim()) {
      toast.error('Enter or publish a PDA first')
      return
    }
    if (!auth.isAuthenticated) {
      setAuthModalOpen(true)
      return
    }
    setPolymarketSavingFeed(true)
    try {
      await apiClientV2.savePolymarketFeed(
        selectedPolymarketMarket.yesToken,
        selectedPolymarketMarket.noToken,
        {
          feedPda: polymarketPdaValue.trim() || undefined,
          eventSlug: selectedPolymarketMarket.eventSlug,
          eventTitle: selectedPolymarketMarket.eventTitle,
          marketId: selectedPolymarketMarket.marketId,
          question: selectedPolymarketMarket.question,
        }
      )
      savePolymarketPda(selectedPolymarketMarket, polymarketPdaValue)
      setPolymarketPdaInput(polymarketPdaValue)
      setPolymarketFeedSaved(true)
      toast.success('Feed saved')
      window.setTimeout(() => setPolymarketFeedSaved(false), 2000)
      void loadFeeds()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Feed save failed'
      toast.error(message)
    } finally {
      setPolymarketSavingFeed(false)
    }
  }

  const handleCopyPublishPda = () => {
    if (!polymarketPublishedPda) return
    handleCopyToClipboard(polymarketPublishedPda)
    setPolymarketPublishCopied(true)
    window.setTimeout(() => setPolymarketPublishCopied(false), 2000)
  }

  const handleReadPda = async (feed: FeedSummary) => {
    const rawInput = pdaInputBySlug[feed.slug] ?? publishedPdaBySlug[feed.slug] ?? ''
    const pda = rawInput.trim()
    if (!pda) {
      toast.error('Enter a PDA to read')
      return
    }

    setReadingPda(feed.slug)
    try {
      const isTipFloor = feed.source === 'jito-tip-floor'
      const isPolymarket = feed.source === 'polymarket-bbo'
      if (!isTipFloor && !isPolymarket) {
        toast.error('PDA reader not available for this feed')
        return
      }

      let pubkey: PublicKey
      try {
        pubkey = new PublicKey(pda)
      } catch {
        toast.error('PDA is not a valid public key')
        return
      }
      const accountInfo = await connection.getAccountInfo(pubkey, 'confirmed')
      if (!accountInfo?.data) {
        toast.error('PDA account not found')
        return
      }

      if (isTipFloor) {
        const tipFloor = decodeTipFloorData(accountInfo.data)
        if (!tipFloor) {
          toast.error('PDA data is invalid')
          return
        }
        setPdaTipFloorBySlug(prev => ({
          ...prev,
          [feed.slug]: tipFloor,
        }))
      } else if (isPolymarket) {
        const polymarket = decodePolymarketPda(accountInfo.data)
        if (!polymarket) {
          toast.error('PDA data is invalid')
          return
        }
        setPdaPolymarketBySlug(prev => ({
          ...prev,
          [feed.slug]: polymarket,
        }))
      }
      toast.success('PDA data loaded')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to read PDA'
      toast.error(message)
    } finally {
      setReadingPda(null)
    }
  }


  const sortedFeeds = useMemo(() => {
    return [...feeds].sort((a, b) => {
      const aIndex = FEED_ORDER.indexOf(a.slug)
      const bIndex = FEED_ORDER.indexOf(b.slug)
      if (aIndex === -1 && bIndex === -1) {
        return a.slug.localeCompare(b.slug)
      }
      if (aIndex === -1) return 1
      if (bIndex === -1) return -1
      return aIndex - bIndex
    })
  }, [feeds])

  const filteredFeeds = useMemo(() => {
    const raw = feedSearch.trim()
    if (!raw) {
      return sortedFeeds
    }
    const query = raw.toLowerCase()
    let queryPda: string | null = null
    try {
      queryPda = new PublicKey(raw).toBase58()
    } catch {
      queryPda = null
    }
    return sortedFeeds.filter(feed => {
      const slug = feed.slug.toLowerCase()
      const name = feed.name.toLowerCase()
      const matchesText = slug.includes(query) || name.includes(query)
      const matchesPda = !!queryPda && !!feed.feedPda && feed.feedPda === queryPda
      return matchesText || matchesPda
    })
  }, [feedSearch, sortedFeeds])

  const hasSearch = feedSearch.trim().length > 0
  const hasSearchMatches = hasSearch && filteredFeeds.length > 0
  const polymarketStepOneLabel = STEP_STATUS_LABELS[polymarketStepOneStatus as keyof typeof STEP_STATUS_LABELS]
  const polymarketStepTwoLabel = STEP_STATUS_LABELS[polymarketStepTwoStatus as keyof typeof STEP_STATUS_LABELS]
  const polymarketStepThreeLabel = STEP_STATUS_LABELS[polymarketStepThreeStatus as keyof typeof STEP_STATUS_LABELS]
  const polymarketStepOneColor = STEP_STATUS_COLORS[polymarketStepOneStatus as keyof typeof STEP_STATUS_COLORS]
  const polymarketStepTwoColor = STEP_STATUS_COLORS[polymarketStepTwoStatus as keyof typeof STEP_STATUS_COLORS]
  const polymarketStepThreeColor = STEP_STATUS_COLORS[polymarketStepThreeStatus as keyof typeof STEP_STATUS_COLORS]

  return (
    <div className="flex flex-col gap-4 p-6" style={{ minHeight: '100%' }}>
      <WindowHeader className="text-xl" style={LABEL_FONT}>
        &gt; FEEDS
      </WindowHeader>
      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
        Program fees: 0.0017 SOL to create a data feed, 0.000005 SOL to write an existing one.
        <br />
        Please login + create a managed wallet first. See Upload tab.
      </div>

      {!auth.isAuthenticated && (
        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
          Login to publish feeds with your managed wallet.
        </div>
      )}

      {loading && (
        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
          Loading feeds...
        </div>
      )}

      {!loading && sortedFeeds.length === 0 && (
        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
          No feeds available.
        </div>
      )}

      {sortedFeeds.length > 0 && (
        <GroupBox label="Search Feeds" style={LABEL_FONT}>
          <div className="flex flex-col gap-2">
            <TextInput
              fullWidth
              value={feedSearch}
              placeholder="Search by feed name or PDA"
              onChange={event => setFeedSearch(event.target.value)}
            />
            {feedSearch.trim() && (
              <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                {filteredFeeds.length} match{filteredFeeds.length === 1 ? '' : 'es'}
              </div>
            )}
            {pdaLookup && (
              <div className="flex flex-col gap-2" style={{ color: '#d1ffd1' }}>
                {pdaLookup.kind === 'not-found' && (
                  <div style={{ ...LABEL_FONT }}>
                    PDA not found.
                  </div>
                )}
                {pdaLookup.kind === 'error' && (
                  <div style={{ ...LABEL_FONT }}>
                    {pdaLookup.message}
                  </div>
                )}
                {pdaLookup.kind === 'unknown' && (
                  <>
                    <div style={{ ...LABEL_FONT }}>
                      Owner: {pdaLookup.owner}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Lamports: {pdaLookup.lamports.toLocaleString()}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Data length: {pdaLookup.dataLen} bytes
                    </div>
                  </>
                )}
                {pdaLookup.kind === 'feed-mvp' && (
                  <>
                    <div style={{ ...LABEL_FONT }}>
                      Owner: {pdaLookup.owner}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Lamports: {pdaLookup.lamports.toLocaleString()}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Data length: {pdaLookup.dataLen} bytes
                    </div>
                    <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                      Feed MVP payload (32 bytes, no type flag)
                    </div>
                    {pdaLookup.tipFloor && (
                      <>
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                          Tip floor interpretation
                        </div>
                        <div style={{ ...LABEL_FONT }}>
                          Snapshot time: {formatTimestamp(pdaLookup.tipFloor.unixTs)}
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div style={{ ...LABEL_FONT }}>
                            P25: {formatSolPerCu(pdaLookup.tipFloor.p25)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P50: {formatSolPerCu(pdaLookup.tipFloor.p50)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P75: {formatSolPerCu(pdaLookup.tipFloor.p75)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P95: {formatSolPerCu(pdaLookup.tipFloor.p95)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P99: {formatSolPerCu(pdaLookup.tipFloor.p99)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            EMA P50: {formatSolPerCu(pdaLookup.tipFloor.emaP50)}
                          </div>
                        </div>
                      </>
                    )}
                    {pdaLookup.polymarket && (
                      <>
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                          Polymarket interpretation
                        </div>
                        <div style={{ ...LABEL_FONT }}>
                          Snapshot time: {formatTimestamp(pdaLookup.polymarket.unixTs)}
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Bid: {formatProb(pdaLookup.polymarket.yesBid)}
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Ask: {formatProb(pdaLookup.polymarket.yesAsk)}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Bid: {formatProb(pdaLookup.polymarket.noBid)}
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Ask: {formatProb(pdaLookup.polymarket.noAsk)}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
                {pdaLookup.kind === 'receipt-feed' && (
                  <>
                    <div style={{ ...LABEL_FONT }}>
                      Owner: {pdaLookup.owner}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Lamports: {pdaLookup.lamports.toLocaleString()}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Data length: {pdaLookup.dataLen} bytes
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Seq: {pdaLookup.decoded.seq}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Last update: {formatTimestamp(pdaLookup.decoded.lastTs)}
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      TTL: {pdaLookup.decoded.ttlSeconds}s
                    </div>
                    <div style={{ ...LABEL_FONT }}>
                      Value type: {pdaLookup.decoded.valueType} (len {pdaLookup.decoded.valueLen})
                    </div>
                    {pdaLookup.decoded.tipFloor && (
                      <>
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                          Tip floor
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div style={{ ...LABEL_FONT }}>
                            P25: {formatSolPerCu(pdaLookup.decoded.tipFloor.p25)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P50: {formatSolPerCu(pdaLookup.decoded.tipFloor.p50)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P75: {formatSolPerCu(pdaLookup.decoded.tipFloor.p75)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P95: {formatSolPerCu(pdaLookup.decoded.tipFloor.p95)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            P99: {formatSolPerCu(pdaLookup.decoded.tipFloor.p99)}
                          </div>
                          <div style={{ ...LABEL_FONT }}>
                            EMA P50: {formatSolPerCu(pdaLookup.decoded.tipFloor.emaP50)}
                          </div>
                        </div>
                      </>
                    )}
                    {pdaLookup.decoded.polymarket && (
                      <>
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                          Polymarket
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Bid: {formatProb(pdaLookup.decoded.polymarket.yesBid)}
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Ask: {formatProb(pdaLookup.decoded.polymarket.yesAsk)}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Bid: {formatProb(pdaLookup.decoded.polymarket.noBid)}
                            </div>
                            <div style={{ ...LABEL_FONT }}>
                              Ask: {formatProb(pdaLookup.decoded.polymarket.noAsk)}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </GroupBox>
      )}

      {!loading && sortedFeeds.length > 0 && filteredFeeds.length === 0 && !searchPda && (
        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
          No feeds match that search.
        </div>
      )}

      {!hasSearchMatches && (
        <GroupBox label="Polymarket (Ad-hoc)" style={LABEL_FONT}>
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="flex items-center justify-between border border-[#1d3c1d] bg-black px-3 py-2">
                <div className="flex flex-col">
                  <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: MIN_TEXT_SIZE }}>STEP 1</div>
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>Event URL</div>
                </div>
                <div style={{ ...LABEL_FONT, color: polymarketStepOneColor, fontSize: MIN_TEXT_SIZE }}>
                  {polymarketStepOneLabel}
                </div>
              </div>
              <div className="flex items-center justify-between border border-[#1d3c1d] bg-black px-3 py-2">
                <div className="flex flex-col">
                  <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: MIN_TEXT_SIZE }}>STEP 2</div>
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>Market</div>
                </div>
                <div style={{ ...LABEL_FONT, color: polymarketStepTwoColor, fontSize: MIN_TEXT_SIZE }}>
                  {polymarketStepTwoLabel}
                </div>
              </div>
              <div className="flex items-center justify-between border border-[#1d3c1d] bg-black px-3 py-2">
                <div className="flex flex-col">
                  <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: MIN_TEXT_SIZE }}>STEP 3</div>
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>Snapshot & Publish</div>
                </div>
                <div style={{ ...LABEL_FONT, color: polymarketStepThreeColor, fontSize: MIN_TEXT_SIZE }}>
                  {polymarketStepThreeLabel}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="border border-[#1d3c1d] bg-black p-3 flex flex-col gap-2">
                <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: STEP_BOX_TEXT_SIZE }}>
                  <span>STEP 1: EVENT URL</span>
                  <span style={{ color: polymarketStepOneColor }}> • {polymarketStepOneLabel}</span>
                </div>
                <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: STEP_BOX_TEXT_SIZE }}>
                  Paste a Polymarket event or market URL to resolve markets.
                </div>
                <TextInput
                  fullWidth
                  className="pm-input"
                  value={polymarketUrl}
                  placeholder="https://polymarket.com/event/... or /market/..."
                  onChange={event => {
                    const value = event.target.value
                    setPolymarketUrl(value)
                    setPolymarketUrlError(value.trim() ? getPolymarketUrlError(value) : null)
                    setPolymarketResolveError(null)
                    if (polymarketResolve) {
                      setPolymarketResolve(null)
                      setPolymarketSelectedIndex(-1)
                      setPolymarketSnapshot(null)
                      setPolymarketSnapshotFetchedAt(null)
                      setPolymarketPublishedPda(null)
                      setPolymarketPdaInput(null)
                      setPolymarketPdaState(null)
                      setPolymarketSnapshotError(null)
                      setPolymarketSnapshotDurationMs(null)
                      setPolymarketPublishError(null)
                      setPolymarketPublishDurationMs(null)
                      setPolymarketReadError(null)
                      setPolymarketReadDurationMs(null)
                      setPolymarketPdaDetailsOpen(false)
                      setPolymarketPublishSignature(null)
                      setPolymarketPublishCopied(false)
                    }
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && canResolvePolymarket) {
                      handleResolvePolymarket()
                    }
                  }}
                />
                {polymarketUrlError && (
                  <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                    {polymarketUrlError}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={handleResolvePolymarket} disabled={!canResolvePolymarket}>
                    {polymarketResolving ? 'RESOLVING...' : 'RESOLVE'}
                  </Button>
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: STEP_BOX_TEXT_SIZE }}>
                    {polymarketResolving
                      ? renderLoadingTimer('Resolving', polymarketResolveStartedAt)
                      : polymarketResolve
                        ? `Resolved in ${formatDurationMs(polymarketResolveDurationMs)}`
                        : 'Idle'}
                  </div>
                </div>
                {polymarketResolveError && (
                  <div className="flex flex-wrap items-center gap-2" style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                    <span>Error: {polymarketResolveError}</span>
                    <Button onClick={handleResolvePolymarket} disabled={!canResolvePolymarket}>
                      RETRY
                    </Button>
                  </div>
                )}
              </div>

              <div className="border border-[#1d3c1d] bg-black p-3 flex flex-col gap-2">
                <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: STEP_BOX_TEXT_SIZE }}>
                  <span>STEP 2: MARKET</span>
                  <span style={{ color: polymarketStepTwoColor }}> • {polymarketStepTwoLabel}</span>
                </div>
                {polymarketResolve ? (
                  polymarketResolve.markets.length === 0 ? (
                    <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                      No markets found for this URL.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>Market</div>
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: MIN_TEXT_SIZE, textAlign: 'right' }}>
                          {polymarketResolve.eventSlug || selectedPolymarketMarket?.eventSlug || '--'}
                        </div>
                      </div>
                      <select
                        className="pm-select"
                            value={polymarketSelectedIndex}
                            disabled={polymarketFilteredMarkets.length === 0}
                            onChange={event => {
                              const nextIndex = Number(event.target.value)
                              setPolymarketSelectedIndex(nextIndex)
                              setPolymarketSnapshot(null)
                              setPolymarketSnapshotFetchedAt(null)
                              setPolymarketPublishedPda(null)
                              setPolymarketPdaInput(null)
                              setPolymarketPdaState(null)
                              setPolymarketSnapshotError(null)
                              setPolymarketSnapshotDurationMs(null)
                              setPolymarketPublishError(null)
                              setPolymarketPublishDurationMs(null)
                              setPolymarketReadError(null)
                              setPolymarketReadDurationMs(null)
                              setPolymarketPdaDetailsOpen(false)
                              setPolymarketPublishSignature(null)
                              setPolymarketPublishCopied(false)
                              setPolymarketFeedSaved(false)
                              const nextMarket = polymarketResolve?.markets[nextIndex] ?? null
                              const savedPda = getSavedPolymarketPda(nextMarket)
                              if (savedPda) {
                                setPolymarketPdaInput(savedPda)
                              }
                            }}
                        onKeyDown={event => {
                          if (event.key === 'Escape') {
                            event.currentTarget.blur()
                          }
                        }}
                        style={{
                          padding: '8px 10px',
                          background: '#000',
                          color: '#d1ffd1',
                          border: '1px solid #a1ffa1',
                          minHeight: '36px',
                          width: '100%',
                        }}
                      >
                        <option value={-1} disabled>
                          {polymarketResolve.eventTitle || polymarketResolve.eventSlug
                            ? `Select a market (Event: ${polymarketResolve.eventTitle || polymarketResolve.eventSlug})`
                            : 'Select a market...'}
                        </option>
                        {polymarketFilteredMarkets.map(option => (
                          <option key={`${option.market.eventSlug}-${option.market.marketId}-${option.index}`} value={option.index}>
                            {option.market.question
                              || option.market.eventTitle
                              || option.market.eventSlug
                              || `Market ${option.index + 1}`}
                          </option>
                        ))}
                      </select>
                      {polymarketFilteredMarkets.length === 0 && (
                        <div style={{ ...LABEL_FONT, color: WARNING_COLOR, fontSize: MIN_TEXT_SIZE }}>
                          No markets available.
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                    Resolve a Polymarket URL to load markets.
                  </div>
                )}
              </div>

              <div className="border border-[#1d3c1d] bg-black p-3 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: STEP_BOX_TEXT_SIZE }}>
                    STEP 3: SNAPSHOT & PUBLISH
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div style={{ ...LABEL_FONT, color: polymarketMatchColor, fontSize: MIN_TEXT_SIZE }}>
                      Match: {polymarketMatchStatus === 'match' ? 'MATCHES' : polymarketMatchStatus === 'different' ? 'DIFFERENT' : 'UNKNOWN'}
                    </div>
                    {polymarketSnapshotIsStale && (
                      <div style={{ ...LABEL_FONT, color: WARNING_COLOR, fontSize: MIN_TEXT_SIZE }}>
                        STALE SNAPSHOT
                      </div>
                    )}
                  </div>
                </div>

                {!hasPolymarketMarket && (
                  <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                    Select a market to load snapshots and publish.
                  </div>
                )}

                {hasPolymarketMarket && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="border border-[#1d3c1d] bg-black p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                          Off-chain (Polymarket)
                        </div>
                        <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                          {polymarketSnapshotCacheLabel}
                        </div>
                      </div>
                      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }} title={polymarketSnapshotExact}>
                        Last updated: {polymarketSnapshotRelative}
                      </div>
                      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                        Timestamp: {polymarketSnapshotExact}
                      </div>
                      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                        TTL remaining: {polymarketSnapshotTtlRemaining}
                      </div>

                      {polymarketFetching ? (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {renderLoading()}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {renderLoading()}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {renderLoading()}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {renderLoading()}
                            </div>
                          </div>
                        </div>
                      ) : polymarketSnapshot ? (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {formatProb(polymarketSnapshot.yes.bid)}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {formatProb(polymarketSnapshot.yes.ask)}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {formatProb(polymarketSnapshot.no.bid)}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {formatProb(polymarketSnapshot.no.ask)}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                          Fetch snapshot to load Polymarket values.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <Button onClick={handleFetchPolymarketSnapshot} disabled={!canPolymarketSnapshot}>
                            {polymarketFetching
                              ? (hasPolymarketSnapshot ? 'REFRESHING...' : 'FETCHING...')
                              : (hasPolymarketSnapshot ? 'REFRESH' : 'FETCH SNAPSHOT')}
                          </Button>
                          <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                            {polymarketFetching
                              ? renderLoadingTimer('Fetching', polymarketSnapshotStartedAt)
                              : polymarketSnapshot
                                ? `Fetched in ${formatDurationMs(polymarketSnapshotDurationMs)}`
                                : polymarketSnapshotError
                                  ? `Fetch failed in ${formatDurationMs(polymarketSnapshotDurationMs)}`
                                  : 'Secondary action'}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Button
                            onClick={handlePolymarketPublish}
                            disabled={!canPolymarketPublish}
                            style={{
                              boxShadow: '0 0 8px rgba(0, 255, 0, 0.35)',
                              borderColor: '#d1ffd1',
                            }}
                          >
                            {polymarketPublishing ? 'PUBLISHING...' : 'PUBLISH'}
                          </Button>
                          <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                            {polymarketPublishing
                              ? renderLoadingTimer('Publishing', polymarketPublishStartedAt)
                              : polymarketPublishSignature
                                ? `Published in ${formatDurationMs(polymarketPublishDurationMs)}`
                                : polymarketPublishError
                                  ? `Publish failed in ${formatDurationMs(polymarketPublishDurationMs)}`
                                  : 'Primary action'}
                          </div>
                        </div>
                      </div>

                      {polymarketSnapshotError && (
                        <div className="flex flex-wrap items-center gap-2" style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                          <span>Snapshot error: {polymarketSnapshotError}</span>
                          <Button onClick={handleFetchPolymarketSnapshot} disabled={!canPolymarketSnapshot}>
                            RETRY
                          </Button>
                        </div>
                      )}

                      {polymarketPublishError && (
                        <div className="flex flex-wrap items-center gap-2" style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                          <span>Publish error: {polymarketPublishError}</span>
                          <Button onClick={handlePolymarketPublish} disabled={!canPolymarketPublish}>
                            RETRY
                          </Button>
                        </div>
                      )}

                      {polymarketPublishedPda && (
                        <div className="flex flex-wrap items-center gap-2" style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                          <span className="break-all">PDA: {polymarketPublishedPda}</span>
                          <Button className="sm:w-24" onClick={handleCopyPublishPda}>
                            COPY
                          </Button>
                          <Button
                            className="flex-1 sm:w-32"
                            onClick={() => handleOpenSolscanAccount(polymarketPublishedPda)}
                          >
                            SOLSCAN
                          </Button>
                          {polymarketPublishCopied && (
                            <span style={{ ...LABEL_FONT, color: '#a1ffa1' }}>
                              COPIED
                            </span>
                          )}
                        </div>
                      )}

                      {showPolymarketSnapshotHint && (
                        <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                          {SNAPSHOT_HINT}
                        </div>
                      )}
                      {!auth.isAuthenticated && (
                        <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                          LOCKED: {PUBLISH_AUTH_HINT}
                        </div>
                      )}
                    </div>

                    <div className="border border-[#1d3c1d] bg-black p-3 flex flex-col gap-2">
                      <div style={{ ...LABEL_FONT, color: LABEL_COLOR }}>
                        On-chain (PDA)
                      </div>
                      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }} title={polymarketOnchainExact}>
                        Last updated: {polymarketOnchainRelative}
                      </div>
                      <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                        Timestamp: {polymarketOnchainExact}
                      </div>

                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div style={{ ...LABEL_FONT, color: LABEL_COLOR, fontSize: MIN_TEXT_SIZE }}>
                            PDA
                          </div>
                          <div className="flex-1 min-w-0 truncate" style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                            {polymarketPdaValue || '--'}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              className="sm:w-24"
                              onClick={() => handleCopyToClipboard(polymarketPdaValue)}
                              disabled={!hasPolymarketPda}
                            >
                              COPY
                            </Button>
                            <Button
                              className="flex-1 sm:w-32"
                              onClick={() => handleOpenSolscanAccount(polymarketPdaValue)}
                              disabled={!hasPolymarketPda}
                            >
                              SOLSCAN
                            </Button>
                            <Button
                              className="sm:w-24"
                              onClick={() => setPolymarketPdaDetailsOpen(prev => !prev)}
                            >
                              {polymarketPdaDetailsOpen ? 'HIDE' : 'EDIT'}
                            </Button>
                          </div>
                        </div>

                        {polymarketPdaDetailsOpen && (
                          <div className="flex flex-col gap-2">
                            <TextInput
                              fullWidth
                              className="pm-input"
                              value={polymarketPdaValue}
                              placeholder="Paste PDA"
                              onChange={event => {
                                setPolymarketPdaInput(event.target.value)
                                setPolymarketReadError(null)
                                setPolymarketReadDurationMs(null)
                              }}
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                className="sm:w-24"
                                onClick={() => handleCopyToClipboard(polymarketPdaValue)}
                                disabled={!hasPolymarketPda}
                              >
                                COPY
                              </Button>
                              <Button onClick={handlePolymarketReadPda} disabled={!canPolymarketReadPda}>
                                {polymarketReadingPda ? 'READING...' : 'READ PDA'}
                              </Button>
                              <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                                {polymarketReadingPda
                                  ? renderLoadingTimer('Reading', polymarketReadStartedAt)
                                  : polymarketPdaState
                                    ? `Read in ${formatDurationMs(polymarketReadDurationMs)}`
                                    : polymarketReadError
                                      ? `Read failed in ${formatDurationMs(polymarketReadDurationMs)}`
                                      : 'Tertiary action'}
                              </div>
                              <Button
                                className="ml-auto sm:w-40"
                                onClick={handleSavePolymarketFeed}
                                disabled={!canSavePolymarketFeed}
                                style={{
                                  boxShadow: '0 0 8px rgba(0, 255, 0, 0.25)',
                                  borderColor: '#d1ffd1',
                                }}
                              >
                                {polymarketSavingFeed ? 'SAVING...' : 'SAVE FEED'}
                              </Button>
                              {polymarketFeedSaved && (
                                <span style={{ ...LABEL_FONT, color: '#a1ffa1' }}>
                                  SAVED
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {!polymarketPdaDetailsOpen && (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button onClick={handlePolymarketReadPda} disabled={!canPolymarketReadPda}>
                              {polymarketReadingPda ? 'READING...' : 'READ PDA'}
                            </Button>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1', fontSize: MIN_TEXT_SIZE }}>
                              {polymarketReadingPda
                                ? renderLoadingTimer('Reading', polymarketReadStartedAt)
                                : polymarketPdaState
                                  ? `Read in ${formatDurationMs(polymarketReadDurationMs)}`
                                  : polymarketReadError
                                    ? `Read failed in ${formatDurationMs(polymarketReadDurationMs)}`
                                    : 'Tertiary action'}
                            </div>
                            <Button
                              className="ml-auto sm:w-40"
                              onClick={handleSavePolymarketFeed}
                              disabled={!canSavePolymarketFeed}
                              style={{
                                boxShadow: '0 0 8px rgba(0, 255, 0, 0.25)',
                                borderColor: '#d1ffd1',
                              }}
                            >
                              {polymarketSavingFeed ? 'SAVING...' : 'SAVE FEED'}
                            </Button>
                            {polymarketFeedSaved && (
                              <span style={{ ...LABEL_FONT, color: '#a1ffa1' }}>
                                SAVED
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {polymarketReadingPda ? (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {renderLoading()}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {renderLoading()}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {renderLoading()}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {renderLoading()}
                            </div>
                          </div>
                        </div>
                      ) : polymarketPdaState ? (
                        <div className="grid grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: '#a1ffa1', fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {formatProb(polymarketPdaState.yesBid)}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {formatProb(polymarketPdaState.yesAsk)}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Bid: {formatProb(polymarketPdaState.noBid)}
                            </div>
                            <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                              Ask: {formatProb(polymarketPdaState.noAsk)}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div style={{ ...LABEL_FONT, color: '#d1ffd1' }}>
                          Read PDA to load on-chain values.
                        </div>
                      )}

                      {polymarketReadError && (
                        <div className="flex flex-wrap items-center gap-2" style={{ ...LABEL_FONT, color: ERROR_COLOR, fontSize: MIN_TEXT_SIZE }}>
                          <span>PDA error: {polymarketReadError}</span>
                          <Button onClick={handlePolymarketReadPda} disabled={!canPolymarketReadPda}>
                            RETRY
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </GroupBox>
      )}

      {filteredFeeds.map(feed => {
        const isTipFloor = feed.source === 'jito-tip-floor'
        const isPolymarket = feed.source === 'polymarket-bbo'
        const tipFloor = previewBySlug[feed.slug] ?? feed.state?.tipFloor ?? null
        const polymarket = polymarketBySlug[feed.slug] ?? null
        const freshness = isTipFloor || isPolymarket ? 'unknown' : computeFreshness(feed)
        const lastUpdateTs = isTipFloor
          ? (tipFloor?.unixTs ?? feed.state?.lastTs ?? 0)
          : isPolymarket
            ? (polymarket?.observedTs ?? 0)
            : (feed.state?.lastTs ?? 0)
        const isRefreshing = refreshing === feed.slug
        const isPublishing = publishing === feed.slug
        const isReading = readingPda === feed.slug
        const canRefresh = !isRefreshing && (isTipFloor || isPolymarket)
        const canPublish = !isPublishing
        const fetchedAt = fetchedAtBySlug[feed.slug] ?? '--'
        const publishedPda = publishedPdaBySlug[feed.slug]
        const pdaInput = pdaInputBySlug[feed.slug] ?? publishedPda ?? feed.feedPda ?? ''
        const hasPda = pdaInput.trim().length > 0
        const canReadPda = !!pdaInput.trim() && !isReading && (isTipFloor || isPolymarket)
        const pdaTipFloor = pdaTipFloorBySlug[feed.slug] ?? null
        const pdaPolymarket = pdaPolymarketBySlug[feed.slug] ?? null
        const showValue = (value: string) => (isRefreshing ? renderLoading() : value)

        return (
          <Window key={feed.slug} className="w-full">
            <WindowHeader className="text-sm">
              {feed.name}
            </WindowHeader>
            <div className="rounded-none p-3 sm:p-4 md:p-5">
              <div className="flex flex-col gap-2">
              {!isTipFloor && !isPolymarket && (
                <>
                  <div className="text-2xl" style={FEED_CARD_TEXT}>
                    {showValue(`${formatValue(feed)} ${feed.displayUnit}`)}
                  </div>
                  <div style={FEED_CARD_MUTED}>
                    Status: {showValue(freshness.toUpperCase())}
                  </div>
                  <div style={FEED_CARD_TEXT}>
                    Last update: {showValue(formatTimestamp(lastUpdateTs))}
                  </div>
                  <div style={FEED_CARD_TEXT}>
                    Fetched at: {showValue(fetchedAt)}
                  </div>
                  <div style={FEED_CARD_TEXT}>
                    TTL: {showValue(`${feed.ttlSeconds}s`)}
                  </div>
                  <div style={FEED_CARD_MUTED}>
                    Source: {showValue(String(feed.source ?? 'unknown'))}
                  </div>
                </>
              )}

              {isTipFloor && (
                <>
                  <div style={FEED_CARD_TEXT}>
                    Snapshot time: {showValue(formatTimestamp(lastUpdateTs))}
                  </div>
                  <div style={FEED_CARD_TEXT}>
                    Fetched at: {showValue(fetchedAt)}
                  </div>
                  <div style={FEED_CARD_MUTED}>
                    Percentiles (SOL/CU)
                  </div>
                  {isRefreshing ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                      <div style={FEED_CARD_TEXT}>
                        P25: {renderLoading()}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P50: {renderLoading()}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P75: {renderLoading()}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P95: {renderLoading()}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P99: {renderLoading()}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        EMA P50: {renderLoading()}
                      </div>
                    </div>
                  ) : tipFloor ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                      <div style={FEED_CARD_TEXT}>
                        P25: {formatSolPerCu(tipFloor.p25)}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P50: {formatSolPerCu(tipFloor.p50)}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P75: {formatSolPerCu(tipFloor.p75)}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P95: {formatSolPerCu(tipFloor.p95)}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        P99: {formatSolPerCu(tipFloor.p99)}
                      </div>
                      <div style={FEED_CARD_TEXT}>
                        EMA P50: {formatSolPerCu(tipFloor.emaP50)}
                      </div>
                    </div>
                  ) : (
                    <div style={FEED_CARD_TEXT}>
                      Refresh to load tip floor values.
                    </div>
                  )}
                  {publishedPda && (
                    <div className="flex flex-wrap items-center gap-2" style={FEED_CARD_TEXT}>
                      <span>PDA: {showValue(publishedPda)}</span>
                      <Button
                        className="flex-1 sm:w-32"
                        onClick={() => handleOpenSolscanAccount(publishedPda)}
                      >
                        SOLSCAN
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <div style={FEED_CARD_MUTED}>
                      PDA (base58)
                    </div>
                    <TextInput
                      fullWidth
                      value={pdaInput}
                      placeholder="Paste PDA"
                      onChange={event => {
                        setPdaInputBySlug(prev => ({
                          ...prev,
                          [feed.slug]: event.target.value,
                        }))
                      }}
                    />
                  </div>
                  {hasPda ? (
                    isRefreshing ? (
                      <>
                        <div style={FEED_CARD_MUTED}>
                          On-chain (PDA)
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Snapshot time: {renderLoading()}
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div style={FEED_CARD_TEXT}>
                            P25: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P50: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P75: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P95: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P99: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            EMA P50: {renderLoading()}
                          </div>
                        </div>
                      </>
                    ) : pdaTipFloor ? (
                      <>
                        <div style={FEED_CARD_MUTED}>
                          On-chain (PDA)
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Snapshot time: {formatTimestamp(pdaTipFloor.unixTs)}
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div style={FEED_CARD_TEXT}>
                            P25: {formatSolPerCu(pdaTipFloor.p25)}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P50: {formatSolPerCu(pdaTipFloor.p50)}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P75: {formatSolPerCu(pdaTipFloor.p75)}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P95: {formatSolPerCu(pdaTipFloor.p95)}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            P99: {formatSolPerCu(pdaTipFloor.p99)}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            EMA P50: {formatSolPerCu(pdaTipFloor.emaP50)}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div style={FEED_CARD_TEXT}>
                        Read PDA to load on-chain values.
                      </div>
                    )
                  ) : (
                    <div style={FEED_CARD_TEXT}>
                      {isRefreshing ? renderLoading() : 'Enter a PDA to read on-chain values.'}
                    </div>
                  )}
                </>
              )}

              {isPolymarket && (
                <>
                  <div style={FEED_CARD_TEXT}>
                    Snapshot time: {showValue(formatTimestamp(lastUpdateTs))}
                  </div>
                  {isRefreshing ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                      <div className="flex flex-col gap-1">
                        <div style={{ ...FEED_CARD_ACCENT, fontSize: MIN_TEXT_SIZE }}>
                          YES
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Bid: {renderLoading()}
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Ask: {renderLoading()}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <div style={{ ...FEED_CARD_MUTED, fontSize: MIN_TEXT_SIZE }}>
                          NO
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Bid: {renderLoading()}
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Ask: {renderLoading()}
                        </div>
                      </div>
                    </div>
                  ) : polymarket ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                      <div className="flex flex-col gap-1">
                        <div style={{ ...FEED_CARD_ACCENT, fontSize: MIN_TEXT_SIZE }}>
                          YES
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Bid: {formatProb(polymarket.yes.bid)}
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Ask: {formatProb(polymarket.yes.ask)}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <div style={{ ...FEED_CARD_MUTED, fontSize: MIN_TEXT_SIZE }}>
                          NO
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Bid: {formatProb(polymarket.no.bid)}
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Ask: {formatProb(polymarket.no.ask)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={FEED_CARD_TEXT}>
                      Refresh to load Polymarket values.
                    </div>
                  )}
                  {publishedPda && (
                    <div className="flex flex-wrap items-center gap-2" style={FEED_CARD_TEXT}>
                      <span>PDA: {showValue(publishedPda)}</span>
                      <Button
                        className="flex-1 sm:w-32"
                        onClick={() => handleOpenSolscanAccount(publishedPda)}
                      >
                        SOLSCAN
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <div style={FEED_CARD_MUTED}>
                      PDA (base58)
                    </div>
                    <TextInput
                      fullWidth
                      value={pdaInput}
                      placeholder="Paste PDA"
                      onChange={event => {
                        setPdaInputBySlug(prev => ({
                          ...prev,
                          [feed.slug]: event.target.value,
                        }))
                      }}
                    />
                  </div>
                  {hasPda ? (
                    isReading ? (
                      <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                        <div className="flex flex-col gap-1">
                          <div style={{ ...FEED_CARD_ACCENT, fontSize: MIN_TEXT_SIZE }}>
                            YES
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            Bid: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            Ask: {renderLoading()}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1">
                          <div style={{ ...FEED_CARD_MUTED, fontSize: MIN_TEXT_SIZE }}>
                            NO
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            Bid: {renderLoading()}
                          </div>
                          <div style={FEED_CARD_TEXT}>
                            Ask: {renderLoading()}
                          </div>
                        </div>
                      </div>
                    ) : pdaPolymarket ? (
                      <>
                        <div style={FEED_CARD_MUTED}>
                          On-chain (PDA)
                        </div>
                        <div style={FEED_CARD_TEXT}>
                          Snapshot time: {formatTimestamp(pdaPolymarket.unixTs)}
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                          <div className="flex flex-col gap-1">
                            <div style={{ ...FEED_CARD_ACCENT, fontSize: MIN_TEXT_SIZE }}>
                              YES
                            </div>
                            <div style={FEED_CARD_TEXT}>
                              Bid: {formatProb(pdaPolymarket.yesBid)}
                            </div>
                            <div style={FEED_CARD_TEXT}>
                              Ask: {formatProb(pdaPolymarket.yesAsk)}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1">
                            <div style={{ ...FEED_CARD_MUTED, fontSize: MIN_TEXT_SIZE }}>
                              NO
                            </div>
                            <div style={FEED_CARD_TEXT}>
                              Bid: {formatProb(pdaPolymarket.noBid)}
                            </div>
                            <div style={FEED_CARD_TEXT}>
                              Ask: {formatProb(pdaPolymarket.noAsk)}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div style={FEED_CARD_TEXT}>
                        Read PDA to load on-chain values.
                      </div>
                    )
                  ) : (
                    <div style={FEED_CARD_TEXT}>
                      {isReading ? renderLoading() : 'Enter a PDA to read on-chain values.'}
                    </div>
                  )}
                </>
              )}

              <div className="flex gap-2">
                <Button onClick={() => handleRefresh(feed)} disabled={!canRefresh}>
                  {isRefreshing ? 'REFRESHING...' : 'REFRESH'}
                </Button>
                <div className="relative group z-10">
                  <Button onClick={() => handlePublish(feed)} disabled={!canPublish}>
                    {isPublishing ? 'PUBLISHING...' : 'PUBLISH'}
                  </Button>
                  {!auth.isAuthenticated && (
                    <div
                      className="pointer-events-none absolute right-0 -top-9 z-20 px-2 py-1 text-sm opacity-0 transition-opacity group-hover:opacity-100"
                      style={{ background: '#000', color: '#d1ffd1', border: '1px solid #a1ffa1' }}
                    >
                      LOCKED: {PUBLISH_AUTH_HINT}
                    </div>
                  )}
                </div>
                <Button onClick={() => handleReadPda(feed)} disabled={!canReadPda}>
                  {isReading ? 'READING...' : 'READ PDA'}
                </Button>
              </div>
              <div
                style={{
                  ...FEED_CARD_ACCENT,
                  fontSize: MIN_TEXT_SIZE,
                  cursor: 'text',
                  userSelect: 'text',
                }}
                onClick={event => {
                  const selection = window.getSelection()
                  if (!selection) return
                  const range = document.createRange()
                  range.selectNodeContents(event.currentTarget)
                  selection.removeAllRanges()
                  selection.addRange(range)
                }}
              >
                {feed.slug}
              </div>
              </div>
            </div>
          </Window>
        )
      })}

      <style>{`
        .pm-input:focus,
        .pm-input input:focus,
        .pm-select:focus {
          outline: 2px solid #a1ffa1;
          box-shadow: 0 0 6px rgba(0, 255, 0, 0.35);
        }

        .pm-select {
          outline: none;
        }

        .pm-checkbox input {
          accent-color: #a1ffa1;
        }
      `}</style>

      <AuthModal
        open={authModalOpen}
        mode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onModeChange={setAuthMode}
      />
    </div>
  )
}
