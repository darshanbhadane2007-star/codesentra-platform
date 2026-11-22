import React from 'react'
import { ArrowRight, LogIn } from 'lucide-react'
import type { AuthMode } from '../../types/auth'
import { ShinyButton } from '../ui/ShinyButton'
import { CinematicHero } from './CinematicHero'
import heroVideo from '../../assets/landing/hero-cinematic.mp4'

interface LandingPageProps {
  onAuth: (mode: AuthMode) => void
}

/** First page: the cinematic AI-core loop, the app name, and the way in. */
export function LandingPage({ onAuth }: LandingPageProps) {
  return (
    <div className="relative h-[100svh] min-h-[560px] w-full overflow-hidden bg-[#05080d] text-[#f6f5ef]">
      <CinematicHero videoSrc="/hero-cinematic.mp4" />

      {/* legibility scrims: top for the actions, bottom-left for the title card */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40"
        style={{ background: 'linear-gradient(180deg, rgba(4,7,11,0.72) 0%, rgba(4,7,11,0) 100%)' }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 0% 100%, rgba(4,7,11,0.82) 0%, rgba(4,7,11,0.45) 45%, rgba(4,7,11,0) 75%)',
        }}
      />

      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-end gap-3 px-5 py-5 sm:px-8 lg:px-12 lg:py-7">
        <ShinyButton variant="secondary" size="sm" onClick={() => onAuth('sign-in')}>
          <LogIn className="h-3.5 w-3.5" />
          Log in
        </ShinyButton>
        <ShinyButton variant="primary" size="sm" onClick={() => onAuth('sign-up')}>
          Sign up
          <ArrowRight className="h-3.5 w-3.5" />
        </ShinyButton>
      </header>

      <main className="absolute inset-x-0 bottom-0 z-10 px-5 pb-10 sm:px-8 sm:pb-12 lg:px-12 lg:pb-16">
        <h1 className="flex items-end gap-4 sm:gap-5">
          <span
            aria-hidden
            className="mb-2 hidden h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-[#fdfdf9] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)] sm:flex lg:mb-3 lg:h-16 lg:w-16"
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7 text-sage-deep" fill="none">
              <path
                d="M4 12h4l2.5-6 3.5 12 2.5-6H20"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="block text-[44px] sm:text-[56px] lg:text-[64px] font-bold leading-[1.02] tracking-[-0.03em] drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
            Subject7
            <span className="block text-sage-pale font-medium tracking-[-0.02em]">Pulse AI</span>
          </span>
        </h1>
      </main>
    </div>
  )
}
