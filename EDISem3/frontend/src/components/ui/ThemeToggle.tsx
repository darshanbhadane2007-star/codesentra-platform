import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export type WorkspaceTheme = 'dark' | 'light'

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

export function useWorkspaceTheme(): [WorkspaceTheme, () => void] {
  const [theme, setTheme] = useState<WorkspaceTheme>(readTheme)

  useEffect(() => {
    const sync = () => setTheme(readTheme())
    window.addEventListener('storage', sync)
    window.addEventListener(THEME_EVENT, sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener(THEME_EVENT, sync)
    }
  }, [])

  const toggle = () => {
    const next: WorkspaceTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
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
      aria-pressed={isLight}
      aria-label={isLight ? 'Switch workspace to dark theme' : 'Switch workspace to light theme'}
      title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
      className="cs-theme-pill cursor-pointer"
    >
      {isLight ? <Sun size={13} aria-hidden /> : <Moon size={13} aria-hidden />}
      <span>{isLight ? 'Light' : 'Dark'}</span>
    </button>
  )
}
