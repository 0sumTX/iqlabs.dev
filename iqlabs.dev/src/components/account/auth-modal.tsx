import React, { useState } from 'react'
import { Frame, GroupBox, Button, WindowHeader, WindowContent } from 'react95'
import { useAuth } from '@/components/providers/auth-provider'

interface AuthModalProps {
  open: boolean
  mode: 'login' | 'register'
  onClose: () => void
  onModeChange: (mode: 'login' | 'register') => void
}

const LABEL_FONT = { fontFamily: "'bitArray-A2', monospace" }

export function AuthModal({ open, mode, onClose, onModeChange }: AuthModalProps) {
  const { login, register } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)

    const targetEmail = email.trim()
    const targetPassword = password.trim()

    if (!targetEmail || !targetPassword) {
      setError('Enter both email and password')
      setSubmitting(false)
      return
    }

    try {
      if (mode === 'login') {
        await login(targetEmail, targetPassword)
      } else {
        await register(targetEmail, targetPassword)
      }
      setEmail('')
      setPassword('')
      onClose()
    } catch (err: any) {
      const message = err?.message || (mode === 'login' ? 'Login failed' : 'Registration failed')
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  const toggleMode = () => {
    onModeChange(mode === 'login' ? 'register' : 'login')
    setError(null)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ backgroundColor: 'rgba(0, 0, 0, 0.75)' }}>
      <Frame className="max-w-md w-full mx-4" variant="window">
        <WindowHeader active>{mode === 'login' ? 'LOGIN' : 'REGISTER'}</WindowHeader>
        <WindowContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <GroupBox label="Email" style={LABEL_FONT}>
              <input
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                className="w-full p-2 border border-[#a1ffa1] bg-black text-[#d1ffd1]"
                style={LABEL_FONT}
                placeholder="user@example.com"
                disabled={submitting}
                required
              />
            </GroupBox>

            <GroupBox label="Password" style={LABEL_FONT}>
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="w-full p-2 border border-[#a1ffa1] bg-black text-[#d1ffd1]"
                style={LABEL_FONT}
                placeholder="At least 8 characters"
                disabled={submitting}
                required
              />
            </GroupBox>

            {error && (
              <div className="text-sm" style={{ ...LABEL_FONT, color: '#ff9e9e' }}>
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3" style={LABEL_FONT}>
              <Button type="button" onClick={toggleMode} disabled={submitting}>
                {mode === 'login' ? 'CREATE ACCOUNT' : 'HAVE AN ACCOUNT? LOGIN'}
              </Button>
              <div className="flex gap-3">
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'PLEASE WAIT...' : mode === 'login' ? 'LOGIN' : 'REGISTER'}
                </Button>
                <Button type="button" onClick={onClose} disabled={submitting}>
                  CANCEL
                </Button>
              </div>
            </div>
          </form>
        </WindowContent>
      </Frame>
    </div>
  )
}
