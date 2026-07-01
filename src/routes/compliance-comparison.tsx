import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { MultiMetricBars, type MetricColumn } from '../components/charts/MultiMetricBars'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { getComplianceComparisonData } from '../lib/api-server'
import { PageOverview } from '../components/PageOverview'

export const Route = createFileRoute('/compliance-comparison')({
  component: ComplianceComparison,
})

const METRICS: MetricColumn[] = [
  { key: 'compliance', label: '% Compliant', unit: '%', format: (v) => v.toFixed(2) },
  { key: 'flights', label: 'Flight Count', unit: 'flights', color: '#d3d3d3' },
]

function ComplianceComparison() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const toM = lastMonth.getMonth() + 1
  const fromM = Math.max(1, toM - 2)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(fromM).padStart(2, '0'))
  const [toMonth, setToMonth] = useState(String(toM).padStart(2, '0'))

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['complianceComparison', year, fromMonth, toMonth],
    queryFn: () => getComplianceComparisonData({ data: { year, fromMonth, toMonth } }),
    retry: false,
  })

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">
          Compliance Comparison for Major Thai Carriers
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
        <ChartSectionHeader
          icon="compare_arrows"
          title="% Compliance and Total Flights Impacted"
          subtitle="(Based on flights with long CTOT delivery lead time) — hover a row to highlight"
        />
      </header>

      <div className="mb-lg">
        <PageOverview title="Compliance Comparison">
          Side-by-side CTOT compliance across locations and periods — see who flies their slots tightest and where late departures cluster.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">compliance_comparison</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-compliance-comparison.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        <section className="bg-surface-container-lowest border border-outline-variant rounded p-md overflow-x-auto">
          {data && <MultiMetricBars data={data.carriers} metrics={METRICS} />}
        </section>
      </div>
    </main>
  )
}
