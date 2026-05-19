import { LoadingBar } from '@/components/ui/loading-bar'

interface UploadProgressProps {
  fileName: string
  progress: number
  timeRemaining?: number
  onCancel?: () => void
}

export function UploadProgress({ fileName, progress, timeRemaining, onCancel }: UploadProgressProps) {
  return (
    <div
      className="fixed bottom-6 right-6 z-50 animate-slide-in-right"
      style={{ maxWidth: '400px' }}
    >
      <div
        className="terminal-container rounded-none p-6 shadow-2xl"
        style={{
          background: 'rgba(0, 0, 0, 0.95)',
          border: '2px solid #d1ffd1',
          boxShadow: '0 0 30px rgba(0, 255, 0, 0.4)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div
            className="text-lg font-bold"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              color: '#d1ffd1',
              textShadow: '0 0 10px rgba(0, 255, 0, 0.5)'
            }}
          >
            Uploading...
          </div>
          {onCancel && (
            <button
              onClick={onCancel}
              className="px-3 py-1 border border-[#a1ffa1] hover:bg-[#d1ffd1] hover:text-black transition-all rounded-none"
              style={{
                fontFamily: "'bitArray-A2', monospace",
                color: '#d1ffd1',
                fontSize: '12px',
              }}
            >
              Cancel
            </button>
          )}
        </div>

        {/* File name */}
        <div
          className="text-sm mb-3 truncate"
          style={{
            fontFamily: "'bitArray-A2', monospace",
            color: '#d1ffd1',
            opacity: 0.8,
          }}
          title={fileName}
        >
          {fileName}
        </div>

        {/* Progress bar */}
        <div className="mb-3">
          <div
            className="h-6 relative overflow-hidden rounded-none"
            style={{
              background: 'rgba(0, 0, 0, 0.5)',
              border: '2px solid #a1ffa1',
            }}
          >
            <div
              className="h-full transition-all duration-300 ease-out"
              style={{
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #00ff41 0%, #00aa00 100%)',
                boxShadow: '0 0 10px rgba(0, 255, 0, 0.5)',
              }}
            />
            <div
              className="absolute inset-0 flex items-center justify-center font-bold text-sm"
              style={{
                fontFamily: "'bitArray-A2', monospace",
                color: progress > 50 ? '#000000' : '#d1ffd1',
                textShadow: progress > 50 ? 'none' : '0 0 5px rgba(0, 0, 0, 0.8)',
              }}
            >
              {Math.round(progress)}%
            </div>
          </div>
        </div>

        {/* Time remaining */}
        {timeRemaining !== undefined && (
          <div
            className="text-xs text-center"
            style={{
              fontFamily: "'bitArray-A2', monospace",
              color: '#d1ffd1',
              opacity: 0.7,
            }}
          >
            {timeRemaining > 0 ? `~${timeRemaining}s remaining` : 'Almost done...'}
          </div>
        )}

        {/* Loading activity */}
        <div className="flex justify-center mt-3">
          <LoadingBar size="sm" />
        </div>
      </div>
    </div>
  )
}

// Success notification component
interface UploadSuccessProps {
  fileName: string
  onClose: () => void
}

export function UploadSuccess({ fileName, onClose }: UploadSuccessProps) {
  return (
    <div
      className="fixed bottom-6 right-6 z-50 animate-slide-in-right"
      style={{ maxWidth: '400px' }}
    >
      <div
        className="terminal-container rounded-none p-6 shadow-2xl"
        style={{
          background: 'rgba(0, 0, 0, 0.95)',
          border: '2px solid #00ff41',
          boxShadow: '0 0 30px rgba(0, 255, 0, 0.6)',
        }}
      >
        {/* Success icon */}
        <div className="flex justify-center mb-4">
          <div
            className="text-5xl"
            style={{
              filter: 'drop-shadow(0 0 10px rgba(0, 255, 0, 0.8))',
            }}
          >
            ✓
          </div>
        </div>

        {/* Message */}
        <div
          className="text-xl font-bold text-center mb-2"
          style={{
            fontFamily: "'bitArray-A2', monospace",
            color: '#00ff41',
            textShadow: '0 0 10px rgba(0, 255, 0, 0.5)',
          }}
        >
          Upload Complete!
        </div>

        <div
          className="text-sm text-center mb-4 truncate"
          style={{
            fontFamily: "'bitArray-A2', monospace",
            color: '#d1ffd1',
            opacity: 0.8,
          }}
          title={fileName}
        >
          {fileName}
        </div>

        {/* Close button */}
        <button
          onClick={onClose}
          className="w-full px-4 py-2 border-2 border-[#00ff41] hover:bg-[#00ff41] hover:text-black transition-all rounded-none"
          style={{
            fontFamily: "'bitArray-A2', monospace",
            color: '#00ff41',
            fontSize: '14px',
          }}
        >
          Close
        </button>
      </div>
    </div>
  )
}
