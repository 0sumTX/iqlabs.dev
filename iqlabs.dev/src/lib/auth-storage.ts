import type { AuthState } from './auth-client-types'

const STORAGE_KEY = 'iq-auth-state';

let cachedState: AuthState | null = null;
const listeners = new Set<(state: AuthState | null) => void>();

function safeParse(value: string | null): AuthState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as AuthState;
    if (parsed && typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return parsed;
    }
  } catch (error) {
    console.warn('[auth-storage] Failed to parse cached state', error);
  }
  return null;
}

function loadFromStorage(): AuthState | null {
  if (typeof window === 'undefined') return null;
  return safeParse(window.localStorage.getItem(STORAGE_KEY));
}

function persist(state: AuthState | null) {
  if (typeof window === 'undefined') return;
  if (state) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

function notify() {
  listeners.forEach(listener => {
    try {
      listener(cachedState);
    } catch (error) {
      console.error('[auth-storage] listener error', error);
    }
  });
}

export function getAuthState(): AuthState | null {
  if (cachedState) return cachedState;
  cachedState = loadFromStorage();
  return cachedState;
}

export function setAuthState(state: AuthState | null): void {
  cachedState = state;
  persist(state);
  notify();
}

export function clearAuthState(): void {
  setAuthState(null);
}

export function subscribeAuthState(listener: (state: AuthState | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY) return;
    cachedState = safeParse(event.newValue);
    notify();
  });
}
