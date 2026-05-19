import { useId } from 'react'

interface ToggleSwitchProps {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  description?: string
  className?: string
}

export function ToggleSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  description,
  className,
}: ToggleSwitchProps) {
  const id = useId()

  const handleToggle = () => {
    if (disabled) return
    onChange(!checked)
  }

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className={`flex items-start gap-3 cursor-pointer select-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          id={id}
          onClick={handleToggle}
          disabled={disabled}
          className={`relative w-12 h-6  transition-colors duration-200 border ${
            disabled ? 'pointer-events-none' : ''
          }`}
          style={
            checked
              ? {
                  background: '#2fff2f',
                  borderColor: '#18c518',
                minWidth: '3rem',
                  boxShadow: '0 0 6px rgba(0, 255, 0, 0.35)',
                }
              : {
                  background: '#dddddd',
                  borderColor: '#2e6f2e',
                minWidth: '3rem',
                  boxShadow: '0 0 0 1px #1a351a inset, 0 0 10px rgba(0, 255, 0, 0.15)',
                }
          }
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 transition-transform duration-200 ${
              checked ? 'translate-x-6' : ''
            }`}
            style={
              checked
                ? {
                    background: 'black',
                    border: '1px solid #18c518',

                  }
                : {
                  background: 'black',
                    border: '1px solid #2e6f2e',
                  }
            }
          />
        </button>
        <div className="flex flex-col text-left">
          <span className="text-sm font-semibold" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
            {label}
          </span>
          {description && (
            <span className="text-xs mt-1" style={{ fontFamily: "'bitArray-A2', monospace", color: '#9de69d' }}>
              {description}
            </span>
          )}
        </div>
      </label>
    </div>
  )
}
