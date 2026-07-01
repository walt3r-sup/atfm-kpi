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
import { ComplianceDonut } from '../components/charts/ComplianceDonut'
import { GroupedBarChart, type GroupedBarSeries } from '../components/charts/GroupedBarChart'
import { getProgramSpecificData } from '../lib/api-server'

export const Route = createFileRoute('/program-specific-analysis')({
  component: ProgramSpecificAnalysis,
})

const AIRBORNE_SERIES: GroupedBarSeries[] = [
  { key: 'value', label: 'Avg Delay (min)', color: '#176778' },
]

function ProgramSpecificAnalysis() {
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [year, setYear] = useState(String(lastMonth.getFullYear()))
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(null)

  // This page filters by Year + GDP Type + REGUL only — no month range,
  // so we always pull the whole year and let the dropdowns narrow it down.
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['programSpecific', year],
    queryFn: () => getProgramSpecificData({ data: { year, fromMonth: '01', toMonth: '12' } }),
    retry: false,
  })

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))

  const programs = data?.programs ?? []
  const program = programs.find(p => p.id === selectedProgramId) ?? programs[0]

  // Distinct GDP types present in the loaded programs (e.g. airport, sector, waypoint)
  const gdpTypes = Array.from(new Set(programs.map((p: any) => p.type).filter(Boolean)))
  const activeType = (program as any)?.type ?? ''

  const leadTime = program
    ? [
        { label: 'Long Lead', value: program.leadTime.longLead, color: '#1a4b8c' },
        { label: 'Short Lead', value: program.leadTime.shortLead, color: '#c4c6cd' },
      ]
    : []

  const complianceSegments = program
    ? [
        { label: 'Compliant', value: program.compliance.compliant, color: '#4caf50' },
        { label: 'Large Late', value: program.compliance.largeLate, color: '#9b59b6' },
        { label: 'Large Early', value: program.compliance.largeEarly, color: '#e67e22' },
        { label: 'Early', value: program.compliance.early, color: '#f1c40f' },
        { label: 'Late', value: program.compliance.late, color: '#e74c3c' },
      ]
    : []

  const airborneBars = program
    ? (data?.delayCategories ?? []).map((cat: any) => ({
        x: cat.label,
        values: { value: program.airborneDelay[cat.key] ?? 0 },
      }))
    : []

  const airlinesTreemap = program?.airlines ?? []

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">Program-Specific Analysis</h2>
        <p className="font-body-md text-on-surface-variant mb-4 max-w-3xl">
          Per-program operational summary, airlines, lead time, compliance, and airborne delay estimates.
        </p>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 mb-md flex flex-col gap-4">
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

          {/* GDP type — independent; jumps to the first program of that type */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold min-w-[90px]">GDP Type</label>
            <div className="flex-1 min-w-0">
              <Select
                value={activeType}
                onValueChange={(t) => {
                  const first = programs.find((p: any) => p.type === t)
                  if (first) setSelectedProgramId(first.id)
                }}
              >
                <SelectTrigger className="w-full border-error text-error bg-transparent h-8 capitalize">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  {gdpTypes.map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* REGUL — lists all programs regardless of type */}
          <div className="flex items-center gap-4">
            <label className="text-error font-semibold min-w-[90px]">REGUL</label>
            <div className="flex-1 min-w-0">
              <Select
                value={program?.id ?? ''}
                onValueChange={(id) => setSelectedProgramId(id)}
              >
                <SelectTrigger className="w-full border-error text-error bg-transparent h-8 font-data-mono">
                  <SelectValue placeholder="Select program" />
                </SelectTrigger>
                <SelectContent>
                  {programs.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="font-data-mono">{p.id}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </header>

      <div className="mb-lg">
        <PageOverview tip>
          Drill into a single ATFM program to inspect its flights, slots, and compliance performance.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data for the selected range.</p>
          <p className="text-sm mt-1">
            Seed the <code className="font-mono">program_specific</code> collection first:
          </p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-program-specific.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        {program && (
          <>
            <div className="grid grid-cols-12 gap-lg mb-lg">
              <section className="col-span-12 xl:col-span-5 bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden">
                <div className="px-lg py-md border-b border-outline-variant flex justify-between items-center bg-surface-container-low/30">
                  <h3 className="font-headline-sm text-on-surface flex items-center gap-sm">
                    <span className="material-symbols-outlined text-secondary text-[20px]">summarize</span>
                    Operational Summary
                  </h3>
                  <span className="font-data-mono text-on-surface-variant">{program.cause}</span>
                </div>
                <div className="divide-y divide-outline-variant">
                  <SummaryRow label="Flight Count (flights)" value={program.summary.flights.toLocaleString()} />
                  <SummaryRow label="Total Assigned ATFM Delays (mins)" value={program.summary.totalDelay.toLocaleString()} />
                  <SummaryRow label="Average Assigned ATFM Delay (mins)" value={program.summary.avgDelay.toString()} />
                  <SummaryRow label="Max Assigned ATFM Delay (mins)" value={program.summary.maxDelay.toString()} />
                </div>
              </section>

              <section className="col-span-12 md:col-span-6 xl:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-lg flex flex-col">
                <ChartSectionHeader icon="connecting_airports" title="Impacted Airlines" size="sm" />
                <div className="flex-grow h-[280px]">
                  <Treemap data={airlinesTreemap} />
                </div>
              </section>

              <section className="col-span-12 md:col-span-6 xl:col-span-3 bg-surface-container-lowest rounded-xl border border-outline-variant p-lg flex flex-col">
                <ChartSectionHeader icon="flight_takeoff" title="Impacted Departure Aerodromes" size="sm" />
                <div className="flex flex-col gap-xs mt-md">
                  {program.aerodromes.map((a: any) => (
                    <div key={a.code} className="flex items-center justify-between border-b border-outline-variant pb-xs">
                      <span className="font-data-mono text-sm font-bold text-on-surface">{a.code}</span>
                      <span className="font-data-mono text-sm text-on-surface-variant">{a.count}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="grid grid-cols-12 gap-lg">
              <section className="col-span-12 md:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-lg flex flex-col">
                <ChartSectionHeader
                  icon="schedule"
                  title="CTOT Lead Time"
                  subtitle="(>90 minutes before EOBT)"
                  size="sm"
                />
                <div className="flex-grow flex items-center justify-center">
                  <ComplianceDonut data={leadTime} size={200} thickness={32} />
                </div>
              </section>

              <section className="col-span-12 md:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-lg flex flex-col">
                <ChartSectionHeader
                  icon="task_alt"
                  title="Overall Compliance"
                  subtitle="(Based on Flights with Long CTOT Lead Time Only)"
                  size="sm"
                />
                <div className="flex-grow flex items-center justify-center">
                  <ComplianceDonut data={complianceSegments} size={200} thickness={36} />
                </div>
              </section>

              <section className="col-span-12 md:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-lg flex flex-col">
                <ChartSectionHeader
                  icon="flight"
                  title="Airborne Delay Estimates"
                  subtitle="(Based on Flights with Long CTOT Lead Time Only)"
                  size="sm"
                />
                <div className="flex-grow">
                  <GroupedBarChart
                    data={airborneBars}
                    series={AIRBORNE_SERIES}
                    yLabel="mins"
                    yFormat={(v) => v.toFixed(2)}
                    height={260}
                  />
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </main>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-5 hover:bg-surface-container-low transition-colors">
      <div className="col-span-4 p-lg font-headline-sm text-on-surface-variant">{label}</div>
      <div className="col-span-1 p-lg font-headline-md text-secondary text-right font-bold">{value}</div>
    </div>
  )
}
