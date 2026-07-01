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
import { AirborneDelayFacets } from '../components/charts/AirborneDelayFacets'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { getAirborneDelayData } from '../lib/api-server'

export const Route = createFileRoute('/airborne-delay-estimates')({
  component: AirborneDelayEstimates,
})

const GDP_TYPES = [
  { value: 'all', label: '(All)' },
  { value: 'airport', label: 'Airport' },
  { value: 'sector', label: 'Sector' },
  { value: 'waypoint', label: 'Waypoint' },
]

function AirborneDelayEstimates() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [gdpType, setGdpType] = useState('all')

  // Filters are Year + GDP Type only — pull the whole year and pick the type client-side.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['airborneDelay', year],
    queryFn: () => getAirborneDelayData({ data: { year, fromMonth: '01', toMonth: '12' } }),
    retry: false,
  })

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))
  const months = data?.byType[gdpType] ?? []

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h1 className="text-2xl font-bold text-on-background tracking-tight mb-2">
          Airborne Delay Estimates for GDP-Impacted Flights{' '}
          <span className="text-body-md font-normal lowercase">(based on CTOT Compliance)</span>
        </h1>
        <p className="font-body-md text-on-surface-variant max-w-3xl mb-4">
          Airborne Delay Estimates = [Actual Flight Time] − [Planned Flight Time]. If actual is less
          than planned, the estimate is zero.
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

          {/* GDP Type */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold min-w-[90px]">GDP Type</label>
            <div className="flex-1 min-w-0">
              <Select value={gdpType} onValueChange={setGdpType}>
                <SelectTrigger className="w-full border-error text-error bg-transparent h-8">
                  <SelectValue placeholder="GDP Type" />
                </SelectTrigger>
                <SelectContent>
                  {GDP_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Estimated airborne (holding) delay — the delay ATFM aims to convert into cheaper, safer ground delay.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">airborne_delay</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-airborne-delay.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <section className="bg-surface-container-lowest border border-outline-variant p-lg rounded">
          <ChartSectionHeader icon="flight" title="Average Airborne Delay Estimates" size="sm" />
          {data && (
            <AirborneDelayFacets
              categories={data.categories}
              months={months}
            />
          )}
        </section>
      </div>
    </main>
  )
}
