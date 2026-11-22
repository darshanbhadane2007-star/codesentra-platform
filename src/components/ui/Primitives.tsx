import React from 'react'
import type { RiskLevel } from '../../types/analysis'
import { ShinyButton, type ShinyButtonSize } from './ShinyButton'

export function Chip({
  children,
  variant = 'sage',
  className = '',
}: {
  children: React.ReactNode
  variant?: 'sage' | 'neutral' | 'error'
  className?: string
}) {
  const styles = {
    sage: 'bg-sage/10 text-sage-deep border border-sage/30',
    neutral: 'bg-mist text-ink-soft border border-line',
    error: 'bg-danger/10 text-danger-ink border border-danger/30',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] leading-4 ${styles[variant]} ${className}`}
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
  surface?: 'primary' | 'nested'
}) {
  const paddingMap = {
    none: '',
    sm: 'p-5',
    md: 'p-6 lg:p-8',
    lg: 'p-8 lg:p-10',
  }
  const surfaceMap = {
    primary: 'bg-paper rounded-[24px] border border-line',
    nested: 'bg-mist rounded-[16px] border border-line',
  }
  return <div className={`${surfaceMap[surface]} ${paddingMap[padded]} ${className}`}>{children}</div>
}

type ButtonSize = 'sm' | 'md' | 'hero'
const SHINY_SIZE: Record<ButtonSize, ShinyButtonSize> = { sm: 'sm', md: 'md', hero: 'lg' }

interface ActionButtonProps {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  size?: ButtonSize
  className?: string
  type?: 'button' | 'submit'
}

/** App-wide primary CTA, rendered with the ShinyButton treatment. */
export function PrimaryButton({
  children,
  onClick,
  disabled,
  size = 'md',
  className = '',
  type = 'button',
}: ActionButtonProps) {
  return (
    <ShinyButton
      variant="primary"
      size={SHINY_SIZE[size]}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </ShinyButton>
  )
}

/** App-wide secondary CTA, rendered with the ShinyButton treatment on paper. */
export function SecondaryButton({
  children,
  onClick,
  disabled,
  size = 'md',
  className = '',
  type = 'button',
}: ActionButtonProps) {
  return (
    <ShinyButton
      variant="secondary"
      size={SHINY_SIZE[size]}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </ShinyButton>
  )
}

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string; dot: string }> = {
  critical: {
    label: 'CRITICAL',
    cls: 'bg-danger/10 text-danger-ink border-danger/35',
    dot: 'bg-danger',
  },
  high: {
    label: 'HIGH RISK',
    cls: 'bg-ochre/12 text-ochre-ink border-ochre/35',
    dot: 'bg-ochre',
  },
  medium: {
    label: 'MEDIUM',
    cls: 'bg-sage/10 text-sage-ink border-sage/30',
    dot: 'bg-sage',
  },
  low: {
    label: 'LOW',
    cls: 'bg-mist text-muted border-line',
    dot: 'bg-faint',
  },
}

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const item = RISK_CONFIG[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${item.cls}`}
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
    passed: 'bg-sage/10 text-sage-ink border-sage/30',
    failed: 'bg-danger/10 text-danger-ink border-danger/35',
    flaky: 'bg-ochre/12 text-ochre-ink border-ochre/35',
    skipped: 'bg-mist text-muted border-line',
    running: 'bg-sage/15 text-sage-ink border-sage/50',
  }
  const dot = {
    passed: 'bg-sage',
    failed: 'bg-danger',
    flaky: 'bg-ochre',
    skipped: 'bg-faint',
    running: 'bg-sage animate-pulse',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${map[status]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot[status]}`} />
      {status}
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
  kicker: string
  title: string
  highlight?: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-line pb-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-3">
        <Chip>{kicker}</Chip>
        <h1 className="text-[28px] sm:text-[32px] lg:text-[36px] font-bold tracking-[-0.025em] leading-[1.2] text-ink">
          {title}{' '}
          {highlight && <span className="text-sage">{highlight}</span>}
        </h1>
        {description && (
          <p className="text-[14px] sm:text-[15px] leading-[22px] sm:leading-[24px] text-muted font-normal">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3 shrink-0">{actions}</div>}
    </div>
  )
}
