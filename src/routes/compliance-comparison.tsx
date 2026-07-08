import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { MultiMetricBars, type MetricColumn } from '../components/charts/MultiMetricBars'
import { ComplianceRaceChart } from '../components/charts/ComplianceRaceChart'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { getComplianceRaceData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/compliance-comparison')({
  component: ComplianceComparison,
})

const METRICS: MetricColumn[] = [
  { key: 'compliance', label: '% Compliant', unit: '%', format: (v) => v.toFixed(2) },
  { key: 'flights', label: 'Flight Count', unit: 'flights', color: '#d3d3d3' },
]

const TOP_N = 10

function ComplianceComparison() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 2)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['complianceRace', year, fromMonth, toMonth],
    queryFn: () => getComplianceRaceData({ data: { year, fromMonth, toMonth, topN: TOP_N } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">
          Airline CTOT Compliance — Race &amp; Comparison
        </h2>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 mb-4">
          <YearMonthSelector
            year={year}
            fromMonth={fromMonth}
            toMonth={toMonth}
            onYearChange={setYear}
            onFromMonthChange={setFromMonth}
            onToMonthChange={setToMonth}
          />
        </div>
      </header>

      <div className="mb-xl">
        <PageOverview title="Compliance Race & Comparison">
          Watch each carrier's <strong>cumulative</strong> CTOT compliance — the share of graded
          departures that took off within the −5 / +10 min slot window — build up day by day across the
          selected period, then read the final standings below. The race and the bars are the same data:
          the bars are simply where the race finishes.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">compliance_race</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-compliance-race.js</pre>
        </div>
      )}

      <div className="relative space-y-2xl">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        {/* The race — the detailed, time-resolved view */}
        <section>
          <ChartSectionHeader
            icon="trending_up"
            title={`Compliance Race — Top ${TOP_N} Carriers`}
            subtitle="Cumulative % compliant, day by day — auto-plays at 2×, holds the finish, then replays"
          />
          <div className="mt-md bg-surface-container-lowest border border-outline-variant rounded p-md">
            {data && data.series.length > 0 && (
              <ComplianceRaceChart dates={data.dates} series={data.series} />
            )}
          </div>
        </section>

        {/* The summary — where the race ends */}
        <section>
          <ChartSectionHeader
            icon="compare_arrows"
            title="Final Standings — % Compliance & Total Flights"
            subtitle="The race's end state at a glance — hover a row to highlight"
          />
          <div className="mt-md bg-surface-container-lowest border border-outline-variant rounded p-md overflow-x-auto">
            {data && data.summary.length > 0 && (
              <MultiMetricBars data={data.summary} metrics={METRICS} />
            )}
            {data && (
              <p className="text-xs text-on-surface-variant mt-3">
                Showing the {data.summary.length} busiest of {data.totalAirlines} carriers in this window,
                ranked by graded flights. Source: CMCP export, ATOT vs CTOT.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}