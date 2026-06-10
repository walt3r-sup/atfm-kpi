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
    <header className="sticky top-0 z-50 flex items-center justify-between w-full px-6 h-16 bg-surface/80 backdrop-blur-xl border-b border-outline-variant">
      <div className="flex items-center gap-3">
        {/* Hamburger Toggle */}
        <button
          onClick={toggle}
          className="p-2 hover:bg-surface-container-high transition-colors rounded-md cursor-pointer active:scale-95 text-on-surface-variant"
          aria-label="Toggle Sidebar"
        >
          <span className="material-symbols-outlined text-[24px]">menu</span>
        </button>
        {/* Mobile brand */}
        <span className="text-lg font-semibold text-on-surface tracking-tight md:hidden">ThaiOps</span>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1">
        {/* Theme Toggle */}
        <button
          onClick={cycleTheme}
          className="group relative flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-surface-container-high transition-all duration-200 cursor-pointer active:scale-95"
          title={`Theme: ${label}`}
        >
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant group-hover:text-primary transition-colors">{icon}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant hidden sm:inline">{label}</span>
        </button>

        <div className="w-px h-6 bg-outline-variant mx-1"></div>

        {/* Notifications */}
        <button className="relative p-2 hover:bg-surface-container-high transition-colors rounded-md cursor-pointer active:scale-95">
          <span className="material-symbols-outlined text-[20px] text-on-surface-variant">notifications</span>
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary ring-2 ring-surface"></span>
        </button>




      </div>
    </header>
  )
}
