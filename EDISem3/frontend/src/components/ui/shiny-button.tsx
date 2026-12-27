"use client"

import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/utils'
import './shiny-button.css'

export interface ShinyButtonProps extends ComponentPropsWithoutRef<'button'> {
  size?: 'sm' | 'md' | 'lg'
}

export function ShinyButton({
  children,
  className = '',
  size = 'md',
  type = 'button',
  ...props
}: ShinyButtonProps) {
  const sizeClass = size === 'sm' ? 'shiny-cta--sm' : size === 'lg' ? 'shiny-cta--lg' : ''
  return (
    <button type={type} className={cn('shiny-cta', sizeClass, className)} {...props}>
      <span>{children}</span>
    </button>
  )
}
