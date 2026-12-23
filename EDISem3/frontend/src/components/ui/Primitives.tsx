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
    sage: 'bg-[#F5F5F5] text-[#171717] border border-[#E5E5E5]',
    neutral: 'bg-[#F5F5F5] text-[#737373] border border-[#E5E5E5]',
    error: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    success: 'bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0]',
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
    primary: 'bg-[#FFFFFF] rounded-[8px] border border-[#E5E5E5]',
    nested: 'bg-[#FAFAFA] rounded-[6px] border border-[#E5E5E5]',
    elevated: 'bg-[#FFFFFF] rounded-[8px] border border-[#E5E5E5]',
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
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#FFFFFF] bg-[#262626] hover:bg-[#171717] border border-[#262626] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#171717] bg-[#FFFFFF] hover:bg-[#F5F5F5] border border-[#E5E5E5] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
      className={`inline-flex items-center justify-center gap-2 rounded-[6px] font-medium text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F5] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string; dot: string }> = {
  critical: {
    label: 'Critical',
    cls: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    dot: 'bg-[#DC2626]',
  },
  high: {
    label: 'High',
    cls: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
    dot: 'bg-[#D97706]',
  },
  medium: {
    label: 'Medium',
    cls: 'bg-[#F5F5F5] text-[#525252] border-[#E5E5E5]',
    dot: 'bg-[#737373]',
  },
  low: {
    label: 'Low',
    cls: 'bg-[#F5F5F5] text-[#737373] border-[#E5E5E5]',
    dot: 'bg-[#A3A3A3]',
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
    passed: 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]',
    failed: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    flaky: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
    skipped: 'bg-[#F5F5F5] text-[#737373] border-[#E5E5E5]',
    running: 'bg-[#F5F5F5] text-[#171717] border-[#D4D4D4]',
  }
  const dot = {
    passed: 'bg-[#16A34A]',
    failed: 'bg-[#DC2626]',
    flaky: 'bg-[#D97706]',
    skipped: 'bg-[#A3A3A3]',
    running: 'bg-[#262626]',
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
    <div className="flex flex-col gap-3 border-b border-[#E5E5E5] pb-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-1">
        {kicker && <div className="text-[12px] font-medium text-[#737373]">{kicker}</div>}
        <h1 className="text-[24px] font-semibold text-[#171717] tracking-[-0.02em] leading-[1.3]">
          {title} {highlight && <span className="text-[#737373]">{highlight}</span>}
        </h1>
        {description && (
          <p className="text-[14px] text-[#737373] font-normal leading-[1.5]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  )
}
