import { authFetch, getAccessToken } from './auth-client'

/**
 * API Client for upload endpoints.
 *
 * Supports:
 * - Hybrid parallel uploads (recommended)
 * - Event-based bundle uploads
 * - Simple text inscriptions
 */

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || 'http://localhost:8080').replace(/\/+$/, '');

// Debug logging
console.log('🔧 API Client Config:', {
  BACKEND_URL,
  env_url: import.meta.env.VITE_BACKEND_URL,
});

export type UploadType = 'pinocchio_hybrid_v2' | 'hybrid_v2' | 'event_bundle' | 'sequential_v1';

export interface ChunkTransaction {
  transaction: any;
  chunkIndex: number;
  chunkData?: string;
  isLast?: boolean;
}

export interface CompressionStats {
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  base64Size: number;
  base64Overhead: number;
  saved: number;
  savedPercentage: number;
}

export interface V2InscriptionResponse {
  sessionId: string;  // Hex UUID for internal tracking
  sessionPubkey: string;  // Base58 session account pubkey for downloading
  createSessionTransaction: any;
  initStorageTransaction?: any; // Only for hybrid
  chunkTransactions: ChunkTransaction[];
  finalizeTransaction: any;
  merkleRoot: string;
  totalChunks: number;
  fileCategory?: string;  // File category for specialized endpoints
  uploadType: UploadType;
  totalSize?: number;
  compressionStats?: CompressionStats;
}

export interface V1InscriptionResponse {
  chunkTransactions: ChunkTransaction[];
  headerTransaction: any;
  merkleRoot: string;
  totalChunks: number;
  totalSize: number;
}

export type ConfirmationStatus = 'pending' | 'confirmed' | 'failed' | 'timeout' | 'cancelled';

export interface SignatureConfirmationRecord {
  token: string;
  signature: string;
  status: ConfirmationStatus;
  slot?: number | null;
  confirmationStatus?: string | null;
  error?: string | null;
  commitment: 'processed' | 'confirmed' | 'finalized';
  timeout: number;
}

