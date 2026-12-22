import React, { useCallback, useEffect, useState } from 'react'
import { ExternalLink, RefreshCw, Workflow } from 'lucide-react'
import {
  fetchAutomationStatus,
  type AutomationStatusResponse,
} from '../../services/automation'
import { Card, Chip, SecondaryButton } from '../ui/Primitives'

export function AutomationStatusCard() {
  const [status, setStatus] = useState<AutomationStatusResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchAutomationStatus()
      setStatus(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load automation status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <Card padded="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-mist px-6 py-4">
        <div>
          <Chip>n8n CI Automation</Chip>
          <h2 className="mt-2 flex items-center gap-2 text-[20px] font-semibold text-ink">
            <Workflow className="h-5 w-5 text-ink-soft" />
            Verified Webhook Gateway &amp; CI Evidence
          </h2>
        </div>
        <div className="flex items-center gap-3">
          {status && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${
                status.enabled
                  ? 'border-sage/40 bg-sage/10 text-sage-deep'
                  : 'border-line bg-paper text-muted'
              }`}
            >
              {status.enabled ? 'Dispatcher Enabled' : 'Dispatcher Paused'}
            </span>
          )}
          <SecondaryButton size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </SecondaryButton>
        </div>
      </div>

      <div className="p-6 space-y-5">
        {error && (
          <div className="rounded-lg border border-red-300/60 bg-red-50/70 px-4 py-3 text-[13px] text-red-700">
            {error}
          </div>
        )}

        {!status && !loading && !error && (
          <p className="text-[13px] text-muted">
            Sign in with a CodeSentra account to inspect live n8n delivery queue counts and CS-02-04 CI evidence.
          </p>
        )}

        {status && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ['Queued', status.counts.queued],
                  ['Running', status.counts.running],
                  ['Forwarded', status.counts.forwarded],
                  ['Dead Letter', status.counts.dead_letter],
                ] as const
              ).map(([label, count]) => (
                <div key={label} className="rounded-lg border border-line bg-paper px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    {label}
                  </div>
                  <div className="mt-1 font-mono text-[20px] font-semibold text-ink">
                    {count}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
                Recent CI Evidence (CS-02-04)
              </h3>
              {status.recentCiResults.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted">
                  No CI evidence recorded yet. Once CS-01 is published and the dispatcher is enabled, push/PR runs will appear here.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-lg border border-line">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        <th className="px-4 py-2.5">Commit</th>
                        <th className="px-4 py-2.5">Event</th>
                        <th className="px-4 py-2.5">Conclusion</th>
                        <th className="px-4 py-2.5">Tests</th>
                        <th className="px-4 py-2.5">Run</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {status.recentCiResults.map((row) => (
                        <tr key={row.deliveryId} className="hover:bg-mist">
                          <td className="px-4 py-2.5 font-mono text-ink">
                            {row.targetSha.slice(0, 7)}
                            {row.prNumber ? ` (PR #${row.prNumber})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-ink-soft">{row.eventType}</td>
                          <td className="px-4 py-2.5 font-mono text-ink">
                            {row.conclusion ?? row.state}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-ink-soft">
                            {row.execution
                              ? `${row.execution.passed ?? 0}/${row.execution.total ?? 0} passed`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            {row.runUrl ? (
                              <a
                                href={row.runUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-ink underline hover:opacity-80"
                              >
                                #{row.runId} <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
