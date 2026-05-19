import { createContext, useCallback, useContext, useRef, useState } from 'react'
import WalletConnectDialog from '@/components/ui/wallet-connect-dialog'

type WalletDialogOptions = {
  onConnected?: () => void
}

type WalletDialogContextValue = {
  openWalletDialog: (options?: WalletDialogOptions) => void
}

const WalletDialogContext = createContext<WalletDialogContextValue | undefined>(undefined)

export function WalletDialogProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const pendingRef = useRef<(() => void) | null>(null)

  const openWalletDialog = useCallback((options?: WalletDialogOptions) => {
    pendingRef.current = options?.onConnected ?? null
    setOpen(true)
  }, [])

  const handleClose = useCallback(() => {
    setOpen(false)
    pendingRef.current = null
  }, [])

  const handleConnected = useCallback(() => {
    pendingRef.current?.()
    pendingRef.current = null
    setOpen(false)
  }, [])

  return (
    <WalletDialogContext.Provider value={{ openWalletDialog }}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4">
          <WalletConnectDialog open onClose={handleClose} onConnected={handleConnected} />
        </div>
      )}
    </WalletDialogContext.Provider>
  )
}

export function useWalletDialog(): WalletDialogContextValue {
  const ctx = useContext(WalletDialogContext)
  if (!ctx) {
    throw new Error('useWalletDialog must be used within a WalletDialogProvider')
  }
  return ctx
}
