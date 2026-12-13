import { useEffect, useState } from 'react'
import { MoonIcon, SunIcon } from './components/Icons'

export const Logo = ({ className = 'h-10 w-10' }) => (
  <img
    src="/brand/logo-htib-atlantis.jpg"
    alt="HTIB ATLANTIS"
    className={`${className} rounded-lg object-contain`}
  />
)

export function ThemeToggle({ className = '' }) {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  return (
    <button
      type="button"
      onClick={() => setDark(!dark)}
      aria-label="Changer de thème"
      className={`inline-flex items-center justify-center rounded-full p-2 transition hover:bg-slate-200/70 dark:hover:bg-white/10 ${className}`}
    >
      {dark ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
    </button>
  )
}
