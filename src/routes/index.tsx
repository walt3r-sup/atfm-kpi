import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import FlightGlobe from '../components/FlightGlobe'
import { MonthlyDelayChart } from '../components/charts/MonthlyDelayChart'
import { CTOTLeadTimeCharts } from '../components/charts/CTOTLeadTimeCharts'
import { CTOTComplianceCharts } from '../components/charts/CTOTComplianceCharts'
import { getOverallImpactData } from '../lib/api-server'

export const Route = createFileRoute('/')({
  component: OverallImpactCompliance,
})

function getDefaultYearMonth() {
  const now = new Date()
  // Default to a 3-month window ending last month
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 2)
  return {
    year: String(lastMonth.getFullYear()),
    fromMonth: String(fromM).padStart(2, '0'),
    toMonth: String(toM).padStart(2, '0'),
  }
}

function OverallImpactCompliance() {
  const defaults = getDefaultYearMonth()
  const [year, setYear] = useState(defaults.year)
  const [fromMonth, setFromMonth] = useState(defaults.fromMonth)
  const [toMonth, setToMonth] = useState(defaults.toMonth)

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['overallImpact', year, fromMonth, toMonth],
    queryFn: () => getOverallImpactData({ data: { year, fromMonth, toMonth } }),
  })

  const kpi = data?.kpi || {
    programs: { airport: 0, sector: 0, waypoint: 0 },
    impactedFlights: { airport: 0, sector: 0, waypoint: 0 },
    averageDelay: { airport: 0, sector: 0, waypoint: 0 },
    totalDelay: { airport: 0, sector: 0, waypoint: 0 }
  }

  if (error && !data) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-error">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">Error Connection</h2>
          <p>Could not connect to MongoDB server.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 md:p-8 flex flex-col gap-6 max-w-[1600px] w-full mx-auto bg-background min-h-screen font-sans">
      {/* Page Header */}
      <div className="flex flex-col gap-2 mb-2">
        <h2 className="text-2xl font-bold text-on-background tracking-tight">Overall Impact and Compliance</h2>
      </div>

      {/* Flight network hero — interactive 3D globe of the day's traffic */}
      <FlightGlobe height="60vh" />

      {/* ATFM dashboard overview */}
      <div className="border-l-4 border-secondary bg-secondary-container/30 rounded-r px-4 py-3 flex items-start gap-3">
        <span className="material-symbols-outlined text-secondary mt-0.5">insights</span>
        <div className="flex-1 text-sm">
          <p className="font-semibold text-on-surface">
            Air Traffic Flow Management — Overall Impact &amp; Compliance
          </p>
          <p className="text-on-surface-variant mt-0.5">
            Network-level view of how ATFM regulations affected flight operations across Thai
            airspace. Track the volume of ATFM programs activated, the flights impacted, and the
            resulting delays — broken down by constrained location type (Airport, Sector,
            Waypoint) — alongside CTOT delivery lead time and compliance performance.
          </p>
        </div>
      </div>

      {/* Selectors */}
      <div className="bg-surface-container-lowest border border-error/30 rounded p-4 mb-2">
        <YearMonthSelector
          year={year}
          fromMonth={fromMonth}
          toMonth={toMonth}
          onYearChange={setYear}
          onFromMonthChange={setFromMonth}
          onToMonthChange={setToMonth}
        />
      </div>

      {/* Loading overlay — shown over the data while refetching */}
      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded-lg">
            <div className="flex flex-col items-center gap-3">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
              <p className="text-sm font-medium text-on-surface">Updating...</p>
            </div>
          </div>
        )}
      
        {/* Main Content Grid - Restructured into Rows for proper alignment */}
        <div className="flex flex-col gap-12">
          
          {/* Upper Row: KPIs and Delay Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* KPI Matrix */}
            <div className="lg:col-span-5">
              <table className="w-full text-left border-separate border-spacing-y-6">
                <thead>
                  <tr>
                    <th className="w-1/4"></th>
                    <th className="w-1/4 font-semibold text-on-surface">Airport</th>
                    <th className="w-1/4 font-semibold text-on-surface">Sector</th>
                    <th className="w-1/4 font-semibold text-on-surface">Waypoint</th>
                  </tr>
                </thead>
                <tbody className="text-2xl font-bold">
                  <tr>
                    <td className="text-sm font-semibold text-on-surface leading-tight pr-4"># of<br/>ATFM<br/>Programs</td>
                    <td className="text-[#4a82b4]">{kpi.programs.airport.toLocaleString()}</td>
                    <td className="text-[#ee8b22]">{kpi.programs.sector.toLocaleString()}</td>
                    <td className="text-[#d9534f]">{kpi.programs.waypoint.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td className="text-sm font-semibold text-on-surface leading-tight pr-4">Impacted<br/>Flights</td>
                    <td className="text-[#4a82b4]">{kpi.impactedFlights.airport.toLocaleString()}</td>
                    <td className="text-[#ee8b22]">{kpi.impactedFlights.sector.toLocaleString()}</td>
                    <td className="text-[#d9534f]">{kpi.impactedFlights.waypoint.toLocaleString()}</td>
                  </tr>
                  <tr>
                    <td className="text-sm font-semibold text-on-surface leading-tight pr-4">Average<br/>ATFM<br/>Delay<br/><span className="text-xs font-normal text-on-surface-variant">(mins)</span></td>
                    <td className="text-[#4a82b4]">{kpi.averageDelay.airport}</td>
                    <td className="text-[#ee8b22]">{kpi.averageDelay.sector}</td>
                    <td className="text-[#d9534f]">{kpi.averageDelay.waypoint}</td>
                  </tr>
                  <tr>
                    <td className="text-sm font-semibold text-on-surface leading-tight pr-4">Total<br/>ATFM<br/>Delay<br/><span className="text-xs font-normal text-on-surface-variant">(mins)</span></td>
                    <td className="text-[#4a82b4]">{kpi.totalDelay.airport.toLocaleString()}</td>
                    <td className="text-[#ee8b22]">{kpi.totalDelay.sector.toLocaleString()}</td>
                    <td className="text-[#d9534f]">{kpi.totalDelay.waypoint.toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Monthly Delay Chart */}
            <div className="lg:col-span-7">
              {data?.delay && <MonthlyDelayChart data={data.delay} />}
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-outline-variant/30"></div>

          {/* Lower Row: Lead Time and Compliance Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* CTOT Lead Time Charts */}
            <div className="lg:col-span-5">
              {data?.leadTime && <CTOTLeadTimeCharts data={data.leadTime} />}
            </div>
            
            {/* CTOT Compliance Charts */}
            <div className="lg:col-span-7">
              {data?.compliance && <CTOTComplianceCharts data={data.compliance} />}
            </div>
          </div>

        </div>
      </div>

      {/* Remarks (footer) */}
      <details className="bg-surface-container-lowest border border-outline-variant rounded px-4 py-3 mt-4" open>
        <summary className="cursor-pointer flex items-center gap-2 text-sm font-semibold text-on-surface select-none">
          <span className="material-symbols-outlined text-secondary text-[18px]">sticky_note_2</span>
          Remarks
        </summary>
        <dl className="mt-3 text-sm text-on-surface-variant grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          <div>
            <dt className="font-semibold text-on-surface"># of ATFM Programs</dt>
            <dd>
              Distinct ATFM regulations activated in the selected period, grouped by the type of
              constrained location (Airport / Sector / Waypoint).
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Impacted Flights</dt>
            <dd>
              Count of flights that received an ATFM slot (CTOT) under at least one active
              regulation.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Average ATFM Delay (mins)</dt>
            <dd>
              Mean delay assigned per impacted flight, computed as total delay ÷ impacted flights.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Total ATFM Delay (mins)</dt>
            <dd>
              Sum of all delay minutes assigned by ATFM regulations across impacted flights.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">CTOT Lead Time</dt>
            <dd>
              Time between CTOT delivery and EOBT. <strong>Long lead</strong> ( &gt; 90 min) gives
              operators usable planning time; <strong>short lead</strong> indicates late
              notification.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">CTOT Compliance</dt>
            <dd>
              Whether actual take-off fell inside the compliance window around the assigned CTOT.
              Buckets: Compliant, Early / Late, Large Early / Large Late, No Info.
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-xs text-on-surface-variant italic">
          Notes: compliance metrics are scoped to flights with long CTOT lead time. Use the Year and
          From/To Month selectors above to narrow the reporting period.
        </p>
      </details>
    </div>
  )
}
