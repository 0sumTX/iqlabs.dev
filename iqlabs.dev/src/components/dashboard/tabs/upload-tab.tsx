import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useWallet } from '@solana/wallet-adapter-react'
import { Connection, PublicKey, Transaction as LegacyTransaction, VersionedTransaction } from '@solana/web3.js'
import { Buffer } from 'buffer'
import apiClientV2, {
  type ManagedUploadJob,
  type ManagedUploadRegistryEntry,
  type ManagedUploadStatus,
  type ManagedWallet,
  type SelfUploadBatchResponse,
  type SelfUploadChunkStatus
} from '@/lib/api-client-v2'
import sounds from '@/lib/soundEffects'
import {
  reconstructTransaction,
  signAndSendTransaction,
  batchSignTransactions,
  confirmTransaction,
  fileToBase64,
  PriorityConfig,
  UPLOAD_CANCELLED
} from '@/lib/upload-utils'
import { Button, Frame, GroupBox, ProgressBar, Radio, WindowContent, WindowHeader } from 'react95'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers/auth-provider'
import { AuthModal } from '@/components/account/auth-modal'
import { LoadingBar } from '@/components/ui/loading-bar'
import { formatFileSize } from '@/lib/file-utils'
import useDownload from '@/hooks/useDownload'
import useDownloadProgressWindow from '@/hooks/useDownloadProgressWindow'
import DownloadProgressWindow from '../components/download-progress-window'

const TEXT_MIME_PREFIXES = [
  'text/',
  'application/json',
  'application/javascript',
  'application/xml',
  'application/graphql',
  'application/sql',
]

const TEXT_EXTENSIONS = [
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.yaml',
  '.yml',
  '.xml',
  '.html',
  '.htm',
  '.js',
  '.ts',
  '.tsx',
  '.css',
  '.scss',
  '.py',
  '.rs',
  '.go',
]

export const WALLET_MODE_KEY = 'iqlabs_wallet_mode'

type UploadMode = 'self' | 'managed'

const readStoredMode = (): UploadMode => {
  if (typeof window === 'undefined') return 'managed'
  const value = window.localStorage.getItem(WALLET_MODE_KEY)
  return value === 'self' || value === 'managed' ? (value as UploadMode) : 'managed'
}

const SOLANA_RPC = import.meta.env.VITE_SOLANA_RPC || 'https://api.mainnet-beta.solana.com'
const SOLANA_WS = (import.meta.env.VITE_SOLANA_WS as string | undefined)?.trim()
const SOLSCAN_BASE_URL = 'https://solscan.io'
const SELF_SIGN_BATCH_SIZE = Math.max(1, Number(import.meta.env.VITE_SELF_SIGN_BATCH_SIZE ?? 200))
const LAMPORTS_PER_SOL = 1_000_000_000
const SELF_AUTH_MESSAGE = 'IQLabs Self Upload Auth v1'
let managedBalanceFetchedForUser: string | null = null
let cachedManagedBalanceLamports: number | null = null
let managedWalletFetchedForUser: string | null = null
let cachedManagedWallet: ManagedWallet | null = null
let cachedManagedWalletRefreshedAt: number | null = null

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const guessUploadMethod = (file: File): number => {
  const mime = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()

  const matchesTextMime = TEXT_MIME_PREFIXES.some(prefix => mime.startsWith(prefix))
  if (matchesTextMime) {
    return 0
  }

  const matchesTextExtension = TEXT_EXTENSIONS.some(ext => name.endsWith(ext))
  if (matchesTextExtension) {
    return 0
  }

  return 1
}

interface UploadFile {
  file: File
  id: string
  status: 'pending' | 'uploading' | 'success' | 'error'
  progress: number
  fileExtension?: string
  sessionPubkey?: string
  finalizeTxSig?: string
  error?: string
  previewUrl?: string
  totalChunks: number
  sentChunks: number
  confirmedChunks: number
  jobId?: string
  managedStatus?: ManagedUploadStatus
  mode: UploadMode
}
const uploadText = String.raw`                                                                                                                                                                                                        
                                                                                                                                                                                                        
    ░                                                                                                                                                                                                   
    ▓▒░░                                                                                                                                                                                                
    ▓███▒░                                                                                                                                                                                              
    ▓█████▓▒░                                                                                                                                                                                           
    ▓████████▓░░                                                                                                                                                   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     
    ▓███████████▓░            ░░░░░░░░░░░░░░                                                                                                                       ▒███████████████████████████████▓░░  
    ▓█████████████░           ▓█████████████░                                                                                                                      ▒█████████████████████████████████▓░ 
    ▓█████████████░           ▓█████████████░                                                                                                                      ▒██████████████████████████████████░ 
    ▓█████████████░           ▓█████████████░                                                                                                                      ▒██████████████████████████████████░ 
    ▓█████████████░           ▓█████████████░                                          ░░░░░░░░░░░░░░░                             ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░▒██████████████████████████████████░ 
    ▓█████████████░           ▓█████████████░                                          ░█████████████▒                             ░██████████████████████████████░▒███████████▓▒▒▒▒▒▒▒▒▒▒████████████░ 
    ▓█████████████░           ▓█████████████░                                          ░█████████████▒                             ░██████████████████████████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░                                          ░█████████████▒     ░░░░░░░░░░░░░░░░░░░░░░  ░██████████████████████████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒░░   ░█████████████▒   ░▓██████████████████████▓░░██████████████████████████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░██████████████████████████████████████░  ░█████████████▒  ░█████████████████████████░░██████████████████████████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░███████████████████████████████████████░ ░█████████████▒  ░█████████████████████████░░██████████████████████████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░███████████████████████████████████████▓ ░█████████████▒  ░█████████████████████████░░████████████▒░░░░░░░░░░░██████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░███████████████████████████████████████▓ ░█████████████▒  ░█████████░░░░░░░░▓███████░░████████████░          ░██████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░███████████████████████████████████████▓ ░█████████████▒  ░█████████        ▓███████░░████████████░       ░░▒███████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░██████████████▓▓▓▓▓▓▓▓▓▓▓▓█████████████▓ ░█████████████▒  ░█████████░       ▓███████░░████████████░   ░░▒▓██████████░▒███████████▒          ▓███████████░ 
    ▓█████████████░           ▓█████████████░░█████████████▓           ░█████████████▓ ░█████████████▒  ░█████████░       ▓███████░░████████████░░░▒██████████████░▒███████████▒ ░░░░░░░░░▓███████████░ 
    ▓█████████████░           ▓█████████████░░█████████████▓           ░█████████████▓ ░█████████████▒  ░█████████░       ▓███████░░██████████████████████████████░▒███████████▒ ▒████████████████████░ 
    ▓█████████████░           ▓█████████████░░█████████████▓ ░▒▒▒▒▒▒▒▒▒▓█████████████▓ ░█████████████▒  ░█████████░       ▓███████░░██████████████████████████████░▒███████████▒ ▒████████████████████░ 
    ▓█████████████░          ░▓█████████████░░█████████████▓ ░███████████████████████▓ ░█████████████▒  ░█████████░       ▓███████░░██████████████████████████████░▒███████████▒ ▒████████████████████░ 
    ▓██████████████▓▓▓▓▓▓▓▓▓▓▓██████████████░░█████████████▓ ░███████████████████████▓ ░█████████████▒  ░█████████░       ▓███████░░██████████████████████████████░▒███████████▒ ▒████████████████████░ 
    ▓███████████████████████████████████████░░█████████████▓ ░███████████████████████▓ ░█████████████▒  ░█████████▓▓▓▓▓▓▓▓████████░░█████████████████████▓▒▒██████░▒███████████▒ ▒███████████████████░  
    ▓███████████████████████████████████████░░█████████████▓ ░███████████████████████▒ ░█████████████▒  ░█████████████████████████░░██████████████████▓░░  ░██████░▒███████████░ ░▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒░░   
    ▓███████████████████████████████████████░░█████████████▓ ░██████████████████████▒░ ░█████████████▒░░░░░░░░░▒██████████████████░░██████████████▓▒░░     ░██████░▒████████▓░░                         
    ▒██████████████████████████████████████▓ ░█████████████▓ ░███████████████████▓▒░   ░█████████████████▓▓▓▓▓▓░░▓████████████████░░████████████▒░         ░██████░▒█████▓░░                            
     ▒████████████████████████████████████▒░ ░█████████████▓  ░░░░░░░░░░░░░░░░░░░      ░████████████████████████▒░▒▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░████████████░          ░██████░▒██▓▒░                               
      ░░▒▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░   ░█████████████▓                           ░██████████████████████████░░               ░████████████░          ░██████░░▒░░▒░                               
                                             ░█████████████▓                           ░███████████████████████████▓░              ░████████████░          ░██████▓▒▒███▒                               
                                             ░█████████████▓                           ░█████████████████████████████▒░            ░████████████░          ░████████████░                               
                                             ░█████████████▓                           ░██████████████████████████████▓░           ░██████████▓░░           ░░░░░░░░░░░░░                               
                                             ░█████████████▓                           ░▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░         ░███████▒░░                                                          
                                             ░█████████████▓                                                                       ░████▒░░                                                             
                                             ░█████████████▓                                                                       ░█▒░░                                                                
                                             ░█████████████▓                                                                       ░░                                                                   
                                             ░████████████▓░                                                                                                                                            
                                             ░█████████▓░░                                                                                                                                              
                                             ░██████▓░░                                                                                                                                                 
                                             ░███▓░░                                                                                                                                                    
                                             ░▓▒░                                                                                                                                                       
                                                                                                                                                                                                        
                                                                                                                                                                                                        
                                                                                                                                                                                                        `
