import { useState, useEffect, useRef, useCallback, JSX, CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { useWallet } from '@solana/wallet-adapter-react'
import {
  WindowsTask,
  WindowsShellIcon15,
  Windows95Pifmgr2,
  MicrosoftExcel,
  SpaceTheme1,
  WindowsKeyboard,
  MostIcon2,
  WindowsNarrator,
  BigMoneyDeluxe,
  MicrosoftAccess,
  MicrosoftAccess2,
  NortonScreenSaver,
} from 'react-old-icons'
import DesktopIcon from '@/components/ui/desktop-icons'

import { LoadingAnimation } from './loading-animation'
import apiClientV2 from '@/lib/api-client-v2'
import useDownload from '@/hooks/useDownload'
import '@/styles/hackerCRT.css'
import sounds from '@/lib/soundEffects'
import WalletConnectDialog from '@/components/ui/wallet-connect-dialog'
import GeneratorPopup from '@/components/generatorpopup'
// Force refresh
import {
  Window,
  Button,
  GroupBox,
  Frame,
  WindowHeader,
  WindowContent,
  AppBar,
  Toolbar,
  Table,
  TableHead,
  TableRow,
  TableHeadCell,
  TableBody,
  TableDataCell,
  Anchor,
  Separator,
  Monitor,
  Tabs,
  Tab,
  TabBody,
  Tooltip,
  MenuList,
  MenuListItem,
} from 'react95'

interface NetworkUpload {
  pda: string
  timestamp: number
  signature: string
  slot: number
  views: number
  preview?: string
  extension?: string
  size?: number // Size in bytes
}

const AUTO_FETCH_ENABLED = String(import.meta.env.VITE_ENABLE_AUTO_FETCH ?? 'false').toLowerCase() === 'true'
const REFRESH_INTERVAL_MS = 60_000
const Q_MIND_URL = (import.meta.env.VITE_Q_MIND_URL as string | undefined)?.trim() || ''

// Helper to get relative time
function getRelativeTime(timestamp: number): string {
  const now = Date.now() / 1000
  const diff = now - timestamp
  if (diff < 60) return 'now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`
  return `${Math.floor(diff / 604800)}w`
}

// // Helper to get avatar color from pubkey (hacker green theme)
// function getAvatarColor(pubkey: string): string {
//   const colors = [
//     'linear-gradient(135deg, #d1ffd1 0%, #00AA00 100%)',
//     'linear-gradient(135deg, #00FF41 0%, #008800 100%)',
//     'linear-gradient(135deg, #00CC00 0%, #005500 100%)',
//     'linear-gradient(135deg, #00FF88 0%, #00AA44 100%)',
//     'linear-gradient(135deg, #44FF44 0%, #228822 100%)',
//     'linear-gradient(135deg, #00FFAA 0%, #008855 100%)',
//   ]
//   const hash = pubkey.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
//   return colors[hash % colors.length]
// }

// Helper to get file type icon - returns terminal-style SVG icons
function getFileIcon(extension: string): JSX.Element {
  const ext = extension?.toLowerCase() || ''
  const size = 32

  // Image file icon
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <rect x="3" y="3" width="18" height="18" fill="none" stroke="#41ff00" strokeWidth="2" />
        <circle cx="8" cy="8" r="2" fill="#41ff00" />
        <path d="M 3 18 L 9 12 L 15 18" fill="none" stroke="#41ff00" strokeWidth="2" strokeLinecap="square" />
        <path d="M 13 14 L 17 10 L 21 14" fill="none" stroke="#41ff00" strokeWidth="2" strokeLinecap="square" />
      </svg>
    )
  }

  // Video file icon
  if (['mp4', 'webm', 'mov'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <rect x="2" y="4" width="20" height="16" fill="none" stroke="#41ff00" strokeWidth="2" />
        <path d="M 9 8 L 9 16 L 16 12 Z" fill="#41ff00" stroke="none" />
      </svg>
    )
  }

  // Audio file icon
  if (['mp3', 'wav', 'flac'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <path d="M 12 4 L 12 16" stroke="#41ff00" strokeWidth="2" strokeLinecap="square" />
        <circle cx="12" cy="18" r="3" fill="none" stroke="#41ff00" strokeWidth="2" />
        <path d="M 12 4 L 18 6 L 18 14" stroke="#41ff00" strokeWidth="2" strokeLinecap="square" fill="none" />
      </svg>
    )
  }

  // Text file icon
  if (['txt', 'md'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <path
          d="M 6 2 L 6 22 L 18 22 L 18 8 L 12 2 Z"
          fill="none"
          stroke="#41ff00"
          strokeWidth="2"
          strokeLinejoin="miter"
        />
        <path d="M 12 2 L 12 8 L 18 8" fill="none" stroke="#41ff00" strokeWidth="2" strokeLinejoin="miter" />
        <line x1="9" y1="12" x2="15" y2="12" stroke="#41ff00" strokeWidth="1.5" />
        <line x1="9" y1="15" x2="15" y2="15" stroke="#41ff00" strokeWidth="1.5" />
        <line x1="9" y1="18" x2="13" y2="18" stroke="#41ff00" strokeWidth="1.5" />
      </svg>
    )
  }

  // PDF file icon
  if (['pdf'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <path
          d="M 6 2 L 6 22 L 18 22 L 18 8 L 12 2 Z"
          fill="none"
          stroke="#41ff00"
          strokeWidth="2"
          strokeLinejoin="miter"
        />
        <path d="M 12 2 L 12 8 L 18 8" fill="none" stroke="#41ff00" strokeWidth="2" strokeLinejoin="miter" />
        <text x="12" y="17" fill="#41ff00" fontSize="8" textAnchor="middle" fontFamily="monospace">
          PDF
        </text>
      </svg>
    )
  }

  // Archive file icon
  if (['zip', 'tar', 'gz'].includes(ext)) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
        <rect x="6" y="4" width="12" height="16" fill="none" stroke="#41ff00" strokeWidth="2" />
        <line x1="10" y1="4" x2="10" y2="8" stroke="#41ff00" strokeWidth="2" />
        <line x1="14" y1="6" x2="14" y2="10" stroke="#41ff00" strokeWidth="2" />
        <line x1="10" y1="10" x2="10" y2="14" stroke="#41ff00" strokeWidth="2" />
        <rect x="10" y="14" width="4" height="3" fill="none" stroke="#41ff00" strokeWidth="2" />
      </svg>
    )
  }

  // Default file icon
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: 'inline-block' }}>
      <path
        d="M 6 2 L 6 22 L 18 22 L 18 8 L 12 2 Z"
        fill="none"
        stroke="#41ff00"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      <path d="M 12 2 L 12 8 L 18 8" fill="none" stroke="#41ff00" strokeWidth="2" strokeLinejoin="miter" />
    </svg>
  )
}

// // Skeleton Card Component
// function SkeletonCard() {
//   return (
//     <div className="glass-card rounded-none p-4 overflow-hidden">
//       <div className="animate-pulse">
//         <div className="flex items-center gap-2 mb-3">
//           <div
//             className="w-10 h-10 bg-black border-2 border-[#a1ffa1] rounded-none"
//             style={{ boxShadow: '0 0 30px rgba(0, 255, 0, 0.3)' }}
//           ></div>
//           <div className="flex-1">
//             <div className="h-3 bg-[#d1ffd1] rounded-none w-16 mb-1" style={{ opacity: 0.2 }}></div>
//             <div className="h-2 bg-[#d1ffd1] rounded-none w-10" style={{ opacity: 0.1 }}></div>
//           </div>
//         </div>
//         <div className="h-40 bg-black border-2 border-[#a1ffa1] rounded-none mb-3 animate-shimmer"></div>
//         <div className="flex gap-3">
//           <div className="h-2 bg-[#d1ffd1] rounded-none w-8" style={{ opacity: 0.2 }}></div>
//           <div className="h-2 bg-[#d1ffd1] rounded-none w-8" style={{ opacity: 0.2 }}></div>
//           <div className="h-2 bg-[#d1ffd1] rounded-none w-8 ml-auto" style={{ opacity: 0.2 }}></div>
//         </div>
//       </div>
//     </div>
//   )
// }
// Deepgram으로 Q의 대답을 읽어주는 함수

