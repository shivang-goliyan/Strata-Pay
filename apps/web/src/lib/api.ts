const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type RequestOpts = {
  method?: string
  body?: unknown
  params?: Record<string, string | number | undefined>
  headers?: Record<string, string>
  // skip auth header (for login/refresh)
  noAuth?: boolean
}

function getTokens() {
  if (typeof window === 'undefined') return null
  const raw = localStorage.getItem('sp_tokens')
  if (!raw) return null
  try {
    return JSON.parse(raw) as { accessToken: string; refreshToken: string }
  } catch {
    return null
  }
}

function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('sp_tokens', JSON.stringify({ accessToken, refreshToken }))
}

function clearTokens() {
  localStorage.removeItem('sp_tokens')
}

let refreshPromise: Promise<string> | null = null

async function refreshAccessToken(): Promise<string> {
  const tokens = getTokens()
  if (!tokens?.refreshToken) {
    clearTokens()
    throw new ApiError(401, 'NO_TOKEN', 'No refresh token')
  }

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: tokens.refreshToken }),
  })

  if (!res.ok) {
    clearTokens()
    throw new ApiError(401, 'REFRESH_FAILED', 'Session expired')
  }

  const data = await res.json()
  setTokens(data.accessToken, data.refreshToken)
  return data.accessToken
}

async function request<T>(path: string, opts: RequestOpts = {}): Promise<T> {
  const { method = 'GET', body, params, headers = {}, noAuth } = opts

  let url = `${API_BASE}${path}`
  if (params) {
    const search = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) search.set(k, String(v))
    }
    const qs = search.toString()
    if (qs) url += `?${qs}`
  }

  const reqHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...headers,
  }

  if (!noAuth) {
    const tokens = getTokens()
    if (tokens?.accessToken) {
      reqHeaders['Authorization'] = `Bearer ${tokens.accessToken}`
    }
  }

  let res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : undefined,
  })

  // retry once on 401
  if (res.status === 401 && !noAuth) {
    try {
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken()
      }
      const newToken = await refreshPromise
      refreshPromise = null

      reqHeaders['Authorization'] = `Bearer ${newToken}`
      res = await fetch(url, {
        method,
        headers: reqHeaders,
        body: body ? JSON.stringify(body) : undefined,
      })
    } catch {
      refreshPromise = null
      if (typeof window !== 'undefined') {
        window.location.href = '/login'
      }
      throw new ApiError(401, 'UNAUTHORIZED', 'Session expired')
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: { code: 'UNKNOWN', message: res.statusText } }))
    throw new ApiError(res.status, err.error?.code || 'UNKNOWN', err.error?.message || res.statusText)
  }

  if (res.status === 204) return undefined as T
  return res.json()
}

// auth
export async function login(email: string, password: string) {
  const data = await request<{ user: any; accessToken: string; refreshToken: string }>(
    '/auth/login',
    { method: 'POST', body: { email, password }, noAuth: true }
  )
  setTokens(data.accessToken, data.refreshToken)
  return data.user
}

export function logout() {
  clearTokens()
  window.location.href = '/login'
}

export function isAuthenticated() {
  return !!getTokens()?.accessToken
}

// tenants
export function fetchTenants(params?: {
  page?: number
  limit?: number
  status?: string
  isolationMode?: string
  search?: string
}) {
  return request<{
    data: any[]
    meta: { page: number; limit: number; total: number; pages: number }
  }>('/tenants', { params: params as Record<string, string | number | undefined> })
}

export function fetchTenant(id: string) {
  return request<any>(`/tenants/${id}`)
}

export function switchIsolation(id: string) {
  return request<{ jobId: string; status: string }>(`/tenants/${id}/isolation`, { method: 'PATCH' })
}

export function fetchIsolationStatus(id: string) {
  return request<{
    status: string
    isolationMode: string
    schemaName?: string
    jobId?: string
    progress?: number
    failedReason?: string
  }>(`/tenants/${id}/isolation/status`)
}

// billing
export function fetchPlans() {
  return request<any[]>('/plans')
}

// TODO: add admin metrics endpoint once backend exposes aggregate stats
export function fetchAdminMetrics() {
  return request<{
    mrr: number
    totalTenants: number
    activeTenants: number
    churnedThisMonth: number
    newThisMonth: number
    mrrHistory: { month: string; mrr: number }[]
    planDistribution: { plan: string; count: number }[]
  }>('/admin/metrics')
}

export { ApiError, getTokens, clearTokens }
