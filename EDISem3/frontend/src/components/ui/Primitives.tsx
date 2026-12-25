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
    sage: 'bg-[#F4F4F5] text-[#18181B] border border-[#E4E4E7]',
    neutral: 'bg-[#FAFAFA] text-[#71717A] border border-[#E4E4E7]',
    error: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    success: 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[3px] px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-4 ${styles[variant]} ${className}`}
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
    primary: 'bg-[#FFFFFF] rounded-[3px] border border-[#E4E4E7]',
    nested: 'bg-[#FAFAFA] rounded-[3px] border border-[#E4E4E7]',
    elevated: 'bg-[#FFFFFF] rounded-[3px] border border-[#E4E4E7]',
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
    sm: 'px-2.5 h-[28px] text-[12px]',
    md: 'px-3 h-8 text-[12.5px]',
    hero: 'px-4 h-9 text-[13px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[3px] font-medium text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] border border-[#18181B] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
    sm: 'px-2.5 h-[28px] text-[12px]',
    md: 'px-3 h-8 text-[12.5px]',
    hero: 'px-4 h-9 text-[13px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[3px] font-medium text-[#18181B] bg-[#FFFFFF] hover:bg-[#F4F4F5] border border-[#D4D4D8] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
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
    sm: 'px-2 h-[28px] text-[12px]',
    md: 'px-2.5 h-8 text-[12.5px]',
    hero: 'px-3 h-9 text-[13px]',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[3px] font-medium text-[#71717A] hover:text-[#18181B] hover:bg-[#F4F4F5] transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${sizeClasses[size]} ${className}`}
    >
      {children}
    </button>
  )
}

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string; dot: string }> = {
  critical: {
    label: 'REGRESSION',
    cls: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    dot: 'bg-[#DC2626]',
  },
  high: {
    label: 'HIGH RISK',
    cls: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    dot: 'bg-[#DC2626]',
  },
  medium: {
    label: 'REVIEW',
    cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    dot: 'bg-[#B45309]',
  },
  low: {
    label: 'CLEAN',
    cls: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    dot: 'bg-[#15803D]',
  },
}

export function RiskBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const item = RISK_CONFIG[level]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] ${item.cls}`}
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
    passed: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    failed: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    flaky: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    skipped: 'bg-[#F4F4F5] text-[#71717A] border-[#E4E4E7]',
    running: 'bg-[#FAFAFA] text-[#18181B] border-[#D4D4D8]',
  }
  const dot = {
    passed: 'bg-[#15803D]',
    failed: 'bg-[#DC2626]',
    flaky: 'bg-[#B45309]',
    skipped: 'bg-[#A1A1AA]',
    running: 'bg-[#18181B]',
  }
  const labels = {
    passed: 'PASSED',
    failed: 'FAILED',
    flaky: 'FLAKY',
    skipped: 'SKIPPED',
    running: 'RUNNING',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.06em] ${map[status]}`}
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
    <div className="flex flex-col gap-3 border-b border-[#E4E4E7] pb-3.5 lg:flex-row lg:items-end lg:justify-between">
      <div className="max-w-3xl space-y-1">
        {kicker && <div className="font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#71717A]">{kicker}</div>}
        <h1 className="text-[18px] font-semibold text-[#18181B] tracking-[-0.015em] leading-[1.3]">
          {title} {highlight && <span className="text-[#71717A]">{highlight}</span>}
        </h1>
        {description && (
          <p className="text-[13px] text-[#52525B] font-normal leading-[1.5]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  )
}