const dropText = String.raw`                                                                                                                                                                                                        
                                                        ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                                                                                                 
                                                        ░██████████████████████████████████████████████▓▒░                                                                                              
    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░    ░█████████████████████████████████████████████████▓░                                     ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░       
   ░████████████████████████████████████████████████▓░░ ░███████████████████████████████████████████████████▒                                    ████████████████████████████████████████████████▓░░    
   ░██████████████████████████████████████████████████▓ ░████████████████████████████████████████████████████░                                   ▓██████████████████████████████████████████████████░   
   ░██████████████████████████████████████████████████▓ ░████████████████████████████████████████████████████▒                                   ▓███████████████████████████████████████████████████░  
   ░██████████████████████████████████████████████████▓ ░███████████████████████████████████████████████████▓░  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  ▓███████████████████████████████████████████████████▓  
   ░██████████████████████████████████████████████████▓ ░█████████████████████████████████████████████████▒░░░▓▓███████████████████████████████░ ▓████████████████████████████████████████████████████  
   ░██████████████████████████████████████████████████▓ ░████████████████████████████████████████████████░░▒███████████████████████████████████░ ▓████████████████████████████████████████████████████  
   ░██████████████████████████████████████████████████▓ ░███████████████████████████████████████████████░░▓████████████████████████████████████░ ▓████████████████████████████████████████████████████  
   ░██████████████████████████████████████████████████▓ ░█████████████████▓░░░░░░░░░░░░░░░░█████████████ ░█████████████████████████████████████░ ▓████████████████████████████████████████████████████  
   ░██████████████████▓▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▓███████████████▓ ░█████████████████▓               ░████████████▓ ░█████████████████████████████████████░ ▓█████████████████▓▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▓██████████████████  
   ░██████████████████░               ▒███████████████▓ ░█████████████████▓               ░████████████▓ ░█████████████████████████████████████░ ▓█████████████████▒               ░██████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓█████████████▓ ░█████████████████████████████████████░ ▓█████████████████▒               ░██████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░████████████████▓▓▓▓▓▓▓▓▓▓▓▓▓████████░ ▓█████████████████▒  ░░░░░░░░░░░░░▒██████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████████  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████████  
   ░██████████████████░               ▒███████████████▓ ░███████████████████████████████████████████████ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓██████████████████████████████▒  
   ░██████████████████░               ▒███████████████▓ ░██████████████████████████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓█████████████████████████████▓░  
   ░██████████████████░               ▒███████████████▓ ░████████████████████████████████████████████░░░ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓███████████████████████████▓░    
   ░██████████████████░               ▒███████████████▓ ░█████████████████▓░▒█████████████████████████▒░ ░███████████████░             ▓███████░ ▓█████████████████▒  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒░░      
   ░██████████████████░               ▒███████████████▓ ░█████████████████▓░ ░▒████████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒                                    
   ░██████████████████░               ▒███████████████▓ ░█████████████████▓░   ░▒██████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒                                    
   ░██████████████████░               ▒███████████████▓ ░█████████████████▓░     ░▒████████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓▓▓▓▓▓▓▓▓▓▓▓▓████████████████▓ ░█████████████████▓░       ░░██████████████████▓ ░███████████████░             ▓███████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▓ ░█████████████████▓░         ░░▓███████████████▓ ░████████████████▓▓▓▓▓▓▓▓▓▓▓▓▓████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▓ ░█████████████████▓░           ░░▓█████████████▓ ░█████████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▓ ░█████████████████▓░             ░░████████████▓ ░█████████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▓ ░█████████████████▓░              ░████████████▓ ░█████████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▓ ░█████████████████▓░              ░█████████████ ░█████████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓█████████████████████████████ ░██████████████████░              ░█████████████░░▓████████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓████████████████████████████▒ ░█████████████████▒               ░░░░░░░░░░░░░░░ ░▒███████████████████████████████████░ ▓█████████████████▒                                    
   ░██████████████████░  ▓█████████████████████████▓▒░  ░██████████████▒░░                                  ░░▒▓▓██████████████████████████████░ ▓█████████████████▒                                    
   ░████████████████▓▒░  ░░░░░░░░░░░░░░░░░░░░░░░░░░     ░██████████▓▒░░                                                                          ▓███████████████▓░░                                    
   ░█████████████▓▒░                                    ░███████▓▒░░                                                                             ▓████████████▓░░                                       
   ░██████████▓▒░                                       ░████▓▒░                                                                                 ▓█████████▓░░                                          
   ░███████▓▒░                                          ▒█▓▒░                                                                                    ▓██████▓▒░                                             
   ░████▓▒░                                             ░░                                                                                       ▓███▓▒░                                                
   ░█▓▒░                                                                                                                                         █▓▒░                                                   
    ░                                                                                                                                            ░                                                      
                                                                                                                                                                                                        
                                                                                                                                                                                                        
                                                                                                                                                                                                        `
