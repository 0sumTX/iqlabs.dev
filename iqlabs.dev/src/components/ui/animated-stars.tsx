export function AnimatedStars() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden">
      {/* Subtle dot grid pattern - minimal and professional */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(0, 255, 0, 0.15) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Very subtle vignette effect */}
      <div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(circle at center, transparent 0%, rgba(0, 0, 0, 0.2) 100%)',
        }}
      />
    </div>
  )
} 