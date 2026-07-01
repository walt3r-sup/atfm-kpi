import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { GroupedBarChart, type GroupedBarSeries } from '../components/charts/GroupedBarChart'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { getCTOTRevisionData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/ctot-revision-analysis')({
  component: CTOTRevisionAnalysis,
})

const REVISION_SERIES: GroupedBarSeries[] = [
  { key: 'revised', label: '% Revised', color: '#176778' },
]

const HISTOGRAM_SERIES: GroupedBarSeries[] = [
  { key: 'count', label: 'Frequency', color: '#176778' },
]

function CTOTRevisionAnalysis() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 5)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['ctotRevision', year, fromMonth, toMonth],
    queryFn: () => getCTOTRevisionData({ data: { year, fromMonth, toMonth } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">CTOT Revision Analysis</h2>
        <p className="font-body-md text-on-surface-variant mb-4 max-w-3xl">
          Monthly revision rate, breakdown by carrier, and distribution of Final − Assigned CTOT differences.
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
          Frequent CTOT revisions signal an unstable plan — watch for flights revised many times before departure.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">ctot_revision</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-ctot-revision.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg mb-lg">
          <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded p-lg">
            <ChartSectionHeader
              icon="history"
              title="Flights with CTOT Revisions"
              subtitle="Monthly % of flights with at least one CTOT revision"
              size="sm"
            />
            {data && (
              <GroupedBarChart
                data={data.monthlyTimeline}
                series={REVISION_SERIES}
                yLabel="% revised"
                yFormat={(v) => `${v}%`}
                height={280}
              />
            )}
          </section>

          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded p-lg">
            <ChartSectionHeader
              icon="groups"
              title="Major Thai Carriers"
              subtitle="% of flights revised, by carrier"
              size="sm"
            />
            {data && <HorizontalBarList data={data.carriers} />}
          </section>
        </div>

        <section className="bg-surface-container-lowest border border-outline-variant rounded p-lg">
          <ChartSectionHeader
            icon="bar_chart"
            title="Difference between Final CTOT and Assigned CTOT"
            subtitle="Frequency distribution in 10-minute bins (Final − Assigned)"
            size="sm"
          />
          {data && (
            <GroupedBarChart
              data={data.histogram}
              series={HISTOGRAM_SERIES}
              yLabel="Frequency"
              yFormat={(v) => v.toLocaleString()}
              height={360}
            />
          )}
        </section>
      </div>
    </main>
  )
}
