import { Connection, Transaction, PublicKey, ComputeBudgetProgram, SignatureResult } from '@solana/web3.js';
import { WalletContextState } from '@solana/wallet-adapter-react';
import type { Buffer } from 'buffer';
import pako from 'pako';
import apiClientV2, { SignatureConfirmationRecord } from '@/lib/api-client-v2';

export const UPLOAD_CANCELLED = 'UPLOAD_CANCELLED';

class WebsocketConfirmationTimeoutError extends Error {
  public readonly code = 'WS_TIMEOUT';
  constructor(public readonly signature: string, public readonly timeoutMs: number) {
    super(`Websocket confirmation timed out for ${signature}`);
    this.name = 'WebsocketConfirmationTimeoutError';
  }
}

const WS_CONFIRM_TIMEOUT_MS = 30_000;

const FRONTEND_WS_ENDPOINT = (() => {
  try {
    const value = (import.meta as any)?.env?.VITE_SOLANA_WS;
    return typeof value === 'string' ? value.trim() : '';
  } catch (err) {
    return '';
  }
})();

class WebsocketUnavailableError extends Error {
  public readonly code = 'WS_NOT_AVAILABLE';
  constructor(message: string = 'Websocket confirmation unavailable') {
    super(message);
    this.name = 'WebsocketUnavailableError';
  }
}

class BackendConfirmationUnavailableError extends Error {
  public readonly code = 'BACKEND_CONFIRMATION_UNAVAILABLE';
  constructor(message: string = 'Backend confirmation unavailable') {
    super(message);
    this.name = 'BackendConfirmationUnavailableError';
  }
}

const BACKEND_CONFIRM_POLL_INTERVAL_MS = 450;
const BACKEND_CONFIRM_LOG_INTERVAL = 6;

let websocketDisabled = !FRONTEND_WS_ENDPOINT;
let websocketDisableLogged = websocketDisabled;

const shouldDisableWebsocket = (error: unknown): boolean => {
  const message = typeof error === 'object' && error && 'message' in error
    ? String((error as any).message ?? '')
    : typeof error === 'string'
      ? error
      : '';

  if (!message) return false;

  return /403|401|forbidden|socket not ready|Server sent no subprotocol|ECONN|EAI_AGAIN|ENOTFOUND|handshake/i.test(
    message
  );
};

const disableWebsocket = (connection: Connection) => {
  if (websocketDisabled) return;
  websocketDisabled = true;
  try {
    const rpcSocket = (connection as any)?._rpcWebSocket;
    if (rpcSocket && typeof rpcSocket.close === 'function') {
      rpcSocket.close();
    }
  } catch (closeError) {
    console.warn('[Upload] Failed to close websocket client cleanly', closeError);
  }
};

