import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { ConstrainedLocationBars } from '../components/charts/ConstrainedLocationBars'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { Treemap } from '../components/charts/Treemap'
import { ComplianceDonut } from '../components/charts/ComplianceDonut'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { getGDPAirportData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/gdp-airport-insights')({
  component: GDPAirportInsights,
})

function GDPAirportInsights() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 2)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['gdpAirport', year, fromMonth, toMonth],
    queryFn: () => getGDPAirportData({ data: { year, fromMonth, toMonth } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-container-margin md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2 flex items-center gap-sm">
          GDP <span className="underline underline-offset-4 decoration-2">Airport</span> Impact &amp; Compliance
        </h2>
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
      </header>

      <div className="mb-lg">
        <PageOverview title="GDP — Airport Insights">
          Airport-level view of Ground Delay Programs: programs activated, flights impacted, and delay concentrated at each constrained airport.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">gdp_airport</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-gdp-airport.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-xl gap-y-xl">
          <section className="flex flex-col border-t border-b border-surface-container py-md">
            <ChartSectionHeader icon="local_airport" title="Impacted Constrained Location" />
            {data && <ConstrainedLocationBars data={data.constrainedLocations} />}
          </section>

          <section className="flex flex-col">
            <ChartSectionHeader icon="flight_takeoff" title="Impacted Departure Airports" />
            {data && <HorizontalBarList data={data.departureAirports} />}
          </section>

          <section className="flex flex-col pt-md">
            <ChartSectionHeader icon="connecting_airports" title="Impacted Airlines" />
            <div className="flex-1 h-[400px]">
              {data && <Treemap data={data.airlines} />}
            </div>
          </section>

          <section className="flex flex-col pt-md">
            <ChartSectionHeader
              icon="task_alt"
              title="Overall CTOT Compliance"
              subtitle="(Based on flights with long CTOT delivery lead time)"
            />
            {data && <ComplianceDonut data={data.ctotCompliance} />}
          </section>
        </div>
      </div>
    </main>
  )
}
