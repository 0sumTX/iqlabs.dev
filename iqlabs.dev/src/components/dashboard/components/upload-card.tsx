import { useState, useRef, useEffect } from 'react'
import { toast } from 'sonner'
import sounds from '@/lib/soundEffects'
import useDownload from '@/hooks/useDownload'
import { Button, Frame, Window, WindowHeader } from 'react95'

interface UploadCardProps {
  pda: string
  filename?: string
  extension?: string
  size?: number
  timestamp: number
  preview?: string
  onDownload?: () => void
  onShare?: () => void
  onDelete?: () => void
}

// Helper to get relative time
function getRelativeTime(timestamp: number): string {
  const now = Date.now() / 1000
  const diff = now - timestamp
  if (diff < 60) return 'now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`
  return `${Math.floor(diff / 604800)}w ago`
}

// Helper to format bytes
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`
}

// Helper to get file type label
function getFileTypeLabel(extension: string): string {
  const ext = extension?.toLowerCase() || ''
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) return 'IMG'
  if (['mp4', 'webm', 'mov'].includes(ext)) return 'VID'
  if (['mp3', 'wav', 'flac'].includes(ext)) return 'AUD'
  if (['txt', 'md'].includes(ext)) return 'TXT'
  if (['pdf'].includes(ext)) return 'PDF'
  if (['zip', 'tar', 'gz'].includes(ext)) return 'ZIP'
  return 'FILE'
}

export function UploadCard({
  pda,
  filename,
  extension,
  size,
  timestamp,
  preview,
  onDownload,
  onShare,
  onDelete,
}: UploadCardProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const { download } = useDownload()

  const isAudio = ['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(extension?.toLowerCase() || '')
  const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(extension?.toLowerCase() || '')

  // Audio progress animation
  useEffect(() => {
    const updateProgress = () => {
      const audio = audioRef.current
      if (audio && audio.duration && !isNaN(audio.duration)) {
        const progress = (audio.currentTime / audio.duration) * 100
        setAudioProgress(progress)
      }
    }

    const animate = () => {
      if (isPlaying) {
        updateProgress()
        animationFrameRef.current = requestAnimationFrame(animate)
      }
    }

    if (isPlaying) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      animate()
    } else {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [isPlaying])

  const handleAudioToggle = async () => {
    if (!audioUrl && !isLoadingAudio) {
      // Load audio for the first time
      setIsLoadingAudio(true)
      try {
        const result = await download(pda)
        const url = URL.createObjectURL(result.blob)
        setAudioUrl(url)

        // Create audio element
        const audio = new Audio(url)
        audioRef.current = audio

        audio.addEventListener('ended', () => {
          setIsPlaying(false)
          setAudioProgress(0)
        })

        await audio.play()
        setIsPlaying(true)
        sounds.click()
      } catch (error) {
        console.error('Failed to load audio:', error)
        const message = error instanceof Error ? error.message : 'Failed to load audio preview'
        toast.error(message)
      } finally {
        setIsLoadingAudio(false)
      }
    } else if (audioRef.current) {
      // Toggle play/pause
      if (isPlaying) {
        audioRef.current.pause()
        setIsPlaying(false)
      } else {
        audioRef.current.play()
        setIsPlaying(true)
        sounds.click()
      }
    }
  }

  // Cleanup
  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
      }
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  return (
    <Window
      className=" rounded-none p-4 cursor-pointer transition-all duration-300"
      style={{
        border: isHovered ? '2px solid #d1ffd1' : '2px solid rgba(0, 255, 0, 0.3)',
        transform: isHovered ? 'translateY(-4px)' : 'translateY(0)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <WindowHeader>{extension?.toString()}</WindowHeader>
      {/* Preview/Icon */}
      <div
        className="bg-black border-2 border-[#a1ffa1] rounded-none mb-3 flex flex-col items-center justify-center overflow-hidden"
        style={{
          height: '160px',
          boxShadow: '0 0 10px rgba(0, 255, 0, 0.2)',
        }}
      >
        {isAudio ? (
          <div className="flex flex-col items-center justify-center gap-4 w-full px-4">
            {/* Play/Pause/Loading Button */}
            <button
              onClick={(e) => {
                e.stopPropagation()
                handleAudioToggle()
              }}
              className="bg-transparent hover:opacity-70 transition-opacity"
              style={{ width: '48px', height: '48px' }}
            >
              {isLoadingAudio ? (
                // Hourglass loading animation
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <g className="hourglass-spin">
                    {/* Top half */}
                    <path d="M14 10 L34 10 L24 24 Z" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                    {/* Bottom half */}
                    <path d="M14 38 L34 38 L24 24 Z" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                    {/* Frame */}
                    <rect x="10" y="8" width="28" height="4" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                    <rect x="10" y="36" width="28" height="4" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                  </g>
                </svg>
              ) : isPlaying ? (
                // Pause icon
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <rect x="14" y="12" width="6" height="24" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                  <rect x="28" y="12" width="6" height="24" fill="black" stroke="#d1ffd1" strokeWidth="2" />
                </svg>
              ) : (
                // Play icon
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                  <path
                    d="M16 10 L16 38 L36 24 Z"
                    fill="black"
                    stroke="#d1ffd1"
                    strokeWidth="2"
                    strokeLinejoin="miter"
                  />
                </svg>
              )}
            </button>

            {/* Progress bar */}
            <div className="w-full relative" style={{ height: '4px' }}>
              <div
                className="absolute w-full h-px bg-[#d1ffd1]"
                style={{ top: '50%', transform: 'translateY(-50%)' }}
              />
              <div
                className="absolute h-1 rounded-full"
                style={{
                  left: `${audioProgress}%`,
                  top: '50%',
                  backgroundColor: 'black',
                  border: '1px solid #d1ffd1',
                  boxShadow: '0 0 4px rgba(0, 255, 0, 0.6)',
                  transform: 'translate(-50%, -50%)',
                  width: '8px',
                  height: '8px',
                }}
              />
            </div>
          </div>
        ) : preview ? (
          <img
            src={preview}
            alt={filename || 'Upload preview'}
            className="max-w-full max-h-full object-contain"
            style={{
              filter: 'contrast(1.1) brightness(1.05)',
            }}
          />
        ) : (
          <div
            className="text-3xl font-bold"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              color:'#d1ffd1',
              textShadow: '0 0 10px rgba(0, 255, 0, 0.5)',
            }}
          >
            [{getFileTypeLabel(extension || '')}]
          </div>
        )}
      </div>

      {/*/!* File Type Badge *!/*/}
      {/*<div className="mb-2">*/}
      {/*  <div*/}
      {/*    className="inline-block px-2 py-1 border border-[#a1ffa1]"*/}
      {/*    style={{*/}
      {/*      fontFamily: "'bitArray-A2', monospace",*/}
      {/*      color: '#d1ffd1',*/}
      {/*      fontSize: '12px',*/}
      {/*      backgroundColor: 'rgba(0, 255, 0, 0.1)',*/}
      {/*    }}*/}
      {/*  >*/}
      {/*    .{extension || 'bin'}*/}
      {/*  </div>*/}
      {/*</div>*/}

      {/* PDA with action icons */}
      <Frame variant="field" className="flex  w-full items-center gap-2 mb-3">
        <div className="flex  items-center ">
        <div
          className=" truncate flex-1"
        >
          {pda.substring(0, 12)}...{pda.substring(pda.length - 8)}
        </div>

        {/* Copy to clipboard */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            navigator.clipboard.writeText(pda)
            sounds.confirm()
          }}
          className="bg-transparent hover:opacity-70 transition-opacity p-0 border-0"
          title="Copy PDA"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <rect x="2" y="2" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
            <rect x="4" y="4" width="10" height="10" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
          </svg>
        </button>

        {/* View on Solscan */}
        <a
          href={`https://solscan.io/account/${pda}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation()
            sounds.click()
          }}
          className="bg-transparent hover:opacity-70 transition-opacity"
          title="View on Solscan"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="6" cy="6" r="4" fill="black" stroke="#d1ffd1" strokeWidth="1.5" />
            <path d="M9 9 L14 14" stroke="#d1ffd1" strokeWidth="1.5" strokeLinecap="square" />
          </svg>
        </a>
        </div>
      </Frame>

      {/* Metadata */}
      <div
        className="flex items-center gap-2 mb-3 text-xs"
        style={{
          fontFamily: "'bitArray-A2', monospace",

          opacity: 0.7,
          fontSize: '13px',
        }}
      >
        {size && size > 0 ? <span>{formatBytes(size)}</span> : null}
        {size && size > 0 && <span>•</span>}
        <span>{getRelativeTime(timestamp)}</span>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        {onDownload && (
          <Button
            onClick={(e) => {
              e.stopPropagation()
              sounds.click()
              onDownload()
            }}
            className="flex-1 px-3 py-2 border-2 transition-all rounded-none"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              fontSize: '14px',
            }}
          >
            &gt; DOWNLOAD
          </Button>
        )}
        {onShare && (
          <Button
            onClick={(e) => {
              e.stopPropagation()
              sounds.click()
              onShare()
            }}
            className="px-3 py-2 border-2 transition-all rounded-none"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              fontSize: '14px',
            }}
          >
            SHARE
          </Button>
        )}
      </div>

      {/* Hourglass spin animation */}
      <style>{`
        @keyframes hourglass-spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(180deg); }
        }

        .hourglass-spin {
          animation: hourglass-spin 1.5s ease-in-out infinite;
          transform-origin: center;
        }
      `}</style>
    </Window>
  )
}