async function waitForSignatureWebsocket(
  connection: Connection,
  signature: string,
  shouldAbort?: () => boolean,
  timeoutMs: number = WS_CONFIRM_TIMEOUT_MS,
): Promise<void> {
  if (websocketDisabled) {
    throw new WebsocketUnavailableError();
  }

  if (shouldAbort?.()) {
    throw new Error(UPLOAD_CANCELLED);
  }

  let subscriptionId: number | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  let abortInterval: ReturnType<typeof setInterval> | null = null;
  let settled = false;

  const cleanup = () => {
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }
    if (abortInterval !== null) {
      clearInterval(abortInterval);
      abortInterval = null;
    }
    if (subscriptionId !== null) {
      connection.removeSignatureListener(subscriptionId).catch(() => {});
      subscriptionId = null;
    }
  };

  return new Promise<void>((resolve, reject) => {
    const safeResolve = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const safeReject = (error: Error) => {
      if (settled) return;
      settled = true;
      if (!(error instanceof WebsocketUnavailableError) && shouldDisableWebsocket(error)) {
        disableWebsocket(connection);
        error = new WebsocketUnavailableError(error.message);
      }
      cleanup();
      reject(error);
    };

    const handleResult = (result: SignatureResult) => {
      if (result.err) {
        safeReject(new Error(`Transaction failed: ${JSON.stringify(result.err)}`));
      } else {
        safeResolve();
      }
    };

    const subscribe = async () => {
      try {
        subscriptionId = await connection.onSignatureWithOptions(
          signature,
          (result: SignatureResult) => handleResult(result),
          { commitment: 'confirmed', resubscribe: false }
        );

        if (shouldAbort?.()) {
          safeReject(new Error(UPLOAD_CANCELLED));
        }
      } catch (error: any) {
        if (shouldDisableWebsocket(error)) {
          disableWebsocket(connection);
          safeReject(new WebsocketUnavailableError(error?.message ?? String(error)));
          return;
        }
        safeReject(error instanceof Error ? error : new Error(String(error)));
      }
    };

    timeoutHandle = setTimeout(() => {
      safeReject(new WebsocketConfirmationTimeoutError(signature, timeoutMs));
    }, timeoutMs);

    if (timeoutHandle !== null) {
      const maybeUnref = timeoutHandle as unknown as { unref?: () => void };
      if (typeof maybeUnref?.unref === 'function') {
        maybeUnref.unref();
      }
    }

    if (shouldAbort) {
      abortInterval = setInterval(() => {
        if (settled) return;
        if (shouldAbort()) {
          safeReject(new Error(UPLOAD_CANCELLED));
        }
      }, 200);

      if (abortInterval !== null) {
        const maybeUnref = abortInterval as unknown as { unref?: () => void };
        if (typeof maybeUnref?.unref === 'function') {
          maybeUnref.unref();
        }
      }
    }

    subscribe();
  });
}

export interface PriorityConfig {
  enabled: boolean;
  microLamports: number;
  computeUnitLimit: number;
}

// Retry wrapper for RPC calls that handles 429 rate limits gracefully
async function withRetry<T>(
  fn: () => Promise<T>,
  addLog: (msg: string) => void,
  maxRetries: number = 3
): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const is429 = error?.message?.includes('429') || error?.status === 429;

      if (is429 && attempt < maxRetries - 1) {
        const delay = 500 * (attempt + 1); // Exponential backoff: 500ms, 1000ms, 1500ms
        addLog(`⏳ Rate limit reached. Retrying in ${delay}ms... (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      // If 429 and out of retries, wait longer and try one more time
      if (is429 && attempt === maxRetries - 1) {
        addLog(`⏳ Rate limit persists after ${maxRetries} attempts. Waiting 2s and retrying...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
        try {
          return await fn();
        } catch (finalError: any) {
          addLog(`❌ Rate limit still persists. Skipping this operation.`);
          throw finalError;
        }
      }

      // If not 429, throw immediately
      throw error;
    }
  }
  throw lastError;
}

// Reconstruct transaction from API JSON response
export function reconstructTransaction(txData: any, priorityConfig: PriorityConfig): Transaction {
  const transaction = new Transaction();

  if (txData.feePayer) {
    transaction.feePayer = new PublicKey(txData.feePayer);
  }

  if (txData.instructions && Array.isArray(txData.instructions)) {
    txData.instructions.forEach((instrData: any) => {
      const data = Array.isArray(instrData.data)
        ? new Uint8Array(instrData.data)
        : new Uint8Array();

      const keys = instrData.keys.map((key: any) => ({
        pubkey: new PublicKey(key.pubkey),
        isSigner: key.isSigner,
        isWritable: key.isWritable
      }));

      const instruction = {
        programId: new PublicKey(instrData.programId),
        keys,
        data: Buffer.from(data)
      };

      transaction.add(instruction as any);
    });
  }

  applyPriorityInstructions(transaction, priorityConfig);

  return transaction;
}

