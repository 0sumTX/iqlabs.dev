import { Frame } from 'react95'
// import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
// import { Button, GroupBox, WindowHeader } from 'react95'
// import { toast } from 'sonner'
// import apiClientV2 from '@/lib/api-client-v2'
// import sounds from '@/lib/soundEffects'
// import { useAuth } from '@/components/providers/auth-provider'
// import { AuthModal } from '@/components/account/auth-modal'
// import { EmptyState } from '../components/empty-state'
// import { NetshellIcon113 } from 'react-old-icons'

// const CACHE_KEY_PREFIX = 'iq_inbox_cache'
// type InboxCache = {
//   inboxPda?: string
//   signatures?: string[]
//   lastFetched?: number | null
// }

export function InboxTab() {
  const inboxText = String.raw`   ░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                 ░░░░░░░░░░░░░░░░░      
   ░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░      
░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░████████████████████████████████████████░░░███████████████████████████████████████████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░██████████████░░░░░░░░░░░░░░░░░░████████░░░███████████████████████████████████████████████████████░░████████░░░░░░░░░░░░░░░░░░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░░░░░░░░░░░░░░░░░░░░██████████████████░░████████░                ░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████░                ░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████░                ░██████████████░ ░░░░░░░░░░░░░░░░░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████░                ░██████████████░░███████████████████████████████░░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░░░░░░░░░░░░░░░░░░░░██████████████████░░████████░                ░██████████████░░███████████████████████████░░░░     
░███████████████░ ░██████████████░                ░████████░░░██████████████████████████████████████████████████████░ ░████████░                ░██████████████░░█████████████████████████░░         
░███████████████░ ░██████████████░                ░████████░░░██████████████████████████████████████████████████░░░░░░█████████░                ░██████████████░░█████████████████████████░░░░       
░███████████████░ ░██████████████░                ░████████░░░███████████████████████████████████████████████░░░░░░████████████░                ░██████████████░░█████████████████████████████░░░    
░███████████████░ ░██████████████░                ░████████░░░██████████████████████████████████████████████░░  ░██████████████░                ░██████████████░░░███████████████████████████████░   
░███████████████░ ░██████████████░                ░████████░░░████████████████████████████████████████████████░░░░░░███████████░                ░██████████████░ ░░░░░░░░░░░░░░░░░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░████████████████████████████████████████████████████░░░░░████████░                ░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░███████████████████████████████████████████████████████░░████████░                ░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░░░░░░░░░░░░░░░░░░░░██████████████████░░████████░░░░░░░░░░░░░░░░░░██████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████████████████████████████████████░                 ░███████████████░   
░███████████████░ ░██████████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████████████████████████████████████░                 ░██████████████░░   
░███████████████░  ░░░███████████░                ░████████░░░█████████████████░                  ░██████████████████░░████████████████████████████████████░░░░░░                ░███████████░░░░    
░███████████████░     ░░░░███████░                ░███████░░ ░█████████████████░░░░░░░░░░░░░░░░░░░░██████████████████░░░████████████████████████████████░░░░░░██░                ░███████░░░░        
░███████████████░         ░░░░███░                ░███░░░░   ░███████████████████████████████████████████████████████░  ░░░░████████████████████████░░░░  ░░████░                ░████░░░            
░░░░░░░░░░░░░░░░░             ░░░░░               ░░░░░      ░███████████████████████████████████████████████████████░      ░░░██████████████████░░░         ░░░░                ░░░░░               
                                ░                ░          ░░░░█████████████████████████████████████████████████░░░          ░░░░░░░░░░░░░░░░░░               ░                                    
                                                                ░░░░██████████████████████████████████████████░░░░                                                                                   
                                                                    ░░░░██████████████████████████████████░░░░                                                                                       
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    ░░░░████████████████████████████░░░░    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    
░██████████████████████████████████████████████████████████████████████░░░░█████████████████████████████░░░██████████████████████████████████████████████████████████████████████████████████████░   
░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    
░████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
                                                                                                                                                                                                   `
  // Functional inbox flow temporarily disabled; retain for quick restore.
  /*
  const auth = useAuth()
  const [inboxPda, setInboxPda] = useState<string | null>(null)
  const [signatures, setSignatures] = useState<string[]>([])
  const [loadingSignatures, setLoadingSignatures] = useState(false)
  const [checkingInbox, setCheckingInbox] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [hasFetched, setHasFetched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const checkingInboxRef = useRef(false)

  const cacheKey = useMemo(() => {
    const userKey = auth.user?.id || 'guest'
    return `${CACHE_KEY_PREFIX}:${userKey}`
  }, [auth.user?.id])

  const loadCache = useCallback((): InboxCache | null => {
    if (!cacheKey || typeof window === 'undefined') return null
    try {
      const raw = window.localStorage.getItem(cacheKey)
      if (!raw) return null
      return JSON.parse(raw) as InboxCache
    } catch {
      return null
    }
  }, [cacheKey])

  const saveCache = useCallback((next: InboxCache) => {
    if (!cacheKey || typeof window === 'undefined') return
    try {
      window.localStorage.setItem(cacheKey, JSON.stringify(next))
    } catch {
      // ignore storage failures
    }
  }, [cacheKey])

  const fetchSignatures = useCallback(async (pda: string) => {
    if (!auth.isAuthenticated) {
      setAuthMode('login')
      setAuthModalOpen(true)
      return []
    }

    setLoadingSignatures(true)
    setError(null)

    try {
      const list = await apiClientV2.listInboxSignatures(pda)
      setSignatures(list)
      setHasFetched(true)
      saveCache({ inboxPda: pda, signatures: list, lastFetched: Date.now() })
      return list
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load inbox signatures'
      setError(message)
      toast.error(message)
      setHasFetched(true)
      return []
    } finally {
      setLoadingSignatures(false)
    }
  }, [auth.isAuthenticated, saveCache])

  const checkInbox = useCallback(async () => {
    if (!auth.isAuthenticated || checkingInboxRef.current) return

    checkingInboxRef.current = true
    setCheckingInbox(true)
    setError(null)

    try {
      const status = await apiClientV2.getInboxStatus()
      if (status?.inboxPda) {
        setInboxPda(status.inboxPda)
        saveCache({ inboxPda: status.inboxPda, signatures: [], lastFetched: null })
      } else {
        setInboxPda(null)
        setHasFetched(false)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to check inbox'
      setError(message)
    } finally {
      checkingInboxRef.current = false
      setCheckingInbox(false)
    }
  }, [auth.isAuthenticated, saveCache])

  const handleInitInbox = useCallback(async () => {
    if (initializing || checkingInbox) return
    sounds.click()

    if (!auth.isAuthenticated) {
      setAuthMode('login')
      setAuthModalOpen(true)
      return
    }

    setInitializing(true)
    setError(null)

    try {
      const result = await apiClientV2.initInbox()
      if (!result.inboxPda) {
        throw new Error('Missing inbox PDA from server response')
      }
      setInboxPda(result.inboxPda)
      setHasFetched(false)
      saveCache({ inboxPda: result.inboxPda, signatures: [], lastFetched: null })
      await fetchSignatures(result.inboxPda)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to initialize inbox'
      setError(message)
      toast.error(message)
    } finally {
      setInitializing(false)
    }
  }, [auth.isAuthenticated, checkingInbox, fetchSignatures, initializing, saveCache])

  const handleRefresh = useCallback(() => {
    if (!inboxPda) return
    sounds.click()
    void fetchSignatures(inboxPda)
  }, [fetchSignatures, inboxPda])

  useEffect(() => {
    if (!auth.isAuthenticated) {
      setInboxPda(null)
      setSignatures([])
      setHasFetched(false)
      setError(null)
      return
    }

    const cached = loadCache()
    if (cached?.inboxPda) {
      setInboxPda(cached.inboxPda)
    }
    if (Array.isArray(cached?.signatures)) {
      setSignatures(cached.signatures)
      setHasFetched(true)
    }

    if (!cached?.inboxPda) {
      void checkInbox()
    }
  }, [auth.isAuthenticated, checkInbox, loadCache])

  useEffect(() => {
    if (!auth.isAuthenticated || !inboxPda || hasFetched || loadingSignatures || checkingInbox) {
      return
    }

    void fetchSignatures(inboxPda)
  }, [auth.isAuthenticated, checkingInbox, fetchSignatures, hasFetched, inboxPda, loadingSignatures])

  if (!inboxPda) {
    return (
      <div className="flex flex-col gap-4 p-6">
        {checkingInbox && (
          <Frame variant="well" className="p-2" style={{ color: '#d1ffd1' }}>
            Checking inbox...
          </Frame>
        )}
        {error && (
          <Frame variant="well" className="p-2" style={{ color: '#ff9b9b' }}>
            {error}
          </Frame>
        )}
        <EmptyState
          menu="inbox"
          icon={<pre className={"ascii-font"}
            style={{
              whiteSpace: 'pre',
              height: 'auto',
              marginTop: 10,
              fontSize: 'clamp(2px, 0.8vw, 5px)',
              color: '#2fff2f',
              position: 'relative',
              overflow: 'auto',
              maxWidth: '100%',
            }}
          >
                        {inboxText}
                      </pre>}
          title="NO_INBOX_FOUND"
          description="No inbox was found. Please initialize an inbox."
          actionLabel={initializing ? 'Initializing...' : 'Initialize inbox'}
          onAction={handleInitInbox}
          actionVariant="default"
        />
        <AuthModal
          open={authModalOpen}
          mode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onModeChange={setAuthMode}
        />
      </div>
    )
  }

  if (loadingSignatures && signatures.length === 0) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <WindowHeader className="text-xl" style={{ fontFamily: "'bitArray-A2', monospace" }}>
          &gt; INBOX
        </WindowHeader>
        <Frame
          variant="well"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3"
          style={{ backgroundColor: 'rgba(0,0,0,0.65)', color: '#d1ffd1' }}
        >
          <div className="text-xs sm:text-sm" style={{ fontFamily: "'bitArray-A2', monospace" }}>
            INBOX_PDA: {inboxPda}
          </div>
          <Button disabled>
            Refreshing…
          </Button>
        </Frame>
        <Frame variant="well" className="p-2" style={{ color: '#d1ffd1' }}>
          Loading inbox signatures...
        </Frame>
        <AuthModal
          open={authModalOpen}
          mode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onModeChange={setAuthMode}
        />
      </div>
    )
  }

  if (signatures.length === 0 && !loadingSignatures) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <WindowHeader className="text-xl" style={{ fontFamily: "'bitArray-A2', monospace" }}>
          &gt; INBOX
        </WindowHeader>
        <Frame
          variant="well"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3"
          style={{ backgroundColor: 'rgba(0,0,0,0.65)', color: '#d1ffd1' }}
        >
          <div className="text-xs sm:text-sm" style={{ fontFamily: "'bitArray-A2', monospace" }}>
            INBOX_PDA: {inboxPda}
          </div>
          <Button onClick={handleRefresh} disabled={loadingSignatures}>
            {loadingSignatures ? 'Refreshing…' : 'Refresh Inbox'}
          </Button>
        </Frame>
        {error && (
          <Frame variant="well" className="p-2" style={{ color: '#ff9b9b' }}>
            {error}
          </Frame>
        )}
        <EmptyState
          menu="inbox"
          icon={<pre className={"ascii-font"}
            style={{
              whiteSpace: 'pre',
              height: 'auto',
              marginTop: 10,
              fontSize: 'clamp(2px, 0.8vw, 5px)',
              color: '#2fff2f',
              position: 'relative',
              overflow: 'auto',
              maxWidth: '100%',
            }}
          >
                          {inboxText}
                        </pre>}
          title="NO_MESSAGES_YET"
          description="Your inbox is empty."
          actionLabel="Refresh inbox"
          onAction={handleRefresh}
          actionVariant="default"
        />
        <AuthModal
          open={authModalOpen}
          mode={authMode}
          onClose={() => setAuthModalOpen(false)}
          onModeChange={setAuthMode}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      <WindowHeader className="text-xl" style={{ fontFamily: "'bitArray-A2', monospace" }}>
        &gt; INBOX
      </WindowHeader>
      <Frame
        variant="well"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3"
        style={{ backgroundColor: 'rgba(0,0,0,0.65)', color: '#d1ffd1' }}
      >
        <div className="text-xs sm:text-sm" style={{ fontFamily: "'bitArray-A2', monospace" }}>
          INBOX_PDA: {inboxPda}
        </div>
        <Button onClick={handleRefresh} disabled={loadingSignatures}>
          {loadingSignatures ? 'Refreshing…' : 'Refresh Inbox'}
        </Button>
      </Frame>
      {error && (
        <Frame variant="well" className="p-2" style={{ color: '#ff9b9b' }}>
          {error}
        </Frame>
      )}
      <GroupBox label="inbox" className="p-4" style={{ fontFamily: "'bitArray-A2', monospace" }}>
        <div className="text-xs sm:text-sm mb-2 opacity-70" style={{ color: '#d1ffd1' }}>
          INBOX_MESSAGES:
        </div>
        <div className="p-3 sm:p-4" style={{ background: 'rgba(209, 255, 209, 0.05)', border: '1px solid rgba(209, 255, 209, 0.3)' }}>
          <span
            className="text-xs block mb-4 opacity-60"
            style={{ color: '#d1ffd1', fontSize: 'clamp(11px, 2vw, 14px)' }}
          >
            Latest inbox signatures
          </span>
          <div className="space-y-2">
            {signatures.map((signature, index) => (
              <div
                key={signature}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-2 sm:p-3 bg-black border border-[#a1ffa1] rounded-none hover:bg-[rgba(0,255,0,0.05)] transition-colors gap-2"
              >
                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 overflow-hidden">
                  <span
                    className="text-xs sm:text-sm font-mono flex-shrink-0"
                    style={{ color: '#d1ffd1', opacity: 0.5, fontSize: 'clamp(10px, 2vw, 14px)' }}
                  >
                    #{index + 1}
                  </span>
                  <span
                    className="text-xs px-1 sm:px-2 py-1 border border-[#a1ffa1] bg-[rgba(0,255,0,0.1)] flex-shrink-0"
                    style={{ color: '#d1ffd1', fontSize: 'clamp(8px, 1.5vw, 12px)' }}
                  >
                    INBOX
                  </span>
                  <span
                    className="text-xs sm:text-sm font-mono truncate"
                    style={{ color: '#d1ffd1', fontSize: 'clamp(10px, 2vw, 16px)' }}
                  >
                    {signature}
                  </span>
                </div>

                <div className="flex items-center gap-1 sm:gap-2 sm:ml-3 flex-shrink-0">
                  <button
                    onClick={() => navigator.clipboard.writeText(signature)}
                    className="p-1 sm:p-2 hover:bg-[rgba(0,255,0,0.1)] transition-colors"
                    title="Copy signature"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <rect x="2" y="2" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
                      <rect x="4" y="4" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
                    </svg>
                  </button>
                  <a
                    href={`https://solscan.io/tx/${signature}`}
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
                </div>
              </div>
            ))}
          </div>
        </div>
      </GroupBox>

      <AuthModal
        open={authModalOpen}
        mode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onModeChange={setAuthMode}
      />
    </div>
  )
  */
  return (
    <div className="flex flex-col items-center gap-4 p-6">
      <pre
        className="ascii-font"
        style={{
          whiteSpace: 'pre',
          height: 'auto',
          marginTop: 10,
          fontSize: 'clamp(2px, 0.8vw, 5px)',
          color: '#2fff2f',
          position: 'relative',
          overflow: 'auto',
          maxWidth: '100%',
        }}
      >
        {inboxText}
      </pre>
      <Frame
        variant="well"
        className="p-2 text-center"
        style={{ color: '#d1ffd1', backgroundColor: '#000000' }}
      >
        Coming soon.
      </Frame>
    </div>
  )
}
