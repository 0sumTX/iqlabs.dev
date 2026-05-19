import { Button, Window, WindowContent, WindowHeader } from 'react95'

interface OnboardingCoachProps {
  open: boolean
  onClose: () => void
  onManagedStart: () => void
  onConnectWallet: () => void
}

export function OnboardingCoach({ open, onClose, onManagedStart, onConnectWallet }: OnboardingCoachProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 px-4">
      <Window style={{ maxWidth: 520, width: '100%' }}>
        <WindowHeader className="flex justify-between items-center pr-2">
          <span>WELCOME.EXE</span>
          <Button size="sm" onClick={onClose}>
            X
          </Button>
        </WindowHeader>
        <WindowContent
          className="space-y-5"
          style={{ fontFamily: "'bitArray-A2', monospace", color: '#0f0', textAlign: 'left' }}
        >
          <div className="space-y-2 text-sm">
            <p style={{backgroundColor:"#00ff22",color:"black"}}>Pick how you want to start:</p>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-[#000000]">
              <li>Managed uploads run on IQ Labs servers — fastest, most reliable.</li>
              <li>Self-signed uploads use your connected wallet for full custody.</li>
              <li>You can switch modes any time inside the Upload tab.</li>
            </ul>
          </div>

          <div className="space-y-3">
            <Button onClick={onManagedStart} className="w-full font-bold">
              &gt; CONTINUE WITH MANAGED WALLET
            </Button>
            <div className="text-xs text-[#000000]">Prefer to connect a wallet first?</div>
            <Button onClick={onConnectWallet} className="w-full font-bold">
              &gt; CONNECT WALLET
            </Button>
          </div>

          <div className="flex justify-end">
            <Button onClick={onClose} size="sm">
              SKIP FOR NOW
            </Button>
          </div>
        </WindowContent>
      </Window>
    </div>
  )
}
