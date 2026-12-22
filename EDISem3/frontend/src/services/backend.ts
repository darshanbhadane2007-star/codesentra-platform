import type { UserSession } from '../types/auth'

const SESSION_KEY = 's7.pulse.session'

export function getApiToken(): string | undefined {
  try {
    const value = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    return value ? (JSON.parse(value) as Partial<UserSession>).accessToken : undefined
  } catch {
    return undefined
  }
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getApiToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`/api${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(50000) })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Request timed out. Refresh to check for saved changes before retrying.')
    }
    throw new Error('Could not reach the backend. Check your connection and try again.')
  }
  if (!response.ok) {
    if (response.status === 401 && !['/auth/login', '/auth/signup', '/auth/google'].includes(path) && token && getApiToken() === token) {
      window.dispatchEvent(new Event('session-expired'))
    }
    const payload = await response.json().catch(() => null)
    const detail = payload?.detail
    const message = typeof detail === 'string'
      ? detail
      : response.status === 413
        ? 'Archive is too large for direct cloud upload (3 MB max). Use GitHub Connect or Public GitHub URL for larger repositories.'
        : `Backend request failed (${response.status}).`
    throw new ApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export interface AuthResponse {
  accessToken: string
  user: Pick<UserSession, 'name' | 'email' | 'organization'>
}

export async function authenticate(
  mode: 'sign-in' | 'sign-up',
  input: { email: string; password: string; name?: string; organization?: string }
): Promise<AuthResponse> {
  return apiRequest<AuthResponse>(`/auth/${mode === 'sign-in' ? 'login' : 'signup'}`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

