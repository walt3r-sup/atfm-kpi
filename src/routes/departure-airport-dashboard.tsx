import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { StackedBarChart, type StackedBarSeries } from '../components/charts/StackedBarChart'
import { Treemap } from '../components/charts/Treemap'
import { getDepartureAirportData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/departure-airport-dashboard')({
  component: DepartureAirportDashboard,
})

const FLIGHT_SERIES: StackedBarSeries[] = [
  { key: 'flights', label: 'Flights', color: '#176778' },
]

const GDP_LABELS: Record<string, { label: string; icon: string }> = {
  airport: { label: 'AIRPORT', icon: 'local_airport' },
  sector: { label: 'SECTOR', icon: 'layers' },
  waypoint: { label: 'WAYPOINT', icon: 'navigation' },
}

function DepartureAirportDashboard() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 5)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['departureAirport', year, fromMonth, toMonth],
    queryFn: () => getDepartureAirportData({ data: { year, fromMonth, toMonth } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">Departure Airport Impact and Compliance</h2>
        <p className="font-body-md text-on-surface-variant mb-4 max-w-3xl">
          Flight volume and CTOT compliance across Airport, Sector and Waypoint GDP types.
        </p>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4">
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

      <div className="mb-lg">
        <PageOverview tip>
          Per departure-airport impact and compliance — sort to find the airports under the most ATFM pressure.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">departure_airport</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-departure-airport.js</pre>
        </div>
      )}

      <div className="relative grid grid-cols-12 gap-lg">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <div className="col-span-12 lg:col-span-8 flex flex-col gap-lg">
          <section className="bg-surface-container-lowest border border-outline-variant p-lg rounded">
            <ChartSectionHeader
              icon="flight"
              title="Flight Count and Average Assigned ATFM Delay"
              subtitle="Monthly trend by GDP type. Bars = flight count, line = avg delay (mins)."
              size="sm"
            />
            {data && (
              <div className="flex flex-col gap-md">
                {(['airport', 'sector', 'waypoint'] as const).map(t => (
                  <div key={t} className="border-b border-outline-variant pb-md last:border-0 last:pb-0">
                    <div className="flex items-center gap-sm mb-1">
                      <span className="material-symbols-outlined text-secondary text-[18px]">{GDP_LABELS[t].icon}</span>
                      <span className="font-label-caps text-on-surface-variant">{GDP_LABELS[t].label}</span>
                    </div>
                    <StackedBarChart
                      data={data.byGdpType[t].monthly}
                      series={FLIGHT_SERIES}
                      yLabel="Flights"
                      yFormat={(v) => v.toLocaleString()}
                      lineLabel="Avg Delay (min)"
                      lineColor={t === 'airport' ? '#176778' : t === 'sector' ? '#db7618' : '#ba1a1a'}
                      height={180}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="col-span-12 lg:col-span-4 flex flex-col gap-lg">
          <section className="bg-surface-container-lowest border border-outline-variant p-lg rounded">
            <ChartSectionHeader
              icon="task_alt"
              title="Overall CTOT Compliance"
              subtitle="(Based on long delivery lead time)"
              size="sm"
            />
            {data && (
              <div className="flex flex-col gap-md">
                {(['airport', 'sector', 'waypoint'] as const).map(t => (
                  <div key={t}>
                    <div className="flex justify-between mb-1">
                      <span className="font-label-caps text-on-surface-variant">{GDP_LABELS[t].label}</span>
                      <span className="font-data-mono text-sm text-on-surface">
                        {data.byGdpType[t].compliance[0].value.toFixed(2)}%
                      </span>
                    </div>
                    <StackedHorizontalBar segments={data.byGdpType[t].compliance} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-surface-container-lowest border border-outline-variant p-lg rounded">
            <ChartSectionHeader icon="connecting_airports" title="Impacted Airlines" size="sm" />
            <div className="h-[300px]">
              {data && <Treemap data={data.airlines} />}
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}

function StackedHorizontalBar({
  segments,
}: {
  segments: { key: string; label: string; color: string; value: number }[]
}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  return (
    <div className="flex h-6 w-full rounded-sm overflow-hidden">
      {segments.map(s => (
        <div
          key={s.key}
          title={`${s.label}: ${s.value.toFixed(2)}%`}
          style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color }}
        />
      ))}
    </div>
  )
}
