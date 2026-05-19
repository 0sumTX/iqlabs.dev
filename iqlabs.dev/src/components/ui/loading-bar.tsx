import * as React from 'react'
import { cn } from '@/lib/utils'

type LoadingBarSize = 'sm' | 'md' | 'lg'

interface LoadingBarProps extends React.ComponentProps<'span'> {
  size?: LoadingBarSize
  label?: string
}

const sizeClassMap: Record<LoadingBarSize, string> = {
  sm: 'y2k-loading-bar--sm',
  md: 'y2k-loading-bar--md',
  lg: 'y2k-loading-bar--lg',
}

export function LoadingBar({
  size = 'md',
  label = 'Loading',
  className,
  ...props
}: LoadingBarProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn('y2k-loading-bar', sizeClassMap[size], className)}
      {...props}
    />
  )
}
