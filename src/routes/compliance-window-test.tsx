import { PageOverview } from '../components/PageOverview'
import { useMemo, useState } from 'react'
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
import { getComplianceWindowData } from '../lib/api-server'

export const Route = createFileRoute('/compliance-window-test')({
  component: ComplianceWindowTest,
})

const SERIES: StackedBarSeries[] = [
  { key: 'compliant', label: 'Compliant', color: '#10b981' },
  { key: 'early', label: 'Early', color: '#fbbf24' },
  { key: 'late', label: 'Late', color: '#ba1a1a' },
  { key: 'noInfo', label: 'No Info', color: '#94a3b8' },
]

const GDP_TYPES = [
  { value: 'all', label: '(All)' },
  { value: 'airport', label: 'Airport' },
  { value: 'sector', label: 'Sector' },
  { value: 'waypoint', label: 'Waypoint' },
]

function ComplianceWindowTest() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const year = String(lastMonth.getFullYear())
  const [gdpType, setGdpType] = useState('all')
  const [earlyBound, setEarlyBound] = useState(-15) // window lower bound (mins)
  const [lateBound, setLateBound] = useState(10)     // window upper bound (mins)

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['complianceWindow', year],
    queryFn: () => getComplianceWindowData({ data: { year, fromMonth: '01', toMonth: '12' } }),
    retry: false,
  })

  // Re-bucket each month's delta histogram into compliant/early/late using the
  // current window [earlyBound, lateBound]. Recomputes instantly as sliders move.
  const { monthly, summary } = useMemo(() => {
    const histMin = data?.histMin ?? -60
    const series = data?.byType[gdpType] ?? []
    let totalFlights = 0
    let totalCompliant = 0
    const monthly = series.map(m => {
      let compliant = 0, early = 0, late = 0
      m.hist.forEach((count: number, i: number) => {
        const delta = i + histMin
        if (delta < earlyBound) early += count
        else if (delta > lateBound) late += count
        else compliant += count
      })
      const noInfo = m.noInfo
      const total = m.total || compliant + early + late + noInfo
      const pct = (n: number) => (total > 0 ? +((n / total) * 100).toFixed(2) : 0)
      totalFlights += total
      totalCompliant += compliant
      return {
        x: m.x,
        values: { compliant: pct(compliant), early: pct(early), late: pct(late), noInfo: pct(noInfo) },
        lineValue: total,
      }
    })
    const avgCompliance = totalFlights > 0 ? +((totalCompliant / totalFlights) * 100).toFixed(2) : 0
    return { monthly, summary: { avgCompliance, totalFlights } }
  }, [data, gdpType, earlyBound, lateBound])

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">Compliance Window Test</h2>
        <p className="font-body-md text-on-surface-variant mb-4 max-w-3xl">
          Monthly compliance breakdown (100% stacked). Drag the sliders to set the CTOT compliance
          window — flights with takeoff offset inside [Early, Late] count as compliant.
        </p>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 flex flex-col gap-4">
          {/* GDP Type */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold w-56 shrink-0">GDP Type</label>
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

          {/* Compliance Window Early (lower bound, -30..0) */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold w-56 shrink-0">Compliance Window Early</label>
            <div className="flex-1 flex items-center gap-3">
              <input
                type="range"
                min={-30}
                max={0}
                step={1}
                value={earlyBound}
                onChange={(e) => setEarlyBound(Number(e.target.value))}
                className="flex-1 accent-error"
              />
              <span className="font-data-mono text-error w-12 text-right">{earlyBound}m</span>
            </div>
          </div>

          {/* Compliance Window Late (upper bound, 0..30) */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold w-56 shrink-0">Compliance Window Late</label>
            <div className="flex-1 flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={lateBound}
                onChange={(e) => setLateBound(Number(e.target.value))}
                className="flex-1 accent-error"
              />
              <span className="font-data-mono text-error w-12 text-right">+{lateBound}m</span>
            </div>
          </div>
        </div>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Adjust the window to see how the compliant / early / late split shifts — wider windows forgive more deviation.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">compliance_window</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-compliance-window.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        {data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-lg">
            <Stat label="Avg Compliance Rate" value={`${summary.avgCompliance}%`} />
            <Stat label="Total Sampled Flights" value={summary.totalFlights.toLocaleString()} />
            <Stat label="Compliance Window" value={`(${earlyBound}, +${lateBound}) min`} />
            <Stat label="Categories" value="4" />
          </div>
        )}

        <section className="bg-surface-container-lowest border border-outline-variant rounded p-lg">
          <ChartSectionHeader
            icon="event_available"
            title="Compliance Performance Timeline"
            subtitle="Monthly trend, 100% stacked. Line shows total sampled flights."
            size="sm"
          />
          {data && (
            <StackedBarChart
              data={monthly}
              series={SERIES}
              yLabel="% of flights"
              yFormat={(v) => `${v}%`}
              lineLabel="Total Flights"
              lineColor="#176778"
              height={420}
            />
          )}
        </section>
      </div>
    </main>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded p-md flex flex-col gap-1">
      <span className="text-[10px] font-bold text-on-surface-variant uppercase">{label}</span>
      <span className="text-2xl font-black text-on-surface">{value}</span>
    </div>
  )
}
