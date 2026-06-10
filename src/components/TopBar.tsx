import { useState, useEffect } from 'react'

type Theme = 'light' | 'dark'

function useTheme() {
  const [theme, setTheme] = useState<Theme>('light')

  useEffect(() => {
    const stored = localStorage.getItem('theme') as Theme | null
    if (stored === 'light' || stored === 'dark') {
      setTheme(stored)
    }
  }, [])

  const applyTheme = (mode: Theme) => {
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(mode)
    root.style.colorScheme = mode
    root.setAttribute('data-theme', mode)
  }

  const cycleTheme = () => {
    const next: Theme = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    localStorage.setItem('theme', next)
    applyTheme(next)
  }

  const icon = theme === 'light' ? 'light_mode' : 'dark_mode'
  const label = theme === 'light' ? 'Light' : 'Dark'

  return { theme, icon, label, cycleTheme }
}

import { useSidebar } from './SidebarContext'

export default function TopBar() {
  const { icon, label, cycleTheme } = useTheme()
  const { toggle } = useSidebar()

  return (
    <header className="sticky top-0 z-50 flex items-center justify-between w-full px-6 h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200/60 dark:border-slate-700/40">
      <div className="flex items-center gap-3">
        {/* Hamburger Toggle */}
        <button
          onClick={toggle}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg cursor-pointer active:scale-95 text-slate-500 dark:text-slate-400"
          aria-label="Toggle Sidebar"
        >
          <span className="material-symbols-outlined text-[24px]">menu</span>
        </button>
        {/* Mobile brand */}
        <span className="text-lg font-bold text-slate-900 dark:text-white tracking-tight md:hidden">ThaiOps</span>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1">
        {/* Theme Toggle */}
        <button
          onClick={cycleTheme}
          className="group relative flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-200 cursor-pointer active:scale-95"
          title={`Theme: ${label}`}
        >
          <span className="material-symbols-outlined text-[20px] text-slate-500 dark:text-slate-400 group-hover:text-secondary transition-colors">{icon}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 hidden sm:inline">{label}</span>
        </button>

        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>

        {/* Notifications */}
        <button className="relative p-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors rounded-lg cursor-pointer active:scale-95">
          <span className="material-symbols-outlined text-[20px] text-slate-500 dark:text-slate-400">notifications</span>
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-secondary ring-2 ring-white dark:ring-slate-900"></span>
        </button>




      </div>
    </header>
  )
}
