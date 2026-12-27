import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export type WorkspaceTheme = 'light' | 'dark'

const THEME_KEY = 'codesentra.workspace.theme'
const THEME_EVENT = 'codesentra-theme-change'

function readTheme(): WorkspaceTheme {
  if (typeof window === 'undefined') return 'light'
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

function applyRootTheme(theme: WorkspaceTheme) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.csTheme = theme
  }
}

export function useWorkspaceTheme(): [WorkspaceTheme, () => void] {
  const [theme, setTheme] = useState<WorkspaceTheme>(() => {
    const initial = readTheme()
    applyRootTheme(initial)
    return initial
  })

  useEffect(() => {
    applyRootTheme(theme)
    const sync = () => {
      const next = readTheme()
      applyRootTheme(next)
      setTheme(next)
    }
    window.addEventListener('storage', sync)
    window.addEventListener(THEME_EVENT, sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener(THEME_EVENT, sync)
    }
  }, [theme])

  const toggle = () => {
    const next: WorkspaceTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    applyRootTheme(next)
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // ignore private storage restrictions
    }
    window.dispatchEvent(new Event(THEME_EVENT))
  }

  return [theme, toggle]
}

export function ThemeToggle({ theme, onToggle }: { theme: WorkspaceTheme; onToggle: () => void }) {
  const isLight = theme === 'light'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={!isLight}
      aria-label={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      className="cs-theme-pill cursor-pointer"
    >
      {isLight ? <Sun size={14} aria-hidden /> : <Moon size={14} aria-hidden />}
      <span>{isLight ? 'Light theme' : 'Dark theme'}</span>
    </button>
  )
}
