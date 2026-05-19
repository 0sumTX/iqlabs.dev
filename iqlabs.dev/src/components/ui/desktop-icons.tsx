import React from 'react'

interface DesktopIconProps {
  id: string
  label: string
  icon: React.ReactNode
  selected: boolean
  onClick: () => void
  onDoubleClick?: () => void
}

export function DesktopIcon({
  id,
  label,
  icon,
  selected,
  onClick,
  onDoubleClick,
}: DesktopIconProps) {
  return (
    <div
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      style={{
        width: 'var(--desktop-icon-size, clamp(100px, 16vw, 128px))',
        height: 'var(--desktop-icon-height, clamp(104px, 16vw, 136px))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        cursor: 'pointer',
        userSelect: 'none',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <div
        style={{
          padding: 'var(--desktop-icon-inner-padding, 8px)',
          border: selected ? '1px dotted #d1ffd1' : '1px dotted transparent',
          backgroundColor: selected ? 'rgba(0, 255, 0, 0.12)' : 'transparent',
          transition: 'all 0.1s ease',
        }}
      >
        {icon}
      </div>
      <div
        style={{
          backgroundColor: selected ? 'rgba(0, 0, 0, 0.6)' : 'transparent',
          color: '#d1ffd1',
          fontFamily: "'bitArray-A2', monospace",
          fontSize: 'var(--desktop-icon-font-size, clamp(12px, 2.4vw, 15px))',
          textAlign: 'center',
          padding: 'var(--desktop-icon-label-padding, 2px 6px)',
          borderRadius: 2,
          transition: 'all 0.1s ease',
          lineHeight: 1.2,
        }}
      >
        {label}
      </div>
    </div>
  )
}

export default DesktopIcon
