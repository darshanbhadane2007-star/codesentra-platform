import React from 'react'
import type { RiskLevel } from '../../types/analysis'

export function Chip({
  children,
  variant = 'neutral',
  className = '',
}: {
  children: React.ReactNode
  variant?: 'sage' | 'neutral' | 'error' | 'success' | 'accent'
  className?: string
}) {
  const styles = {
    sage: 'bg-[var(--cs-surface-subtle)] text-[var(--cs-ink)] border border-[var(--cs-border)]',
    neutral: 'bg-[var(--cs-surface-subtle)] text-[var(--cs-ink-muted)] border border-[var(--cs-border)]',
    accent: 'bg-[var(--cs-accent-tint)] text-[var(--cs-ink)] border border-[var(--cs-accent-border)]',
    error: 'bg-[var(--cs-danger-bg)] text-[var(--cs-danger)] border border-[var(--cs-danger-border)]',
    success: 'bg-[var(--cs-ok-bg)] text-[var(--cs-ok)] border border-[var(--cs-ok-border)]',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[11.5px] font-medium leading-4 tabular-nums ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  )
}

export function Card({
  children,
  className = '',
  padded = 'md',
  surface = 'primary',
}: {
  children: React.ReactNode
  className?: string
  padded?: 'none' | 'sm' | 'md' | 'lg'
  surface?: 'primary' | 'nested' | 'elevated'
}) {
  const paddingMap = {
    none: '',
    sm: 'p-4',
    md: 'p-5',
    lg: 'p-6',
  }
  const surfaceMap = {
    primary: 'bg-[var(--cs-surface)] rounded-[8px] border border-[var(--cs-border)] shadow-[var(--cs-shadow-sm)]',
    nested: 'bg-[var(--cs-canvas)] rounded-[8px] border border-[var(--cs-border)]',
    elevated: 'bg-[var(--cs-surface-subtle)] rounded-[8px] border border-[var(--cs-border)]',
  }
  return <div className={`${surfaceMap[surface]} ${paddingMap[padded]} ${className}`}>{children}</div>
}

type ButtonSize = 'sm' | 'md' | 'hero'

interface ActionButtonProps {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  size?: ButtonSize
  className?: string
  type?: 'button' | 'submit'
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  size = 'md',
  className = '',
  type = 'button',
}: ActionButtonProps) {
  const sizeClasses = {
    sm: 'px-3.5 h-8 text-[13px]',
    md: 'px-4 h-9 text-[13px]',
    hero: 'px-5 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[7px] font-medium text-white bg-[linear-gradient(135deg,#2563EB,#1D4ED8)] hover:bg-[linear-gradient(135deg,#1D4ED8,#1E40AF)] border border-[#1D4ED8] shadow-[var(--cs-shadow-blue)] transition-all disabled:opacity-45 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  size = 'md',
  className = '',
  type = 'button',
}: ActionButtonProps) {
  const sizeClasses = {
    sm: 'px-3.5 h-8 text-[13px]',
    md: 'px-4 h-9 text-[13px]',
    hero: 'px-5 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[7px] font-medium text-[var(--cs-ink-secondary)] bg-[var(--cs-surface)] hover:bg-[var(--cs-active)] hover:text-[var(--cs-accent-deep)] border border-[var(--cs-border)] hover:border-[var(--cs-accent-border)] shadow-[var(--cs-shadow-sm)] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

export function GhostButton({
  children,
  onClick,
  disabled,
  size = 'md',
  className = '',
  type = 'button',
}: ActionButtonProps) {
  const sizeClasses = {
    sm: 'px-3 h-8 text-[13px]',
    md: 'px-3.5 h-9 text-[13px]',
    hero: 'px-4 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[var(--cs-ink-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-hover)] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string; dot: string }> = {
  critical: {
    label: 'Critical',
    cls: 'bg-[var(--cs-danger-bg)] text-[var(--cs-danger)] border-[var(--cs-danger-border)]',
    dot: 'bg-[var(--cs-danger-dot)]',
  },
  high: {
    label: 'High',
    cls: 'bg-[var(--cs-warn-bg)] text-[var(--cs-warn)] border-[var(--cs-warn-border)]',
    dot: 'bg-[var(--cs-warn-dot)]',
  },
  medium: {
    label: 'Medium',
    cls: 'bg-[var(--cs-warn-bg)] text-[var(--cs-warn)] border-[var(--cs-warn-border)]',
    dot: 'bg-[var(--cs-warn-dot)]',
  },
  low: {
    label: 'Low',
    cls: 'bg-[var(--cs-surface-subtle)] text-[var(--cs-ink-muted)] border-[var(--cs-border)]',
    dot: 'bg-[var(--cs-ink-muted)]',
  },
}

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const item = RISK_CONFIG[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[11.5px] font-medium tabular-nums ${item.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
      {item.label}
      {typeof score === 'number' && <span className="opacity-80">· {score}</span>}
    </span>
  )
}

export function TestStatusBadge({
  status,
}: {
  status: 'passed' | 'failed' | 'flaky' | 'skipped' | 'running'
}) {
  const map = {
    passed: 'bg-[var(--cs-ok-bg)] text-[var(--cs-ok)] border-[var(--cs-ok-border)]',
    failed: 'bg-[var(--cs-danger-bg)] text-[var(--cs-danger)] border-[var(--cs-danger-border)]',
    flaky: 'bg-[var(--cs-warn-bg)] text-[var(--cs-warn)] border-[var(--cs-warn-border)]',
    skipped: 'bg-[var(--cs-surface-subtle)] text-[var(--cs-ink-muted)] border-[var(--cs-border)]',
    running: 'bg-[var(--cs-accent-tint)] text-[var(--cs-ink)] border-[var(--cs-accent-border)]',
  }
  const dot = {
    passed: 'bg-[var(--cs-ok-dot)]',
    failed: 'bg-[var(--cs-danger-dot)]',
    flaky: 'bg-[var(--cs-warn-dot)]',
    skipped: 'bg-[var(--cs-ink-muted)]',
    running: 'bg-[var(--cs-accent)]',
  }
  const labels = {
    passed: 'Passed',
    failed: 'Failed',
    flaky: 'Flaky',
    skipped: 'Skipped',
    running: 'Running',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border px-2 py-0.5 text-[11.5px] font-medium ${map[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot[status]}`} />
      {labels[status]}
    </span>
  )
}

export function SectionHeader({
  kicker,
  title,
  highlight,
  description,
  actions,
}: {
  kicker?: string
  title: string
  highlight?: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[var(--cs-border)] pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-1">
        {kicker && <div className="text-[12px] font-medium text-[var(--cs-ink-muted)]">{kicker}</div>}
        <h1 className="text-[24px] font-semibold text-[var(--cs-ink)] tracking-[-0.02em] leading-[1.3]">
          {title} {highlight && <span className="text-[var(--cs-ink-muted)]">{highlight}</span>}
        </h1>
        {description && (
          <p className="text-[14px] text-[var(--cs-ink-muted)] font-normal leading-[1.5]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}