function applyPriorityInstructions(transaction: Transaction, priorityConfig: PriorityConfig) {
  if (!priorityConfig.enabled) return;

  const microLamports = Math.max(0, Math.floor(priorityConfig.microLamports || 0));
  const computeUnitLimit = Math.max(0, Math.floor(priorityConfig.computeUnitLimit || 0));

  if (microLamports <= 0 && computeUnitLimit <= 0) return;

  const hasExistingPriorityIx = transaction.instructions.some(ix =>
    ix.programId.equals(ComputeBudgetProgram.programId)
  );

  if (hasExistingPriorityIx) return;

  const computeBudgetIxs = [];

  if (computeUnitLimit > 0) {
    computeBudgetIxs.push(
      ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnitLimit })
    );
  }

  if (microLamports > 0) {
    computeBudgetIxs.push(
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports })
    );
  }

  if (computeBudgetIxs.length > 0) {
    transaction.instructions = [...computeBudgetIxs, ...transaction.instructions];
  }
}

interface BroadcastWithFallbackOptions {
  label?: string;
  skipPreflight?: boolean;
  maxRetries?: number;
  logSuccess?: boolean;
}

interface BroadcastOutcome {
  signature: string;
  durationMs?: number;
}

const toLabel = (label?: string) => label ?? 'transaction';

const toUint8Array = (payload: Uint8Array | ArrayBuffer | Buffer): Uint8Array => {
  if (payload instanceof Uint8Array) {
    return payload;
  }
  return new Uint8Array(payload as ArrayBufferLike);
};

export async function broadcastSignedPayload(
  serialized: Uint8Array | ArrayBuffer | Buffer,
  connection: Connection,
  addLog: (msg: string) => void,
  options: BroadcastWithFallbackOptions = {}
): Promise<BroadcastOutcome> {
  const {
    label,
    skipPreflight = true,
    maxRetries,
    logSuccess = false,
  } = options;

  const payload = toUint8Array(serialized);
  const labelText = toLabel(label);

  const startedAt = Date.now();
  const signature = await withRetry(
    () => connection.sendRawTransaction(payload, {
      skipPreflight,
      maxRetries,
      ...(skipPreflight ? {} : { preflightCommitment: 'confirmed' as const }),
    }),
    addLog
  );

  if (logSuccess) {
    const durationMs = Date.now() - startedAt;
    const latency = durationMs > 0 ? ` (${durationMs}ms)` : '';
    addLog(`[RPC] ${labelText}: broadcast via RPC${latency}`);
  }

  return {
    signature,
    durationMs: Date.now() - startedAt,
  };
}

// Sign and send transaction with wallet
export async function signAndSendTransaction(
  transaction: Transaction,
  wallet: WalletContextState,
  connection: Connection,
  addLog: (msg: string) => void,
  options: {
    label?: string;
    logSuccess?: boolean;
    skipPreflight?: boolean;
  } = {}
): Promise<string> {
  if (!wallet.publicKey || !wallet.signTransaction) {
    throw new Error('Wallet not connected');
  }

  const labelText = toLabel(options.label);

  // Get fresh blockhash with commitment
  const { blockhash } = await connection.getLatestBlockhash('finalized');
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = wallet.publicKey;

  // Sign transaction
  addLog('✍️ Signing transaction...');
  const signed = await wallet.signTransaction(transaction);
  addLog('✅ Transaction signed');

  // Send transaction with preflight enabled for better error messages
  addLog('📡 Broadcasting transaction...');
  const outcome = await broadcastSignedPayload(
    signed.serialize(),
    connection,
    addLog,
    {
      label: labelText,
      skipPreflight: options.skipPreflight ?? true,
      maxRetries: 3,
      logSuccess: options.logSuccess ?? false,
    }
  );

  const latencySuffix = outcome.durationMs !== undefined ? ` (${outcome.durationMs}ms)` : '';
  addLog(
    `[BROADCAST] ${labelText}: ${outcome.signature} via RPC${latencySuffix}`
  );

  return outcome.signature;
}

