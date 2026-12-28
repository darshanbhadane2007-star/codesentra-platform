import { apiRequest } from './backend'
import type { UserSession } from '../types/auth'
import type { ProjectRecord } from '../types/project'

export type ThemeMode = 'light' | 'dark' | 'system'

export interface UserSmtpStatus {
  configured: boolean
  host: string
  port: number
  username: string
  fromEmail: string
  useTls: boolean
  hasPassword: boolean
  isGmail: boolean
}

export interface UserSettingsData {
  analysis: {
    riskThreshold: number
    autoSelectModified: boolean
    includeDownstreamTests: boolean
  }
  notifications: {
    emailEnabled: boolean
    emailAddress: string
    n8nWebhookEnabled: boolean
    n8nWebhookUrl: string
  }
  appearance: {
    themeMode: ThemeMode
  }
  updatedAt?: string | null
  emailDeliveryConfigured?: boolean
  emailDeliveryProvider?: 'gmail' | 'resend' | 'smtp' | 'none'
  smtp?: UserSmtpStatus
}

export interface AccountOverview {
  email: string
  hasPassword: boolean
  googleLinked: boolean
  githubLinked: boolean
  githubLogin: string | null
  githubReconnectRequired: boolean
  tokenVersion: number
  createdAt: string | null
}

export const SETTINGS_SECTIONS = [
  'profile',
  'account',
  'integrations',
  'repositories',
  'analysis',
  'notifications',
  'appearance',
  'danger',
] as const

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]

export function parseSettingsSectionFromPath(pathname: string): SettingsSectionId | null {
  const clean = pathname.replace(/\/+$/, '')
  if (clean === '/settings') return 'profile'
  const match = clean.match(/^\/settings\/([a-z-]+)$/)
  if (!match) return null
  const candidate = match[1] as SettingsSectionId
  return SETTINGS_SECTIONS.includes(candidate) ? candidate : 'profile'
}

export function applyThemeMode(mode: ThemeMode): () => void {
  const root = document.documentElement
  const apply = (dark: boolean) => {
    if (dark) {
      root.setAttribute('data-theme', 'dark')
    } else {
      root.removeAttribute('data-theme')
    }
  }

  if (mode === 'dark') {
    apply(true)
    return () => {}
  }
  if (mode === 'light') {
    apply(false)
    return () => {}
  }

  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  apply(mq.matches)
  const onChange = (event: MediaQueryListEvent) => apply(event.matches)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export async function fetchUserSettings(): Promise<UserSettingsData> {
  return apiRequest<UserSettingsData>('/settings')
}

export async function saveUserSettings(
  payload: Omit<UserSettingsData, 'updatedAt'>
): Promise<UserSettingsData> {
  return apiRequest<UserSettingsData>('/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function updateUserProfile(payload: {
  name: string
  organization: string
  avatarUrl: string
}): Promise<Pick<UserSession, 'name' | 'email' | 'organization' | 'avatarUrl'>> {
  return apiRequest('/settings/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function fetchAccountOverview(): Promise<AccountOverview> {
  return apiRequest<AccountOverview>('/settings/account')
}

export async function changeAccountPassword(payload: {
  currentPassword: string
  newPassword: string
}): Promise<{ updated: boolean; accessToken: string; expiresIn: number }> {
  return apiRequest('/settings/password', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function revokeAllSessions(): Promise<{
  revoked: boolean
  accessToken: string
  expiresIn: number
}> {
  return apiRequest('/settings/sessions/revoke-all', { method: 'POST' })
}

export async function sendNotificationTest(payload: {
  channel: 'email' | 'n8n'
  emailAddress?: string
  webhookUrl?: string
}): Promise<{
  sent: boolean
  channel: string
  statusCode?: number
  provider?: 'gmail' | 'resend' | 'smtp'
  recipient?: string
}> {
  return apiRequest('/settings/notifications/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function saveSmtpConfig(payload: {
  host: string
  port: number
  username: string
  password: string
  fromEmail: string
  useTls: boolean
}): Promise<UserSmtpStatus> {
  return apiRequest<UserSmtpStatus>('/settings/email/smtp', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function clearSmtpConfig(): Promise<UserSmtpStatus> {
  return apiRequest<UserSmtpStatus>('/settings/email/smtp', {
    method: 'DELETE',
  })
}

export async function updateProjectBranches(
  projectId: string,
  payload: { defaultBranch?: string; baseRef?: string; targetRef?: string }
): Promise<ProjectRecord> {
  return apiRequest<ProjectRecord>(`/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteAllUserData(confirmation: string): Promise<{ deletedProjects: number }> {
  return apiRequest('/settings/data', {
    method: 'DELETE',
    body: JSON.stringify({ confirmation }),
  })
}

export async function deleteUserAccount(confirmation: string): Promise<{ deleted: boolean }> {
  return apiRequest('/settings/account', {
    method: 'DELETE',
    body: JSON.stringify({ confirmation }),
  })
}
