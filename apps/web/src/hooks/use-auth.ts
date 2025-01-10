'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { isAuthenticated, getTokens, logout } from '@/lib/api'

interface TokenPayload {
  sub: string
  email: string
  tenantId?: string
  role: string
}

function decodePayload(token: string): TokenPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(atob(parts[1]))
    return payload
  } catch {
    return null
  }
}

export function useAuth(requiredRole?: string) {
  const router = useRouter()
  const [user, setUser] = useState<TokenPayload | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace('/login')
      return
    }

    const tokens = getTokens()
    if (!tokens) {
      router.replace('/login')
      return
    }

    const payload = decodePayload(tokens.accessToken)
    if (!payload) {
      logout()
      return
    }

    if (requiredRole && payload.role !== requiredRole) {
      router.replace('/login')
      return
    }

    setUser(payload)
    setLoading(false)
  }, [router, requiredRole])

  return { user, loading, logout }
}
