import { Link } from '@tanstack/react-router'
import { useSidebar } from './SidebarContext'

export default function Sidebar() {
  const { isOpen } = useSidebar()
  // Structural classes only — kept free of color/weight so the active and
  // inactive variants below never collide (activeProps is appended, not swapped).
  const linkBase = "group flex items-center px-3 py-2 cursor-pointer rounded-md text-[13px] tracking-[-0.01em] transition-colors duration-200"
  const inactiveOn = "text-on-surface-variant font-medium hover:text-on-surface hover:bg-surface-container-high"
  const activeOn = "bg-primary text-on-primary font-semibold"

  return (
    <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-surface overflow-y-auto border-r border-outline-variant transition-transform duration-300 ease-in-out flex flex-col ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      {/* Header — links home to the landing page */}
      <Link to="/" className="p-6 flex items-center gap-4 border-b border-outline-variant hover:bg-surface-container-high transition-colors">
        <div className="w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center font-semibold text-sm">
          T
        </div>
        <div>
          <h1 className="text-xl font-semibold text-on-surface tracking-tight">Thailand GDP</h1>
          <p className="text-[11px] font-medium tracking-[-0.01em] text-on-surface-variant">Post-Ops Analysis</p>
        </div>
      </Link>

      {/* Main Navigation */}
      <div className="flex-1 py-4 flex flex-col gap-1 px-2">
        <Link to="/" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }} activeOptions={{ exact: true }}>
          <span className="material-symbols-outlined mr-3 text-lg">home</span>
          The FLOW
        </Link>
        <Link to="/overall-impact" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>dashboard</span>
          Overall Impact & Compliance
        </Link>
        <Link to="/atfm-delay-impact-by-location" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">location_on</span>
          ATFM Delay Impact by Location
        </Link>
        <Link to="/atfm-delay-impact-by-cause" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">warning</span>
          ATFM Delay Impact by Cause
        </Link>
        <Link to="/compliance-comparison" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">compare_arrows</span>
          Compliance Comparison
        </Link>
        <Link to="/gdp-sector-analysis" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">segment</span>
          GDP Sector
        </Link>
        <Link to="/gdp-airport-insights" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">local_airport</span>
          GDP Airport
        </Link>
        <Link to="/gdp-waypoint-analysis" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">pin_drop</span>
          GDP Waypoint
        </Link>
        <Link to="/location-specific-stats" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">bar_chart</span>
          Location-Specific Stats
        </Link>
        <Link to="/airborne-delay-estimates" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">flight_takeoff</span>
          Airborne Delay Estimates
        </Link>
        <Link to="/ctot-revision-analysis" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">update</span>
          CTOT Revision Analysis
        </Link>
        <Link to="/ctot-revision-requests" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">published_with_changes</span>
          CTOT Revision Requests
        </Link>
        <Link to="/departure-airport-dashboard" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">flight_land</span>
          Departure Airport Dashboard
        </Link>
        <Link to="/compliance-window-test" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">rule</span>
          Compliance Window Test
        </Link>
        <Link to="/domestic-compliance" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">home</span>
          Domestic Compliance
        </Link>
        <Link to="/fpl-lead-time" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">timer</span>
          FPL Lead Time
        </Link>
        <Link to="/program-specific-analysis" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">analytics</span>
          Program-Specific Analysis
        </Link>
        <Link to="/holding-rate" className={linkBase} inactiveProps={{ className: inactiveOn }} activeProps={{ className: activeOn }}>
          <span className="material-symbols-outlined mr-3 text-lg">trending_down</span>
          Holding Rate — Climb &amp; Descent
        </Link>
      </div>
    </aside>
  )
}
