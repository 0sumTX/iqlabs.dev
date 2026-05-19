import { AuthState, AuthUser } from './auth-client-types'
import { clearAuthState, getAuthState, setAuthState } from './auth-storage'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8080'
const AUTH_BASE = `${BACKEND_URL.replace(/\/+$/, '')}/auth`

type JsonRecord = Record<string, any>

let refreshPromise: Promise<AuthState> | null = null

function toAuthUser(payload: JsonRecord): AuthUser {
  return {
    id: String(payload.id),
    email: String(payload.email),
    createdAt: String(payload.created_at ?? payload.createdAt ?? ''),
    updatedAt: String(payload.updated_at ?? payload.updatedAt ?? ''),
    lastLoginAt: payload.last_login_at ?? payload.lastLoginAt ?? null,
  }
}

function toAuthState(payload: JsonRecord): AuthState {
  if (!payload) {
    throw new Error('Empty authentication payload')
  }

  const accessToken = String(payload.access_token ?? payload.accessToken ?? '')
  const refreshToken = String(payload.refresh_token ?? payload.refreshToken ?? '')
  const userPayload = payload.user ?? {}

  if (!accessToken || !refreshToken) {
    throw new Error('Authentication payload missing tokens')
  }

  return {
    accessToken,
    refreshToken,
    user: toAuthUser(userPayload),
  }
}

async function sendTokenRequest(endpoint: string, body: Record<string, unknown>): Promise<AuthState> {
  const response = await fetch(`${AUTH_BASE}/${endpoint}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  const raw = await parseJson(response)
  if (!response.ok) {
    const message = (raw as JsonRecord)?.detail ?? (raw as JsonRecord)?.error ?? response.statusText
    throw new Error(message || 'Authentication request failed')
  }

  const state = toAuthState(raw as JsonRecord)
  setAuthState(state)
  return state
}

async function parseJson(response: Response): Promise<JsonRecord | string | null> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export async function register(email: string, password: string): Promise<AuthState> {
  return sendTokenRequest('register', { email, password })
}

export async function login(email: string, password: string): Promise<AuthState> {
  return sendTokenRequest('login', { email, password })
}

export async function refreshTokens(): Promise<AuthState> {
  const current = getAuthState()
  if (!current?.refreshToken) {
    clearAuthState()
    throw new Error('No refresh token available')
  }

  if (!refreshPromise) {
    refreshPromise = sendTokenRequest('refresh', {
      refresh_token: current.refreshToken,
    }).catch(error => {
      clearAuthState()
      throw error
    }).finally(() => {
      refreshPromise = null
    })
  }

  return refreshPromise
}

export async function logout(): Promise<void> {
  const current = getAuthState()
  const refreshToken = current?.refreshToken
  clearAuthState()

  if (!refreshToken) {
    return
  }

  try {
    await fetch(`${AUTH_BASE}/logout/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
  } catch (error) {
    console.warn('[auth-client] Logout request failed', error)
  }
}

function mergeHeaders(initHeaders: HeadersInit | undefined, accessToken: string): Headers {
  const headers = new Headers(initHeaders ?? {})
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }
  return headers
}

async function retryWithRefresh(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  try {
    const refreshed = await refreshTokens()
    const headers = mergeHeaders(init.headers, refreshed.accessToken)
    return fetch(input, { ...init, headers })
  } catch (error) {
    throw error
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  { retryOnUnauthorized = true }: { retryOnUnauthorized?: boolean } = {}
): Promise<Response> {
  const state = getAuthState()
  if (!state?.accessToken) {
    throw new Error('Not authenticated')
  }

  const headers = mergeHeaders(init.headers, state.accessToken)
  const response = await fetch(input, { ...init, headers })

  if (response.status === 401 && retryOnUnauthorized) {
    try {
      const retryResponse = await retryWithRefresh(input, init)
      if (retryResponse.status !== 401) {
        return retryResponse
      }
    } catch (error) {
      throw error
    }
  }

  if (response.status === 401) {
    clearAuthState()
  }

  return response
}

export function getAccessToken(): string | null {
  return getAuthState()?.accessToken ?? null
}

export function isAuthenticated(): boolean {
  return Boolean(getAuthState()?.accessToken)
}
