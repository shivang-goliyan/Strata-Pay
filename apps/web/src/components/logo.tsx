import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  iconOnly?: boolean
}

export function LogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-8 w-8', className)}
    >
      <path d="M8 12 L33 12 L28 20 L3 20 Z" fill="currentColor" />
      <path d="M11 24 L36 24 L31 32 L6 32 Z" fill="currentColor" />
      <path d="M14 36 L39 36 L34 44 L9 44 Z" fill="currentColor" />
    </svg>
  )
}

export function Logo({ className, iconOnly }: LogoProps) {
  if (iconOnly) {
    return <LogoIcon className={className} />
  }

  return (
    <svg
      viewBox="0 0 200 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-8 w-auto', className)}
    >
      <path d="M12 16 L37 16 L32 24 L7 24 Z" fill="#4F46E5" />
      <path d="M15 28 L40 28 L35 36 L10 36 Z" fill="#4F46E5" />
      <path d="M18 40 L43 40 L38 48 L13 48 Z" fill="#4F46E5" />
      <text
        x="55"
        y="38"
        fill="#111827"
        style={{
          fontFamily: "'Inter', system-ui, sans-serif",
          fontWeight: 700,
          fontSize: '28px',
          letterSpacing: '-0.02em',
        }}
      >
        Strata
        <tspan style={{ fontWeight: 500, fill: '#4F46E5' }}>Pay</tspan>
      </text>
    </svg>
  )
}
