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
import { StackedBarChart, type StackedBarSeries } from '../components/charts/StackedBarChart'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { getFPLLeadTimeData } from '../lib/api-server'

export const Route = createFileRoute('/fpl-lead-time')({
  component: FPLLeadTime,
})

const STATUS_SERIES: StackedBarSeries[] = [
  { key: 'acceptable', label: 'Acceptable', color: '#509E54' },
  { key: 'late', label: 'Late', color: '#E54B4B' },
  { key: 'null', label: 'Null', color: '#D1D5DB' },
]

function FPLLeadTime() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))

  // Year-only selection — pull the whole year.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['fplLeadTime', year],
    queryFn: () => getFPLLeadTimeData({ data: { year, fromMonth: '01', toMonth: '12' } }),
    retry: false,
  })

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">FPL Submission Lead Time Analysis</h2>
        <p className="font-body-md text-on-surface-variant mb-4 max-w-3xl">
          Monthly submission performance vs total ATFM traffic, with breakdowns by airline and departure aerodrome.
        </p>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold w-24 shrink-0">Year</label>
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
        </div>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Earlier flight-plan filing gives ATFM more room to plan; short lead times leave fewer options.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">fpl_lead_time</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-fpl-lead-time.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <section className="bg-surface border border-outline-variant rounded mb-lg p-lg">
          <ChartSectionHeader
            icon="schedule"
            title="FPL Submission Lead Time Status"
            subtitle="Combined monthly trend of submission performance vs total traffic"
            size="sm"
          />
          {data && (
            <StackedBarChart
              data={data.leadTimeMonthly}
              series={STATUS_SERIES}
              yLabel="% of submissions"
              yFormat={(v) => `${v}%`}
              lineLabel="Total ATFM Flights"
              lineColor="#176778"
            />
          )}
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
          <section className="bg-surface border border-outline-variant rounded p-lg">
            <ChartSectionHeader
              icon="flight"
              title="Airlines with Late FPL Submission"
              subtitle="Count of violations by air carrier"
              size="sm"
            />
            {data && <HorizontalBarList data={data.lateAirlines} />}
          </section>

          <section className="bg-surface border border-outline-variant rounded p-lg">
            <ChartSectionHeader
              icon="local_airport"
              title="Departure Aerodrome with Late FPL Submission"
              subtitle="Count of violations by airport origin"
              size="sm"
            />
            {data && <HorizontalBarList data={data.lateAerodromes} />}
          </section>
        </div>
      </div>
    </main>
  )
}
