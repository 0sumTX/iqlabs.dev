import sounds from '@/lib/soundEffects'
import { Button, Frame, GroupBox, WindowHeader } from 'react95'
import { NortonWinDoctor } from 'react-old-icons'
import type { ReactNode } from 'react'
import { useState, useEffect } from 'react'

interface EmptyStateProps {
  menu?: string
  icon?: ReactNode
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  actionVariant?: 'neon' | 'default'
}

export function EmptyState({
  menu,
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionVariant = 'neon',
}: EmptyStateProps) {
  const [isBlinking, setIsBlinking] = useState(false)
  const [showHeart, setShowHeart] = useState(false)

  // Random blink animation
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setIsBlinking(true)
      setTimeout(() => setIsBlinking(false), 200)
    }, 3000 + Math.random() * 2000)

    return () => clearInterval(blinkInterval)
  }, [])

  // Random heart animation
  useEffect(() => {
    const heartInterval = setInterval(() => {
      setShowHeart(true)
      setTimeout(() => setShowHeart(false), 2000)
    }, 8000 + Math.random() * 4000)

    return () => clearInterval(heartInterval)
  }, [])

  return (
    <div className="flex items-center justify-center p-2 md:p-8">
        {/* Terminal Box */}
        <GroupBox label={menu ?? 'SYSTEM'} className="p-4 md:p-12 w-full max-w-3xl text-center">
          {/* Title */}
          <WindowHeader
            className="text-2xl font-bold mb-4"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              color: '#000000',
              textShadow: '0 0 10px rgba(0, 255, 0, 0.5)',
            }}
          >
            &gt; {title}
          </WindowHeader>

          {/* Tamagotchi-style Zo with animations */}
          {icon && (
            <div className="mb-4" style={{ display: 'flex', justifyContent: 'center', position: 'relative' }}>
              <div style={{ position: 'relative' }}>
                {/* Floating heart */}


                {/* Zo with bounce and blink */}
                <div>
                  {icon}
                </div>
              </div>
            </div>
          )}
<div className={" flex flex-col"}>
          {/* Description */}
          <Frame variant='well' className='footer' style={{marginBottom:'4px'}} >
            {description}
          </Frame>

          {/* Action Button */}
          {actionLabel && onAction && (
            <Button
              onClick={() => {
                sounds.click()
                onAction()
              }}
              className={actionVariant === 'neon' ? 'btn-primary px-8 py-3 font-bold rounded-none' : undefined}
              style={
                actionVariant === 'neon'
                  ? {
                      fontFamily: "'bitArray-A2', monospace",
                      fontSize: '20px',
                      background: 'transparent',
                      border: '2px solid #d1ffd1',
                      color: '#d1ffd1',
                      boxShadow: '0 0 30px rgba(0, 255, 0, 0.3)',
                      transition: 'all 0.3s ease',
                    }
                  : undefined
              }
            >
              {actionLabel}
            </Button>
          )}
</div>
        </GroupBox>

      {/* Custom styles */}
      <style>{`
        @keyframes bounce {
          0%, 100% {
            transform: translateY(0px) scale(1);
          }
          50% {
            transform: translateY(-15px) scale(1.05);
          }
        }

        @keyframes floatHeart {
          0% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
          100% {
            opacity: 0;
            transform: translateY(-50px) scale(1.5);
          }
        }

        @keyframes wiggle {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-5deg); }
          75% { transform: rotate(5deg); }
        }

        .btn-primary:hover {
          background-color: #d1ffd1 !important;
          color: #000000 !important;
          box-shadow: 0 0 20px rgba(0, 255, 0, 0.8) !important;
          animation: wiggle 0.5s ease-in-out;
        }

        .terminal-container {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
        }
      `}</style>
    </div>
  )
}
