import { useEffect, useState } from 'react'

interface LoadingAnimationProps {
  onComplete: () => void
}

export function LoadingAnimation({ onComplete }: LoadingAnimationProps) {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    // Faster loading animation - 1.2 seconds total
    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval)
          setTimeout(onComplete, 200) // Small delay before fade out
          return 100
        }
        return prev + 5 // Increment by 5% every 60ms = 1.2s total
      })
    }, 60)

    return () => clearInterval(interval)
  }, [onComplete])

  // Generate blocks in a grid pattern
  const blocks = []
  const cols = 12
  const rows = 8

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const delay = (row * cols + col) * 15 // Staggered animation
      const isActive = progress > (delay / 10)

      blocks.push(
        <div
          key={`${row}-${col}`}
          className="block"
          style={{
            opacity: isActive ? 1 : 0.1,
            transform: isActive ? 'translateY(-100vh) scale(1.2)' : 'translateY(0) scale(1)',
            transitionDelay: `${delay}ms`,
          }}
        />
      )
    }
  }

  return (
    <div className="loading-overlay">
      <div className="blocks-container">
        {blocks}
      </div>

      <div className="loading-text">
        <div className="text-4xl font-bold mb-4" style={{
          fontFamily: "'bitArray-A2', monospace",
          color: '#d1ffd1',
          textShadow: '0 0 20px rgba(0, 255, 0, 0.8)'
        }}>
          LOADING IQ
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="text-xl mt-2" style={{
          fontFamily: "'bitArray-A2', monospace",
          color: '#d1ffd1',
          opacity: 0.7
        }}>
          {progress}% COMPLETE
        </div>
      </div>

      <style>{`
        .loading-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: #000;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }

        .blocks-container {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          display: grid;
          grid-template-columns: repeat(12, 1fr);
          grid-template-rows: repeat(8, 1fr);
          gap: 8px;
          padding: 8px;
        }

        .block {
          background: #d1ffd1;
          border: 1px solid #d1ffd1;
          box-shadow:
            0 0 10px rgba(0, 255, 0, 0.5),
            inset 0 0 10px rgba(0, 255, 0, 0.3);
          transition: all 0.6s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 2px;
        }

        .loading-text {
          position: relative;
          z-index: 10;
          text-align: center;
          padding: 40px;
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow:
            0 0 30px rgba(0, 255, 0, 0.5),
            inset 0 0 20px rgba(0, 255, 0, 0.1);
        }

        .progress-bar {
          width: 400px;
          max-width: 90vw;
          height: 8px;
          background: #000;
          border: 2px solid #d1ffd1;
          overflow: hidden;
          position: relative;
        }

        .progress-fill {
          height: 100%;
          background: #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.8);
          transition: width 0.1s linear;
        }

        @media (max-width: 768px) {
          .blocks-container {
            grid-template-columns: repeat(8, 1fr);
            grid-template-rows: repeat(12, 1fr);
            gap: 4px;
            padding: 4px;
          }

          .loading-text {
            padding: 20px;
          }

          .text-4xl {
            font-size: 1.5rem !important;
          }

          .text-xl {
            font-size: 1rem !important;
          }

          .progress-bar {
            width: 300px;
          }
        }
      `}</style>
    </div>
  )
}
