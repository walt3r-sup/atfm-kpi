import { Link } from '@tanstack/react-router'
import { useSidebar } from './SidebarContext'

export default function Sidebar() {
  const { isOpen } = useSidebar()
  const inactiveClass = "group flex items-center px-4 py-2.5 cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-all duration-200 rounded-sm font-manrope text-[11px] font-semibold tracking-wide uppercase"
  const activeClass = "group flex items-center px-4 py-2.5 cursor-pointer bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 border-r-4 border-teal-600 rounded-sm shadow-sm font-manrope text-[11px] font-semibold tracking-wide uppercase"

  return (
    <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-slate-50 dark:bg-slate-950 overflow-y-auto border-r border-slate-200 dark:border-slate-800 transition-transform duration-300 ease-in-out flex flex-col ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      {/* Header */}
      <div className="p-6 flex items-center gap-4 border-b border-slate-200 dark:border-slate-800">
        <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center font-headline-md font-bold text-sm">
          T
        </div>
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">Thailand GDP</h1>
          <p className="font-manrope text-[11px] font-semibold tracking-wide uppercase text-slate-500">Post-Ops Analysis</p>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="flex-1 py-4 flex flex-col gap-1 px-2">
        <Link to="/" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>dashboard</span>
          Overall Impact & Compliance
        </Link>
        <Link to="/atfm-delay-impact-by-location" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">location_on</span>
          ATFM Delay Impact by Location
        </Link>
        <Link to="/atfm-delay-impact-by-cause" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">warning</span>
          ATFM Delay Impact by Cause
        </Link>
        <Link to="/compliance-comparison" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">compare_arrows</span>
          Compliance Comparison
        </Link>
        <Link to="/gdp-sector-analysis" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">segment</span>
          GDP Sector
        </Link>
        <Link to="/gdp-airport-insights" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">local_airport</span>
          GDP Airport
        </Link>
        <Link to="/gdp-waypoint-analysis" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">pin_drop</span>
          GDP Waypoint
        </Link>
        <Link to="/location-specific-stats" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">bar_chart</span>
          Location-Specific Stats
        </Link>
        <Link to="/airborne-delay-estimates" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">flight_takeoff</span>
          Airborne Delay Estimates
        </Link>
        <Link to="/ctot-revision-analysis" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">update</span>
          CTOT Revision Analysis
        </Link>
        <Link to="/departure-airport-dashboard" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">flight_land</span>
          Departure Airport Dashboard
        </Link>
        <Link to="/compliance-window-test" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">rule</span>
          Compliance Window Test
        </Link>
        <Link to="/domestic-compliance" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">home</span>
          Domestic Compliance
        </Link>
        <Link to="/fpl-lead-time" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">timer</span>
          FPL Lead Time
        </Link>
        <Link to="/program-specific-analysis" className={inactiveClass} activeProps={{ className: activeClass }}>
          <span className="material-symbols-outlined mr-3 text-lg">analytics</span>
          Program-Specific Analysis
        </Link>
      </div>
    </aside>
  )
}