const speakQVoice = async (text: string) => {
  const DEEPGRAM_API_KEY = String(
    import.meta.env.VITE_DEEPGRAM_API_KEY ?? '',
  )

  if (!DEEPGRAM_API_KEY || DEEPGRAM_API_KEY === 'YOUR_DEEPGRAM_API_KEY_HERE') {
    console.log('🔊 Deepgram key not set. skip TTS.')
    return
  }

  const safeText = text.length > 500 ? text.slice(0, 500) + ' ...' : text

  try {
    const res = await fetch('https://api.deepgram.com/v1/speak?model=aura-2-amalthea-en', {
      method: 'POST',
      headers: {
        Authorization: `Token ${DEEPGRAM_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({ text: safeText }),
    })

    if (!res.ok) {
      const errText = await res.text()
      console.log('🔊 Deepgram TTS failed:', res.status, errText)

      if ([402, 403, 429].includes(res.status)) {
        console.log('🔊 Deepgram: credit or quota issue. just logging.')
      }
      return
    }

    const arrayBuffer = await res.arrayBuffer()
    const blob = new Blob([arrayBuffer], { type: 'audio/mpeg' })
    const url = URL.createObjectURL(blob)

    const audio = new Audio(url)
    audio.play().catch((err) => {
      console.log('🔊 audio play error:', err)
    })
  } catch (err) {
    console.log('🔊 Deepgram TTS error:', err)
  }
}
// Toast Notification Component
function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 2000)
    return () => clearTimeout(timer)
  }, [onClose])

  return (
    <div className="fixed top-20 right-4 z-50 animate-slide-in-right">
      <div className="terminal-container rounded-none px-4 py-2 flex items-center gap-2">
        <span className="text-xl"> </span>
        <span
          style={{
            color: '#d1ffd1',
            fontFamily: "'bitArray-A2', monospace",
            fontSize: '16px',
            textShadow: '0 0 5px rgba(0, 255, 0, 0.5)',
          }}
        >
          &gt; {message}
        </span>
      </div>
    </div>
  )
}

export default function LandingFeature() {
  const isMobile =
    typeof window !== 'undefined'
      ? window.innerWidth < 768
      : false
  const taskbarHeight = isMobile ? 64 : 48
  const taskbarOffset = isMobile ? '64px + env(safe-area-inset-bottom)' : '48px'
  const shellHeight = `calc(100dvh - ${taskbarOffset})`
  const taskbarHeightCss = isMobile ? `calc(${taskbarHeight}px + env(safe-area-inset-bottom))` : `${taskbarHeight}px`
  const iconSize = isMobile ? 64 : 32
  const launchIconSize = isMobile ? 72 : 32
  const { publicKey } = useWallet()
  const navigate = useNavigate()
  const [isMainWindowOpen, setIsMainWindowOpen] = useState(false)
  const [isStatsWindowOpen, setIsStatsWindowOpen] = useState(false)
  const [uploads, setUploads] = useState<NetworkUpload[]>([])
  const [statsRefreshing, setStatsRefreshing] = useState(false)
  const [showLoading, setShowLoading] = useState(AUTO_FETCH_ENABLED)
  const [selectedPda, setSelectedPda] = useState<string | null>(null)
  const [showWalletModal, setShowWalletModal] = useState(false)
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [visibleCards, setVisibleCards] = useState<Set<number>>(new Set())
  const [visibleSections, setVisibleSections] = useState<Set<string>>(new Set())
  const [totalFileCount, setTotalFileCount] = useState(0)
  const [totalStorageBytes, setTotalStorageBytes] = useState(0)
  const [displayText, setDisplayText] = useState('')
  const [typewriterComplete, setTypewriterComplete] = useState(false)
  const observerRef = useRef<IntersectionObserver | null>(null)
  const sectionObserverRef = useRef<IntersectionObserver | null>(null)
  const heroRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef<{ [key: string]: HTMLElement | null }>({})
  const [open, setOpen] = useState(false)
  const [selectedIcon, setSelectedIcon] = useState<string | null>(null)
  const { download } = useDownload()
  const [showQTooltip, setShowQTooltip] = useState(false)
  const [showQDialog, setShowQDialog] = useState(false)
  const [qInput, setQInput] = useState('')
  const [qReply, setQReply] = useState<string | null>(null)
  const [isSendingToQ, setIsSendingToQ] = useState(false)
  const qBubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const zoWowAudioRef = useRef<HTMLAudioElement | null>(null)
  const lastZoWowPlayRef = useRef(0)
  const startButtonRef = useRef<HTMLDivElement | null>(null)
  const startMenuRef = useRef<HTMLDivElement | null>(null)
  const [activeTab, setActiveTab] = useState<'home' | 'about'>('home')
  const tabStyle = {
    flex: 1,
    minWidth: 0,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  }
  const mobileWindowStyle: CSSProperties | undefined = isMobile
    ? {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: shellHeight,
        margin: 0,
        zIndex: 20,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#000000',
      }
    : undefined
  const desktopMainWindowStyle: CSSProperties | undefined =
    !isMobile && !isStatsWindowOpen
      ? {
          gridColumn: '1 / -1',
          justifySelf: 'center',
          width: 'min(100%, 720px)',
        }
      : undefined
  const desktopStatsWindowStyle: CSSProperties | undefined = !isMobile
    ? {
        gridColumn: '1 / -1',
        justifySelf: 'center',
        width: 'min(100%, 560px)',
      }
    : undefined
  const mainWindowStyle = isMobile ? mobileWindowStyle : desktopMainWindowStyle
  const statsWindowStyle = isMobile ? mobileWindowStyle : desktopStatsWindowStyle

  useEffect(() => {
    if (!isMobile) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isMobile])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (startButtonRef.current?.contains(target)) return
      if (startMenuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open])
  const handleGeneratorClose = () => {
    setIsGeneratorOpen(false)
    setSelectedIcon((prev) => (prev === 'generate_image' ? null : prev))
  }

  const playZoWowHoverSound = useCallback(() => {
    const now = Date.now()
    if (now - lastZoWowPlayRef.current < 10_000) return

    if (!zoWowAudioRef.current) {
      try {
        const audio = new Audio('/assets/redefine.m4a')
        audio.volume = 0.7
        zoWowAudioRef.current = audio
      } catch (err) {
        console.error('Could not load zo-wow sound:', err)
        return
      }
    }

    const audio = zoWowAudioRef.current
    if (!audio.paused) return

    audio.currentTime = 0
    lastZoWowPlayRef.current = now
    audio.play().catch((err) => {
      console.error('Could not play zo-wow sound:', err)
      lastZoWowPlayRef.current = 0
    })
  }, [])

  // Helper function to format bytes to human-readable size
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return Math.round(bytes / Math.pow(k, i)) + ' ' + sizes[i]
  }

  const fetchNetworkUploads = useCallback(async () => {
    setStatsRefreshing(true)
    try {
      const envUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim()
      const baseUrl = envUrl && envUrl.length > 0 ? envUrl.replace(/\/+$/, '') : 'http://localhost:8080'
      const response = await fetch(`${baseUrl}/gallery/stats`, {
        credentials: 'include',
      })
      if (!response.ok) throw new Error(`Backend returned ${response.status}`)

      const data = await response.json()
      setTotalFileCount(Number(data.totalCount ?? 0))
      setTotalStorageBytes(typeof data.totalStorageBytes === 'number' ? data.totalStorageBytes : 0)
    } catch (error) {
      console.error('[Landing] Error:', error)
      setTotalFileCount(0)
      setTotalStorageBytes(0)
    } finally {
      setStatsRefreshing(false)
    }
  }, [])
  const codeInText = String.raw`                                                                                                                                                                                                        
                      ░░░░░░░░░░░                                                                                                                                                                       
              ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                                                                                                                                                     
           ░░░░░░░░░░░░░░░░░░░░░░░░░░█████████████░░░                                                                                                                                                   
         ░░░░░░░░░░░░░░░░░░░░░░░░░███████████████████░░                                                                                                                                                 
        ░░░░░░░░░░░░░░░░░░░░░░░░░████████████░░░░░░████░                                                                                                                                                
       ░░░░░░░░░░░░░░░░██░░░░░████████░░░░░░░░░░   ░███░░                                          ░░░░░                                            ░░░                                                 
     ░░░░░░░░░░░░░░░░░░░░██████████░░░░░░░░░░░░░░░ ░████░                                       ░░░███░                                        ░░░░░███░░░                                              
    ░░░░░░░░░░░░░░░░░░░░░░░██████░░░░░░░░░░░░░░░░░░████░░                                     ░░█████░                                         ░░█████████░░             ░░░░░░░                        
   ░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░███░░░░░░░░░░░░█████░░░░░░                                ░░██████░                                          ░░██████░░░░░       ░░░░░░░░░░░░░░░░ ░░░░░              
   ░░░░░░░░░░░░░░░     ░░███░░░░███████░░░░░░░░░██████░░░░░░      ░░░░░░░░░                  ░░██████░░░░░░░                                      ░██████░    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░           
  ░░░░░░░░░░░░░░░░   ░░████░░░░░░░██████░░░░░░░░░███░░░░░░░░ ░░░░░░░░░░░░░░░░░            ░░░░███████░░░░░░░░░░░░░░░░                             ░████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░         
   ░░░░░░░░░░░░░░    ░█████░░   ░░░█████░░░░░░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░            ░█████████░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░     ░░░░░░███░░░░░░████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░       
   ░░░░░░░░░░░░░░    ░███████░░░░██████░░░░░░░░░░░░░░░░░░░░░░░░░░░░███░░░░░░░░░░         ░░░████░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░██████░░░░░░░░░█░░░░░░░░░░░░░░░░░░░░░░░░░░     
   ░░░░░░░░░░░░░░    ░██░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░███░░░███░░░░░░░░░░░░░░░░░░░░░░████░░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░███░░░░░░░██████░███████░░░░░░░░░░░░░░░░░░░░░░░░░░░    
   ░░░░░░░░░░░░░░░   ░░███░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░████░░░░░░░░░░░░░░░░░░░░░░░███░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░███░░░░░░█████░░░░░████░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
    ░  ░░░░░░░░░░░░   ░░█████████░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░███░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░█░██████████░░░░░░████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
         ░░░░░░░░░░░    ░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░░░░░░░░░░░░░░░░██████████████████░░░░░░░░░░░███████░░░░░░░░░░░░░░░░░░░░░░░░░░░██░░░░░░░░░░██░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
        ░░░░░░░░░░░░░    ░████████░░░░░░░░░░░░░░░░  ░░░░░░░░░█████████████████░░░██████░░░░░░████████░█████████████░░███░░░░░░░░░░░░          ░░░░░█████░░░░░░████████░░█████████░░░░░░░░░░░░░░░░░░░░   
        ░░░░       ░░░   ░████████░░░░░░░░░░░░       ░░░░  ░███████░░░░░░░██████░██████░░░░░░░███████░████████░░░░░░░░███░░░                      ░█████░░░░░░████████░░░░░███████░░░░░░░░░░░░░░░░░░░░  
         ░░░      ░░░    ░████████░  ░░░░░  ░░░░░░░░░░░██░░░█░░░██░      ░██████░██████░░░░░░░███████░█████░░░░░░░░░░░██░░                      ░ ░█████░░░░░░███████░░░░░░███████░░░░░░░░░░░░░░░░░░░   
          ░░░░░░░░██░    ░████████░       ░░████████████████░████░░     ░░██████░██████░░░░░░░███████░█████░░░░░░░░░██░░░                     ░░░ ░█████░░   ░███████░░░░░░███████░░░░░░░░░░░░░░░░░░    
           ░░░░█████░░   ░████████░      ░█████░░░░░███████░░████░      ░░██████░██████░░   ░░███████░█████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░█░ ░░█████░   ░███████░░ ░░░░██████░░░░░░░░░░░░░░░░░     
              ░██████░░░░░████████░   ░ ░█████░     ░██████░████░░      ░███████░███████░    ░███████░█████░░░░░░░░░ ░██████████████████████░░██░░ ░█████░   ░████████░    ░███████░ ░░░░░░░░░░░░░░     
              ░█████████░░████████░░░░░ ░██████░░░░░░░████░░████░░      ░███████░███████░    ░████████░░░███░░    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░███░░██████░░░░░░███████░░   ░░██████░░     ░░░░░░░░░     
               ░██████████████░░░░░░░   ░░█████████░░█████░██████░      ░░██████░███████░    ░███████░░░████░      ░░████░                   ░████████░░░░░░░░█████████░    ░░██████░░       ░░░░░      
                ░░░██████████████░░░░     ░░░░██░░░░░████░░██████░░     ░░████░░░███████░    ░███████░█████░░░     ░░███░░                    ░████████░░░░░ ░██████████░    ░███████░░░░░    ░░░       
                   ░░░░██████████████░░░░     ░░░░░░█████░░███████░      ░██████░███████░░░░░░███████░█████░      ░░████░                      ░░██████████░░░██████████░     ░████████░░░              
                  ░░░░░██░░░█████████████░░░░░░░░███████░░ ░███████░     ░░█████░░███████████████████░██████░░░░░░████░░                      ░░██░░█████████░░█████████░░    ░░███████░                
                 ░████░░░░░░███████████████████████████░░   ░░░█████░░░░░░███████░░░░░████░░░░██░░███░░░░███░█████░░░░                        ░█░░░░███░██████░░████████░░    ░░███████░                
                ░░███░░░░░░░██░░░░████░░░░░░░░░░░░░░░░░░░     ░░░░░░████████░░░░░░    ░░░░   ░░░░ ░░░░░ ░░░░░░░░░░                            ░░█░░██░░░░░███░░░░░░░░░░░░░░  ░░░░░░░░░░░░               
                 ░░░████████░░░  ░░██░░                              ░░░░░░░                                                                    ░░░░░░   ░░██░                                          
                    ░░░░░░░░      ░█░░                                                                                                                    ░░░░                                          
                                 ░░░                                                                                                                        ░                                           `
  // Typewriter effect - simple setInterval approach with single string
  useEffect(() => {
    const fullText = String.raw`                                                                                                                                                                                                                                                                                                                                              
                                                                                                                                                                                                                                                                                                                                              
░██████████████████████████████████████████████████████████   █████████████████████████████████  █████████████████████████████████████▒░        ░▒▒████████████████████████████████████░    ░▒▒████████████████████████████████████░     ▒██████████ ░█████████████████████████████████████▒░        ░▒█████████████████████████████████████  
  ░▒██████████████████████████████████████████████████████▒░  ▒█████████████████████████████████░ ████████████████████████████████████████░    ░████████████████████████████████████████░  ░████████████████████████████████████████▒  ░█████████████ ░████████████████████████████████████████░    ▒████████████████████████████████████████  
    ███████████████████████████████████████████████████▒  ░▒███████████████████████████████████░ █████████████████████████████████████████▒  ░█████████████████████████████████████████░ ░█████████████████████████████████████████▒ ░██████████████ ░█████████████████████████████████████████▒  ▒█████████████████████████████████████████  
      ██████████████████████████████████████████████████  ░█████████████████████████████████████░ ██████████████████████████████████████████░ ██████████████████████████████████████████░ ██████████████████████████████████████████▒ ███████████████ ░██████████████████████████████████████████  ██████████████████████████████████████████  
      ▒████████████████████████████████████████████████░  ▒█████████████████████████████████████░ ██████████████████████████████████████████░░██████████████████████████████████████████░ ██████████████████████████████████████████░ ███████████████ ░██████████████████████████████████████████ ░██████████████████████████████████████████  
      ▒████████████████████████████████████████████████░  ██████████████████████████████████████░ ██████████████████████████████████████████░░██████████████████████████████████████████░ ██████████████████████████████████████████░ ███████████████ ░██████████████████████████████████████████ ░██████████████████████████████████████████  
      ▒████████████████████████████████████████████████░  ██████████████████████████████████████░ ██████████████████████████████████████████░░██████████████████████████████████████████░ ██████████████████████████████████████████▒ ███████████████ ░██████████████████████████████████████████ ░██████████████████████████████████████████  
      ▒██████████████████            ██████████████████░  ██████████████████████████████████████  ██████████████████████████████████████████░░██████████████████████████████████████████░ ██████████████████████████████████████████░ ███████████████ ░██████████████████████████████████████████ ░██████████████████████████████████████████  
      ▒██████████████████            ██████████████████░  ███████████                            ░███████████████            ███████████████░░███████████████                             ███████████████                             ███████████████ ░███████████████            ███████████████ ░███████████████                             
      ▒██████████████████            ██████████████████░  ███████████                            ░███████████████            ███████████████░░███████████████                             ███████████████░                            ███████████████ ░███████████████            ███████████████ ░███████████████                             
      ▒██████████████████            ██████████████████░  ████████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ████████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ████████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ████████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ▒███████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ▒███████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ▒███████████████████████████░          ░███████████████            ███████████████░░████████████████████████████████░           █████████████████████████████               ███████████████ ░███████████████            ███████████████ ░████████████████████████████████░           
      ▒██████████████████            ██████████████████░  ░▒▒▒▒▒▒▒▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░          ░██▒▒▒▒▒▒▒▒▒▒███            ███▒▒▒▒▒▒▒▒▒▒██░░██▒▒▒▒▒▒▒▒▒▒▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒            ██▒▒▒▒▒▒▒▒▒▒▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒               ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███            ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒            
      ▒██████████████████         ░▒███████████████████░  ░░░░░░░░▒██                            ░██░░░░░░░░░░▒██            ██▒░░░░░░░░░░██░░██░░░░░░░░░░▒██                             ██░░░░░░░░░░░██                             ██░░░░░░░░░░░██ ░██░░░░░░░░░░▒██            ██▒░░░░░░░░░░██ ░██░░░░░░░░░░▒██                             
      ▒██████████████████     ░▒████████████████████████░         ░██ ░░░░░░░░░░░░░░░            ░██          ░██  ░░░░░░░░░░██▒          ██░░██░         ░██  ░░░░░░░░░░░░░░             ██░         ░██                             ██░         ░██ ░██          ▒██            ██░          ██ ░██          ▒██  ░░░░░░░░░░░░░░             
      ▒██████████████████░░▒██████████████████████████████░   ░░░░▒██ ▒██████████████▒           ░██░░░░░░░░░░▒██ ░████████████░░░░░░░░░░░██░░██░░░░░░░░░░░██ ░███████████████            ██░░░░░░░░░░░██                             ██░░░░░░░░░░░██ ░██░░░░░░░░░░▒██            ██░░░░░░░░░░░██ ░██░░░░░░░░░░▒██ ▒██████████████▒            
      ▒████████████████████████████████████████████████▒░░   ░░░░░▒██ ▒██░░░░░░░░░░░███░         ░██░░░░░░░░░░▒██ ░██░░░░░░░░░░░░░░░░░░░░░██░░██▒░░░░░░░░░▒██ ░██░░░░░░░░░░░███▒          ██░░░░░░░░░░▒██                             ██▒░░░░░░░░░▒██ ░██░░░░░░░░░░▒██            ██▒░░░░░░░░░░██ ░██░░░░░░░░░░▒██ ▒██░░░░░░░░░░░███░          
      ▒████████████████████████████████████████████▒░    ░░░▒▒▒▒▒▒▒██ ▒██▒▒▒▒▒▒▒▒▒▒▒░▒███░       ░██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░██░░██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒███░        ██▒▒▒▒▒▒▒▒▒▒▒██                             ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███            ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███ ▒██▒▒▒▒▒▒▒▒▒▒▒▒▒███         
      ▒███████████████████████████████████████▒░░     ██▒▒▒▒▒▒▒▒▒▒▒██ ▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒███▒      ░██▒▒▒▒▒▒▒▒▒▒███ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒██░ ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒███▒       ██▒▒▒▒▒▒▒▒▒▒▒██                             ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███            ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███ ▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒███▒       
      ▒███████████████████████████████████▒░          ███▒▒▒▒▒▒▒▒▒███ ▒██▒▒▒▒▒▒▒▒▒░░░░░░░███░    ░██▒▒▒▒▒▒▒▒▒▒███ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒███  ███▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒███░     ██▒▒▒▒▒▒▒▒▒▒▒██                             ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███            ██▒▒▒▒▒▒▒▒▒▒▒██  ███▒▒▒▒▒▒▒▒▒███ ▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒███░     
      ▒██████████████████████████████████▒░            ████▒▒▒▒▒▒▒███ ▒██▒▒░░░            ░░     ░██▒▒▒▒▒▒▒▒▒▒███ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒████░   ████▒▒▒▒▒▒▒███ ░██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒███░   ██▒▒▒▒▒▒▒▒▒░░░                              ██▒▒▒▒▒▒▒▒▒▒▒██ ░██▒▒▒▒▒▒▒▒▒▒███            ███░░░░░░░▒▒▒██   ████▒▒▒▒▒▒▒███ ▒██▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒███▒    
      ▒██████████████████████████████████████▒░         ░████████████ ▒█▒         ░░░▒░           ██▒▒▒▒▒▒▒▒▒▒███ ░██████████████████████░      ░████████████ ░████████████████████████░  ██▒▒▒▒▒░░       ░▒░                    ░░   ▒█▒▒▒▒▒▒▒▒▒▒███ ░██▒▒▒▒▒▒▒▒▒▒███            ██▒         ░▒█    ░████████████ ▒████████████████████████░  
      ▒██████████████████████████████████████████▒░         ░░░░░░░░        ░▒▒████████    ░█▒    ▒█▒▒▒▒▒▒▒████▒░  ░░░░░░░░░░░░░░░░░░░              ░░░░░░░░   ░░░░░░░░░░░░░░░░░░░░░░░░░  ██▒░░       ░▒██████▒░             ░▒███    ▒█▒▒▒▒▒▒▒█████░ ░██▒▒▒▒▒▒▒████▒             ░░    ▒▒░              ░░░░░░░░   ░░░░░░░░░░░░░░░░░░░░░░░░░  
      ▒███████████████████████████████████████████████░░                ░▒████████████▒  ░█████    ░▒▒▒▒█████░                                                                            ░░      ░▒█████████████▒░      ░▒███████    ██▒▒▒▒█████░    ░██▒▒▒▒████▒░                    ░██████▒░                                               
      ▒██████████████████▒████████████████████████████████░          ░████████████████▒░████████░    ░███▒░                                                                                   ░▒████████████████████   ██████████▒    ██▒█████░       ░██▒████▒░                       ▒██████████░                                            
      ▒██████████████████   ░▒███████████████████████████▒░       ░███████████████████████████████    ░░                                                                                  ░█████████████████████████   ██████████░    █████░          ░████▒░                          █████████▒░                                             
      ▒██████████████████       ░░▒████████████████████▒        ▒████████▒ ░███████████████████████▒                                                                                 ░░████████████████████████████    ░█████████░    ██░             ░█▒░                            ▒██████▒░                                                
      ▒██████████████████            ██████████████████░      ▒████████▒    █████████████████████████▒                                                                           ░░███████████▒██████████░▒███████▒     █████████░                                                    █████░                                                   
      ▒██████████████████            ██████████████████░    ▒█████████░     ██████████▒░████████████████░                                                                     ░█████████████░  ██████████    ░▒███      █████████░                                                   ░██░                                                      
      ▒██████████████████            ██████████████████░  ▒██████████░      ██████████▒   ▒███████████████▒░         ▒░         ░▒░                                           ░███████████▒    ██████████       ░       █████████░     ▒░                        ░▒░                 ░   ░▒░              ▒▒          ▒░                       
      ▒██████████████████            ██████████████████░  ██████████▒       ██████████▒     ▒████████████████▒     ░█████░     ▒████▒                                         ░███████████     ██████████               █████████░  ░█████░                   ░▒██████▒░               ░██████▒░        ░█████░     ▒████▒                     
      ▒██████████████████            ██████████████████░  ██████████░       ▒██████████       ▒███████████████    ▒█████████░░█████████▒                                      ░██████████▒     ▒█████████               █████████▒▒█████████                ░█████████████▒░          ▒██████████▒     ▒█████████░░█████████▒                  
      ▒██████████████████            ██████████████████░  ██████████░       ▒██████████        ░██████████████  ░█████████████████████████░                                   ░██████████░     ▒█████████               █████████████████████░            ▒████████████████████▒░   ░████████████    ░█████████████████████████░               
      ▒██████████████████            ██████████████████░  ██████████░       ▒██████████░         ████████████▒   ▒██████████████████████████░                                 ░██████████▒     ▒█████████               ██████████████████████░        ░█████████████████████████░   ▒██████████▒     ░██████████████████████████░             
      ▒██████████████████            ██████████████████░  ██████████▒       ▒██████████░          ███████████░    ░██████████  ░████████████░         █▒                ░░▒█▒ ░███████████     ██████████░              █████████▒█████████████▒    ░▒██████████ ░▒█████████████      ░█████████░       ██████████  ░████████████░             
      ▒██████████████████            ██████████████████░  ███████████       ▒███████████          ░██████████     ░█████████░    ░██████████         ▒█████████████████████▒  ░███████████░    ██████████▒              █████████  ░████████████░   ░██████████      ▒█████████        █████████░       █████████▒    ░██████████              
      ▒████▒▒▒▒▒▒▒▒▒█████            █████▒▒▒▒▒▒▒▒▒████░  ███████████       ░███████████░          ▒████████░     ░█████████░     █████████▒        ░█████████████████████░    ████████████   ▒███████████              █████████    ▒███████████    ▒████████▒      ░█████████        █████████░      ░█████████░     █████████▒              
      ▒████▒▒▒▒▒▒▒▒▒█████            █████▒▒▒▒▒▒▒▒▒████░  ████████████      ░████████████          ░███████▒      ░█████████░     █████████▒       ░█████████████████████░     █████████████░▒█████████▒░               █████████     ░██████████░   ▒████████▒      ░█████████       ░█████████░      ░█████████░     █████████▒              
      ▒████░░░░░░░░░█████            █████░░░░░░░░▒████░  ████████████▒     ▒████████████▒         ░██████▒       ░█████████      █████████░      ░█████████████████████░       ███████████████████▒░                   █████████      ░█████████▒   ░████████▒      ░█████████       ░█████████░      ░█████████░     █████████░              
      ▒████░░░░░░░░░▒████            ████▒░░░░░░░░░████░  ░████████████▒    ██████████████         ▒█████▒        ░█████████      █████████░      █████████████████████         ░███████████████░                       █████████       ▒█████████   ░████████▒      ░█████████       ░█████████       ░█████████      █████████░              
      ▒████         ▒████            ████▒        ░████░   ▒█████████████░  █████████▒░░          ░█████░         ▒█████████      █████████      █████▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒░           ▒████████████████▒░                    █████████        █████████   ░████████▒      ░█████████       ░█████████       ░█████████      █████████               
      ▒████         ▒████            ████▒        ░████░    ▒█████████████▒▒██████░              ░█████░          ▒█████████      █████████░     ░                                ░███████████████████▒▒░░░░░░░░░░     ░█████████░       ░████████   ░████████▒      ░█████████       ░█████████       ░█████████      █████████░              
      ▒████░        ▒████            ████▒        ░████░     ░██████████████████               ░█████▒            ▒██████████░    ██████████░                                       ▒████████████████████████████░    ░███████████▒░     ░███████▒   ░█████████▒     ░█████████▒      ░██████████░     ▒██████████░    ██████████░             
      ▒████░░░░░░░░░▒████            █████░░░░░░░░░████░      ░█████████████████▒░         ░▒███████              ████████████▒   ████████████░                                       ░█████████████████████████░    █████████████████   ░███████    ████████████░  ▒████████████▒    █████████████    █████████████   ████████████░           
      ▒████░░░░░░░░░█████            █████░░░░░░░░░████░        ▒████████████████████████████████▒               █████████████    ███████████░                                           ░█████████████████████░    ░████████████████▒   ░███████   ▒█████████████████████████████   █████████████░   █████████████    ███████████░            
      ▒████░░░░░░░░░█████            █████░░░░░░░░▒████░          ▒████████████████████████████▒                 ░▒█████████░     ░████████▒                                                ░▒████████████████░        ▒███████████▒     ░██████░    ░██████████████▒░▒█████████░    ░▒█████████░     ░▒█████████░     ░████████▒              
      ▒████▒▒▒▒▒▒▒▒▒█████            █████▒▒▒▒▒▒▒▒▒████░            ░▒██████████████████████░                       ▒█████▒        ░█████▒                                                       ░▒██████████▒           ░▒███████░      ▒█████▒       ░▒████████▒░     ▒█████░         ▒█████▒          ▒█████▒        ░█████▒                
      ▒████▒▒▒▒▒▒▒▒▒█████            █████▒▒▒▒▒▒▒▒▒████░                 ░░▒▒██████████▒░░                            ░█▒░            ▒█░                                                             ░▒████░               ░███░       ░██████            ░▒██░          ▒█░             ░██░             ░██░            ▒█░                 
      ▒████▒▒▒▒▒▒▒▒▒█████            █████▒▒▒▒▒▒▒▒█████░                                                                                                                                                                                ██████                                                                                                 
      ▒██████████████████  ░██████░  ██████████████████░  █████████████████▒▒░░░░░░░░░░▒▒████████████████████████████▒░░░░▒██████████▒░░░▒████████████████████████████████████████████████████████████▒▒░    ░░████████████▒░    ░░    ██████░   ▒█████████▒░░░░▒████████░░░░▒███████████▒░░░░▒████████████░░░░▒██████████▒░░░▒█████████      
      ▒██████████████████            ██████████████████░  ▒███████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████▒▒▒█████████████████▒▒█░    ██████░   ░███████████████████████████████████████████████████████████████████████████████████████      
      ▒██████████████████            ██████████████████░                                                                                                                                                                            ░██████░                                                                                          
      ███████████████████            ██████████████████░                                                                                                                                                                           ▒██████                                                                                             
    ░███████████████████▒            ██████████████████░                                                                                                                                                                         ░█████▒                                                                                            
    ░█████████████████████▒          ██████████████████░                                                                                                                                                                              ░░                                                                                             
  ▒██████████████████████████░       ██████████████████░                                                                                                                                                                                                                                                                            
░███████████████████████████▒        ██████████████████░  ██████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████      
                           ░░░░░░░░░░██████████████████░  ▒█████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████      
                            ░▒█████████████████████████░                                                                                                                                                                                                                                                                                       
                            ░▒▒████████████████████████░                                                                                                                                                                                                                                                                                       
                                  ▒████████████████████░                                                                                                                                                                                                                                                                                       
                                    ░██████████████████░                                                                                                                                                                                                                                                                                       
                                      ░████████████████░                                                                                                                                                                                                                                                                                       
                                        ▒██████████████░                                                                                                                                                                                                                                                                                       
                                         ░█████████████░                                                                                                                                                                                                                                                                                       
                                           ▒███████████░                                                                                                                                                                                                                                                                                       
                                            ░██████████░                                                                                                                                                                                                                                                                                       
                                              █████████▒                                                                                                                                                                                                                                                                                       
                                                ░███████░                                                                                                                                                                                                                                                                                      
                                                  ▒███████░░                                                                                                                                                                                                                                                                                   
                                                    ░████████▒                                                                                                                                                                                                                                                                                 
                                                        ░░░░`

    // Split text into lines for smooth top-to-bottom reveal

    const lines = fullText.split('\n')
    let lineIndex = 0
    let intervalId: NodeJS.Timeout | null = null

    // Use slower interval on mobile for smoother rendering
    const isMobile = window.innerWidth < 768
    const lineInterval = isMobile ? 16 : 8
    console.log('lineInterval', lineInterval)

    const startDelay = setTimeout(
      () => {
        intervalId = setInterval(() => {
          if (lineIndex < lines.length - 1) {
            // Add line by line for smooth top-to-bottom reveal
            setDisplayText((prev) => prev + (lineIndex > 0 ? '\n' : '') + lines[lineIndex])
            lineIndex++
          } else {
            if (intervalId) clearInterval(intervalId)
            setTypewriterComplete(true) // Trigger logo fade-in
          }
        }, lineInterval)
      },
      AUTO_FETCH_ENABLED ? 2000 : 100,
    )

    return () => {
      clearTimeout(startDelay)
      if (intervalId) clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    if (qReply) {
      if (qBubbleTimerRef.current) {
        clearTimeout(qBubbleTimerRef.current)
        speakQVoice(qReply).then()
      }
      qBubbleTimerRef.current = setTimeout(() => {
        setQReply(null)
      }, 10000) // 10 sec
    }

    return () => {
      if (qBubbleTimerRef.current) {
        clearTimeout(qBubbleTimerRef.current)
      }
    }
  }, [qReply])

  useEffect(() => {
    fetchNetworkUploads()
    // Initialize audio on first user interaction
    sounds.init()
  }, [fetchNetworkUploads])

  useEffect(() => {
    const intervalId = setInterval(() => {
      fetchNetworkUploads()
    }, REFRESH_INTERVAL_MS)

    return () => clearInterval(intervalId)
  }, [fetchNetworkUploads])

  // 지갑 연결 직후(모달이 열린 상태에서 publicKey가 생기면) 자동으로 대시보드 이동
  useEffect(() => {
    if (publicKey && showWalletModal) {
      setShowWalletModal(false)
      navigate('/dashboard')
    }
  }, [publicKey, showWalletModal, navigate])

  // Lock body scroll when wallet modal is open
  useEffect(() => {
    if (showWalletModal) {
      // Save current scroll position
      const scrollY = window.scrollY
      // Lock scroll
      document.body.style.overflow = 'hidden'
      document.body.style.position = 'fixed'
      document.body.style.top = `-${scrollY}px`
      document.body.style.width = '100%'

      return () => {
        // Restore scroll
        document.body.style.overflow = ''
        document.body.style.position = ''
        document.body.style.top = ''
        document.body.style.width = ''
        window.scrollTo(0, scrollY)
      }
    }
  }, [showWalletModal])

  // Intersection Observer for card animations
  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = parseInt(entry.target.getAttribute('data-index') || '0')
            setVisibleCards((prev) => new Set(prev).add(index))
          }
        })
      },
      { threshold: 0.1 },
    )

    return () => observerRef.current?.disconnect()
  }, [])

  // Intersection Observer for section visibility
  useEffect(() => {
    sectionObserverRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const sectionId = entry.target.getAttribute('data-section-id')
            if (sectionId) {
              setVisibleSections((prev) => new Set(prev).add(sectionId))
            }
          }
        })
      },
      {
        threshold: 0.1,
        rootMargin: '-50px 0px -100px 0px',
      },
    )

    return () => sectionObserverRef.current?.disconnect()
  }, [])

  const handleCardClick = async (upload: NetworkUpload) => {
    setSelectedPda(upload.pda)

    // Try to load preview if it's an image
    if (upload.extension && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(upload.extension.toLowerCase())) {
      try {
        const result = await download(upload.pda)
        const url = URL.createObjectURL(result.blob)

        setUploads((prev) => prev.map((u) => (u.pda === upload.pda ? { ...u, preview: url } : u)))
      } catch (error) {
        console.error('Failed to load preview:', error)
      }
    }
  }

  const handleEnterApp = () => {
    sounds.click()
    navigate('/dashboard')
  }

  const handleConnectWallet = () => {
    sounds.click()
    setShowWalletModal(true)
  }

  const handleShare = (pda: string, e: React.MouseEvent) => {
    e.stopPropagation()
    navigator.clipboard.writeText(pda)
    setToast('Copied!')
    sounds.confirm()
  }

  const handleSendToQ = async () => {
    const prompt = qInput.trim()
    if (!prompt) return

    if (!Q_MIND_URL) {
      setQReply('Q service is not configured in this environment.')
      setShowQDialog(false)
      setQInput('')
      return
    }

    setIsSendingToQ(true)

    try {
      const res = await fetch(Q_MIND_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt }),
      })

      const data = await res.json()

      const text =
        data?.reply ??
        data?.response ??
        data?.result ??
        data?.message ??
        (typeof data === 'string' ? data : JSON.stringify(data, null, 2))

      setQReply(text)
    } catch (err) {
      console.error(err)
      setQReply('error sending to Q. Please try again later.')
    } finally {
      setIsSendingToQ(false)
      setShowQDialog(false)
      setQInput('')
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyItems: 'center',

        alignItems: 'center',
        alignContent: 'center',
        justifyContent: 'center',
        minHeight: '100dvh',
        height: '100dvh',
        width: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Initial Loading Animation */}
      {showLoading && <LoadingAnimation onComplete={() => setShowLoading(false)} />}
      <div className={'q_div'}
        onMouseEnter={() => setShowQTooltip(true)}
        onMouseLeave={() => setShowQTooltip(false)}
      >
        <img
          src="/assets/q.png"
          alt="angelone"
          style={{
            opacity: 0.8,
            width: '100%',
            objectFit: 'cover',
            cursor: 'pointer',
          }}
          onClick={() => setShowQDialog(true)}
        />
        {qReply && (
          <div className={"q_chat_bubble"} >
            <div
              style={{
                position: 'absolute',
                bottom: -18,
                right: 20,
                width: 0,
                height: 0,
                borderLeft: '12px solid transparent',
                borderRight: '12px solid transparent',
                borderTop: '18px solid rgba(47,255,47,0.6)',
              }}
            />
            <div style={{ fontWeight: 600, marginBottom: 4, opacity: 0.7 }}>Q:</div>
            <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{qReply}</div>
            <div style={{ textAlign: 'right', marginTop: 6, fontSize: 10, opacity: 0.45 }}>auto hide in 10s</div>
          </div>
        )}

        {showQTooltip && !showQDialog && (
          <div
            style={{
              position: 'absolute',
              bottom: '100%',
              right: 10,
              marginBottom: 8,
              background: 'rgba(0,0,0,0.85)',
              color: '#fff',
              padding: '6px 10px',
              borderRadius: 6,
              fontSize: 12,
              whiteSpace: 'nowrap',
              boxShadow: '0 0 10px rgba(0,0,0,0.4)',
              zIndex: 9999,
            }}
          >
            do you want to say something to Q?
          </div>
        )}
      </div>
      <div
        className="hacker-theme"
        style={{
          padding: isMobile ? 0 : 20,
          display: 'flex',
          alignItems: 'center',
          overflowY: isMobile ? 'hidden' : 'auto',
          overflowX: 'hidden',
          outline: 'none',
          border: 'none',
          boxShadow: 'none',
          height: '100dvh',
          width: '100%',
        }}
      >
        {/* Toast Notifications */}
        {toast && <Toast message={toast} onClose={() => setToast(null)} />}

        {/* Content overlay */}
        <div className="relative z-10 flex flex-col  ">
          {/* Wallet Modal */}
          {showWalletModal && (
            <div
              className="fixed inset-0 flex items-center justify-center p-4 opacity-100 bg-black/80 backdrop-blur-sm animate-fade-in-up"
              style={{ zIndex: 9999 }}
            >
              <div onClick={(e) => e.stopPropagation()}>
                <WalletConnectDialog
                  open={true}
                  onClose={() => setShowWalletModal(false)}
                  onConnected={() => {
                    // 지갑 연결 직후 대시보드로 이동
                    navigate('/dashboard')
                    setShowWalletModal(false)
                  }}
                />
              </div>
            </div>
          )}
          {isGeneratorOpen && (
            <div
              className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm"
              style={{ zIndex: 99999 }}
              onClick={() => setShowQDialog(false)}
            >
              <GeneratorPopup open={isGeneratorOpen} onClose={handleGeneratorClose} />
            </div>
          )}
          {showQDialog && (
            <div
              className="fixed inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm"
              style={{ zIndex: 99999 }}
              onClick={() => setShowQDialog(false)}
            >
              <Window onClick={(e) => e.stopPropagation()}>
                <WindowHeader style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>say something to Q</span>
                  <Button style={{ backgroundColor: '#46ce14ff' }} size="sm" onClick={() => setShowQDialog(false)}>
                    <span className="close-icon" />
                  </Button>
                </WindowHeader>
                <WindowContent style={{ background: '#000', color: '#fff' }}>
                  <Frame
                    variant="field"
                    style={{
                      marginTop: '1rem',
                      padding: '0.5rem',
                      width: '15rem',
                    }}
                  >
                    <textarea
                      className={'q_input'}
                      value={qInput}
                      onChange={(e) => setQInput(e.target.value)}
                      rows={4}
                      style={{
                        width: '100%',
                        color: 'white',
                      }}
                      placeholder="e.g. hey how are you"
                    />
                  </Frame>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10, gap: 8 }}>
                    <Button onClick={() => setShowQDialog(false)}>Cancel</Button>
                    <Button
                      onClick={handleSendToQ}
                      disabled={isSendingToQ}
                      style={{ backgroundColor: '#00ff22', color: '#000', fontWeight: 'bold' }}
                    >
                      {isSendingToQ ? 'Sending...' : 'Send'}
                    </Button>
                  </div>
                </WindowContent>
              </Window>
            </div>
          )}
          <div style={{ position: 'relative', height: shellHeight }}>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'tra',
                zIndex: 0,
              }}
            />

            <div
              style={{
                position: 'fixed',
                top: isMobile ? 'calc(var(--launcher-pad) + env(safe-area-inset-top))' : 16,
                left: isMobile ? 'var(--launcher-pad)' : 16,
                right: isMobile ? 'var(--launcher-pad)' : undefined,

                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, 130px)',
                gap: isMobile ? 'var(--launcher-pad)' : 14,
                zIndex: 5,
                pointerEvents: 'auto',
                ...(isMobile
                  ? ({
                      ['--desktop-icon-size']: 'clamp(130px, 42vw, 170px)',
                      ['--desktop-icon-height']: 'clamp(136px, 44vw, 180px)',
                      ['--desktop-icon-font-size']: 'clamp(14px, 3.6vw, 18px)',
                      ['--desktop-icon-inner-padding']: '10px',
                      ['--desktop-icon-label-padding']: '4px 8px',
                    } as CSSProperties)
                  : {}),
              }}
            >
              <DesktopIcon
                id="generate_image"
                label="generate image"
                icon={<NortonScreenSaver size={iconSize} />}
                selected={selectedIcon === 'generate_image'}
                onClick={!isMobile ? () => setSelectedIcon('generate_image') : () => setIsGeneratorOpen(true)}
                onDoubleClick={() => setIsGeneratorOpen(true)}
              />

              <DesktopIcon
                id="iq"
                label="About"
                icon={<WindowsTask size={iconSize} />}
                selected={selectedIcon === 'iq'}
                onClick={
                  !isMobile
                    ? () => setSelectedIcon('iq')
                    : () => {
                        setActiveTab('about')
                        setIsMainWindowOpen(true)
                      }
                }
                onDoubleClick={() => {
                  setActiveTab('about')
                  setIsMainWindowOpen(true)
                }}
              />

              <DesktopIcon
                id="stats"
                label="stats"
                icon={<WindowsKeyboard size={iconSize} />}
                selected={selectedIcon === 'stats'}
                onClick={!isMobile ? () => setSelectedIcon('stats') : () => setIsStatsWindowOpen(true)}
                onDoubleClick={() => setIsStatsWindowOpen(true)}
              />

              <DesktopIcon
                id="database"
                label="IQ Database"
                icon={<MicrosoftAccess2 size={iconSize} />}
                selected={selectedIcon === 'database'}
                onClick={!isMobile ? () => setSelectedIcon('database') : () => window.open('https://iqlabsdb.dev', '_blank')}
                onDoubleClick={() => window.open('https://iqlabsdb.dev', '_blank')}
              />

              {!isMobile && (
                <DesktopIcon
                  id="launch_app"
                  label="Launch App"
                  icon={
                    <div
                      style={{
                        border: 'none',
                        width: launchIconSize,
                        height: launchIconSize,
                        backgroundImage: 'url(/assets/iq_spin.gif)',
                        backgroundSize: 'cover',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'center',
                      }}
                    />
                  }
                  selected={selectedIcon === 'launch_app'}
                  onClick={() => setSelectedIcon('launch_app')}
                  onDoubleClick={handleEnterApp}
                />
              )}
            </div>
            {isMobile && !isMainWindowOpen && !isStatsWindowOpen && (
              <div
                style={{
                  position: 'fixed',
                  left: '50%',
                  top: '52%',
                  transform: 'translate(-50%, -50%)',
                  zIndex: 6,
                  pointerEvents: 'auto',
                  ['--desktop-icon-size']: 'clamp(160px, 52vw, 220px)',
                  ['--desktop-icon-height']: 'clamp(172px, 56vw, 230px)',
                  ['--desktop-icon-font-size']: 'clamp(16px, 4vw, 20px)',
                  ['--desktop-icon-inner-padding']: '12px',
                  ['--desktop-icon-label-padding']: '5px 10px',
                } as CSSProperties}
              >
                <DesktopIcon
                  id="launch_app_center"
                  label="Launch App"
                  icon={
                    <div
                      style={{
                        border: 'none',
                        width: launchIconSize,
                        height: launchIconSize,
                        backgroundImage: 'url(/assets/iq_spin.gif)',
                        backgroundSize: 'cover',
                        backgroundRepeat: 'no-repeat',
                        backgroundPosition: 'center',
                      }}
                    />
                  }
                  selected={false}
                  onClick={handleEnterApp}
                />
              </div>
            )}
            <div
              style={{
                position: 'relative',
                height: shellHeight,
                zIndex: 10,
                alignContent: 'center',
              }}
            >
              <div className="w-full justify-center">
                {/* Hero Section - Horizontal Layout */}
                <div className="  flex flex-col justify-center items-center  max_width_mobile max-w-7xl px-0 ">
                  {/* Hero Grid: REDEFINE left, Buttons right */}

                  <div className="w-full  flex-col  max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
                    {/* Left Side - REDEFINE Text */}
                    {isMainWindowOpen && (
                      <div className="w-full flex flex-col" style={mainWindowStyle}>
                        <Tabs
                          value={activeTab}
                          style={isMobile ? { display: 'flex', width: '100%' } : undefined}
                          onClick={() => sounds.buttonPress()}
                          onChange={(next) => {
                            if (next === 'home' || next === 'about') {
                              setActiveTab(next)
                            }
                          }}
                        >
                          <Tab value="home" style={tabStyle}>
                            Home
                          </Tab>
                          <Tab value="about" style={tabStyle}>
                            About
                          </Tab>
                        </Tabs>
                        <TabBody
                          className={`justify-center flex flex-col ${isMobile ? '' : 'window_height'}`}
                          style={{
                            flex: 1,
                            minHeight: 0,
                            overflowY: isMobile ? 'auto' : 'visible',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: isMobile ? 'flex-start' : 'center',
                            backgroundColor: isMobile ? '#000000' : undefined,
                            padding: isMobile ? 0 : undefined,
                          }}
                        >
                          <WindowHeader style={{ borderColor: 'black', borderWidth: 3 }} className="window-title">
                            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ display: 'inline-block', transform: 'translateY(-1px)' }}>About</span>
                              <Button
                                style={{
                                  transform: 'translate(3px, -1px)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: 22,
                                  height: 22,
                                  minWidth: 22,
                                  minHeight: 22,
                                  padding: 0,
                                }}
                                onClick={() => {
                                  setIsMainWindowOpen(false)
                                  sounds.buttonPress()
                                }}
                              >
                                <span className="close-icon" style={{ width: 12, height: 12, marginLeft: 0, marginTop: 0 }} />
                              </Button>
                            </div>
                          </WindowHeader>
                          <WindowContent
                            style={{
                              overflowY: isMobile ? 'auto' : 'scroll',
                              background: 'rgb(0 33 0)',
                              padding: '0',
                              display: 'flex',
                              flexDirection: 'column',
                              flex: 1,
                              minHeight: 0,
                              position: 'relative',
                              cursor: activeTab === 'home' ? 'pointer' : 'default',
                            }}
                            ref={heroRef}
                            className={`tilt-card flex-1 flex items-center justify-center ${isMobile ? '' : 'iq_exe_height'}`}
                            onClick={
                              activeTab === 'home'
                                ? () => {
                                    navigate('/dashboard')
                                  }
                                : undefined
                            }
                            role={activeTab === 'home' ? 'button' : undefined}
                            aria-label={activeTab === 'home' ? 'Go to dashboard' : undefined}
                          >
                            {activeTab === 'about' ? (
                              <div style={{ padding: '0.25rem', overflowY: 'scroll' }}>
                                {/* PAGE 2: About */}
                                <div
                                  id="about"
                                  className="  flex flex-col justify-center"
                                  style={{ marginTop: 10 }}
                                  data-section-id="about"
                                  ref={(el) => {
                                    if (el) {
                                      sectionRefs.current['about'] = el
                                      if (sectionObserverRef.current) {
                                        sectionObserverRef.current.observe(el)
                                      }
                                    }
                                  }}
                                >
                                  <GroupBox label="***ABOUT***" className=" w-full">
                                    {/* About Header with Logo */}
                                    <div className={'reveal-down'}>
                                      <div className="   text-center mb-12 justify-between">
                                        <div className="small_display_none justify-center mb-6">
                                          <img
                                            src="/assets/iq_logo.svg"
                                            alt="IQ Labs Logo"
                                            className="h-24  w-auto"
                                            style={{
                                              filter: 'drop-shadow(0 0 20px #00ff22)',
                                              imageRendering: 'pixelated',
                                            }}
                                          />
                                        </div>
                                        <WindowHeader style={{ fontSize: 'clamp(18px, 3vw, 24px)' }}>
                                          * About IQ Labs
                                        </WindowHeader>
                                      </div>

                                      {/* About Content */}
                                      <div className="space-y-8">
                                        {/* What is IQ Labs */}
                                        <GroupBox label="WHAT_IS_IQ_LABS?" style={{ backgroundColor: 'transparent' }}>
                                          <p
                                            className="text-sm  leading-relaxed mb-4"
                                            style={{
                                              fontFamily: "'bitArray-A2', monospace",
                                              color: '#d1ffd1',
                                              opacity: 0.8,
                                            }}
                                          >
                                            IQ Labs provides permanent, decentralized file storage on the Solana
                                            blockchain at web2 prices. Upload once, store forever - no subscriptions, no
                                            recurring fees.
                                          </p>
                                        </GroupBox>

                                        {/* How It Works */}
                                        <GroupBox label="HOW_IT_WORKS?">
                                          <p
                                            className="text-sm leading-relaxed"
                                            style={{
                                              fontFamily: "'bitArray-A2', monospace",
                                              color: '#d1ffd1',
                                              opacity: '0.8',
                                            }}
                                          >
                                            We compress and chunk your data, then process it with our proprietary
                                            indexing methods before storing it onchain. This pipeline - rather than just
                                            writing data directly to the blockchain - is what enables our 2000x cost
                                            savings and lightning-fast upload speeds compared to traditional onchain
                                            storage methods.
                                          </p>
                                        </GroupBox>

                                        {/* Key Benefits */}
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                          {[
                                            {
                                              title: '2000x CHEAPER',
                                              desc: 'Optimized pipeline vs state storage',
                                              icon: <Windows95Pifmgr2 size={32} />,
                                            },
                                            {
                                              title: 'PERMANENCE',
                                              desc: 'Your data lives on the ledger forever',
                                              icon: <WindowsShellIcon15 size={32} />,
                                            },
                                            {
                                              title: 'DECENTRALIZED',
                                              desc: 'Distributed across Solana network',
                                              icon: <WindowsTask size={32} />,
                                            },
                                          ].map((feature, i) => (
                                            <Window
                                              key={i}
                                              className="p-6 text-center group cursor-pointer hover:shadow-[0_0_30px_rgba(0,255,0,0.3)] transition-all"
                                            >
                                              <WindowHeader className="text-lg font-bold mb-2">
                                                {feature.title}
                                              </WindowHeader>

                                              <div className="mb-4 flex justify-center transform group-hover:scale-110 transition-transform">
                                                {feature.icon}
                                              </div>
                                              <p
                                                className="text-sm"
                                                style={{
                                                  fontFamily: "'bitArray-A2', monospace",
                                                  color: '#000000',
                                                  opacity: 0.7,
                                                }}
                                              >
                                                {feature.desc}
                                              </p>
                                            </Window>
                                          ))}
                                        </div>

                                        {/* CTA Section */}
                                        <GroupBox label="READY_TO_STORE_ONCHAIN?" className=" w-full p-8 text-center ">
                                          <pre
                                            className="ascii-font text-[0.3vw] md:text-[3px] sm:text-[0.3vw] lg:text-[3px]"
                                            style={{
                                              whiteSpace: 'pre',
                                              height: 'auto',

                                              marginTop: 10,
                                              color: '#41ff00',
                                              position: 'relative',
                                            }}
                                          >
                                            {codeInText}
                                          </pre>

                                          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                                            <Button
                                              onClick={handleEnterApp}
                                              className="btn-primary px-12 py-4 font-bold text-xl rounded-none m-0"
                                              style={{
                                                textShadow: '#41ff00 0 0 50px,#00ff22 0 0 10px',
                                                fontFamily: "'bitArray-A2', monospace",
                                              }}
                                            >
                                              <span className="flex items-center gap-2">
                                                &gt; LAUNCH_APP
                                                <span></span>
                                              </span>
                                            </Button>
                                            <Button
                                              onClick={handleConnectWallet}
                                              className="px-8 py-3 text-lg rounded-none"
                                              style={{
                                                borderColor: '#41ff00',
                                                color: '#41ff00',
                                                fontFamily: "'bitArray-A2', monospace",
                                                backgroundColor: 'transparent',
                                              }}
                                            >
                                              &gt; CONNECT_WALLET
                                            </Button>
                                          </div>

                                          {/* Documentation Links */}
                                          <Button className="flex flex-col sm:flex-row gap-4 justify-center items-center mt-8">
                                            <a
                                              href="https://docs.google.com/document/d/1yaZcpEFZ7gMmhZxuzQpoW5QzIG_hZsqWnFnujKMP4M8/edit?tab=t.0#heading=h.10tgyinymuuq"
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="flex items-center gap-2 px-6 py-3 bg-transparent "
                                            >
                                              <span>&gt; WHITEPAPER</span>
                                            </a>
                                          </Button>
                                        </GroupBox>
                                      </div>
                                    </div>
                                  </GroupBox>
                                </div>
                              </div>
                            ) : (
                              <div
                                style={{
                                  height: '100%',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: isMobile ? 'flex-start' : 'space-between',
                                  overflowY: 'hidden',
                                  position: 'relative',
                                }}
                              >
                                <div
                                  className={' flex window-title item-center justify-center'}
                                  style={{
                                    width: '100%',
                                    height: isMobile ? 'auto' : '100%',
                                    position: 'relative',
                                    zIndex: 101,
                                    flexShrink: 0,
                                  }}
                                >
                                  <div className={'min-h-[160px] sm:min-h-[260px]'} style={{ width: 'fit-content', overflow:'hidden' }}>
                                    <pre
                                      className="redefine_text_margin ascii-font reveal-down line_height_mobile text-[0.3vw] md:text-[2px] sm:text-[2px] lg:text-[2px]"
                                      style={{
                                        whiteSpace: 'pre',

                                        WebkitBackgroundClip: 'text',

                                        color: '#00ff00',

                                        backgroundRepeat: 'no-repeat',
                                        filter: 'contrast(130%) brightness(120%)',
                                        position: 'relative',
                                      }}
                                    >
                                      {displayText}
                                    </pre>
                                  </div>
                                </div>

                                <div
                                  className="launch-app-container w-full flex justify-center"
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    width: '100%',
                                    opacity: typewriterComplete ? 1 : 0,
                                    justifyContent: 'center',
                                    ...(isMobile
                                      ? {
                                          position: 'absolute',
                                          top: '50%',
                                          left: '50%',
                                          transform: 'translate(-50%, -50%)',
                                          padding: 0,
                                          zIndex: 2,
                                        }
                                      : { flexGrow: 1 }),
                                  }}
                                >
                                  <Button
                                    onClick={handleEnterApp}
                                    className="btn-primary start-overlay-button launch-app-btn font-bold rounded-none m-0"
                                    style={{
                                      fontFamily: "'bitArray-A2', monospace",
                                      pointerEvents: typewriterComplete ? 'auto' : 'none',
                                    }}
                                  >
                                    <span className="flex items-center gap-2">
                                      &gt; LAUNCH_APP
                                      <span></span>
                                    </span>
                                  </Button>
                                </div>
                                <div
                                  className="landing-wallpaper"
                                  style={{
                                    width: '100%',
                                    display: 'flex',
                                    justifyContent: 'center',
                                    alignItems: 'flex-end',
                                    marginTop: isMobile ? 0 : '10px',
                                    paddingBottom: isMobile ? undefined : '12px',
                                    position: 'sticky',
                                    bottom: 0,
                                    ...(isMobile
                                      ? {
                                          flexGrow: 1,
                                          minHeight: 0,
                                          overflow: 'hidden',
                                        }
                                      : {}),
                                  }}
                                >
                                  <div
                                    className="landing-wallpaper-inner"
                                    style={{
                                      width: '100%',
                                      height: isMobile ? '100%' : 'auto',
                                      margin: 0,
                                      position: 'relative',
                                      display: 'flex',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <img
                                      onMouseEnter={playZoWowHoverSound}
                                      className="landing-wallpaper-img"
                                      style={{
                                        width: '100%',
                                        maxWidth: '100%',
                                        height: isMobile ? '100%' : 'auto',
                                        maxHeight: '100%',
                                        objectFit: isMobile ? undefined : 'contain',
                                        display: 'block',
                                      }}
                                      src={'/assets/mdonaldfinal.png'}
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </WindowContent>
                        </TabBody>
                      </div>
                    )}
                    {/* Right Side - Buttons + Stats + Latest Upload */}
                    {isStatsWindowOpen && (
                      <div
                        style={
                          isMobile
                            ? undefined
                            : {
                                gridColumn: '1 / -1',
                                justifySelf: 'center',
                                width: 'min(100%, 560px)',
                              }
                        }
                      >
                        <Window style={statsWindowStyle}>
                          <WindowHeader>
                          <div
                            style={{
                              justifyContent: 'space-between',
                              display: 'flex',
                              width: '100%',
                              alignItems: 'center',
                            }}
                          >
                            <span style={{ display: 'inline-block', transform: 'translateY(-2px)' }}>Stats</span>
                            <div style={{ display: 'flex', alignItems: 'center' }}>
                              <Button
                                style={{
                                  width: 'fit-content',
                                  padding: '0 6px',
                                  height: 22,
                                  minHeight: 22,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: 'black',
                                  color: '#FFEA00',
                                  lineHeight: 1,
                                  transform: 'translateY(-2px)',
                                  cursor: 'pointer',
                                  fontFamily: 'bitArray-A2',
                                }}
                                onClick={() => {
                                  fetchNetworkUploads()
                                  sounds.buttonPress()
                                }}
                                onMouseEnter={() => {
                                  sounds.beep()
                                }}
                                disabled={statsRefreshing}
                              >
                                {statsRefreshing ? 'Refreshing...' : 'REFRESH STATS'}
                              </Button>

                              <Button
                                style={{
                                  transform: 'translate(3px, -2px)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: 22,
                                  height: 22,
                                  minWidth: 22,
                                  minHeight: 22,
                                  padding: 0,
                                }}
                                onClick={() => {
                                  setIsStatsWindowOpen(false)
                                  sounds.buttonPress()
                                }}
                              >
                                <span className="close-icon" style={{ width: 12, height: 12, marginLeft: 0, marginTop: 0 }} />
                              </Button>
                            </div>
                          </div>
                          </WindowHeader>
                          <WindowContent
                            style={{
                              flex: 1,
                              minHeight: 0,
                              overflowY: isMobile ? 'auto' : 'visible',
                              display: 'flex',
                              flexDirection: 'column',
                            }}
                          >
                            <div className="flex flex-col gap-6 justify-center items-stretch">
                              {/* Network Stats */}
                              <Window
                                className="display_none_mobile text-center window"
                                style={{ backgroundColor: 'black' }}
                              >
                                <WindowHeader className="window-title">
                                  <span> TOTAL_STORED</span>
                                </WindowHeader>

                                <WindowContent style={{ padding: '5px' }}>
                                  <div
                                    className="text-4xl font-bold"
                                    style={{
                                      fontFamily: "'bitArray-A2', monospace",

                                      color: '#00ff22',
                                      letterSpacing: '2px',
                                    }}
                                  >
                                    {formatBytes(totalStorageBytes)}
                                  </div>

                                  <Frame variant="well" shadow>
                                    <span style={{ backgroundColor: '#001e81', color: '#00ff22', padding: '4px' }}>
                                      {totalFileCount} FILES UPLOADED
                                    </span>
                                  </Frame>
                                </WindowContent>
                              </Window>

                              {/* Latest Upload Preview */}
                              <Window className={'small-no-line small-no-padding'} style={{ background: '#000000' }}>
                                <WindowContent className={'small-no-padding'}>
                                  <GroupBox className={'small-no-padding'} label="LATEST_UPLOAD">
                                    <div className="flex items-center gap-2 mb-3"></div>
                                    {uploads.length > 0 ? (
                                      <div
                                        className=" hover:bg-[#d1ffd1] hover:bg-opacity-5 transition-all cursor-pointer"
                                        onClick={(e) => handleShare(uploads[0].pda, e)}
                                      >
                                        {uploads[0].preview ? (
                                          <img
                                            src={uploads[0].preview}
                                            alt="Latest upload"
                                            className="w-full h-24 object-cover mb-2"
                                            style={{
                                              imageRendering: 'pixelated',
                                              filter: 'contrast(1.2) hue-rotate(90deg)',
                                            }}
                                          />
                                        ) : (
                                          <div className="w-full h-24 flex items-center justify-center mb-2">
                                            {getFileIcon(uploads[0].extension || '')}
                                          </div>
                                        )}
                                        <div
                                          className="flex items-center justify-between text-xs"
                                          style={{
                                            textShadow: '#00ff22 0 0 50px,#00ff22 0 0 10px',
                                            fontFamily: "'bitArray-A2', monospace",
                                            color: '#000000',
                                          }}
                                        >
                                          <span>.{uploads[0].extension || 'bin'}</span>
                                          <span className="opacity-70">{getRelativeTime(uploads[0].timestamp)}</span>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="">
                                        <div className="w-full flex flex-col items-center justify-center mb-2">
                                          <div
                                            onMouseEnter={() => sounds.success()}
                                            style={{
                                              padding: '4px',
                                              height: 210,
                                              backgroundColor: 'rgba(0, 0, 0, 0.5)',
                                            }}
                                          >
                                            <Monitor
                                              backgroundStyles={{
                                                border: 'none',
                                                backgroundColor: '#000000',
                                                backgroundImage: 'url(/assets/iq_spin.gif)',
                                                backgroundSize: 'contain',
                                                backgroundRepeat: 'no-repeat',
                                                backgroundPosition: 'center',
                                              }}
                                            />
                                          </div>
                                          <span style={{ color: 'yellowgreen', backgroundColor: 'blue', margin: 7 }}>
                                            -Please upload your file-{' '}
                                          </span>
                                          <Frame
                                            variant="field"
                                            style={{
                                              textShadow: '#00ff22 0 0 50px,#00ff22 0 0 10px',
                                              fontFamily: "'bitArray-A2', monospace",
                                              padding: 9,
                                              color: '#FFEA00',

                                              fontSize: '16px',
                                            }}
                                          >
                                            NO_UPLOADS
                                          </Frame>
                                        </div>
                                        <div
                                          className="flex items-center justify-between text-xs"
                                          style={{ fontFamily: "'bitArray-A2', monospace", color: '#000000' }}
                                        >
                                          <span>---</span>
                                          <span>---</span>
                                        </div>
                                      </div>
                                    )}
                                  </GroupBox>
                                </WindowContent>
                              </Window>
                            </div>
                          </WindowContent>
                        </Window>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Frame
        style={{
          bottom: 0,
          left: 0,
          right: 0,
          position: isMobile ? 'fixed' : 'absolute',
          minWidth: '100vw',
          padding: 0,
          margin: 0,
          display: 'flex',
          backgroundSize: '100%',
          backgroundColor: '#41FF00',
          zIndex: '98',
          justifyContent: 'space-between',
          alignItems: 'center',
          justifyItems: 'center',
          height: taskbarHeightCss,
          minHeight: taskbarHeightCss,
          paddingBottom: isMobile ? 'env(safe-area-inset-bottom)' : 0,
        }}
      >
        <div ref={startButtonRef}>
          <Button
            onMouseEnter={() => sounds.click()}
            onClick={() => setOpen(!open)}
            active={open}
            style={{
              fontWeight: 'bold',
              backgroundColor: '#41FF00',
              minHeight: isMobile ? 44 : undefined,
              padding: isMobile ? '6px 12px' : undefined,
            }}
          >
            <img src="/assets/iq_logo_black.svg" alt="IQ Labs Logo" style={{ height: '20px', marginRight: 4 }} />
            Start
          </Button>
        </div>
        {open && (
          <div
            ref={startMenuRef}
            style={{
              position: 'absolute',
              left: '0',
              bottom: '100%',
            }}
          >
            <MenuList onClick={() => setOpen(false)}>
	            <MenuListItem
	              onMouseEnter={() => sounds.beep()}
	              onClick={() => {
	                window.open('https://jup.ag/?buy=3uXACfojUrya7VH51jVC1DCHq3uzK4A7g469Q954LABS')
	              }}
	            >
	              <Windows95Pifmgr2 size={20} />
	              Buy $IQ
            </MenuListItem>
            <MenuListItem
              onMouseEnter={() => sounds.beep()}
              onClick={() => {
                window.open('https://x.com/IQLabsOfficial')
              }}
            >
              <MicrosoftExcel size={20} />
              Twitter
            </MenuListItem>

            <MenuListItem
              onMouseEnter={() => sounds.beep()}
              onClick={() => {
                window.open('https://t.me/IQLabsPortal')
              }}
            >
              <WindowsNarrator size={20} />
              Telegram
            </MenuListItem>
            <Separator />
            <MenuListItem
              onMouseEnter={() => sounds.beep()}
              onClick={() => {
                window.open(
                  'https://docs.google.com/document/d/1yaZcpEFZ7gMmhZxuzQpoW5QzIG_hZsqWnFnujKMP4M8/edit?tab=t.0#heading=h.10tgyinymuuq',
                )
              }}
            >
              Whitepaper
            </MenuListItem>
            </MenuList>
          </div>
        )}
      </Frame>
    </div>
  )
}