export type ManagedUploadStatus =
  | 'queued'
  | 'running'
  | 'confirming'
  | 'finalizing'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface ManagedUploadJob {
  id: string;
  filename: string;
  sizeBytes: number | null;
  status: ManagedUploadStatus;
  chunksTotal: number | null;
  chunksSent: number | null;
  chunksConfirmed: number | null;
  sessionPubkey: string | null;
  finalizeSignature: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ManagedUploadRegistryEntry {
  id: string;
  sessionPubkey: string;
  sizeBytes: number | null;
  chunkCount: number | null;
  uploadMethod: string | null;
  status: ManagedUploadStatus;
  createdAt: string;
}

export interface ManagedUploadRegistryList {
  uploads: ManagedUploadRegistryEntry[];
  total: number;
}

type DownloadProgressCallbacks = {
  onProgress?: (percent: number, etaSeconds?: number | null) => void;
};

export interface SelfUploadRegistryEntry {
  sessionPubkey: string;
  payerPubkey: string;
  filename?: string | null;
  fileExtension?: string | null;
  sizeBytes?: number | null;
  chunkCount?: number | null;
  uploadMethod?: string | null;
  status: string;
  finalizeSignature?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SelfUploadRegistryList {
  uploads: SelfUploadRegistryEntry[];
  total: number;
}

export interface FeedState {
  seq: number;
  lastTs: number;
  ttlSeconds: number;
  valueType: number;
  valueLen: number;
  valueU64: string | null;
  valueDisplay: string | null;
  tipFloor: TipFloorState | null;
}

export interface TipFloorState {
  version: number;
  unixTs: number;
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  p99: number;
  emaP50: number;
}

export interface PolymarketBboSide {
  bid: number;
  ask: number;
  bidSz: number;
  askSz: number;
}

export interface PolymarketBboPreview {
  observedTs: number;
  yes: PolymarketBboSide;
  no: PolymarketBboSide;
}

export interface PolymarketResolveMarket {
  eventSlug: string;
  eventTitle: string;
  marketId: string;
  question: string;
  yesToken: string;
  noToken: string;
  mkey: string;
}

export interface PolymarketResolveResult {
  eventSlug: string;
  eventTitle: string;
  markets: PolymarketResolveMarket[];
}

export interface PolymarketSnapshotResult {
  observedTs: number;
  yes: PolymarketBboSide;
  no: PolymarketBboSide;
}

export interface FeedSummary {
  slug: string;
  name: string;
  feedIdHex: string;
  ttlSeconds: number;
  valueType: number;
  decimals: number;
  displayUnit: string;
  source?: string | null;
  requiredAccountLen: number;
  requiredValueLen: number;
  feedPda?: string | null;
  state: FeedState | null;
}

export interface FeedRefreshResult {
  signature: string;
  seq: number;
  feedIdHex: string;
  updatedAt: number;
  feedPda?: string;
}

export interface SavedFeedResult {
  slug: string;
  name: string;
  feedIdHex: string;
  feedPda?: string;
}

export interface FeedPreviewResult {
  tipFloor: TipFloorState | null;
  polymarketBbo: PolymarketBboPreview | null;
}

export interface BannedIPEntry {
  ip: string;
  reason: string | null;
  createdAt: string;
}

export interface BannedIPList {
  ips: BannedIPEntry[];
}

export interface ManagedWallet {
  id: string;
  publicKey: string;
  status: string;
  balanceLamports: number | null;
  cached: boolean;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface InboxInitResponse {
  created: boolean;
  inboxPda: string;
  sessionPda?: string | null;
  message?: string | null;
}

export interface InboxStatusResponse {
  inboxPda: string;
}

export interface ManagedUploadPayload {
  filename: string;
  sizeBytes?: number;
  text?: string;
  chunks?: string[];
  method?: number;
  enableCompression?: boolean;
  chunkSize?: number;
  compressionCodec?: number;
  compressionLevel?: number;
}

export type SelfUploadChunkState = 'queued' | 'sending' | 'confirmed' | 'failed' | 'timeout' | 'error';

export interface SelfUploadSignedTransaction {
  index: number;
  transaction: string;
  signature?: string;
}

export interface SelfUploadBatchRequest {
  sessionPubkey: string;
  payerPubkey: string;
  batchId: number;
  totalChunks: number;
  authSignature: string;
  transactions: SelfUploadSignedTransaction[];
}

export interface SelfUploadChunkStatus {
  index: number;
  status: SelfUploadChunkState;
  signature?: string | null;
  confirmationStatus?: string | null;
  slot?: number | null;
  error?: string | null;
}

export interface SelfUploadBatchResponse {
  jobId: string;
  batchId: number;
  sessionPubkey: string;
  payerPubkey: string;
  totalChunks: number;
  completed: boolean;
  failedCount: number;
  statuses: SelfUploadChunkStatus[];
}

interface ApiError extends Error {
  status: number;
  payload?: any;
}

function createApiError(response: Response, payload: any): ApiError {
  const baseMessage = `Request failed with status ${response.status}`;
  const detail = typeof payload === 'object' && payload !== null
    ? payload.detail || payload.error || payload.message
    : null;
  const error = new Error(detail || baseMessage) as ApiError;
  error.status = response.status;
  error.payload = payload;
  return error;
}

async function readJson(response: Response): Promise<any> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    console.warn('[api-client-v2] Failed to parse JSON response', error);
    return null;
  }
}

export function toManagedUploadJob(payload: any): ManagedUploadJob {
  return {
    id: String(payload?.id ?? ''),
    filename: String(payload?.filename ?? ''),
    sizeBytes: payload?.size_bytes ?? payload?.sizeBytes ?? null,
    status: (payload?.status ?? 'queued') as ManagedUploadStatus,
    chunksTotal: payload?.chunks_total ?? payload?.chunksTotal ?? null,
    chunksSent: payload?.chunks_sent ?? payload?.chunksSent ?? null,
    chunksConfirmed: payload?.chunks_confirmed ?? payload?.chunksConfirmed ?? null,
    sessionPubkey: payload?.session_pubkey ?? payload?.sessionPubkey ?? null,
    finalizeSignature: payload?.finalize_signature ?? payload?.finalizeSignature ?? null,
    errorMessage: payload?.error_message ?? payload?.errorMessage ?? null,
    createdAt: String(payload?.created_at ?? payload?.createdAt ?? ''),
    updatedAt: String(payload?.updated_at ?? payload?.updatedAt ?? ''),
    startedAt: payload?.started_at ?? payload?.startedAt ?? null,
    finishedAt: payload?.finished_at ?? payload?.finishedAt ?? null,
  };
}

function toManagedUploadRegistryEntry(payload: any): ManagedUploadRegistryEntry {
  return {
    id: String(payload?.id ?? ''),
    sessionPubkey: String(payload?.session_pubkey ?? payload?.sessionPubkey ?? ''),
    sizeBytes: payload?.size_bytes ?? payload?.sizeBytes ?? null,
    chunkCount: payload?.chunk_count ?? payload?.chunkCount ?? null,
    uploadMethod: payload?.upload_method ?? payload?.uploadMethod ?? null,
    status: (payload?.status ?? 'queued') as ManagedUploadStatus,
    createdAt: String(payload?.created_at ?? payload?.createdAt ?? ''),
  };
}

function toSelfUploadRegistryEntry(payload: any): SelfUploadRegistryEntry {
  return {
    sessionPubkey: String(payload?.session_pubkey ?? payload?.sessionPubkey ?? ''),
    payerPubkey: String(payload?.payer_pubkey ?? payload?.payerPubkey ?? ''),
    filename: payload?.filename ?? null,
    fileExtension: payload?.file_extension ?? payload?.fileExtension ?? null,
    sizeBytes: payload?.size_bytes ?? payload?.sizeBytes ?? null,
    chunkCount: payload?.chunk_count ?? payload?.chunkCount ?? null,
    uploadMethod: payload?.upload_method ?? payload?.uploadMethod ?? null,
    status: payload?.status ?? 'completed',
    finalizeSignature: payload?.finalize_signature ?? payload?.finalizeSignature ?? null,
    createdAt: payload?.created_at ?? payload?.createdAt ?? null,
    updatedAt: payload?.updated_at ?? payload?.updatedAt ?? null,
  };
}

function toManagedWallet(payload: any): ManagedWallet {
  return {
    id: String(payload?.id ?? ''),
    publicKey: String(payload?.public_key ?? payload?.publicKey ?? ''),
    status: String(payload?.status ?? 'unknown'),
    balanceLamports: payload?.balance_lamports ?? payload?.balanceLamports ?? null,
    cached: Boolean(payload?.cached ?? false),
    createdAt: String(payload?.created_at ?? payload?.createdAt ?? ''),
    updatedAt: String(payload?.updated_at ?? payload?.updatedAt ?? ''),
    lastUsedAt: payload?.last_used_at ?? payload?.lastUsedAt ?? null,
  };
}

function toTipFloorState(payload: any): TipFloorState | null {
  if (!payload) {
    return null;
  }
  return {
    version: Number(payload?.version ?? 0) || 0,
    unixTs: Number(payload?.unix_ts ?? payload?.unixTs ?? 0) || 0,
    p25: Number(payload?.p25 ?? 0) || 0,
    p50: Number(payload?.p50 ?? 0) || 0,
    p75: Number(payload?.p75 ?? 0) || 0,
    p95: Number(payload?.p95 ?? 0) || 0,
    p99: Number(payload?.p99 ?? 0) || 0,
    emaP50: Number(payload?.ema_p50 ?? payload?.emaP50 ?? 0) || 0,
  };
}

function toPolymarketBboSide(payload: any): PolymarketBboSide {
  return {
    bid: Number(payload?.bid ?? 0) || 0,
    ask: Number(payload?.ask ?? 0) || 0,
    bidSz: Number(payload?.bid_sz ?? payload?.bidSz ?? 0) || 0,
    askSz: Number(payload?.ask_sz ?? payload?.askSz ?? 0) || 0,
  };
}

function toPolymarketResolveMarket(
  payload: any,
  eventSlug: string,
  eventTitle: string
): PolymarketResolveMarket {
  return {
    eventSlug: String(payload?.event_slug ?? payload?.eventSlug ?? eventSlug ?? ''),
    eventTitle: String(payload?.event_title ?? payload?.eventTitle ?? eventTitle ?? ''),
    marketId: String(payload?.market_id ?? payload?.marketId ?? ''),
    question: String(payload?.question ?? ''),
    yesToken: String(payload?.yes_token ?? payload?.yesToken ?? ''),
    noToken: String(payload?.no_token ?? payload?.noToken ?? ''),
    mkey: String(payload?.mkey ?? ''),
  };
}

function toPolymarketSnapshot(payload: any): PolymarketSnapshotResult | null {
  if (!payload) {
    return null;
  }
  if (!payload?.yes || !payload?.no) {
    return null;
  }
  return {
    observedTs: Number(payload?.observed_ts ?? payload?.observedTs ?? 0) || 0,
    yes: toPolymarketBboSide(payload?.yes),
    no: toPolymarketBboSide(payload?.no),
  };
}

function toPolymarketBboPreview(payload: any): PolymarketBboPreview | null {
  if (!payload) {
    return null;
  }
  const data = payload?.data;
  if (!data || !data?.yes || !data?.no) {
    return null;
  }
  return {
    observedTs: Number(payload?.observed_ts ?? payload?.observedTs ?? 0) || 0,
    yes: toPolymarketBboSide(data?.yes),
    no: toPolymarketBboSide(data?.no),
  };
}

function toFeedState(payload: any): FeedState | null {
  if (!payload) {
    return null;
  }
  const seqValue = payload?.seq ?? payload?.sequence ?? 0;
  const tipFloorPayload = payload?.tip_floor ?? payload?.tipFloor ?? null;
  return {
    seq: Number(seqValue) || 0,
    lastTs: Number(payload?.last_ts ?? payload?.lastTs ?? 0) || 0,
    ttlSeconds: Number(payload?.ttl_seconds ?? payload?.ttlSeconds ?? 0) || 0,
    valueType: Number(payload?.value_type ?? payload?.valueType ?? 0) || 0,
    valueLen: Number(payload?.value_len ?? payload?.valueLen ?? 0) || 0,
    valueU64: payload?.value_u64 ?? payload?.valueU64 ?? null,
    valueDisplay: payload?.value_display ?? payload?.valueDisplay ?? null,
    tipFloor: toTipFloorState(tipFloorPayload),
  };
}

function toFeedSummary(payload: any): FeedSummary {
  return {
    slug: String(payload?.slug ?? ''),
    name: String(payload?.name ?? ''),
    feedIdHex: String(payload?.feed_id_hex ?? payload?.feedIdHex ?? ''),
    ttlSeconds: Number(payload?.ttl_seconds ?? payload?.ttlSeconds ?? 0) || 0,
    valueType: Number(payload?.value_type ?? payload?.valueType ?? 0) || 0,
    decimals: Number(payload?.decimals ?? 0) || 0,
    displayUnit: String(payload?.display_unit ?? payload?.displayUnit ?? ''),
    source: payload?.source ?? null,
    requiredAccountLen: Number(payload?.account_len ?? payload?.accountLen ?? 0) || 0,
    requiredValueLen: Number(payload?.required_value_len ?? payload?.requiredValueLen ?? 0) || 0,
    feedPda: payload?.feed_pda ?? payload?.feedPda ?? null,
    state: toFeedState(payload?.state),
  };
}

function serializeManagedUploadPayload(payload: ManagedUploadPayload): Record<string, unknown> {
  const snakeCase = {
    filename: payload.filename,
    size_bytes: payload.sizeBytes,
    text: payload.text,
    chunks: payload.chunks,
    method: payload.method,
    enable_compression: payload.enableCompression,
    chunk_size: payload.chunkSize,
    compression_codec: payload.compressionCodec,
    compression_level: payload.compressionLevel,
  };

  return Object.fromEntries(
    Object.entries(snakeCase).filter(([, value]) => value !== undefined && value !== null)
  );
}

class ApiClientV2 {

  async getManagedWallet(options: { refresh?: boolean } = {}): Promise<ManagedWallet | null> {
    const url = new URL(`${BACKEND_URL}/managed-wallet`);
    if (options.refresh) {
      url.searchParams.set('refresh', 'true');
    }

    const response = await authFetch(url.toString());
    const payload = await readJson(response);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return toManagedWallet(payload);
  }

  async createManagedWallet(): Promise<ManagedWallet> {
    const response = await authFetch(`${BACKEND_URL}/managed-wallet`, {
      method: 'POST',
    });

    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return toManagedWallet(payload);
  }

  async getManagedWalletBalance(): Promise<number | null> {
    const response = await authFetch(`${BACKEND_URL}/managed-wallet/balance`);
    const payload = await readJson(response);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const value = payload?.balance_lamports ?? payload?.balanceLamports ?? null;
    return typeof value === 'number' ? value : null;
  }

  async initInbox(): Promise<InboxInitResponse> {
    const response = await authFetch(`${BACKEND_URL}/inbox/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      created: Boolean(payload?.created ?? false),
      inboxPda: String(payload?.inbox_pda ?? payload?.inboxPda ?? ''),
      sessionPda: payload?.session_pda ?? payload?.sessionPda ?? null,
      message: payload?.message ?? null,
    };
  }

  async getInboxStatus(): Promise<InboxStatusResponse | null> {
    const response = await authFetch(`${BACKEND_URL}/inbox/init`, { method: 'GET' });
    const payload = await readJson(response);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      inboxPda: String(payload?.inbox_pda ?? payload?.inboxPda ?? ''),
    };
  }

  async listInboxSignatures(inboxPda: string): Promise<string[]> {
    const response = await authFetch(`${BACKEND_URL}/inbox/${inboxPda}`, { method: 'GET' });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const signatures = Array.isArray(payload?.signatures) ? payload.signatures : [];
    return signatures.map((sig: any) => String(sig));
  }

  async createManagedUpload(payload: ManagedUploadPayload): Promise<ManagedUploadJob> {
    if (!payload.text) {
      throw new Error('Missing upload payload data');
    }

    const response = await authFetch(`${BACKEND_URL}/uploads/file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payload.text }),
    });

    const body = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, body);
    }

    const finalized = body?.finalized_transaction ?? body?.finalizedTransaction ?? null;
    if (finalized) {
      const now = new Date().toISOString();
      const sessionPubkey = finalized?.session_pda ?? finalized?.sessionPda ?? finalized?.session_pubkey ?? finalized?.sessionPubkey ?? null;
      const finalizeSignature = finalized?.finalized_tx_sig ?? finalized?.finalizedTxSig ?? finalized?.finalize_signature ?? finalized?.finalizeSignature ?? null;
      return {
        id: String(body?.request_id ?? finalized?.session_id ?? finalized?.sessionId ?? ''),
        filename: payload.filename ?? '',
        sizeBytes: payload.sizeBytes ?? null,
        status: 'completed',
        chunksTotal: null,
        chunksSent: null,
        chunksConfirmed: null,
        sessionPubkey: sessionPubkey ? String(sessionPubkey) : null,
        finalizeSignature: finalizeSignature ? String(finalizeSignature) : null,
        errorMessage: null,
        createdAt: now,
        updatedAt: now,
        startedAt: null,
        finishedAt: now,
      };
    }

    return toManagedUploadJob(body);
  }

  async getManagedUpload(id: string): Promise<ManagedUploadJob> {
    const response = await authFetch(`${BACKEND_URL}/uploads/managed/${id}`);
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return toManagedUploadJob(payload);
  }

  async getManagedUploadProgress(id: string): Promise<ManagedUploadJob> {
    const response = await authFetch(`${BACKEND_URL}/uploads/managed/${id}/progress`);
    const payload = await readJson(response);

    if (response.status === 404) {
      throw createApiError(response, payload);
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return toManagedUploadJob(payload);
  }

  async listManagedUploads(limit: number = 20): Promise<ManagedUploadJob[]> {
    const url = new URL(`${BACKEND_URL}/uploads/managed`);
    if (limit) {
      url.searchParams.set('limit', String(limit));
    }

    const response = await authFetch(url.toString());
    const payload = await readJson(response);

    if (response.status === 404) {
      return [];
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const uploads = Array.isArray(payload?.uploads) ? payload.uploads : [];
    return uploads.map(toManagedUploadJob);
  }

  async listManagedUploadRegistry(options: { limit?: number; offset?: number } = {}): Promise<ManagedUploadRegistryList> {
    const { limit = 100, offset = 0 } = options;
    const url = new URL(`${BACKEND_URL}/uploads/managed/registry`);
    if (limit) url.searchParams.set('limit', String(limit));
    if (offset) url.searchParams.set('offset', String(offset));

    const response = await authFetch(url.toString());
    const payload = await readJson(response);

    if (response.status === 404) {
      return { uploads: [], total: 0 };
    }

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const uploads = Array.isArray(payload?.uploads) ? payload.uploads : [];
    return {
      uploads: uploads.map(toManagedUploadRegistryEntry),
      total: Number(payload?.total ?? 0),
    };
  }

  async listSelfUploadRegistry(options: {
    payerPubkey?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<SelfUploadRegistryList> {
    const { payerPubkey, limit = 100, offset = 0 } = options;
    const url = new URL(`${BACKEND_URL}/uploads/self/registry`);
    if (payerPubkey) url.searchParams.set('payerPubkey', payerPubkey);
    if (limit) url.searchParams.set('limit', String(limit));
    if (offset) url.searchParams.set('offset', String(offset));

    const response = await fetch(url.toString());

    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const uploads = Array.isArray(payload?.uploads) ? payload.uploads : [];
    return {
      uploads: uploads.map(toSelfUploadRegistryEntry),
      total: Number(payload?.total ?? 0),
    };
  }

  async listFeeds(): Promise<FeedSummary[]> {
    const url = new URL(`${BACKEND_URL}/feeds`);
    url.searchParams.set('ts', String(Date.now()));
    let response: Response;
    if (getAccessToken()) {
      try {
        response = await authFetch(url.toString(), { cache: 'no-store' });
      } catch {
        response = await fetch(url.toString(), { cache: 'no-store' });
      }
    } else {
      response = await fetch(url.toString(), { cache: 'no-store' });
    }
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const feeds = Array.isArray(payload?.feeds) ? payload.feeds : [];
    return feeds.map(toFeedSummary);
  }

  async refreshFeed(feedSlug: string): Promise<FeedPreviewResult> {
    const url = new URL(`${BACKEND_URL}/feeds/${encodeURIComponent(feedSlug)}/refresh`);
    url.searchParams.set('ts', String(Date.now()));
    const response = await fetch(url.toString(), {
      method: 'POST',
      cache: 'no-store',
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const tipFloorPayload = payload?.preview?.tip_floor ?? payload?.preview?.tipFloor ?? null;
    const polymarketPayload =
      payload?.preview?.polymarket_bbo ?? payload?.preview?.polymarketBbo ?? null;
    return {
      tipFloor: toTipFloorState(tipFloorPayload),
      polymarketBbo: toPolymarketBboPreview(polymarketPayload),
    };
  }

  async resolvePolymarketUrl(url: string): Promise<PolymarketResolveResult> {
    const response = await fetch(`${BACKEND_URL}/polymarket/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const eventSlug = String(payload?.event_slug ?? payload?.eventSlug ?? '');
    const eventTitle = String(payload?.event_title ?? payload?.eventTitle ?? '');
    const marketsRaw = Array.isArray(payload?.markets) ? payload.markets : [];
    const markets = marketsRaw.map((market: any) =>
      toPolymarketResolveMarket(market, eventSlug, eventTitle)
    );

    return { eventSlug, eventTitle, markets };
  }

  async fetchPolymarketSnapshot(yesToken: string, noToken: string): Promise<PolymarketSnapshotResult> {
    const response = await fetch(`${BACKEND_URL}/polymarket/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ yes_token: yesToken, no_token: noToken }),
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const snapshot = toPolymarketSnapshot(payload?.snapshot);
    if (!snapshot) {
      throw new Error('Polymarket snapshot invalid');
    }
    return snapshot;
  }

  async publishPolymarketSnapshot(
    yesToken: string,
    noToken: string,
    options: {
      feedPda?: string;
      eventSlug?: string;
      eventTitle?: string;
      marketId?: string;
      question?: string;
    } = {}
  ): Promise<FeedRefreshResult> {
    const requestPayload: Record<string, string> = {
      yes_token: yesToken,
      no_token: noToken,
    };
    const addField = (key: string, value?: string) => {
      if (typeof value !== 'string') return;
      const trimmed = value.trim();
      if (!trimmed) return;
      requestPayload[key] = trimmed;
    };
    addField('feed_pda', options.feedPda);
    addField('event_slug', options.eventSlug);
    addField('event_title', options.eventTitle);
    addField('market_id', options.marketId);
    addField('question', options.question);
    const response = await authFetch(`${BACKEND_URL}/polymarket/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestPayload),
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      signature: String(payload?.signature ?? ''),
      seq: Number(payload?.seq ?? 0) || 0,
      feedIdHex: String(payload?.feed_id_hex ?? payload?.feedIdHex ?? ''),
      updatedAt: Number(payload?.updated_at ?? payload?.updatedAt ?? 0) || 0,
      feedPda: payload?.feed_pda ?? payload?.feedPda ?? undefined,
    };
  }

  async savePolymarketFeed(
    yesToken: string,
    noToken: string,
    options: {
      feedPda?: string;
      eventSlug?: string;
      eventTitle?: string;
      marketId?: string;
      question?: string;
    } = {}
  ): Promise<SavedFeedResult> {
    const requestPayload: Record<string, string> = {
      yes_token: yesToken,
      no_token: noToken,
    };
    const addField = (key: string, value?: string) => {
      if (typeof value !== 'string') return;
      const trimmed = value.trim();
      if (!trimmed) return;
      requestPayload[key] = trimmed;
    };
    addField('feed_pda', options.feedPda);
    addField('event_slug', options.eventSlug);
    addField('event_title', options.eventTitle);
    addField('market_id', options.marketId);
    addField('question', options.question);
    const response = await authFetch(`${BACKEND_URL}/polymarket/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestPayload),
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      slug: String(payload?.slug ?? ''),
      name: String(payload?.name ?? ''),
      feedIdHex: String(payload?.feed_id_hex ?? payload?.feedIdHex ?? ''),
      feedPda: payload?.feed_pda ?? payload?.feedPda ?? undefined,
    };
  }

  async publishFeed(
    feedSlug: string,
    options: { feedPda?: string } = {}
  ): Promise<FeedRefreshResult> {
    const requestPayload = options.feedPda ? { feed_pda: options.feedPda } : {};
    const response = await authFetch(`${BACKEND_URL}/feeds/${encodeURIComponent(feedSlug)}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestPayload),
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      signature: String(payload?.signature ?? ''),
      seq: Number(payload?.seq ?? 0) || 0,
      feedIdHex: String(payload?.feed_id_hex ?? payload?.feedIdHex ?? ''),
      updatedAt: Number(payload?.updated_at ?? payload?.updatedAt ?? 0) || 0,
      feedPda: payload?.feed_pda ?? payload?.feedPda ?? undefined,
    };
  }

  async adminListManagedUploadRegistry(params: {
    adminKey: string;
    limit?: number;
    offset?: number;
    userId?: string;
    ip?: string;
  }): Promise<ManagedUploadRegistryList> {
    const { adminKey, limit = 100, offset = 0, userId, ip } = params;
    const url = new URL(`${BACKEND_URL}/admin/uploads/managed/registry`);
    if (limit) url.searchParams.set('limit', String(limit));
    if (offset) url.searchParams.set('offset', String(offset));
    if (userId) url.searchParams.set('user_id', userId);
    if (ip) url.searchParams.set('ip', ip);

    const response = await authFetch(url.toString(), {
      headers: { 'X-Admin-Key': adminKey },
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const uploads = Array.isArray(payload?.uploads) ? payload.uploads : [];
    return {
      uploads: uploads.map(toManagedUploadRegistryEntry),
      total: Number(payload?.total ?? 0),
    };
  }

  async adminListBannedIPs(adminKey: string): Promise<BannedIPList> {
    const response = await authFetch(`${BACKEND_URL}/admin/uploads/managed/banned-ips`, {
      headers: { 'X-Admin-Key': adminKey },
    });
    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    const ips = Array.isArray(payload?.ips) ? payload.ips : [];
    return {
      ips: ips.map((item: any) => ({
        ip: String(item?.ip ?? item?.ip_address ?? ''),
        reason: item?.reason ?? null,
        createdAt: String(item?.created_at ?? item?.createdAt ?? ''),
      })),
    };
  }

  async adminBanIP(adminKey: string, ip: string, reason?: string): Promise<BannedIPEntry> {
    const response = await authFetch(`${BACKEND_URL}/admin/uploads/managed/banned-ips`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Key': adminKey,
      },
      body: JSON.stringify({ ip, reason }),
    });

    const payload = await readJson(response);

    if (!response.ok) {
      throw createApiError(response, payload);
    }

    return {
      ip: String(payload?.ip ?? payload?.ip_address ?? ''),
      reason: payload?.reason ?? null,
      createdAt: String(payload?.created_at ?? payload?.createdAt ?? ''),
    };
  }

  async adminUnbanIP(adminKey: string, ip: string): Promise<void> {
    const url = `${BACKEND_URL}/admin/uploads/managed/banned-ips/${encodeURIComponent(ip)}`;
    const response = await authFetch(url, {
      method: 'DELETE',
      headers: {
        'X-Admin-Key': adminKey,
      },
    });

    if (!response.ok && response.status !== 204) {
      const payload = await readJson(response);
      throw createApiError(response, payload);
    }
  }
  /**
   * Hybrid Upload (Recommended)
   * - Single reusable storage account
   * - Parallel chunk uploads supported
   * - Better performance for large files
   * - Optional compression support
   */
  async inscribeHybrid(params: {
    pubkey: string;
    text?: string;
    chunks?: string[];
    chunkSize?: number;
    method?: number;
    enableCompression?: boolean;
  }): Promise<V2InscriptionResponse> {
    const response = await fetch(`${BACKEND_URL}/inscribe/hybrid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Hybrid upload failed: ${error}`);
    }

    return response.json();
  }

  /**
   * Pinocchio Upload (Ultra Mode)
   * - Uses Pinocchio program for 397 CU per chunk
   * - Separate endpoint for Pinocchio-specific optimizations
   */
  async inscribePinocchio(params: {
    pubkey: string;
    text?: string;
    chunks?: string[];
    chunkSize?: number;
    method?: number;
    enableCompression?: boolean;
    compressionCodec?: number;
    compressionLevel?: number;
  }): Promise<V2InscriptionResponse> {
    const response = await fetch(`${BACKEND_URL}/inscribe/pinocchio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Pinocchio upload failed: ${error}`);
    }

    return response.json();
  }

  /**
   * Event-Based Bundle Upload
   * - Emits events for off-chain indexing
   * - Stateless chunk posting
   */
  async inscribeBundle(params: {
    pubkey: string;
    text?: string;
    chunks?: string[];
    chunkSize?: number;
    method?: number;
    decodeBreak?: number;
  }): Promise<V2InscriptionResponse> {
    const response = await fetch(`${BACKEND_URL}/inscribe/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Bundle upload failed: ${error}`);
    }

    return response.json();
  }

  /**
   * Text Inscription
   * Uses hybrid upload by default
   */
  async inscribeTextV2(params: {
    pubkey: string;
    text: string;
    chunkSize?: number;
  }): Promise<V2InscriptionResponse> {
    console.log('🔗 API Call:', `${BACKEND_URL}/inscribe/text`, params);

    try {
      const response = await fetch(`${BACKEND_URL}/inscribe/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      if (!response.ok) {
        const error = await response.text();
        console.error('❌ API Error Response:', error);
        throw new Error(`Text inscription failed: ${error}`);
      }

      const data = await response.json();
      console.log('✅ API Success:', data);
      return data;
    } catch (error: any) {
      console.error('❌ Fetch Error:', error);
      if (error.message?.includes('Failed to fetch') || error.message?.includes('NetworkError')) {
        throw new Error(`Cannot connect to backend at ${BACKEND_URL}. Make sure backend is running on port 8080.`);
      }
      throw error;
    }
  }

  /**
   * V1 Sequential Upload (Legacy)
   * For backward compatibility
   */
  async inscribeTextV1(params: {
    pubkey: string;
    text: string;
    handle?: string;
  }): Promise<V1InscriptionResponse> {
    const response = await fetch(`${BACKEND_URL}/inscribe/text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Text inscription failed: ${error}`);
    }

    return response.json();
  }

  async requestSignatureConfirmation(params: {
    signature: string;
    commitment?: 'processed' | 'confirmed' | 'finalized';
    timeoutSeconds?: number;
  }): Promise<SignatureConfirmationRecord> {
    const response = await fetch(`${BACKEND_URL}/confirmations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        signature: params.signature,
        commitment: params.commitment ?? 'confirmed',
        timeout_seconds: params.timeoutSeconds,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to create confirmation request');
    }

    return response.json();
  }

  async getSignatureConfirmation(token: string): Promise<SignatureConfirmationRecord> {
    const response = await fetch(`${BACKEND_URL}/confirmations/${token}`);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to fetch confirmation status');
    }
    return response.json();
  }

  async cancelSignatureConfirmation(token: string): Promise<SignatureConfirmationRecord> {
    const response = await fetch(`${BACKEND_URL}/confirmations/${token}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || 'Failed to cancel confirmation');
    }
    return response.json();
  }

  /**
   * Upload file to specialized endpoint based on file category
   * This routes to the appropriate backend endpoint for load distribution
   */
  async inscribeFile(params: {
    pubkey: string;
    fileData: string;  // Base64 encoded file data
    fileCategory: string;  // text, image, video, audio, document, code, archive, general
    fileName?: string;
    chunkSize?: number;
    enableCompression?: boolean;
    method?: number;
  }): Promise<V2InscriptionResponse> {
    const endpoint = this.getEndpointForCategory(params.fileCategory);

    console.log(`🔗 File Upload API Call:`, `${BACKEND_URL}${endpoint}`, {
      category: params.fileCategory,
      fileName: params.fileName,
      dataSize: params.fileData.length
    });

    try {
      const payload: any = {
        pubkey: params.pubkey,
        fileData: params.fileData,
        enableCompression: params.enableCompression,
        method: params.method || 0,
      };

      // Only send chunkSize if explicitly provided
      if (params.chunkSize !== undefined) {
        payload.chunkSize = params.chunkSize;
      }

      const response = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const error = await response.text();
        console.error('❌ API Error Response:', error);
        throw new Error(`File upload failed: ${error}`);
      }

      const data = await response.json();
      console.log('✅ File Upload Success:', data);
      return data;
    } catch (error: any) {
      console.error('❌ Fetch Error:', error);
      if (error.message?.includes('Failed to fetch') || error.message?.includes('NetworkError')) {
        throw new Error(`Cannot connect to backend at ${BACKEND_URL}. Make sure backend is running.`);
      }
      throw error;
    }
  }

  /**
   * Get the appropriate endpoint path for a file category
   */
  private getEndpointForCategory(category: string): string {
    const endpoints: Record<string, string> = {
      text: '/inscribe/text',
      image: '/inscribe/image',
      video: '/inscribe/video',
      audio: '/inscribe/audio',
      document: '/inscribe/document',
      code: '/inscribe/code',
      archive: '/inscribe/archive',
      general: '/inscribe',
    };

    return endpoints[category] || '/inscribe';
  }

  async submitSelfUploadBatch(payload: SelfUploadBatchRequest): Promise<SelfUploadBatchResponse> {
    const response = await fetch(`${BACKEND_URL}/uploads/self/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Self upload batch submission failed: ${error}`);
    }

    return response.json();
  }

  async getSelfUploadBatch(jobId: string): Promise<SelfUploadBatchResponse> {
    const response = await fetch(`${BACKEND_URL}/uploads/self/batches/${jobId}`);
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Self upload batch lookup failed: ${error}`);
    }
    return response.json();
  }

  async upsertSelfUploadRegistry(payload: {
    sessionPubkey: string
    payerPubkey: string
    fileExtension?: string
    sizeBytes?: number
    chunkCount?: number
    status?: string
    uploadMethod?: string
    finalizeSignature?: string
  }): Promise<void> {
    const response = await fetch(`${BACKEND_URL}/uploads/self/registry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Self upload registry upsert failed: ${error}`)
    }
  }

  /**
   * Download session data
   * Reconstructs and downloads the uploaded file
   */
  async downloadSession(sessionPubkey: string, callbacks?: DownloadProgressCallbacks): Promise<Blob> {
    const result = await this.downloadSessionWithMetadata(sessionPubkey, callbacks);
    return result.blob;
  }

  /**
   * Download session with metadata
   * Returns both file data and metadata
   */
  async downloadSessionWithMetadata(
    sessionPubkey: string,
    callbacks?: DownloadProgressCallbacks
  ): Promise<{
    blob: Blob;
    filename: string;
    extension: string;
    size: number;
  }> {
    const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const readProgressPayload = async (response: Response) => {
      try {
        return await response.json();
      } catch (error) {
        try {
          return await response.text();
        } catch (innerError) {
          return null;
        }
      }
    };
    const toNumber = (value: unknown) => {
      if (typeof value === 'number') return value;
      if (typeof value === 'string') {
        const parsed = Number.parseFloat(value);
        return Number.isFinite(parsed) ? parsed : null;
      }
      return null;
    };
    const startedAt = Date.now();
    const maxWaitMs = 5 * 60 * 1000;

    let response = await fetch(`${BACKEND_URL}/sessions/${sessionPubkey}/download`);

    while (response.status === 202) {
      const retryAfter = response.headers.get('Retry-After');
      const retrySeconds = Number.parseInt(retryAfter ?? '', 10);
      const delayMs = (Number.isFinite(retrySeconds) && retrySeconds > 0 ? retrySeconds : 5) * 1000;

      const progressPayload = await readProgressPayload(response);
      if (progressPayload && typeof progressPayload === 'object') {
        const rawPercent = (progressPayload as any).progress_percent ?? (progressPayload as any).percent;
        const rawEta = (progressPayload as any).eta_seconds ?? (progressPayload as any).etaSeconds ?? (progressPayload as any).eta;
        const percent = toNumber(rawPercent);
        const etaSeconds = toNumber(rawEta);
        if (percent !== null) {
          callbacks?.onProgress?.(percent, etaSeconds);
        }
      }

      if (Date.now() - startedAt + delayMs > maxWaitMs) {
        const errorText =
          typeof progressPayload === 'string'
            ? progressPayload
            : progressPayload
              ? JSON.stringify(progressPayload)
              : '';
        throw new Error(`Download queued too long: ${errorText}`);
      }

      await sleep(delayMs);
      response = await fetch(`${BACKEND_URL}/sessions/${sessionPubkey}/download`);
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = errorText;
      try {
        const parsed = JSON.parse(errorText);
        if (parsed && typeof parsed.error === 'string') {
          errorMessage = parsed.error;
        }
      } catch (parseError) {
        // Ignore JSON parsing errors and fall back to raw text.
      }

      if (errorMessage.includes('replay completed but file missing')) {
        throw new Error(
          'Replay (jetstreamer) could not reconstruct this file - a chunk is missing.'
        );
      }

      throw new Error(`Download failed: ${errorMessage}`);
    }

    let blob = await response.blob();
    const extension = response.headers.get('X-File-Extension') || 'bin';
    const sizeStr = response.headers.get('X-Original-Size') || '0';
    const size = Number.parseInt(sizeStr, 10) || blob.size || 0;
    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
    const filename = filenameMatch?.[1] ?? `session_${sessionPubkey.substring(0, 8)}.${extension}`;

    // For text files, check if content is base64 and decode if necessary
    if (extension === 'txt' || extension === 'md' || extension === 'json' || extension === 'xml') {
      const text = await blob.text();

      // Check if it looks like base64 (only contains base64 chars and is reasonably long)
      const base64Regex = /^[A-Za-z0-9+/]+=*$/;
      if (text.length > 20 && base64Regex.test(text.trim())) {
        try {
          // Try to decode as base64
          const decoded = atob(text.trim());
          // Check if decoded text looks like valid UTF-8 text
          if (decoded.length > 0 && decoded.length < text.length) {
            console.log('📝 Decoded base64 text file');
            blob = new Blob([decoded], { type: 'text/plain' });
          }
        } catch (e) {
          // Not valid base64, use original
          console.log('📝 Text file is not base64 encoded');
        }
      }
    }

    return { blob, filename, extension, size };
  }

  /**
   * Peek file type without downloading full file
   * Only fetches first few chunks to determine file type
   */
  async peekFileType(sessionPubkey: string): Promise<{ fileExtension: string; metadata: any }> {
    const response = await fetch(`${BACKEND_URL}/sessions/${sessionPubkey}/peek`);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Peek failed: ${error}`);
    }

    return response.json();
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{ status: string; rpc_status: boolean }> {
    const response = await fetch(`${BACKEND_URL}/health`);
    if (!response.ok) throw new Error('Health check failed');
    return response.json();
  }
}

export const apiClientV2 = new ApiClientV2();
export default apiClientV2;