export function UploadTab() {

  const { publicKey, signTransaction, signAllTransactions, signMessage } = useWallet()
  const auth = useAuth()
  const [mode, setMode] = useState<UploadMode>(() => readStoredMode())

  const [showAuthModal, setShowAuthModal] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [files, setFiles] = useState<UploadFile[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [playingAudio, setPlayingAudio] = useState<{ [key: string]: boolean }>({})
  const [audioProgress, setAudioProgress] = useState<{ [key: string]: number }>({})
  const audioRefs = useRef<{ [key: string]: HTMLAudioElement }>({})
  const animationFrameRefs = useRef<{ [key: string]: number }>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { download } = useDownload()
  const {
    isOpen: downloadWindowOpen,
    percent: downloadPercent,
    logs: downloadLogs,
    jobId: downloadJobId,
    hide: hideDownloadWindow,
    markComplete: finishDownloadWindow,
    startDirectDownload,
    appendLog: appendDownloadLog,
    callbacks: downloadCallbacks,
  } = useDownloadProgressWindow()
  const cancelTokensRef = useRef<Record<string, boolean>>({})
  const stopAllRef = useRef(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isStopping, setIsStopping] = useState(false)
  const [managedWallet, setManagedWallet] = useState<ManagedWallet | null>(null)
  const [managedWalletLoading, setManagedWalletLoading] = useState(false)
  const [managedWalletError, setManagedWalletError] = useState<string | null>(null)
  const [managedWalletRefreshedAt, setManagedWalletRefreshedAt] = useState<number | null>(null)
  const hasAutoRefreshedManagedWallet = useRef(false)
  const [lastManagedUpload, setLastManagedUpload] = useState<ManagedUploadRegistryEntry | null>(null)
  const [lastManagedLoading, setLastManagedLoading] = useState(false)
  const [lastManagedError, setLastManagedError] = useState<string | null>(null)
  const [selfDownloadSession, setSelfDownloadSession] = useState('')
  const [selfDownloadTouched, setSelfDownloadTouched] = useState(false)
  const [selfDownloadLoading, setSelfDownloadLoading] = useState(false)
  const [selfDownloadError, setSelfDownloadError] = useState<string | null>(null)
  const [selfDownloadMeta, setSelfDownloadMeta] = useState<{
    filename: string
    extension: string
    size: number
  } | null>(null)
  const [selfAuthSignature, setSelfAuthSignature] = useState<string | null>(null)
  const [selfAuthWallet, setSelfAuthWallet] = useState<string | null>(null)

  // Persist wallet mode preference to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(WALLET_MODE_KEY, mode)
  }, [mode])

  useEffect(() => {
    const latestSelfSession = [...files]
      .reverse()
      .find(file => file.mode === 'self' && typeof file.sessionPubkey === 'string' && file.sessionPubkey.length > 0)

    if (!latestSelfSession?.sessionPubkey) return
    if (selfDownloadTouched) return
    if (selfDownloadSession === latestSelfSession.sessionPubkey) return

    setSelfDownloadSession(latestSelfSession.sessionPubkey)
  }, [files, selfDownloadSession, selfDownloadTouched])

  useEffect(() => {
    if (!publicKey) {
      setSelfAuthSignature(null)
      setSelfAuthWallet(null)
      return
    }
    const currentPubkey = publicKey.toBase58()
    if (selfAuthWallet && selfAuthWallet !== currentPubkey) {
      setSelfAuthSignature(null)
      setSelfAuthWallet(null)
    }
  }, [publicKey, selfAuthWallet])

  const ensureSelfAuth = useCallback(async (): Promise<string> => {
    if (!publicKey) {
      throw new Error('Connect a wallet to continue.')
    }
    if (!signMessage) {
      throw new Error('Connected wallet does not support message signing.')
    }

    const currentPubkey = publicKey.toBase58()
    if (selfAuthSignature && selfAuthWallet === currentPubkey) {
      return selfAuthSignature
    }

    const message = new TextEncoder().encode(SELF_AUTH_MESSAGE)
    const signatureBytes = await signMessage(message)
    const signatureBase64 = Buffer.from(signatureBytes).toString('base64')
    setSelfAuthSignature(signatureBase64)
    setSelfAuthWallet(currentPubkey)
    return signatureBase64
  }, [publicKey, signMessage, selfAuthSignature, selfAuthWallet])

  const openAuthModal = (targetMode: 'login' | 'register' = 'login') => {
    setAuthMode(targetMode)
    setShowAuthModal(true)
  }

  const closeAuthModal = () => setShowAuthModal(false)

  const handleLogout = async () => {
    try {
      await auth.logout()
      setManagedWallet(null)
      setManagedWalletRefreshedAt(null)
    } catch (error) {
      console.error('[Auth] Failed to logout', error)
    }
  }

  const refreshManagedWalletBalance = useCallback(async () => {
    if (!auth.isAuthenticated) {
      return
    }

    const userKey = auth.user?.id ?? auth.user?.email ?? 'unknown'
    try {
      const balance = await apiClientV2.getManagedWalletBalance()
      if (balance === null) {
        cachedManagedBalanceLamports = null
        managedBalanceFetchedForUser = userKey
        if (managedWalletFetchedForUser === userKey && cachedManagedWallet) {
          cachedManagedWallet = { ...cachedManagedWallet, balanceLamports: null }
        }
        return
      }
      setManagedWallet(prev => (prev ? { ...prev, balanceLamports: balance } : prev))
      cachedManagedBalanceLamports = balance
      managedBalanceFetchedForUser = userKey
      if (managedWalletFetchedForUser === userKey && cachedManagedWallet) {
        cachedManagedWallet = { ...cachedManagedWallet, balanceLamports: balance }
      }
    } catch (error: any) {
      console.error('[ManagedUpload] Failed to load wallet balance', error)
      setManagedWalletError(error?.message ?? 'Failed to load managed wallet balance')
    }
  }, [auth.isAuthenticated, auth.user?.id, auth.user?.email])

  const refreshManagedWallet = useCallback(async (options: { refresh?: boolean } = {}) => {
    if (!auth.isAuthenticated) {
      setManagedWallet(null)
      setManagedWalletRefreshedAt(null)
      managedBalanceFetchedForUser = null
      cachedManagedBalanceLamports = null
      return
    }

    const userKey = auth.user?.id ?? auth.user?.email ?? 'unknown'
    if (managedWalletFetchedForUser && managedWalletFetchedForUser !== userKey) {
      cachedManagedWallet = null
      cachedManagedWalletRefreshedAt = null
      managedWalletFetchedForUser = null
    }

    const shouldFetchWallet = managedWalletFetchedForUser !== userKey
    const shouldFetchBalance = Boolean(options.refresh) || managedBalanceFetchedForUser !== userKey

    if (!shouldFetchWallet && !shouldFetchBalance) {
      setManagedWallet(cachedManagedWallet)
      setManagedWalletRefreshedAt(cachedManagedWalletRefreshedAt)
      setManagedWalletError(null)
      return
    }

    setManagedWalletLoading(true)
    setManagedWalletError(null)

    try {
      if (shouldFetchWallet) {
        try {
          const wallet = await apiClientV2.getManagedWallet({ refresh: options.refresh })
          managedWalletFetchedForUser = userKey
          if (wallet) {
            const balanceLamports = shouldFetchBalance
              ? wallet.balanceLamports
              : cachedManagedBalanceLamports ?? wallet.balanceLamports
            const cachedWallet = { ...wallet, balanceLamports }
            cachedManagedWallet = cachedWallet
            setManagedWallet(cachedWallet)
          } else {
            cachedManagedWallet = null
            setManagedWallet(null)
          }
        } catch (error: any) {
          if (error?.status === 404) {
            managedWalletFetchedForUser = userKey
            cachedManagedWallet = null
            setManagedWallet(null)
          } else {
            console.error('[ManagedUpload] Failed to load wallet', error)
            setManagedWalletError(error?.message ?? 'Failed to load managed wallet')
          }
        }
      } else {
        setManagedWallet(cachedManagedWallet)
      }

      if (shouldFetchBalance) {
        try {
          const balance = await apiClientV2.getManagedWalletBalance()
          if (balance !== null) {
            setManagedWallet(prev => (prev ? { ...prev, balanceLamports: balance } : prev))
            cachedManagedBalanceLamports = balance
            if (managedWalletFetchedForUser === userKey && cachedManagedWallet) {
              cachedManagedWallet = { ...cachedManagedWallet, balanceLamports: balance }
            }
          } else {
            cachedManagedBalanceLamports = null
            if (managedWalletFetchedForUser === userKey && cachedManagedWallet) {
              cachedManagedWallet = { ...cachedManagedWallet, balanceLamports: null }
            }
          }
          managedBalanceFetchedForUser = userKey
        } catch (error: any) {
          console.error('[ManagedUpload] Failed to load wallet balance', error)
          setManagedWalletError(error?.message ?? 'Failed to load managed wallet balance')
        }
      }
    } finally {
      setManagedWalletLoading(false)
      const refreshedAt = Date.now()
      setManagedWalletRefreshedAt(refreshedAt)
      cachedManagedWalletRefreshedAt = refreshedAt
    }
  }, [auth.isAuthenticated, auth.user?.id, auth.user?.email])

  const fetchLastManagedUpload = useCallback(async () => {
    if (!auth.isAuthenticated) {
      setLastManagedUpload(null)
      return
    }

    setLastManagedLoading(true)
    setLastManagedError(null)

    try {
      const result = await apiClientV2.listManagedUploadRegistry({ limit: 1, offset: 0 })
      setLastManagedUpload(result.uploads[0] ?? null)
    } catch (error: any) {
      console.error('[ManagedUpload] Failed to load latest upload', error)
      setLastManagedError(error?.message ?? 'Failed to load latest managed upload')
      setLastManagedUpload(null)
    } finally {
      setLastManagedLoading(false)
    }
  }, [auth.isAuthenticated])

  const handleCreateManagedWallet = useCallback(async () => {
    if (!auth.isAuthenticated) {
      setManagedWalletError('Sign in to create a managed wallet')
      return
    }

    setManagedWalletLoading(true)
    setManagedWalletError(null)
    try {
      const wallet = await apiClientV2.createManagedWallet()
      const userKey = auth.user?.id ?? auth.user?.email ?? 'unknown'
      managedWalletFetchedForUser = userKey
      cachedManagedWallet = wallet
      setManagedWallet(wallet)
      await refreshManagedWalletBalance()
      const refreshedAt = Date.now()
      setManagedWalletRefreshedAt(refreshedAt)
      cachedManagedWalletRefreshedAt = refreshedAt
    } catch (error: any) {
      console.error('[ManagedUpload] Failed to create wallet', error)
      setManagedWalletError(error?.message ?? 'Failed to create managed wallet')
    } finally {
      setManagedWalletLoading(false)
    }
  }, [auth.isAuthenticated, refreshManagedWalletBalance])

  useEffect(() => {
    if (mode !== 'managed') {
      setLastManagedUpload(null)
      return
    }

    if (!auth.isAuthenticated) {
      setManagedWallet(null)
      setLastManagedUpload(null)
      managedBalanceFetchedForUser = null
      cachedManagedBalanceLamports = null
      return
    }

    fetchLastManagedUpload().catch(error => {
      console.error('[ManagedUpload] Latest upload refresh effect failed', error)
    })
  }, [mode, auth.isAuthenticated, fetchLastManagedUpload])

  useEffect(() => {
    if (hasAutoRefreshedManagedWallet.current) return
    if (mode !== 'managed') return
    if (!auth.isAuthenticated) return
    hasAutoRefreshedManagedWallet.current = true
    refreshManagedWallet().catch(error => {
      console.error('[ManagedUpload] Wallet refresh effect failed', error)
    })
  }, [mode, auth.isAuthenticated, refreshManagedWallet])
  const connection = useMemo(() => {
    return new Connection(SOLANA_RPC, {
      commitment: 'confirmed',
      wsEndpoint: SOLANA_WS || undefined,
    })
  }, [])

  // Audio progress animation with requestAnimationFrame
  useEffect(() => {
    const updateProgress = (fileId: string) => {
      const audio = audioRefs.current[fileId]
      if (audio && audio.duration && !isNaN(audio.duration)) {
        const progress = (audio.currentTime / audio.duration) * 100
        setAudioProgress(prev => ({ ...prev, [fileId]: progress }))
      }
    }

    const animate = (fileId: string) => {
      if (playingAudio[fileId]) {
        updateProgress(fileId)
        animationFrameRefs.current[fileId] = requestAnimationFrame(() => animate(fileId))
      }
    }

    // Start animations for playing audio
    Object.keys(playingAudio).forEach(fileId => {
      if (playingAudio[fileId]) {
        // Cancel previous animation if exists
        if (animationFrameRefs.current[fileId]) {
          cancelAnimationFrame(animationFrameRefs.current[fileId])
        }
        // Start new animation
        animate(fileId)
      } else {
        // Cancel animation when paused
        if (animationFrameRefs.current[fileId]) {
          cancelAnimationFrame(animationFrameRefs.current[fileId])
          delete animationFrameRefs.current[fileId]
        }
      }
    })

    // Cleanup on unmount
    return () => {
      Object.values(animationFrameRefs.current).forEach(id => {
        if (id) cancelAnimationFrame(id)
      })
    }
  }, [playingAudio])

  useEffect(() => {
    setFiles(prev => prev.map(file =>
      file.status === 'pending' ? { ...file, mode } : file
    ))
  }, [mode])

  useEffect(() => {
    if (mode !== 'managed') {
      setManagedWalletError(null)
    }
  }, [mode])

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const droppedFiles = Array.from(e.dataTransfer.files)
    addFiles(droppedFiles)
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files)
      addFiles(selectedFiles)
    }
  }

  const addFiles = (newFiles: File[]) => {
    const uploadFiles: UploadFile[] = newFiles.map(file => {
      // Create preview URL for images, videos, audio
      let previewUrl: string | undefined
      if (file.type.startsWith('image/') || file.type.startsWith('video/') || file.type.startsWith('audio/')) {
        previewUrl = URL.createObjectURL(file)
      }

      return {
        file,
        id: Math.random().toString(36).substring(7),
        status: 'pending',
        progress: 0,
        previewUrl,
        totalChunks: 0,
        sentChunks: 0,
        confirmedChunks: 0,
        mode,
      }
    })
    setFiles(prev => [...prev, ...uploadFiles])
    sounds.confirm()
  }

  // Cleanup preview URLs when files are removed
  useEffect(() => {
    return () => {
      files.forEach(f => {
        if (f.previewUrl) {
          URL.revokeObjectURL(f.previewUrl)
        }
      })
    }
  }, [files])

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id))
    sounds.click()
  }

  const isCancelled = (id?: string) => stopAllRef.current || (id ? cancelTokensRef.current[id] : false)

  const throwIfCancelled = (id?: string) => {
    if (isCancelled(id)) {
      throw new Error(UPLOAD_CANCELLED)
    }
  }

  const clearCancellation = (id: string) => {
    delete cancelTokensRef.current[id]
  }

  const computeManagedProgress = (job: ManagedUploadJob): number => {
    switch (job.status) {
      case 'completed':
        return 100
      case 'failed':
      case 'cancelled':
        return 100
      case 'finalizing':
        return 95
      case 'confirming':
        return 85
      case 'running': {
        const total = job.chunksTotal ?? 0
        if (total <= 0) return 60
        const confirmed = job.chunksConfirmed ?? job.chunksSent ?? 0
        const ratio = Math.max(0, Math.min(1, confirmed / total))
        return 40 + Math.round(ratio * 40)
      }
      case 'queued':
        return 15
      default:
        return 25
    }
  }

  const uploadFileSelfSigned = async (uploadFile: UploadFile) => {
    if (!publicKey || !signTransaction || !signAllTransactions) return

    cancelTokensRef.current[uploadFile.id] = false
    throwIfCancelled(uploadFile.id)

    const uploadMethod = guessUploadMethod(uploadFile.file)

    // Update status to uploading
    setFiles(prev => prev.map(f =>
      f.id === uploadFile.id ? { ...f, status: 'uploading', progress: 10, mode: 'self' } : f
    ))

    try {

      // Convert file to base64
      const base64Data = await fileToBase64(uploadFile.file)
      throwIfCancelled(uploadFile.id)

      // Get unsigned transactions from backend
      const result = await apiClientV2.inscribePinocchio({
        pubkey: publicKey.toBase58(),
        text: base64Data,  // Send base64 as text - backend will chunk it
        method: uploadMethod,
        enableCompression: false,
      })
      throwIfCancelled(uploadFile.id)

      const priorityConfig: PriorityConfig = {
        enabled: false,
        microLamports: 0,
        computeUnitLimit: 0
      }

      const wallet = { publicKey, signTransaction, signAllTransactions }
      const addLog = (msg: string) => console.log(`[Upload] ${msg}`)

      // Step 1: Create session
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id ? { ...f, progress: 20 } : f
      ))

      const sessionTx = reconstructTransaction(result.createSessionTransaction, priorityConfig)
      const sessionSig = await signAndSendTransaction(sessionTx, wallet as any, connection, addLog, {
        label: 'Session transaction',
      })
      throwIfCancelled(uploadFile.id)
      await confirmTransaction(sessionSig, connection, addLog, 60, () => isCancelled(uploadFile.id))

      // Step 2: Initialize storage (if present)
      if (result.initStorageTransaction) {
        setFiles(prev => prev.map(f =>
          f.id === uploadFile.id ? { ...f, progress: 30 } : f
        ))

        const storageTx = reconstructTransaction(result.initStorageTransaction, priorityConfig)
        const storageSig = await signAndSendTransaction(storageTx, wallet as any, connection, addLog, {
          label: 'Storage init transaction',
        })
        throwIfCancelled(uploadFile.id)
        await confirmTransaction(storageSig, connection, addLog, 60, () => isCancelled(uploadFile.id))
      }

      // Step 3: Upload chunks via backend batch submission
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id ? { ...f, progress: 40 } : f
      ))

      const chunkEntries = result.chunkTransactions.map((transaction, index) => ({
        index,
        tx: reconstructTransaction(transaction.transaction, priorityConfig),
      }))
      const totalChunks = chunkEntries.length

      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? { ...f, totalChunks, sentChunks: 0, confirmedChunks: 0 }
          : f
      ))
      throwIfCancelled(uploadFile.id)

      const chunkStatusMap = new Map<number, SelfUploadChunkStatus['status']>()
      chunkEntries.forEach(entry => chunkStatusMap.set(entry.index, 'queued'))

      const updateFromSnapshot = (snapshot: SelfUploadBatchResponse) => {
        snapshot.statuses.forEach(status => {
          chunkStatusMap.set(status.index, status.status)
        })

        const sentCount = Array.from(chunkStatusMap.values()).filter(status => status !== 'queued').length
        const confirmedCount = Array.from(chunkStatusMap.values()).filter(status => status === 'confirmed').length

        setFiles(prev => prev.map(f => {
          if (f.id !== uploadFile.id) return f
          const chunkProgressStart = 40
          const chunkProgressRange = 40
          const chunkProgressValue = totalChunks > 0
            ? Math.round(chunkProgressStart + chunkProgressRange * (confirmedCount / totalChunks))
            : f.progress
          return {
            ...f,
            sentChunks: sentCount,
            confirmedChunks: confirmedCount,
            progress: Math.max(f.progress, chunkProgressValue),
          }
        }))

        const failing = snapshot.statuses
          .filter(status => status.status === 'failed' || status.status === 'timeout' || status.status === 'error')
          .map(status => ({ index: status.index, error: status.error }))

        return {
          confirmed: confirmedCount,
          failing,
        }
      }

      const authSignature = await ensureSelfAuth()
      throwIfCancelled(uploadFile.id)

      let batchCounter = 0

      const submitBatchAndAwait = async (batchStart: number, entries: typeof chunkEntries) => {
        const signedBatch = await batchSignTransactions(
          entries.map(item => item.tx),
          wallet as any,
          connection,
          addLog,
        )
        throwIfCancelled(uploadFile.id)

        const payload = {
          sessionPubkey: result.sessionPubkey,
          payerPubkey: publicKey.toBase58(),
          batchId: batchCounter++,
          totalChunks,
          authSignature,
          transactions: signedBatch.map((tx, offset) => {
            const serialized = tx.serialize()
            const signerEntry = tx.signatures.find(entry => entry.publicKey.equals(publicKey))
            const signatureBytes = signerEntry?.signature ?? null
            return {
              index: entries[offset].index,
              transaction: Buffer.from(serialized).toString('base64'),
              signature: signatureBytes ? Buffer.from(signatureBytes).toString('base64') : undefined,
            }
          }),
        }

        const initial = await apiClientV2.submitSelfUploadBatch(payload)
        let { failing } = updateFromSnapshot(initial)
        if (failing.length > 0) {
          throw new Error(`Batch ${initial.batchId} failed to send chunk indexes ${failing.map(item => item.index).join(', ')}`)
        }

        if (!initial.completed) {
          while (true) {
            throwIfCancelled(uploadFile.id)
            await sleep(750)
            const snapshot = await apiClientV2.getSelfUploadBatch(initial.jobId)
            const resultSnapshot = updateFromSnapshot(snapshot)
            if (resultSnapshot.failing.length > 0) {
              throw new Error(`Batch ${snapshot.batchId} failed to confirm for chunk indexes ${resultSnapshot.failing.map(item => item.index).join(', ')}`)
            }
            if (snapshot.completed) {
              break
            }
          }
        }
      }

      for (let batchStart = 0; batchStart < totalChunks; batchStart += SELF_SIGN_BATCH_SIZE) {
        throwIfCancelled(uploadFile.id)
        const batchEntries = chunkEntries.slice(batchStart, Math.min(totalChunks, batchStart + SELF_SIGN_BATCH_SIZE))
        if (batchEntries.length === 0) {
          continue
        }
        await submitBatchAndAwait(batchStart, batchEntries)
      }

      const remainingUnconfirmed = Array.from(chunkStatusMap.entries()).filter(([, status]) => status !== 'confirmed')
      if (remainingUnconfirmed.length > 0) {
        throw new Error(`Unable to confirm ${remainingUnconfirmed.length} chunks via backend handoff.`)
      }

      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id ? { ...f, progress: 80 } : f
      ))

      // Step 4: Finalize (only after all chunks confirmed)
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id ? { ...f, progress: 90 } : f
      ))

      const finalizeTx = reconstructTransaction(result.finalizeTransaction, priorityConfig)
      throwIfCancelled(uploadFile.id)

      const finalizeSig = await signAndSendTransaction(finalizeTx, wallet as any, connection, addLog, {
        label: 'Finalize transaction',
      })
      await confirmTransaction(finalizeSig, connection, addLog, 30, () => isCancelled(uploadFile.id))

      // Success!
      const fileExtension = (() => {
        const name = uploadFile.file.name || ''
        const dotIndex = name.lastIndexOf('.')
        if (dotIndex > 0 && dotIndex < name.length - 1) {
          return name.slice(dotIndex + 1).toLowerCase()
        }
        return undefined
      })()

      try {
        await apiClientV2.upsertSelfUploadRegistry({
          sessionPubkey: result.sessionPubkey,
          payerPubkey: publicKey.toBase58(),
          fileExtension,
          sizeBytes: uploadFile.file.size,
          chunkCount: totalChunks,
          status: 'completed',
          uploadMethod: 'self',
          finalizeSignature: finalizeSig,
        })
      } catch (registryError) {
        console.error('[Upload] Failed to upsert self upload registry', registryError)
      }

      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? {
              ...f,
              status: 'success',
              progress: 100,
              sessionPubkey: result.sessionPubkey,
              finalizeTxSig: finalizeSig,
              mode: 'self',
              fileExtension,
            }
          : f
      ))

      // Epic success sound
      sounds.powerUp()
      setTimeout(() => sounds.confirm(), 200)
      setTimeout(() => sounds.powerUp(), 400)
    } catch (error: any) {
      if (error?.message === UPLOAD_CANCELLED) {
        console.warn('[Upload] Upload cancelled by user')
        setFiles(prev => prev.map(f =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: 'pending',
                progress: 0,
                error: undefined,
                sessionPubkey: undefined,
                finalizeTxSig: undefined,
                totalChunks: 0,
                sentChunks: 0,
                confirmedChunks: 0,
                mode: 'self',
              }
            : f
        ))
        throw error
      }

      console.error('[Upload] Error:', error)
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? { ...f, status: 'error', error: error.message, mode: 'self' }
          : f
      ))
      throw error
    } finally {
      clearCancellation(uploadFile.id)
    }
  }

  const uploadFileManaged = async (uploadFile: UploadFile) => {
    cancelTokensRef.current[uploadFile.id] = false
    throwIfCancelled(uploadFile.id)

    if (!auth.isAuthenticated) {
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? { ...f, status: 'error', error: 'Sign in to use managed uploads', mode: 'managed' }
          : f
      ))
      return
    }

    if (!managedWallet) {
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? { ...f, status: 'error', error: 'Create a managed wallet before uploading', mode: 'managed' }
          : f
      ))
      return
    }

    setFiles(prev => prev.map(f =>
      f.id === uploadFile.id
        ? {
            ...f,
            status: 'uploading',
            progress: 10,
            error: undefined,
            mode: 'managed',
          }
        : f
    ))

    const finalStatuses: ManagedUploadStatus[] = ['completed', 'failed', 'cancelled']
    const pollDelayMs = 1000
    const maxBackoffMs = 4000
    let trackedJobId: string | null = null

    const updateFromJob = (jobSnapshot: ManagedUploadJob) => {
      setFiles(prev => prev.map(f => {
        if (f.id !== uploadFile.id) return f
        const safeTotal = typeof jobSnapshot.chunksTotal === 'number' ? jobSnapshot.chunksTotal : f.totalChunks
        const safeSent = typeof jobSnapshot.chunksSent === 'number' ? jobSnapshot.chunksSent : f.sentChunks
        const safeConfirmed = typeof jobSnapshot.chunksConfirmed === 'number' ? jobSnapshot.chunksConfirmed : f.confirmedChunks
        const normalizedJob: ManagedUploadJob = {
          ...jobSnapshot,
          chunksTotal: safeTotal,
          chunksSent: safeSent,
          chunksConfirmed: safeConfirmed,
        }
        const nextProgress = computeManagedProgress(normalizedJob)
        return {
          ...f,
          jobId: jobSnapshot.id,
          managedStatus: jobSnapshot.status,
          totalChunks: safeTotal,
          sentChunks: safeSent,
          confirmedChunks: safeConfirmed,
          progress: Math.max(f.progress, Number.isFinite(nextProgress) ? nextProgress : f.progress),
          sessionPubkey: jobSnapshot.sessionPubkey ?? f.sessionPubkey,
          finalizeTxSig: jobSnapshot.finalizeSignature ?? f.finalizeTxSig,
        }
      }))
    }

    try {
      const uploadMethod = guessUploadMethod(uploadFile.file)
      const base64Data = await fileToBase64(uploadFile.file)
      throwIfCancelled(uploadFile.id)

      const job = await apiClientV2.createManagedUpload({
        filename: uploadFile.file.name,
        sizeBytes: uploadFile.file.size,
        text: base64Data,
        method: uploadMethod,
        enableCompression: false,
      })

      throwIfCancelled(uploadFile.id)

      trackedJobId = job.id
      updateFromJob(job)

      const pollUntilFinal = async (jobId: string): Promise<ManagedUploadJob> => {
        trackedJobId = jobId
        let retryCount = 0
        while (true) {
          throwIfCancelled(uploadFile.id)
          try {
            const snapshot = await apiClientV2.getManagedUploadProgress(jobId)
            updateFromJob(snapshot)
            retryCount = 0
            if (finalStatuses.includes(snapshot.status)) {
              return snapshot
            }
          } catch (pollError: any) {
            retryCount += 1
            const backoff = Math.min(maxBackoffMs, pollDelayMs * Math.max(1, retryCount))

            if (pollError?.status === 404) {
              try {
                const fallback = await apiClientV2.getManagedUpload(jobId)
                updateFromJob(fallback)
                if (finalStatuses.includes(fallback.status)) {
                  return fallback
                }
              } catch (fallbackErr) {
                console.warn('[ManagedUpload] Fallback progress fetch failed', fallbackErr)
              }
              await sleep(backoff)
              continue
            }

            console.warn('[ManagedUpload] Progress poll failed', pollError)
            await sleep(backoff)
            continue
          }

          await sleep(pollDelayMs)
        }
      }

      const finalSnapshot = finalStatuses.includes(job.status)
        ? job
        : await pollUntilFinal(job.id)

      updateFromJob(finalSnapshot)

      if (finalSnapshot.status === 'completed') {
        setFiles(prev => prev.map(f =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: 'success',
                progress: 100,
                managedStatus: finalSnapshot.status,
                sessionPubkey: finalSnapshot.sessionPubkey ?? f.sessionPubkey,
                finalizeTxSig: finalSnapshot.finalizeSignature ?? f.finalizeTxSig,
                error: undefined,
              }
            : f
        ))

        sounds.powerUp()
        setTimeout(() => sounds.confirm(), 200)
        fetchLastManagedUpload().catch(err =>
          console.error('[ManagedUpload] Latest upload refresh failed after upload', err)
        )
      } else if (finalSnapshot.status === 'failed' || finalSnapshot.status === 'cancelled') {
        const errorMessage = finalSnapshot.errorMessage || (finalSnapshot.status === 'cancelled' ? 'Upload cancelled' : 'Managed upload failed')
        setFiles(prev => prev.map(f =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: 'error',
                progress: 100,
                managedStatus: finalSnapshot.status,
                error: errorMessage,
              }
            : f
        ))
        fetchLastManagedUpload().catch(err =>
          console.error('[ManagedUpload] Latest upload refresh failed after failed upload', err)
        )
      }
    } catch (error: any) {
      if (error?.message === UPLOAD_CANCELLED) {
        console.warn('[ManagedUpload] Upload cancelled by user')
        setFiles(prev => prev.map(f =>
          f.id === uploadFile.id
            ? {
                ...f,
                status: 'pending',
                progress: 0,
                managedStatus: undefined,
                jobId: undefined,
                sessionPubkey: undefined,
                finalizeTxSig: undefined,
                totalChunks: 0,
                sentChunks: 0,
                confirmedChunks: 0,
              }
            : f
        ))
        throw error
      }

      console.error('[ManagedUpload] Error', error)
      setFiles(prev => prev.map(f =>
        f.id === uploadFile.id
          ? {
              ...f,
              status: 'error',
              error: error?.message ?? 'Managed upload failed',
              progress: Math.max(f.progress, 20),
              managedStatus: 'failed',
            }
          : f
      ))
      fetchLastManagedUpload().catch(err => console.error('[ManagedUpload] Latest upload refresh failed after error', err))
      throw error
    } finally {
      clearCancellation(uploadFile.id)
    }
  }

  const uploadFile = async (uploadFile: UploadFile) => {
    if (uploadFile.mode === 'managed') {
      await uploadFileManaged(uploadFile)
    } else {
      await uploadFileSelfSigned(uploadFile)
    }
  }

  const uploadAll = async () => {
    const pendingFiles = files.filter(f => f.status === 'pending')
    if (pendingFiles.length === 0) return

    stopAllRef.current = false
    setIsUploading(true)

    try {
      for (const file of pendingFiles) {
        if (stopAllRef.current) {
          break
        }

        try {
          await uploadFile(file)
        } catch (error: any) {
          if (error?.message === UPLOAD_CANCELLED) {
            break
          }
          console.error('[Upload] File upload failed', error)
        }
      }
    } finally {
      setIsUploading(false)
      setIsStopping(false)
      stopAllRef.current = false
    }
  }

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`
  }

  const formatLamports = (lamports?: number | null): string => {
    if (lamports === undefined || lamports === null) return '—'
    return `${(lamports / LAMPORTS_PER_SOL).toFixed(6)} SOL`
  }

  const formatRefreshTime = (timestamp?: number | null): string => {
    if (!timestamp) return '--'
    return new Date(timestamp).toLocaleString()
  }

  const handleStopUploads = () => {
    if (stopAllRef.current) return
    if (!isUploading && !files.some(f => f.status === 'uploading')) return
    stopAllRef.current = true
    setIsStopping(true)
    sounds.click()
  }

  const handleReset = () => {
    stopAllRef.current = true
    cancelTokensRef.current = {}

    Object.values(audioRefs.current).forEach(audio => {
      audio.pause()
    })
    audioRefs.current = {}
    Object.values(animationFrameRefs.current).forEach(id => {
      if (id) cancelAnimationFrame(id)
    })
    animationFrameRefs.current = {}

    files.forEach(f => {
      if (f.previewUrl) {
        URL.revokeObjectURL(f.previewUrl)
      }
    })

    setFiles([])
    setPlayingAudio({})
    setAudioProgress({})
    setIsUploading(false)
    setIsStopping(false)
    setIsDragging(false)
    stopAllRef.current = false
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setSelfDownloadSession('')
    setSelfDownloadTouched(false)
    setSelfDownloadLoading(false)
    setSelfDownloadMeta(null)
    setSelfDownloadError(null)
    fetchLastManagedUpload().catch(error => console.error('[ManagedUpload] Latest upload refresh failed after reset', error))
    sounds.confirm()
  }

  const handleDownloadManagedSession = async (sessionPubkey: string) => {
    try {
      sounds.confirm()
      startDirectDownload(`session ${sessionPubkey.slice(0, 8)}`)
      appendDownloadLog('[direct] requesting session data')
      appendDownloadLog('[direct] reading chunk data directly from storage...')
      const result = await download(sessionPubkey, downloadCallbacks)
      appendDownloadLog(
        `[direct] received ${formatBytes(result.size)} (${result.extension || 'bin'})`
      )
      appendDownloadLog('[direct] saving file to disk...')
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      const fallbackName = `${sessionPubkey.substring(0, 8)}.${result.extension || 'bin'}`
      anchor.download = result.filename || fallbackName
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      setTimeout(() => URL.revokeObjectURL(url), 1_000)
      finishDownloadWindow()
    } catch (error) {
      console.error('[ManagedUpload] Download failed', error)
      toast.error('Failed to download managed upload data')
      appendDownloadLog('[error] failed to download managed upload data')
      hideDownloadWindow()
    }
  }

  const handleDownloadSelfSession = async () => {
    const session = selfDownloadSession.trim()
    if (!session) {
      setSelfDownloadError('Enter a session PDA to download.')
      return
    }

    setSelfDownloadLoading(true)
    setSelfDownloadError(null)
    try {
      sounds.confirm()
      startDirectDownload(`session ${session.slice(0, 8)}`)
      appendDownloadLog('[direct] requesting session data')
      appendDownloadLog('[direct] reading chunk data directly from storage...')
      const result = await download(session, downloadCallbacks)
      appendDownloadLog(
        `[direct] received ${formatBytes(result.size)} (${result.extension || 'bin'})`
      )
      appendDownloadLog('[direct] saving file to disk...')
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      const fallbackName = `${session.substring(0, 8)}.${result.extension || 'bin'}`
      anchor.download = result.filename || fallbackName
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      setTimeout(() => URL.revokeObjectURL(url), 1_000)
      finishDownloadWindow()
      setSelfDownloadMeta({
        filename: result.filename,
        extension: result.extension,
        size: Number.isFinite(result.size) ? result.size : 0,
      })
    } catch (error: any) {
      console.error('[SelfUpload] Download failed', error)
      setSelfDownloadMeta(null)
      const message = error?.message ?? 'Failed to download session data.'
      setSelfDownloadError(message)
      toast.error(message)
      appendDownloadLog(`[error] ${message}`)
      hideDownloadWindow()
    } finally {
      setSelfDownloadLoading(false)
    }
  }

  const copyToClipboard = async (text: string, label: string = 'Value') => {
    try {
      await navigator.clipboard.writeText(text)
      sounds.click()
      console.log(`${label} copied to clipboard:`, text)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const toggleAudioPlay = (fileId: string, previewUrl: string) => {
    const audio = audioRefs.current[fileId]

    if (!audio) {
      // Create new audio element
      const newAudio = new Audio(previewUrl)
      audioRefs.current[fileId] = newAudio

      // Handle audio end
      newAudio.addEventListener('ended', () => {
        setPlayingAudio(prev => ({ ...prev, [fileId]: false }))
        setAudioProgress(prev => ({ ...prev, [fileId]: 0 }))
      })

      newAudio.play()
      setPlayingAudio(prev => ({ ...prev, [fileId]: true }))
      sounds.click()
    } else {
      // Toggle existing audio
      if (playingAudio[fileId]) {
        audio.pause()
        setPlayingAudio(prev => ({ ...prev, [fileId]: false }))
      } else {
        audio.play()
        setPlayingAudio(prev => ({ ...prev, [fileId]: true }))
        sounds.click()
      }
    }
  }

  const hasActiveUpload = files.some(f => f.status === 'uploading')

  const walletConnected = Boolean(publicKey)
  const hasPendingSelfSigned = files.some(f => f.status === 'pending' && f.mode === 'self')
  const hasPendingManaged = files.some(f => f.status === 'pending' && f.mode === 'managed')
  const canRunSelfSigned = walletConnected
  const canRunManaged = auth.isAuthenticated && Boolean(managedWallet)
  const uploadDisabled = isUploading
    || files.every(f => f.status !== 'pending')
    || (hasPendingSelfSigned && !canRunSelfSigned)
    || (hasPendingManaged && !canRunManaged)

  const uploadDisabledReason = (() => {
    if (isUploading) return 'Upload in progress. Stop the current run or wait for it to finish.'
    if (files.every(f => f.status !== 'pending')) return 'No pending files to upload.'
    if (hasPendingSelfSigned && !canRunSelfSigned) return 'Connect a wallet to process self-signed uploads.'
    if (hasPendingManaged && !auth.isAuthenticated) return 'Sign in to your account to use managed uploads.'
    if (hasPendingManaged && !managedWallet) return 'Create a managed wallet before starting custodial uploads.'
    return ''
  })()
  const showConnectWalletCard = mode === 'self' && !walletConnected
  const showAccountCard = Boolean(auth.isAuthenticated && auth.user)
  const showLatestManagedCard = mode === 'managed' && auth.isAuthenticated
  const showTopGrid = showConnectWalletCard || showAccountCard || mode === 'managed'
  const accountCardClass = mode === 'managed' ? 'upload-card--account' : 'upload-card--wide'
  const managedWalletCardClass = showAccountCard || showLatestManagedCard
    ? 'upload-card--wallet'
    : 'upload-card--wide'

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <GroupBox label="MODE" className="rounded-none  mb-8">
        <div
          className="flex box_size_initial_important flex-col gap-3 sm:flex-row sm:items-center"
          style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center  gap-3">
            <label className="flex items-center box_size_initial_important  cursor-pointer ">
              <Radio
className="box_size_initial_important"

                name="upload-mode"
                value="self"
                checked={mode === 'self'}
                onChange={() => setMode('self')}
              />
              <span>Self-signed (wallet)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer " style={{ boxSizing: 'initial' }}>
              <Radio
                name="upload-mode"
                value="managed"
                checked={mode === 'managed'}
                onChange={() => setMode('managed')}
              />
              <span>Managed wallet (custodial)</span>
            </label>
          </div>
        </div>

        {showTopGrid && (
          <div className="upload-top-grid">
            {mode === 'managed' && (
              <Frame
                variant="field"
                className={`upload-card ${managedWalletCardClass} p-4 text-left`}
              >
                {!auth.isAuthenticated ? (
                  <div
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                  >
                    <span>Sign in to create a managed wallet and run uploads via the custodial lane.</span>
                    <div className="flex gap-2">
                      <Button onClick={() => openAuthModal('login')}>LOGIN</Button>
                      <Button onClick={() => openAuthModal('register')}>REGISTER</Button>
                    </div>
                  </div>
                ) : managedWalletLoading && !managedWallet ? (
                  <div className="space-y-3" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="text-sm opacity-70">Managed wallet address</div>
                        <div className="text-sm break-all opacity-40">Loading...</div>
                      </div>
                      <div className="flex gap-2">
                        <Button disabled className="opacity-50 whitespace-nowrap" style={{ minWidth: '140px' }}>
                          COPY ADDRESS
                        </Button>
                        <Button disabled className="opacity-50 whitespace-nowrap" style={{ minWidth: '140px' }}>
                          REFRESH BALANCE
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                      <span className="opacity-40 inline-flex items-center gap-2">
                        Balance: <LoadingBar size="sm" />
                      </span>
                    </div>
                    <div className="text-sm opacity-40">
                      Last refreshed: {formatRefreshTime(managedWalletRefreshedAt)}
                    </div>
                    <div className="text-sm opacity-40">
                      Deposit SOL into this address to fund uploads. Each job runs entirely on the backend and deducts rent
                      from this balance.
                    </div>
                  </div>
                ) : managedWallet ? (
                  <div className="space-y-3" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="text-sm opacity-70">Managed wallet address</div>
                        <div className="text-sm break-all">{managedWallet.publicKey}</div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => copyToClipboard(managedWallet.publicKey, 'Managed wallet address')}
                          className="whitespace-nowrap"
                          style={{ minWidth: '140px' }}
                        >
                          COPY ADDRESS
                        </Button>
                        <Button
                          onClick={() => refreshManagedWallet({ refresh: true })}
                          disabled={managedWalletLoading}
                          className="whitespace-nowrap"
                          style={{ minWidth: '140px' }}
                        >
                          REFRESH BALANCE
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                      <span className="inline-flex items-center gap-2">
                        Balance: {managedWalletLoading ? <LoadingBar size="sm" /> : formatLamports(managedWallet.balanceLamports)}
                      </span>
                    </div>
                    <div className="text-sm opacity-70">
                      Last refreshed: {formatRefreshTime(managedWalletRefreshedAt)}
                    </div>
                    <div className="text-sm opacity-70">
                      Deposit SOL into this address to fund uploads. Each job runs entirely on the backend and deducts rent
                      from this balance.
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                    >
                      <span>No managed wallet yet. Create one to begin custodial uploads.</span>
                      <div className="flex gap-2">
                        <Button onClick={handleCreateManagedWallet}>CREATE MANAGED WALLET</Button>
                        <Button onClick={() => refreshManagedWallet({ refresh: true })} disabled={managedWalletLoading}>
                          REFRESH WALLET
                        </Button>
                      </div>
                    </div>
                    <div className="text-sm opacity-70" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                      Last refreshed: {formatRefreshTime(managedWalletRefreshedAt)}
                    </div>
                  </>
                )}

                {managedWalletError && (
                  <div className="text-sm text-red-300" style={{ fontFamily: "'bitArray-A2', monospace" }}>
                    {managedWalletError}
                  </div>
                )}
              </Frame>
            )}

            {showConnectWalletCard && (
              <Frame
                variant="well"
                className={`upload-card ${accountCardClass} p-3 text-left`}
              >
                <div className="text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#ff9e9e' }}>
                  Connect a wallet to sign and send transactions locally.
                </div>
              </Frame>
            )}

            {showAccountCard && (
              <Frame
                variant="well"
                className={`upload-card ${accountCardClass} p-3 text-left flex flex-col gap-3 justify-between`}
              >
                <div className="text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  Signed in as {auth.user.email}
                </div>
                <Button className="w-full" onClick={handleLogout}>
                  LOG OUT
                </Button>
              </Frame>
            )}

            {showLatestManagedCard && (
              <Frame
                variant="well"
                className="upload-card upload-card--latest p-4 space-y-3 text-left"
                style={{ minHeight: 140 }}
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                >
                  <div>
                    <div className="text-sm font-bold">Latest Managed Upload</div>
                    {lastManagedUpload && (
                      <div className="text-sm opacity-70">
                        Created {new Date(lastManagedUpload.createdAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={() =>
                        fetchLastManagedUpload().catch((err) =>
                          console.error('[ManagedUpload] Latest upload refresh failed', err),
                        )
                      }
                      disabled={lastManagedLoading}
                    >
                      REFRESH
                    </Button>
                  </div>
                </div>

                {lastManagedLoading ? (
                  <div
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-2"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                  >
                    <div className="space-y-2">
                      <div className="text-sm opacity-40">Loading timestamp...</div>
                      <div className="text-sm opacity-40">Loading session pubkey...</div>
                      <div className="text-sm opacity-40">Status: Loading... • chunks • size</div>
                    </div>
                    <div className="flex gap-2">
                      <Button disabled className="opacity-50">
                        DOWNLOAD
                      </Button>
                      <Button disabled className="opacity-50">
                        SOLSCAN
                      </Button>
                    </div>
                  </div>
                ) : lastManagedError ? (
                  <div className="text-sm text-red-300" style={{ fontFamily: "'bitArray-A2', monospace" }}>
                    {lastManagedError}
                  </div>
                ) : lastManagedUpload ? (
                  <div
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-2"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                  >
                    <div className="space-y-1">
                      <div className="text-sm opacity-70">{new Date(lastManagedUpload.createdAt).toLocaleString()}</div>
                      <div className="text-sm break-all">{lastManagedUpload.sessionPubkey}</div>
                      <div className="text-sm opacity-80">
                        Status: <span className="uppercase">{lastManagedUpload.status}</span>
                        {lastManagedUpload.chunkCount !== null && ` • ${lastManagedUpload.chunkCount} chunks`}
                        {lastManagedUpload.sizeBytes !== null && ` • ${formatFileSize(lastManagedUpload.sizeBytes)}`}
                        {lastManagedUpload.uploadMethod ? ` • ${lastManagedUpload.uploadMethod}` : ''}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button onClick={() => handleDownloadManagedSession(lastManagedUpload.sessionPubkey)}>
                        DOWNLOAD
                      </Button>
                      <Button
                        onClick={() =>
                          window.open(
                            `${SOLSCAN_BASE_URL}/account/${lastManagedUpload.sessionPubkey}`,
                            '_blank',
                            'noopener',
                          )
                        }
                      >
                        SOLSCAN
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="text-sm opacity-70"
                    style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                  >
                    No managed uploads recorded yet.
                  </div>
                )}
              </Frame>
            )}
          </div>
        )}

      </GroupBox>

      {/* Drop Zone */}
      <GroupBox
        label="UPLOAD"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className=" rounded-none p-8 sm:p-16 mb-8 text-center cursor-pointer transition-all duration-300"
        style={{
          border: isDragging ? '3px solid #a1ffa1' : '2px solid #a1ffa1',
          boxShadow: isDragging ? '0 0 30px rgba(0, 255, 0, 0.6)' : '0 0 15px rgba(0, 255, 0, 0.3)',
        }}
      >
        {/*<WindowHeader style={{ height: 'max-content' }}>*/}
        {/*  /!*<span className="text-3xl sm:text-3xl font-bold mb-6 upload-title">*!/*/}
        {/*  /!*  [ {isDragging ? 'DROP_FILES' : 'UPLOAD'} ]*!/*/}
        {/*  /!*</span>*!/*/}
        {/*  <pre*/}
        {/*    className="text-[0.5vw] md:text-[5px] sm:text-[0.5vw] lg:text-[5px]"*/}
        {/*    style={{*/}
        {/*      whiteSpace: 'pre',*/}
        {/*      lineHeight: '1.2',*/}
        {/*      fontFamily: '"bitArray-A2", monospace',*/}
        {/*      marginTop: 10,*/}
        {/*      color: '#2fff2f',*/}
        {/*      position: 'relative',*/}
        {/*    }}*/}
        {/*  >*/}
        {/*              {uploadText}*/}
        {/*            </pre>*/}
        {/*</WindowHeader>*/}
        <pre
          className="ascii-font text-[0.5vw] md:text-[5px] sm:text-[0.5vw] lg:text-[5px]"
          style={{
            whiteSpace: 'pre',
            lineHeight: '1.2',

            marginTop: 10,
            color: '#2fff2f',
            position: 'relative',
          }}
        >
          {isDragging ? dropText : uploadText}
        </pre>
        <WindowContent>
          <div
            className="text-2xl mb-4"
            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.9 }}
          >
            {isDragging ? 'Drop files here' : 'Drag & drop files or click to browse'}
          </div>
          <div className="text-lg" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.6 }}>
            Store forever on Solana • 2000x cheaper
          </div>

          <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" />
        </WindowContent>
      </GroupBox>

      {/* File List */}
      {files.length > 0 && (
        <div className="mb-8">
          <Frame variant="field"  className="flex p-2  small-no-padding w-full items-center justify-between mb-4">
           <div className="w-full justify-between flex flex_col_only_mobile ">
            <WindowHeader
              className="text-sm md:text-2xl font-bold"
              style={{ fontFamily: "'bitArray-A2', monospace", textShadow: '0 0 10px rgba(0, 255, 0, 0.5)' }}
            >
              &gt; FILES ({files.length})
            </WindowHeader>
            <div className="w-full flex  gap-3 flex_col_only_mobile justify-end">
              <Button  onClick={handleReset}>&gt; RESET</Button>
              <Button onClick={handleStopUploads} disabled={(!isUploading && !hasActiveUpload) || isStopping}>
                &gt; STOP
              </Button>
              <Button onClick={uploadAll} disabled={uploadDisabled}>
                &gt; UPLOAD_ALL
              </Button>
            </div>
           </div>
          </Frame>
          {uploadDisabled && uploadDisabledReason && (
            <div className="mb-4 text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#ff9e9e' }}>
              {uploadDisabledReason}
            </div>
          )}

          <div className="space-y-3">
            {files.map((uploadFile) => (
              <GroupBox
                label={uploadFile.file.type}
                key={uploadFile.id}
                className={`small-no-padding rounded-none p-4 transition-all duration-500 ${
                  uploadFile.status === 'success' ? 'success-glow' : ''
                }`}
                style={{
                  animation: uploadFile.status === 'success' ? 'successPulse 2s ease-in-out' : 'none',
                }}
              >
                <div className="flex items-start gap-4">
                  {/* File Preview */}
                  {uploadFile.previewUrl && (
                    <div className="flex-shrink-0 w-24 h-24 overflow-hidden bg-black">
                      {uploadFile.file.type.startsWith('image/') && (
                        <img
                          src={uploadFile.previewUrl}
                          alt={uploadFile.file.name}
                          className="w-full h-full object-cover"
                          style={{ imageRendering: 'pixelated' }}
                        />
                      )}
                      {uploadFile.file.type.startsWith('video/') && (
                        <video src={uploadFile.previewUrl} className="w-full h-full object-cover" controls />
                      )}
                      {uploadFile.file.type.startsWith('audio/') && (
                        <div className="w-full h-full flex items-center justify-center">
                          <div
                            className="text-4xl"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                          >
                            ♪
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* File Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3">
                          <WindowHeader className="text-lg font-bold truncate">{uploadFile.file.name}</WindowHeader>

                          {/* Inline Audio Player */}
                          {uploadFile.file.type.startsWith('audio/') && uploadFile.previewUrl && (
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => toggleAudioPlay(uploadFile.id, uploadFile.previewUrl!)}
                                className="bg-transparent hover:opacity-70 transition-opacity p-0 border-0"
                                style={{ width: '14px', height: '14px' }}
                              >
                                {playingAudio[uploadFile.id] ? (
                                  // Pause icon (two bars)
                                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                    <rect
                                      x="2"
                                      y="2"
                                      width="3"
                                      height="10"
                                      fill="black"
                                      stroke="#d1ffd1"
                                      strokeWidth="1"
                                    />
                                    <rect
                                      x="9"
                                      y="2"
                                      width="3"
                                      height="10"
                                      fill="black"
                                      stroke="#d1ffd1"
                                      strokeWidth="1"
                                    />
                                  </svg>
                                ) : (
                                  // Play icon (triangle)
                                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                    <path
                                      d="M3 2 L3 12 L11 7 Z"
                                      fill="black"
                                      stroke="#d1ffd1"
                                      strokeWidth="1"
                                      strokeLinejoin="miter"
                                    />
                                  </svg>
                                )}
                              </button>
                              {/* Progress line with circle */}
                              <div
                                className="relative w-32"
                                style={{ height: '6px', display: 'flex', alignItems: 'center' }}
                              >
                                {/* Progress line */}
                                <div
                                  className="absolute w-full h-px bg-[#d1ffd1]"
                                  style={{ top: '50%', transform: 'translateY(-50%)' }}
                                />
                                {/* Progress circle - on the line */}
                                <div
                                  className="absolute w-1.5 h-1.5 rounded-full"
                                  style={{
                                    left: `${audioProgress[uploadFile.id] || 0}%`,
                                    top: '50%',
                                    backgroundColor: 'black',
                                    border: '1px solid #d1ffd1',
                                    boxShadow: '0 0 4px rgba(0, 255, 0, 0.6)',
                                    transform: 'translate(-50%, -50%)',
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                        <div
                          className="text-sm"
                          style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}
                        >
                          {formatBytes(uploadFile.file.size)} • {uploadFile.file.type || 'unknown'}
                        </div>
                        <div
                          className="text-sm"
                          style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.6 }}
                        >
                          Mode: {uploadFile.mode === 'managed' ? 'Managed wallet' : 'Self-signed'}
                          {uploadFile.mode === 'managed' && uploadFile.managedStatus
                            ? ` • ${uploadFile.managedStatus.toUpperCase()}`
                            : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {uploadFile.status === 'pending' && (
                          <button
                            onClick={() => removeFile(uploadFile.id)}
                            className="px-3 py-2 border-2 border-[#FF0000] bg-transparent hover:bg-[#FF0000] hover:text-black transition-all rounded-none"
                            style={{
                              fontFamily: "'bitArray-A2', monospace",
                              color: '#FF0000',
                              fontSize: '14px',
                            }}
                          >
                            REMOVE
                          </button>
                        )}
                        {uploadFile.status === 'success' && uploadFile.sessionPubkey && (
                          <div
                            className="text-xl font-bold animate-pulse"
                            style={{
                              fontFamily: "'bitArray-A2', monospace",
                              color: '#d1ffd1',
                              textShadow: '0 0 10px rgba(0, 255, 0, 0.8)',
                            }}
                          >
                            ONCHAIN FOREVER
                          </div>
                        )}
                        {uploadFile.status === 'error' && (
                          <div
                            className="text-sm font-bold display_none_mobile"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#FF0000' }}
                          >
                            [ ERROR ]
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Progress Bar */}
                    {uploadFile.status === 'uploading' && (
                      <div className="mt-2">
                        <div className="w-full h-4 bg-black border-2 border-[#a1ffa1] rounded-none overflow-hidden">
                          <div
                            className="h-full bg-[#d1ffd1] transition-all duration-300"
                            style={{
                              width: `${uploadFile.progress}%`,
                              boxShadow: '0 0 10px rgba(0, 255, 0, 0.8)',
                            }}
                          />
                        </div>
                        <div
                          className="text-sm mt-1"
                          style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.7 }}
                        >
                          {uploadFile.progress}% complete
                        </div>
                        {uploadFile.mode === 'managed' && uploadFile.totalChunks > 0 && (
                          <div
                            className="text-sm mt-1"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#a1ffa1', opacity: 0.85 }}
                          >
                            Confirmed {uploadFile.confirmedChunks}/{uploadFile.totalChunks} • Sent{' '}
                            {uploadFile.sentChunks}
                          </div>
                        )}
                        {uploadFile.mode === 'managed' && uploadFile.managedStatus && (
                          <div
                            className="text-sm"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#a1ffa1', opacity: 0.7 }}
                          >
                            Backend status: {uploadFile.managedStatus.toUpperCase()}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Success Details */}
                    {uploadFile.status === 'success' && uploadFile.sessionPubkey && (
                      <div className="mt-3 space-y-2">
                        {/* PDA with Copy */}
                        <div className="flex items-center gap-2">
                          <div
                            className="text-sm font-bold"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.8 }}
                          >
                            PDA:
                          </div>
                          <div
                            onClick={() => copyToClipboard(uploadFile.sessionPubkey!, 'PDA')}
                            className="flex-1 px-2 py-1 border border-[#a1ffa1] bg-black hover:bg-[#d1ffd1] hover:text-black cursor-pointer transition-all"
                            style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '14px' }}
                          >
                            {uploadFile.sessionPubkey}
                          </div>
                          <button
                            onClick={() => copyToClipboard(uploadFile.sessionPubkey!, 'PDA')}
                            className="px-3 py-1 border-2 border-[#a1ffa1] bg-transparent hover:bg-[#d1ffd1] hover:text-black transition-all rounded-none"
                            style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '14px' }}
                          >
                            COPY
                          </button>
                        </div>

                        {/* Transaction Link */}
                        {uploadFile.finalizeTxSig && (
                          <div className="flex items-center gap-2">
                            <div
                              className="text-sm font-bold"
                              style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.8 }}
                            >
                              TX:
                            </div>
                            <a
                              href={`${SOLSCAN_BASE_URL}/tx/${uploadFile.finalizeTxSig}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 px-2 py-1 border border-[#a1ffa1] bg-black hover:bg-[#d1ffd1] hover:text-black transition-all"
                              style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '14px' }}
                            >
                              {uploadFile.finalizeTxSig.substring(0, 20)}...
                              {uploadFile.finalizeTxSig.substring(uploadFile.finalizeTxSig.length - 20)} →
                            </a>
                            <button
                              onClick={() => copyToClipboard(uploadFile.finalizeTxSig!, 'Transaction Signature')}
                              className="px-3 py-1 border-2 border-[#a1ffa1] bg-transparent hover:bg-[#d1ffd1] hover:text-black transition-all rounded-none"
                              style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '14px' }}
                            >
                              COPY
                            </button>
                          </div>
                        )}

                        {/* Epic Success Message */}
                        <div
                          className="mt-3 p-3 border-2 border-[#a1ffa1] bg-black text-center"
                          style={{
                            boxShadow: '0 0 20px rgba(0, 255, 0, 0.5), inset 0 0 20px rgba(0, 255, 0, 0.1)',
                          }}
                        >
                          <div
                            className="text-2xl font-bold mb-2 animate-pulse"
                            style={{
                              fontFamily: "'bitArray-A2', monospace",
                              color: '#d1ffd1',
                              textShadow: '0 0 10px rgba(0, 255, 0, 0.8)',
                            }}
                          >
                            ▸ STORED ON SOLANA BLOCKCHAIN ◂
                          </div>
                          <div
                            className="text-sm"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.8 }}
                          >
                            This file is now permanently stored onchain. Nobody can delete it. Ever.
                          </div>
                          <div
                            className="text-sm mt-1"
                            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.6 }}
                          >
                            You just made history. 2000x cheaper than alternatives.
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Error Message */}
                    {uploadFile.status === 'error' && uploadFile.error && (
                      <div
                        className="mt-2 text-sm"
                        style={{ fontFamily: "'bitArray-A2', monospace", color: '#FF0000' }}
                      >
                        {uploadFile.error}
                      </div>
                    )}
                  </div>
                </div>
              </GroupBox>
            ))}
          </div>
        </div>
      )}

      {mode === 'self' && (
        <GroupBox
          label="DOWNLOAD (SELF-CUSTODY)"
          className="rounded-none p-6 mb-8"
          style={{ border: '2px solid #a1ffa1' }}
        >
          <div
            className="text-sm mb-4"
            style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.8 }}
          >
            Paste the session PDA from any self-signed upload to retrieve its on-chain data directly from the reader
            API.
          </div>
          <form
            className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            onSubmit={(event) => {
              event.preventDefault()
              if (!selfDownloadLoading) {
                void handleDownloadSelfSession()
              }
            }}
          >
            <div className="flex-1 flex flex-col gap-2">
              <label
                className="text-sm uppercase tracking-widest"
                style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.6 }}
              >
                Session PDA
              </label>
              <input
                type="text"
                value={selfDownloadSession}
                onChange={(event) => {
                  setSelfDownloadTouched(true)
                  setSelfDownloadSession(event.target.value)
                  setSelfDownloadError(null)
                  setSelfDownloadMeta(null)
                }}
                placeholder="Paste hybrid session account..."
                className="w-full px-3 py-2 border-2 border-[#a1ffa1] bg-black text-[#d1ffd1] focus:outline-none focus:ring-2 focus:ring-[#a1ffa1] rounded-none"
                style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '14px' }}
              />
            </div>
            <Button
              type="submit"
              disabled={selfDownloadLoading || selfDownloadSession.trim().length === 0}
              style={{ minWidth: '140px' }}
            >
              {selfDownloadLoading ? 'DOWNLOADING...' : 'DOWNLOAD'}
            </Button>
          </form>
          {selfDownloadError && (
            <div className="mt-3 text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#FF5C5C' }}>
              {selfDownloadError}
            </div>
          )}
          {selfDownloadMeta && (
            <div
              className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
              style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.75 }}
            >
              <div>
                Ready: {selfDownloadMeta.filename} • {formatFileSize(selfDownloadMeta.size)} •{' '}
                {selfDownloadMeta.extension.toUpperCase()}
              </div>
              <div className="flex gap-2">
                <Button onClick={() => copyToClipboard(selfDownloadSession.trim(), 'Session PDA')}>COPY PDA</Button>
                <Button
                  onClick={() =>
                    window.open(`${SOLSCAN_BASE_URL}/account/${selfDownloadSession.trim()}`, '_blank', 'noopener')
                  }
                >
                  SOLSCAN
                </Button>
              </div>
            </div>
          )}
        </GroupBox>
      )}

      <DownloadProgressWindow
        open={downloadWindowOpen}
        percent={downloadPercent}
        logs={downloadLogs}
        jobId={downloadJobId}
      />
      <AuthModal open={showAuthModal} mode={authMode} onClose={closeAuthModal} onModeChange={setAuthMode} />

      <style>{`
        .terminal-container {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
        }

        .success-glow {
          border-color: #d1ffd1 !important;
          box-shadow: 0 0 30px rgba(0, 255, 0, 0.6), inset 0 0 20px rgba(0, 255, 0, 0.1) !important;
        }

        @keyframes successPulse {
          0%, 100% {
            box-shadow: 0 0 30px rgba(0, 255, 0, 0.6), inset 0 0 20px rgba(0, 255, 0, 0.1);
          }
          50% {
            box-shadow: 0 0 50px rgba(0, 255, 0, 0.9), inset 0 0 30px rgba(0, 255, 0, 0.2);
            border-width: 3px;
          }
        }

        .upload-title {
          text-shadow: 0 0 5px rgba(0, 255, 0, 0.3);
        }

        .upload-top-grid {
          margin-top: 16px;
          display: grid;
          gap: 16px;
          grid-template-columns: repeat(12, minmax(0, 1fr));
          grid-auto-rows: minmax(120px, auto);
          align-items: stretch;
        }

        .upload-card {
          position: relative;
          overflow: hidden;
          isolation: isolate;
          background: rgba(0, 0, 0, 0.45);
          box-shadow: 0 0 18px rgba(0, 255, 0, 0.22), inset 0 0 14px rgba(0, 255, 0, 0.08);
        }

        .upload-card::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(
            160deg,
            rgba(34, 211, 238, 0.08) 0%,
            rgba(0, 0, 0, 0) 45%,
            rgba(161, 255, 161, 0.08) 100%
          );
          opacity: 0.6;
          pointer-events: none;
        }

        .upload-card::after {
          content: '';
          position: absolute;
          inset: 0;
          background-image: repeating-linear-gradient(
            0deg,
            rgba(161, 255, 161, 0.08) 0px,
            rgba(161, 255, 161, 0.08) 1px,
            transparent 1px,
            transparent 4px
          );
          opacity: 0.35;
          pointer-events: none;
        }

        .upload-card > * {
          position: relative;
          z-index: 1;
        }

        .upload-card--wallet {
          grid-column: span 7;
          grid-row: span 2;
        }

        .upload-card--account {
          grid-column: span 5;
        }

        .upload-card--latest {
          grid-column: span 5;
        }

        .upload-card--wide {
          grid-column: 1 / -1;
        }

        @media (max-width: 1024px) {
          .upload-top-grid {
            grid-template-columns: repeat(8, minmax(0, 1fr));
          }

          .upload-card--wallet {
            grid-column: span 8;
            grid-row: span 1;
          }

          .upload-card--account {
            grid-column: span 4;
          }

          .upload-card--latest {
            grid-column: span 4;
          }
        }

        @media (max-width: 640px) {
          .upload-top-grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .upload-card--wallet,
          .upload-card--account,
          .upload-card--latest {
            grid-column: span 1;
            grid-row: span 1;
          }
        }

        @media (min-width: 640px) {
          .upload-title {
            text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
          }
        }
      `}</style>
    </div>
  )
}
