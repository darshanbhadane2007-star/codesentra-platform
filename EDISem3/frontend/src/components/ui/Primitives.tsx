import React from 'react'
import type { RiskLevel } from '../../types/analysis'

export function Chip({
  children,
  variant = 'neutral',
  className = '',
}: {
  children: React.ReactNode
  variant?: 'sage' | 'neutral' | 'error' | 'success'
  className?: string
}) {
  const styles = {
    sage: 'bg-[#18181B] text-[#FAFAFA] border border-[#27272A]',
    neutral: 'bg-[#18181B] text-[#A1A1AA] border border-[#27272A]',
    error: 'bg-[rgba(239,68,68,0.12)] text-[#F87171] border border-[rgba(239,68,68,0.28)]',
    success: 'bg-[rgba(34,197,94,0.12)] text-[#4ADE80] border border-[rgba(34,197,94,0.28)]',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-[12px] font-medium leading-4 ${styles[variant]} ${className}`}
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
    primary: 'bg-[#111113] rounded-[8px] border border-[#27272A] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]',
    nested: 'bg-[#09090B] rounded-[6px] border border-[#27272A]',
    elevated: 'bg-[#141417] rounded-[8px] border border-[#27272A] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]',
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
    sm: 'px-3 h-8 text-[13px]',
    md: 'px-3.5 h-9 text-[13px]',
    hero: 'px-4 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#09090B] bg-[#FAFAFA] hover:bg-[#FFFFFF] border border-[#FAFAFA] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
    sm: 'px-3 h-8 text-[13px]',
    md: 'px-3.5 h-9 text-[13px]',
    hero: 'px-4 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#FAFAFA] bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] hover:border-[#3F3F46] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
    sm: 'px-2.5 h-8 text-[13px]',
    md: 'px-3 h-9 text-[13px]',
    hero: 'px-4 h-10 text-[14px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181B] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string; dot: string }> = {
  critical: {
    label: 'Critical',
    cls: 'bg-[rgba(239,68,68,0.12)] text-[#F87171] border-[rgba(239,68,68,0.28)]',
    dot: 'bg-[#EF4444]',
  },
  high: {
    label: 'High',
    cls: 'bg-[rgba(245,158,11,0.12)] text-[#FBBF24] border-[rgba(245,158,11,0.28)]',
    dot: 'bg-[#F59E0B]',
  },
  medium: {
    label: 'Medium',
    cls: 'bg-[#18181B] text-[#D4D4D8] border-[#27272A]',
    dot: 'bg-[#A1A1AA]',
  },
  low: {
    label: 'Low',
    cls: 'bg-[#18181B] text-[#A1A1AA] border-[#27272A]',
    dot: 'bg-[#71717A]',
  },
}

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const item = RISK_CONFIG[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[12px] font-medium ${item.cls}`}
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
    passed: 'bg-[rgba(34,197,94,0.12)] text-[#4ADE80] border-[rgba(34,197,94,0.28)]',
    failed: 'bg-[rgba(239,68,68,0.12)] text-[#F87171] border-[rgba(239,68,68,0.28)]',
    flaky: 'bg-[rgba(245,158,11,0.12)] text-[#FBBF24] border-[rgba(245,158,11,0.28)]',
    skipped: 'bg-[#18181B] text-[#A1A1AA] border-[#27272A]',
    running: 'bg-[#18181B] text-[#FAFAFA] border-[#3F3F46]',
  }
  const dot = {
    passed: 'bg-[#22C55E]',
    failed: 'bg-[#EF4444]',
    flaky: 'bg-[#F59E0B]',
    skipped: 'bg-[#71717A]',
    running: 'bg-[#FAFAFA]',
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
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2 py-0.5 text-[12px] font-medium ${map[status]}`}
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
    <div className="flex flex-col gap-3 border-b border-[#27272A] pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-1">
        {kicker && <div className="text-[12px] font-medium text-[#A1A1AA]">{kicker}</div>}
        <h1 className="text-[24px] font-semibold text-[#FAFAFA] tracking-[-0.02em] leading-[1.3]">
          {title} {highlight && <span className="text-[#A1A1AA]">{highlight}</span>}
        </h1>
        {description && (
          <p className="text-[14px] text-[#A1A1AA] font-normal leading-[1.5]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}
