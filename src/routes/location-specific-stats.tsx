import { PageOverview } from '../components/PageOverview'
import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { Treemap } from '../components/charts/Treemap'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { StackedBarChart, type StackedBarSeries } from '../components/charts/StackedBarChart'
import { getLocationSpecificStatsData } from '../lib/api-server'

export const Route = createFileRoute('/location-specific-stats')({
  component: LocationSpecificStats,
})

const FLIGHT_SERIES: StackedBarSeries[] = [
  { key: 'flights', label: 'Flights', color: '#176778' },
]

function LocationSpecificStats() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [location, setLocation] = useState('All')

  // This page filters by Year + Location only — no month range,
  // so we pull the whole year and filter the table client-side.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['locationStats', year],
    queryFn: () => getLocationSpecificStatsData({ data: { year, fromMonth: '01', toMonth: '12' } }),
    retry: false,
  })

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))

  const allLocations = data?.locations ?? []
  const visibleLocations = location === 'All' ? allLocations : allLocations.filter(l => l === location)

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">Location-Specific Stats</h2>
        <p className="font-body-sm text-on-surface-variant mb-4 max-w-3xl">
          Real-time breakdown of operational efficiency by sector and airport hubs.
        </p>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 flex flex-col gap-4">
          {/* Year */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold min-w-[90px]">Year</label>
            <div className="flex-1 min-w-0">
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="w-full border-error text-error bg-transparent h-8">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={y}>{y}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Location */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold min-w-[90px]">Location</label>
            <div className="flex-1 min-w-0">
              <Select value={location} onValueChange={setLocation}>
                <SelectTrigger className="w-full border-error text-error bg-transparent h-8 font-data-mono">
                  <SelectValue placeholder="Location" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All</SelectItem>
                  {allLocations.map((loc) => (
                    <SelectItem key={loc} value={loc} className="font-data-mono">{loc}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Pick a location to drill into its impacted airlines, airports, and monthly flight & compliance trend.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">location_specific_stats</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-location-specific-stats.js</pre>
        </div>
      )}

      <div className="relative flex flex-col gap-lg">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        {/* Row 1: Overview Table + Flight Count & Compliance side by side */}
        <div className="grid grid-cols-12 gap-lg items-stretch">
          <section className="col-span-12 xl:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-xl p-lg">
            <ChartSectionHeader icon="grid_view" title="Overview Table" size="sm" />
            {data && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low">
                      <th className="py-3 px-4 text-label-caps font-bold text-on-surface-variant border-b border-outline-variant">METRIC</th>
                      {visibleLocations.map(loc => (
                        <th key={loc} className="py-3 px-4 text-label-caps font-bold text-on-surface-variant border-b border-outline-variant text-right">
                          {loc}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="text-body-sm">
                    {data.metrics.map(metric => (
                      <tr key={metric.key} className="hover:bg-surface-bright transition-colors border-b border-outline-variant">
                        <td className="py-3 px-4 font-semibold">{metric.label}</td>
                        {visibleLocations.map(loc => {
                          const v = data.stats[loc][metric.key]
                          return (
                            <td key={loc} className="py-3 px-4 text-right font-data-mono text-on-surface">
                              {v == null ? '—' : v.toLocaleString()}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="col-span-12 xl:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-xl p-lg flex flex-col">
            <ChartSectionHeader
              icon="show_chart"
              title="Flight Count & Compliance"
              subtitle="(Based on flights with long CTOT delivery lead time)"
              size="sm"
            />
            {data && (
              <div className="flex-1 min-h-[420px]">
                <StackedBarChart
                  data={data.monthlyTrend}
                  series={FLIGHT_SERIES}
                  yLabel="Flight Count"
                  yFormat={(v) => v.toLocaleString()}
                  lineLabel="Avg Delay (min)"
                  lineColor="#ba1a1a"
                  fill
                />
              </div>
            )}
          </section>
        </div>

        {/* Row 2: Impacted Airlines + Departure Airports */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-lg">
            <ChartSectionHeader icon="connecting_airports" title="Impacted Airlines" size="sm" />
            <div className="h-[280px]">
              {data && <Treemap data={data.airlines} />}
            </div>
          </section>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-lg">
            <ChartSectionHeader icon="flight_takeoff" title="Impacted Departure Airports" size="sm" />
            {data && <HorizontalBarList data={data.depAirports} />}
          </section>
        </div>
      </div>
    </main>
  )
}
