import { useMemo, useState, useEffect } from 'react'
import styled from 'styled-components'
import { useWallet } from '@solana/wallet-adapter-react'
import { Window, WindowHeader, WindowContent, Button, Cutout, Hourglass } from 'react95'

const DialogContainer = styled.div`
  width: min(520px, 95vw);
`

const StyledWindow = styled(Window)`
  min-width: min(520px, 95vw);
  background: #c0c0c0;
`

const StyledWindowContent = styled(WindowContent)`
  padding: 24px;
  background: #c0c0c0;
`

const StyledCutout = styled(Cutout)`
  background: #d8d8d8;
`

const WalletList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const WalletButton = styled(Button)`
  font-size: 1rem;
  padding: 10px 14px;
  justify-content: flex-start;
`

const CloseButton = styled(Button)`
  min-width: 22px !important;
  width: 22px !important;
  height: 22px !important;
  min-height: 22px !important;
  padding: 0 !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
  box-sizing: border-box;
`

const ErrorText = styled.div`
  color: #ff5555;
  font-size: 12px;
  margin-top: 8px;
`

type Props = {
  open: boolean
  onClose: () => void
  onConnected?: () => void
}

/**
 * Win95-styled wallet selection dialog.
 * (실제 오버레이는 부모에서 제공, 이 컴포넌트는 윈도우만 렌더)
 */
export default function WalletConnectDialog({ open, onClose, onConnected }: Props) {
  const { wallets, select, connect, connecting, connected, publicKey } = useWallet()
  const [error, setError] = useState<string | null>(null)
  const [notified, setNotified] = useState(false)

  // Deduplicate by adapter name
  const uniqueWallets = useMemo(() => {
    const seen = new Set<string>()
    return wallets.filter((w) => {
      const name = w.adapter.name || 'Unknown'
      if (seen.has(name)) return false
      seen.add(name)
      return true
    })
  }, [wallets])

  // 다이얼로그가 닫히면 단발 호출 플래그 리셋
  useEffect(() => {
    if (!open) setNotified(false)
  }, [open])

  // 실제 연결 완료되면(connected + publicKey) 단 한 번 onConnected 호출
  useEffect(() => {
    if (open && connected && publicKey && !notified) {
      setNotified(true)
      if (onConnected) onConnected()
      else onClose()
    }
  }, [open, connected, publicKey, notified, onConnected, onClose])

  if (!open) return null

  const handleConnect = async (adapterName: string) => {
    setError(null)
    try {
      await select(adapterName as any)
      await connect()

    } catch (e: any) {
      setError(e?.message || 'Failed to connect')
    }
  }

  return (
    <DialogContainer>
      <StyledWindow>
        <WindowHeader>
          <div style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-block', transform: 'translateY(-2px)' }}>[ connect_wallet.exe ]</span>
            <CloseButton
              onClick={onClose}
              aria-label="Close"
              style={{ transform: 'translate(-2px, -1px)' }}
            >
              <span className="close-icon" style={{ width: 12, height: 12, marginLeft: 0, marginTop: 0 }} />
            </CloseButton>
          </div>
        </WindowHeader>
        <StyledWindowContent>
          <StyledCutout style={{ padding: 16, marginBottom: 16 }}>
            <div style={{ marginBottom: 12, fontSize: '1rem' }}>Select a wallet to connect:</div>
            <WalletList>
              {uniqueWallets.map((w) => (
                <WalletButton
                  key={w.adapter.name}
                  onClick={() => handleConnect(w.adapter.name)}
                  disabled={connecting}
                >
                  {connecting ? <Hourglass size={16} style={{ marginRight: 8 }} /> : null}
                  {w.adapter.name}
                </WalletButton>
              ))}
            </WalletList>
            {error ? <ErrorText>⚠ {error}</ErrorText> : null}
          </StyledCutout>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={onClose}>Close</Button>
          </div>
        </StyledWindowContent>
      </StyledWindow>
    </DialogContainer>
  )
}