// Batch sign transactions
export async function batchSignTransactions(
  transactions: Transaction[],
  wallet: WalletContextState,
  connection: Connection,
  addLog: (msg: string) => void
): Promise<Transaction[]> {
  if (!wallet.publicKey || !wallet.signAllTransactions) {
    throw new Error('Wallet not connected or does not support batch signing');
  }

  // Get fresh blockhash (no retry wrapper - matches old frontend)
  const { blockhash } = await connection.getLatestBlockhash();

  // Set blockhash and fee payer for all transactions
  transactions.forEach(tx => {
    tx.recentBlockhash = blockhash;
    tx.feePayer = wallet.publicKey!;
  });

  addLog(`✍️ Batch signing ${transactions.length} transactions...`);

  // Sign all transactions
  const signedTxs = await wallet.signAllTransactions(transactions);

  addLog(`✅ Signed ${signedTxs.length} transactions`);

  return signedTxs;
}

// Confirm transaction with better timeout handling
async function confirmTransactionViaBackend(
  signature: string,
  addLog: (msg: string) => void,
  maxRetries: number,
  shouldAbort?: () => boolean
): Promise<void> {
  let request: SignatureConfirmationRecord;
  try {
    request = await apiClientV2.requestSignatureConfirmation({
      signature,
      commitment: 'confirmed',
      timeoutSeconds: Math.max(5, maxRetries),
    });
  } catch (error: any) {
    const err = new BackendConfirmationUnavailableError(error?.message || 'Unable to reach confirmation backend');
    throw err;
  }

  addLog('🔁 Backend confirmation started');

  let snapshot: SignatureConfirmationRecord = request;
  let attempts = 0;

  while (snapshot.status === 'pending') {
    if (shouldAbort?.()) {
      try {
        await apiClientV2.cancelSignatureConfirmation(snapshot.token);
      } catch (cancelError) {
        console.warn('[Confirm] Failed to cancel backend confirmation', cancelError);
      }
      throw new Error(UPLOAD_CANCELLED);
    }

    await new Promise(resolve => setTimeout(resolve, BACKEND_CONFIRM_POLL_INTERVAL_MS));
    attempts += 1;

    if (attempts % BACKEND_CONFIRM_LOG_INTERVAL === 0) {
      addLog(`   Backend pending (${snapshot.confirmationStatus ?? 'processing'})...`);
    }

    try {
      snapshot = await apiClientV2.getSignatureConfirmation(snapshot.token);
    } catch (error: any) {
      try {
        await apiClientV2.cancelSignatureConfirmation(snapshot.token);
      } catch (cancelError) {
        console.warn('[Confirm] Failed to cancel backend confirmation after fetch error', cancelError);
      }
      const err = new BackendConfirmationUnavailableError(error?.message || 'Backend confirmation polling failed');
      throw err;
    }
  }

  if (snapshot.status === 'confirmed') {
    addLog(`✅ Confirmed: ${signature.substring(0, 8)}...`);
    return;
  }

  if (snapshot.status === 'failed') {
    const detail = snapshot.error ? `: ${snapshot.error}` : '';
    throw new Error(`Transaction failed${detail}`);
  }

  if (snapshot.status === 'timeout') {
    throw new Error('Transaction confirmation timeout');
  }

  if (snapshot.status === 'cancelled') {
    throw new Error(UPLOAD_CANCELLED);
  }

  throw new BackendConfirmationUnavailableError(`Unexpected status: ${snapshot.status}`);
}

