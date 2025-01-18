'use client'

import { useEffect, useState } from 'react'
import { subscribe, type Toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([])

  useEffect(() => subscribe(setItems), [])

  if (!items.length) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {items.map(t => (
        <div
          key={t.id}
          className={cn(
            'min-w-[260px] rounded-md px-4 py-3 text-sm shadow-lg border animate-in slide-in-from-bottom-2 fade-in-0',
            t.variant === 'success' && 'bg-primary text-primary-foreground border-primary',
            t.variant === 'error' && 'bg-destructive text-destructive-foreground border-destructive',
            t.variant === 'default' && 'bg-card text-card-foreground',
          )}
        >
          {t.message}
        </div>
      ))}
    </div>
  )
}
