import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { MultiMetricBars, type MetricColumn } from '../components/charts/MultiMetricBars'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { getATFMByLocationData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/atfm-delay-impact-by-location')({
  component: ATFMDelayImpactByLocation,
})

const METRICS: MetricColumn[] = [
  { key: 'total', label: 'Total', unit: 'mins' },
  { key: 'average', label: 'Average', unit: 'mins', format: (v) => v.toFixed(3) },
  { key: 'max', label: 'Max', unit: 'mins' },
  { key: 'flights', label: 'Flight Count', unit: 'flights' },
]

function ATFMDelayImpactByLocation() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 2)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['atfmByLocation', year, fromMonth, toMonth],
    queryFn: () => getATFMByLocationData({ data: { year, fromMonth, toMonth } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h1 className="text-2xl font-bold text-on-background tracking-tight mb-2">ATFM Delay Impact by Location</h1>
        <p className="font-body-lg text-on-surface-variant max-w-3xl">
          Detailed analysis of operational impact distributed across constrained locations and airline operators.
        </p>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Reading it: taller bars are the locations that absorbed more ATFM delay in the selected window.
        </PageOverview>
      </div>

      <div className="bg-surface-container-lowest border border-error/30 rounded p-4 mb-lg">
        <YearMonthSelector
          year={year}
          fromMonth={fromMonth}
          toMonth={toMonth}
          onYearChange={setYear}
          onFromMonthChange={setFromMonth}
          onToMonthChange={setToMonth}
        />
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">atfm_by_location</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-atfm-by-location.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <section className="bg-surface-container-lowest rounded border border-surface-variant overflow-hidden mb-lg">
          <div className="p-md border-b border-surface-variant">
            <ChartSectionHeader
              icon="location_on"
              title="Impact by Constrained Location"
              subtitle="Hover a row to see the full breakdown"
            />
          </div>
          <div className="p-md overflow-x-auto">
            {data && <MultiMetricBars data={data.byLocation} metrics={METRICS} />}
          </div>
        </section>

        <section className="bg-surface-container-lowest rounded border border-surface-variant overflow-hidden">
          <div className="p-md border-b border-surface-variant">
            <ChartSectionHeader icon="business_center" title="Impact by Major Thai Carriers" />
          </div>
          <div className="p-md overflow-x-auto">
            {data && <MultiMetricBars data={data.byCarrier} metrics={METRICS} />}
          </div>
        </section>
      </div>
    </main>
  )
}