async function confirmTransactionWithConnection(
  signature: string,
  connection: Connection,
  addLog: (msg: string) => void,
  maxRetries: number = 60,  // Increased to 60 seconds
  shouldAbort?: () => boolean
): Promise<void> {
  try {
    await waitForSignatureWebsocket(connection, signature, shouldAbort);
    addLog(`✅ Confirmed: ${signature.substring(0, 8)}...`);
    return;
  } catch (error: any) {
    if (error?.message === UPLOAD_CANCELLED) {
      throw error;
    }

    if (error?.message?.startsWith('Transaction failed:')) {
      throw error;
    }

    if (error instanceof WebsocketConfirmationTimeoutError || error?.code === 'WS_TIMEOUT') {
      addLog('[WARN] Websocket confirmation timeout – falling back to RPC polling');
    } else if (error instanceof WebsocketUnavailableError || error?.code === 'WS_NOT_AVAILABLE') {
      if (!websocketDisableLogged) {
        addLog('[INFO] Websocket confirmations unavailable – using RPC polling');
        websocketDisableLogged = true;
      }
    } else {
      const detail = error?.message ?? String(error ?? 'unknown error');
      addLog(`[WARN] Websocket confirmation failed (${detail}). Falling back to RPC polling`);
    }
  }

  for (let i = 0; i < maxRetries; i++) {
    if (shouldAbort?.()) {
      throw new Error(UPLOAD_CANCELLED);
    }
    try {
      // Get signature status
      const status = await connection.getSignatureStatus(signature);

      // Log status for debugging
      if (status.value?.confirmationStatus) {
        addLog(`   Check ${i + 1}: ${status.value.confirmationStatus}`);
      } else if (i % 5 === 0) {
        // Log every 5th check if no status yet
        addLog(`   Check ${i + 1}: transaction not found yet...`);
      }

      if (status.value?.confirmationStatus === 'confirmed' || status.value?.confirmationStatus === 'finalized') {
        addLog(`✅ Confirmed: ${signature.substring(0, 8)}...`);
        return;
      }

      if (status.value?.err) {
        throw new Error(`Transaction failed: ${JSON.stringify(status.value.err)}`);
      }

      if (shouldAbort?.()) {
        throw new Error(UPLOAD_CANCELLED);
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
    } catch (error: any) {
      // Don't throw on network errors, keep retrying
      if (error.message?.includes('Transaction failed:')) {
        throw error; // Throw actual transaction failures
      }
      if (shouldAbort?.()) {
        throw new Error(UPLOAD_CANCELLED);
      }
      if (i === maxRetries - 1) {
        throw error; // Only throw on last retry
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  throw new Error('Transaction confirmation timeout');
}

export async function confirmTransaction(
  signature: string,
  connection: Connection,
  addLog: (msg: string) => void,
  maxRetries: number = 60,
  shouldAbort?: () => boolean
): Promise<void> {
  try {
    await confirmTransactionViaBackend(signature, addLog, maxRetries, shouldAbort);
    return;
  } catch (error: any) {
    if (error?.message === UPLOAD_CANCELLED) {
      throw error;
    }

    if (error instanceof BackendConfirmationUnavailableError || error?.code === 'BACKEND_CONFIRMATION_UNAVAILABLE') {
      addLog('[WARN] Backend confirmation unavailable – using RPC fallback');
    } else {
      const detail = error?.message ?? String(error ?? 'unknown error');
      addLog(`[WARN] Backend confirmation error (${detail}). Falling back to RPC`);
    }
  }

  await confirmTransactionWithConnection(signature, connection, addLog, maxRetries, shouldAbort);
}

// Compress data with pako
export function compressData(data: Uint8Array): { compressed: Uint8Array; saved: boolean } {
  if (data.length < 600) {
    return { compressed: data, saved: false };
  }

  const compressed = pako.deflateRaw(data, { level: 6 });

  // Check if compression is beneficial (accounting for base64 overhead)
  const compressedWithBase64 = Math.ceil((compressed.length + 6) * 4 / 3);
  const rawWithBase64 = Math.ceil((data.length + 6) * 4 / 3);

  if (compressedWithBase64 < rawWithBase64) {
    return { compressed, saved: true };
  }

  return { compressed: data, saved: false };
}

// File to base64
export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result as ArrayBuffer;
      const bytes = new Uint8Array(arrayBuffer);
      const binary = bytes.reduce((acc, byte) => acc + String.fromCharCode(byte), '');
      resolve(btoa(binary));
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}
