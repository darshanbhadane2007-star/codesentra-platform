import React from 'react'
import githubMark from '../../assets/brand/github-mark.svg'
import githubMarkWhite from '../../assets/brand/github-mark-white.svg'
import googleG from '../../assets/brand/google-g.svg'

interface LogoProps {
  size?: number
  className?: string
  alt?: string
}

/**
 * Official GitHub Invertocat mark (unchanged path from GitHub Brand Toolkit).
 * Use `variant="light"` on dark backgrounds and `variant="dark"` on light backgrounds.
 */
export function GitHubLogo({
  size = 16,
  variant = 'dark',
  className = '',
  alt = '',
}: LogoProps & { variant?: 'dark' | 'light' }) {
  return (
    <img
      src={variant === 'light' ? githubMarkWhite : githubMark}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt === '' ? true : undefined}
      draggable={false}
      className={`shrink-0 select-none ${className}`}
      style={{ width: size, height: size, objectFit: 'contain' }}
    />
  )
}

/**
 * Official multicolor Google G mark (unchanged Google Sign-In branding asset).
 */
export function GoogleLogo({ size = 16, className = '', alt = '' }: LogoProps) {
  return (
    <img
      src={googleG}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt === '' ? true : undefined}
      draggable={false}
      className={`shrink-0 select-none ${className}`}
      style={{ width: size, height: size, objectFit: 'contain' }}
    />
  )
}
