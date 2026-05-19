import { useState, useEffect, useCallback, useRef } from 'react'
import { useWallet } from '@solana/wallet-adapter-react'
import { DashboardHeader } from './dashboard-header'
import sounds from '@/lib/soundEffects'

import { MyUploadsTab } from './tabs/my-uploads-tab'
import { FeedZoTab } from './tabs/feed-zo-tab'
import { StatsTab } from './tabs/stats-tab'
import { UploadTab } from './tabs/upload-tab'
import { FeedsTab } from './tabs/feeds-tab'
import '@/styles/hackerCRT.css'
import { Tab, TabBody, Tabs } from 'react95'
import { OnboardingCoach } from './components/onboarding-coach'
import { WALLET_MODE_KEY } from './tabs/upload-tab'
import { useWalletDialog } from '@/components/providers/wallet-dialog-provider'

const DASHBOARD_ONBOARDING_KEY = 'iqlabs_onboarding_seen'

export default function DashboardFeature() {
  const isMobile =
    typeof window !== 'undefined'
      ? window.innerWidth < 768
      : false
  const { disconnect, connecting } = useWallet()
  const { openWalletDialog } = useWalletDialog()
  const [state, setState] = useState({
    activeTab: 0,
  })
  const tabBodyWrapRef = useRef<HTMLDivElement | null>(null)
  const [tabBodyHeight, setTabBodyHeight] = useState<number | null>(null)
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const { activeTab } = state;

  useEffect(() => {
    if (!isMobile) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isMobile])

  useEffect(() => {
    if (!isMobile) {
      setTabBodyHeight(null)
      return
    }

    const updateHeight = () => {
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight
      const top = tabBodyWrapRef.current?.getBoundingClientRect().top ?? 0
      const available = Math.max(viewportHeight - top - 8, 0)
      setTabBodyHeight(available)
    }

    updateHeight()
    window.addEventListener('resize', updateHeight)
    window.visualViewport?.addEventListener('resize', updateHeight)

    return () => {
      window.removeEventListener('resize', updateHeight)
      window.visualViewport?.removeEventListener('resize', updateHeight)
    }
  }, [isMobile])

  const handleChange = (value: number, event: React.MouseEvent<HTMLButtonElement>) => {
    console.log({ value, event })
    sounds.click()
    setState({ activeTab: value })
  }

  useEffect(() => {
    if (typeof window === 'undefined') return
    const seen = window.localStorage.getItem(DASHBOARD_ONBOARDING_KEY) === 'true'
    setHasSeenOnboarding(seen)
    setShowOnboarding(!seen)
  }, [])

  const acknowledgeOnboarding = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DASHBOARD_ONBOARDING_KEY, 'true')
      if (!window.localStorage.getItem(WALLET_MODE_KEY)) {
        window.localStorage.setItem(WALLET_MODE_KEY, 'managed')
      }
    }
    setHasSeenOnboarding(true)
    setShowOnboarding(false)
  }, [])

  const handleDisconnect = () => {
    disconnect()
  }

  return (
    <div
      className="hacker-theme relative"
      style={{
        fontFamily: "'bitArray-A2', monospace",
        minHeight: '100dvh',
        height: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        overflow: isMobile ? 'hidden' : 'auto',
      }}
    >
      <DashboardHeader onDisconnect={handleDisconnect} onHelp={() => setShowOnboarding(true)} />

      <div
        style={{
          flex: 1,
          overflow: isMobile ? 'hidden' : 'auto',
          scrollbarGutter: 'stable',
          minHeight: 0,
        }}
      >
        <div className="flex flex-col items-center justify-start" style={{ minHeight: 0, flex: 1 }}>
          <div className="w-full items-center justify-center relative z-10 flex flex-col" style={{ flex: 1, minHeight: 0 }}>
            <div className="flex flex-col w-full px-3 sm:px-6" style={{ maxWidth: 1200, flex: 1, minHeight: 0 }}>
              <Tabs
                className="sm:mt-12"
                value={activeTab}
                onChange={handleChange}
                style={{ display: 'flex', width: '100%', marginTop: isMobile ? 12 : undefined }}
              >
                <Tab style={{ color: '#000030', fontSize:'clamp(13px, 3vw, 22px)', padding:'clamp(8px, 2.2vw, 22px)', minHeight: '44px', letterSpacing: '0.08em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} value={0}>
                  my files
                </Tab>
                <Tab style={{ color: '#000030', fontSize:'clamp(13px, 3vw, 22px)', padding:'clamp(8px, 2.2vw, 22px)', minHeight: '44px', letterSpacing: '0.08em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} value={1}>
                  upload
                </Tab>
                <Tab style={{ color: '#000030', fontSize:'clamp(13px, 3vw, 22px)', padding:'clamp(8px, 2.2vw, 22px)', minHeight: '44px', letterSpacing: '0.08em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} value={2}>
                  feeds
                </Tab>
                <Tab style={{ color: '#000030', fontSize:'clamp(13px, 3vw, 22px)', padding:'clamp(8px, 2.2vw, 22px)', minHeight: '44px', letterSpacing: '0.08em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} value={3}>
                  stats
                </Tab>
                <Tab style={{ color: '#000030', fontSize:'clamp(13px, 3vw, 22px)', padding:'clamp(8px, 2.2vw, 22px)', minHeight: '44px', letterSpacing: '0.08em', flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}} value={4}>
                  zomagotchi
                </Tab>
              </Tabs>

              <div
                ref={tabBodyWrapRef}
                style={{
                  flex: 1,
                  minHeight: 0,
                  height: isMobile && tabBodyHeight ? `${tabBodyHeight}px` : 'auto',
                }}
              >
                <TabBody
                  className="flex flex-col mobile-no-border"
                  style={{
                    width: '100%',
                    backgroundColor: '#000000',
                    padding: 0,
                    flex: 1,
                    minHeight: 0,
                    height: isMobile ? '100%' : 'auto',
                    overflowY: isMobile ? 'auto' : 'visible',
                    paddingBottom: isMobile ? 'env(safe-area-inset-bottom)' : 0,
                    WebkitOverflowScrolling: isMobile ? 'touch' : undefined,
                    overscrollBehaviorY: isMobile ? 'contain' : undefined,
                  }}
                >
                  {activeTab == 0 && <MyUploadsTab onRequestUpload={() => setState({ activeTab: 1 })} />}
                  {activeTab === 1 && <UploadTab />}
                  <div style={{ display: activeTab === 2 ? 'block' : 'none' }}>
                    <FeedsTab />
                  </div>
                  {activeTab === 3 && <StatsTab />}
                  {activeTab === 4 && <FeedZoTab />}
                </TabBody>
              </div>
            </div>
          </div>
        </div>
      </div>

      <OnboardingCoach
        open={showOnboarding}
        onClose={acknowledgeOnboarding}
        onManagedStart={acknowledgeOnboarding}
        onConnectWallet={() => openWalletDialog()}
      />
    </div>
  )
}
