import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext, type Theme } from './theme-context'
const storageKey = 'teamflow-theme'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    window.localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light',
  )

  useEffect(() => {
    const root = document.documentElement
    const isThemeIndependentPage = root.hasAttribute('data-public-home') || root.hasAttribute('data-public-auth')
    root.classList.toggle('dark', theme === 'dark' && !isThemeIndependentPage)
    root.style.colorScheme = isThemeIndependentPage ? 'light' : theme
    window.localStorage.setItem(storageKey, theme)
  }, [theme])

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light')

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>
}
