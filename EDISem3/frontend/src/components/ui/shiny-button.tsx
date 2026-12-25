"use client"

import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/utils'
import './shiny-button.css'

export function ShinyButton({ children, className, type = 'button', ...props }: ComponentPropsWithoutRef<'button'>) {
  return (
    <button type={type} className={cn('cs-shine', className)} {...props}>
      <span>{children}</span>
    </button>
  )
}
