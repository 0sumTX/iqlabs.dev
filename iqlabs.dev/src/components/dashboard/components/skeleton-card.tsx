export function SkeletonCard() {
  return (
    <div
      className="w-full rounded-none p-4 animate-pulse"
      style={{
        background: 'rgba(0, 0, 0, 0.45)',
        border: '1px solid #1d3c1d',
        boxShadow: '0 0 10px rgba(0, 255, 0, 0.15)',
        display: 'block',
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex-1 space-y-2">
          <div
            className="h-3 w-32 rounded-none"
            style={{
              background: 'rgba(161, 255, 161, 0.2)',
            }}
          />
          <div
            className="h-4 rounded-none"
            style={{
              background: 'linear-gradient(90deg, rgba(161, 255, 161, 0.18) 0%, rgba(161, 255, 161, 0.05) 50%, rgba(161, 255, 161, 0.18) 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 2s infinite',
            }}
          />
          <div
            className="h-3 w-48 rounded-none"
            style={{
              background: 'rgba(161, 255, 161, 0.15)',
            }}
          />
        </div>

        <div className="flex w-full sm:w-auto gap-2">
          <div
            className="h-9 flex-1 sm:w-28 rounded-none"
            style={{
              background: 'rgba(161, 255, 161, 0.12)',
            }}
          />
          <div
            className="h-9 flex-1 sm:w-28 rounded-none"
            style={{
              background: 'rgba(161, 255, 161, 0.12)',
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes shimmer {
          0% {
            background-position: 200% 0;
          }
          100% {
            background-position: -200% 0;
          }
        }
      `}</style>
    </div>
  )
}

interface SkeletonGridProps {
  count?: number
}

export function SkeletonGrid({ count = 8 }: SkeletonGridProps) {
  return (
    <div className="flex flex-col gap-4">
      {[...Array(count)].map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  )
}
