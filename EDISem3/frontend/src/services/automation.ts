import { apiRequest, getApiToken } from './backend'

export interface AutomationDeliveryItem {
  deliveryId: string
  eventType: 'push' | 'pull_request'
  state: 'queued' | 'running' | 'forwarded' | 'dead_letter'
  attempts: number
  ref: string | null
  targetSha: string | null
  prNumber: number | null
  createdAt: string
}

export interface AutomationCiResult {
  deliveryId: string
  eventType: 'push' | 'pull_request'
  targetSha: string
  prNumber: number | null
  runId: number | null
  runUrl: string | null
  state: string
  conclusion: string | null
  execution: {
    total?: number
    prioritized?: number
    passed?: number
    failed?: number
    skipped?: number
    missed?: number
    recall?: number | null
    seconds?: number
    base_coverage_used?: boolean
  } | null
  updatedAt: string
}

export interface AutomationStatusResponse {
  enabled: boolean
  gatewayUrl: string
  n8nWebhookUrl: string
  counts: {
    queued: number
    running: number
    forwarded: number
    dead_letter: number
  }
  recentDeliveries: AutomationDeliveryItem[]
  recentCiResults: AutomationCiResult[]
  source: 'local' | 'supabase'
}

export async function fetchAutomationStatus(): Promise<AutomationStatusResponse | null> {
  if (!getApiToken()) return null
  return apiRequest<AutomationStatusResponse>('/automation/status')
}
