import { useWallet } from '@solana/wallet-adapter-react'
import { useNavigate } from 'react-router'
import sounds from '@/lib/soundEffects'
import { AppBar, Button, Toolbar } from 'react95'
import { SisoftSandra1 } from 'react-old-icons'
import { useWalletDialog } from '@/components/providers/wallet-dialog-provider'

type TabType = 'uploads' | 'inbox' | 'stats' | 'upload' | 'daily'

interface DashboardHeaderProps {
  onDisconnect: () => void
  onHelp?: () => void
  activeTab?: TabType
}

export function DashboardHeader({ onDisconnect, onHelp, activeTab = 'uploads' }: DashboardHeaderProps) {
  const { publicKey, wallet } = useWallet()
  const { openWalletDialog } = useWalletDialog()
  const navigate = useNavigate()

  // Map tab IDs to display names
  const tabNames: Record<TabType, string> = {
    uploads: 'files',
    inbox: 'inbox',
    stats: 'stats',
    daily: 'zo',
    upload: 'upload',
  }

  const handleLogoClick = () => {
    sounds.click()
    navigate('/')
  }

  return (
    <AppBar style={{ backgroundColor: '#41FF00', zIndex: '98', position: 'relative' }}>
      <Toolbar style={{ justifyContent: 'space-between', zIndex: '98', padding: '6px 10px' }}>
        {/* Dashboard Title */}
        <div className="flex items-center gap-1 sm:gap-2 overflow-hidden">
          <div className="flex justify-center ml-1 sm:ml-2 flex-shrink-0" onClick={handleLogoClick} style={{ cursor: 'pointer' }}>
            <img
              src="/assets/iq_logo_black.svg"
              alt="IQ Labs Logo"
              className="h-6 sm:h-8 w-auto"
              style={{
                filter: 'drop-shadow(0 0 20px #00ff22)',
                imageRendering: 'pixelated',
              }}
            />
          </div>
          <h1
            className="font-bold tracking-wider dashboard-title text-base sm:text-xl md:text-2xl truncate"
            style={{ fontFamily: "'bitArray-A2', monospace", color: 'black' }}
          >
            <span style={{ fontSize: '1em' }}>/home/</span>
            <span key={activeTab} style={{ fontSize: '1em' }}>
              {tabNames[activeTab]}
            </span>
          </h1>
        </div>

        {/* Wallet Info & Controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {publicKey ? (
            <>
              <Button
                className="btn-hover-green px-3 sm:px-5 py-2 sm:py-2.5 font-bold rounded-none text-sm sm:text-base flex items-center gap-1"
                style={{
                  fontFamily: "'bitArray-A2', monospace",
                  fontSize: 'clamp(12px, 2.6vw, 18px)',
                  cursor:"pointer",
                  color: 'black',
                }}
              >
                {wallet?.adapter.icon && <SisoftSandra1 size={18} />}
                {publicKey.toBase58().slice(0, 4)}...{publicKey.toBase58().slice(-4)}
              </Button>
              <Button
                onClick={() => {
                  sounds.click()
                  onDisconnect()
                }}
                className="btn-hover-green px-3 sm:px-5 py-2 sm:py-2.5 font-bold rounded-none text-sm sm:text-base"
                style={{
                  fontFamily: "'bitArray-A2', monospace",
                  fontSize: 'clamp(12px, 2.6vw, 18px)',
                  color: 'black',
                }}
              >
                <span className="hidden sm:inline">&gt; DISCONNECT_</span>
                <span className="sm:hidden">&gt; DC_</span>
              </Button>
              <Button
                onClick={() => {
                  sounds.click()
                  onHelp?.()
                }}
                className="btn-hover-green px-2 sm:px-3 py-1 sm:py-2 font-bold rounded-none text-xs sm:text-sm"
                style={{
                  fontFamily: "'bitArray-A2', monospace",
                  fontSize: 'clamp(10px, 2.1vw, 14px)',
                  color: 'black',
                }}
              >
                &gt; HELP
              </Button>
            </>
          ) : (
            <>
              <Button
                onClick={() => {
                  sounds.click()
                  onHelp?.()
                }}
                className="btn-hover-green px-2 sm:px-3 py-1 sm:py-2 font-bold rounded-none text-xs sm:text-sm"
                style={{
                  fontFamily: "'bitArray-A2', monospace",
                  fontSize: 'clamp(10px, 2.1vw, 14px)',
                  color: 'black',
                }}
              >
                &gt; HELP
              </Button>
              <Button
                onClick={() => {
                  sounds.click()
                  openWalletDialog()
                }}
                className="btn-hover-green px-4 sm:px-6 py-2 sm:py-2.5 font-bold rounded-none text-sm sm:text-base"
                style={{
                  fontFamily: "'bitArray-A2', monospace",
                  fontSize: 'clamp(12px, 2.6vw, 18px)',
                  color: 'black',
                }}
              >
                &gt; CONNECT_WALLET
              </Button>
            </>
          )}
        </div>
      </Toolbar>

      {/* Custom button hover styles */}
      <style>{`
      .btn-hover-green{
      cursor: pointer !important;
      transition: all 0.3s ease-in-out
      
      }
        .btn-hover-green:hover {
          background-color: #d1ffd1 !important;
          color: #000000 !important;
          box-shadow: 0 0 20px rgba(0, 255, 0, 0.8) !important;
        }

        .dashboard-title {
          text-shadow: 0 0 5px rgba(0, 255, 0, 0.3);
        }

        @media (min-width: 640px) {
          .dashboard-title {
            text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
          }
        }

      `}</style>
    </AppBar>
  )
}
