import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { AuthState, AuthUser } from '@/lib/auth-client-types'
import { authFetch, login, logout, refreshTokens, register } from '@/lib/auth-client'
import { getAuthState, subscribeAuthState } from '@/lib/auth-storage'

export type AuthStatus = 'unauthenticated' | 'authenticated' | 'loading'

export interface AuthContextValue {
  user: AuthUser | null
  accessToken: string | null
  status: AuthStatus
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<AuthState>
  register: (email: string, password: string) => Promise<AuthState>
  logout: () => Promise<void>
  refresh: () => Promise<AuthState>
  authFetch: typeof authFetch
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const initialState = useMemo(() => getAuthState(), [])
  const [state, setState] = useState<AuthState | null>(initialState)
  const [status, setStatus] = useState<AuthStatus>(initialState ? 'authenticated' : 'unauthenticated')

  useEffect(() => {
    const unsubscribe = subscribeAuthState(next => {
      setState(next)
      setStatus(next ? 'authenticated' : 'unauthenticated')
    })
    return unsubscribe
  }, [])

  const handleLogin = useCallback(async (email: string, password: string) => {
    setStatus('loading')
    try {
      const result = await login(email, password)
      setState(result)
      setStatus('authenticated')
      return result
    } catch (error) {
      setStatus(getAuthState() ? 'authenticated' : 'unauthenticated')
      throw error
    }
  }, [])

  const handleRegister = useCallback(async (email: string, password: string) => {
    setStatus('loading')
    try {
      const result = await register(email, password)
      setState(result)
      setStatus('authenticated')
      return result
    } catch (error) {
      setStatus(getAuthState() ? 'authenticated' : 'unauthenticated')
      throw error
    }
  }, [])

  const handleLogout = useCallback(async () => {
    setStatus('loading')
    await logout()
    setState(null)
    setStatus('unauthenticated')
  }, [])

  const handleRefresh = useCallback(async () => {
    setStatus('loading')
    try {
      const next = await refreshTokens()
      setState(next)
      setStatus('authenticated')
      return next
    } catch (error) {
      setStatus('unauthenticated')
      throw error
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    user: state?.user ?? null,
    accessToken: state?.accessToken ?? null,
    status,
    isAuthenticated: Boolean(state?.accessToken),
    login: handleLogin,
    register: handleRegister,
    logout: handleLogout,
    refresh: handleRefresh,
    authFetch,
  }), [state, status, handleLogin, handleRegister, handleLogout, handleRefresh])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
