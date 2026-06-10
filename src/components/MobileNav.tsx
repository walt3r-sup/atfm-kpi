import { Link } from '@tanstack/react-router'

export default function MobileNav() {
  return (
    <nav className="md:hidden fixed bottom-0 w-full bg-surface-container-lowest border-t border-surface-variant flex justify-around items-center h-16 z-50">
      <Link 
        to="/" 
        className="flex flex-col items-center justify-center w-full h-full text-on-surface-variant hover:text-on-surface transition-colors"
        activeProps={{ className: 'text-secondary' }}
      >
        <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>dashboard</span>
        <span className="font-label-caps text-[9px] mt-1">Overview</span>
      </Link>
      <Link 
        to="/atfm-delay-impact-by-location" 
        className="flex flex-col items-center justify-center w-full h-full text-on-surface-variant hover:text-on-surface transition-colors"
        activeProps={{ className: 'text-secondary' }}
      >
        <span className="material-symbols-outlined">location_on</span>
        <span className="font-label-caps text-[9px] mt-1">Location</span>
      </Link>
      <Link 
        to="/atfm-delay-impact-by-cause" 
        className="flex flex-col items-center justify-center w-full h-full text-on-surface-variant hover:text-on-surface transition-colors"
        activeProps={{ className: 'text-secondary' }}
      >
        <span className="material-symbols-outlined">warning</span>
        <span className="font-label-caps text-[9px] mt-1">Causes</span>
      </Link>
      <Link 
        to="/program-specific-analysis" 
        className="flex flex-col items-center justify-center w-full h-full text-on-surface-variant hover:text-on-surface transition-colors"
        activeProps={{ className: 'text-secondary' }}
      >
        <span className="material-symbols-outlined">analytics</span>
        <span className="font-label-caps text-[9px] mt-1">Programs</span>
      </Link>
    </nav>
  )
}
