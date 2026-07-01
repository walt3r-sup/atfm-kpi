import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { GroupedBarChart } from '../components/charts/GroupedBarChart'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { ComplianceDonut } from '../components/charts/ComplianceDonut'
import { HoldingHeatmap } from '../components/HoldingHeatmap'
import { getVerticalEfficiencyData, getHoldingLocations } from '../lib/api-server'

export const Route = createFileRoute('/holding-rate')({
  component: HoldingRate,
})

const CLIMB_COLOR = '#4e79a7'
const DESCENT_COLOR = '#f48c36'
const DONUT_COLORS = { none: '#59a14f', minor: '#edc948', excessive: '#e15759' }

// Default to the month range covered by the seeded descent metrics.
function getDefaults() {
  return { year: '2026', fromMonth: '01', toMonth: '01' }
}

function fmtSecs(s: number) {
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const r = s % 60
  return r ? `${m}m ${r}s` : `${m}m`
}

function HoldingRate() {
  const defaults = getDefaults()
  const [year, setYear] = useState(defaults.year)
  const [fromMonth, setFromMonth] = useState(defaults.fromMonth)
  const [toMonth, setToMonth] = useState(defaults.toMonth)

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['holdingRate', year, fromMonth, toMonth],
    queryFn: () => getVerticalEfficiencyData({ data: { year, fromMonth, toMonth } }),
  })

  const { data: holdingLoc } = useQuery({
    queryKey: ['holdingLocations', year, fromMonth, toMonth],
    queryFn: () => getHoldingLocations({ data: { year, fromMonth, toMonth } }),
  })

  if (error && !data) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-error">
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-2">Error Connection</h2>
          <p>Could not connect to MongoDB server.</p>
        </div>
      </div>
    )
  }

  const climb = data?.phases.climb
  const descent = data?.phases.descent

  const distSeries = [
    { key: 'climb', label: 'Climb', color: CLIMB_COLOR },
    { key: 'descent', label: 'Descent', color: DESCENT_COLOR },
  ]

  const donutData = (p: typeof climb) =>
    p
      ? [
          { label: 'No holding', value: p.continuousPct, color: DONUT_COLORS.none },
          {
            label: 'Minor holding (<4m)',
            value: p.total > 0 ? +((p.minorLevelOff / p.total) * 100).toFixed(1) : 0,
            color: DONUT_COLORS.minor,
          },
          { label: 'Excessive (>4m)', value: p.over240Pct, color: DONUT_COLORS.excessive },
        ]
      : []

  return (
    <div className="p-6 md:p-8 flex flex-col gap-6 max-w-[1600px] w-full mx-auto bg-background min-h-screen font-sans">
      {/* Page Header */}
      <div className="flex flex-col gap-2 mb-2">
        <h2 className="text-2xl font-bold text-on-background tracking-tight">
          Holding Rate — Climb &amp; Descent
        </h2>
      </div>

      {/* Overview banner */}
      <div className="border-l-4 border-secondary bg-secondary-container/30 rounded-r px-4 py-3 flex items-start gap-3">
        <span className="material-symbols-outlined text-secondary mt-0.5">trending_down</span>
        <div className="flex-1 text-sm">
          <p className="font-semibold text-on-surface">
            Vertical Flight Efficiency — Holding During Climb &amp; Descent
          </p>
          <p className="text-on-surface-variant mt-0.5">
            When an aircraft is held level during climb-out or descent instead of flying a smooth,
            continuous profile, it burns extra fuel and emissions. This page tracks the{' '}
            <strong>holding rate</strong> — how often flights were held level — across the climb and
            descent phases. The headline metric counts flights with{' '}
            <strong>more than 4 minutes (240&nbsp;s)</strong> of holding, combined across climb and
            descent, as the primary inefficiency indicator.
          </p>
        </div>
      </div>

      {/* Selectors */}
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

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded-lg">
            <div className="flex flex-col items-center gap-3">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
              <p className="text-sm font-medium text-on-surface">Updating...</p>
            </div>
          </div>
        )}

        {data && !data.hasData && (
          <div className="rounded border border-outline-variant bg-surface-container-lowest px-6 py-12 text-center text-on-surface-variant">
            No holding metrics found for the selected period.
          </div>
        )}

        {data && data.hasData && (
          <div className="flex flex-col gap-12">
            {/* Row 1: Hero KPI + secondary KPI cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Hero */}
              <div className="lg:col-span-4 rounded-lg border border-error/40 bg-error/5 p-6 flex flex-col justify-center">
                <p className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span className="material-symbols-outlined text-error text-[20px]">warning</span>
                  Flights with Excessive Holding
                </p>
                <p className="text-xs text-on-surface-variant mb-3">
                  &gt; 4 min level — climb &amp; descent combined
                </p>
                <p className="text-5xl font-bold text-error leading-none">
                  {data.combined.over240.toLocaleString()}
                </p>
                <p className="text-sm text-on-surface-variant mt-2">
                  {data.combined.over240Pct}% of {data.combined.totalFlights.toLocaleString()} analysed
                  flights
                </p>
              </div>

              {/* Secondary KPI cards */}
              <div className="lg:col-span-8 grid grid-cols-2 md:grid-cols-3 gap-4">
                <KpiCard
                  label="Climb Holding Rate"
                  value={climb?.hasData ? `${climb.holdingPct}%` : '—'}
                  sub={climb?.hasData ? `${climb.holding.toLocaleString()} of ${climb.total.toLocaleString()} held` : 'no climb data'}
                  color={CLIMB_COLOR}
                />
                <KpiCard
                  label="Descent Holding Rate"
                  value={descent?.hasData ? `${descent.holdingPct}%` : '—'}
                  sub={descent?.hasData ? `${descent.holding.toLocaleString()} of ${descent.total.toLocaleString()} held` : 'no descent data'}
                  color={DESCENT_COLOR}
                />
                <KpiCard
                  label="Flights Analysed"
                  value={data.combined.totalFlights.toLocaleString()}
                  sub="climb + descent"
                />
                <KpiCard
                  label="Avg Holding Time — Climb"
                  value={climb?.hasData ? fmtSecs(climb.avgLevelTime) : '—'}
                  sub={climb?.hasData ? `${climb.totalLevelTimeHours.toLocaleString()} h total` : 'no climb data'}
                  color={CLIMB_COLOR}
                />
                <KpiCard
                  label="Avg Holding Time — Descent"
                  value={descent?.hasData ? fmtSecs(descent.avgLevelTime) : '—'}
                  sub={descent?.hasData ? `${descent.totalLevelTimeHours.toLocaleString()} h total` : 'no descent data'}
                  color={DESCENT_COLOR}
                />
                <KpiCard
                  label="Avg Holding Distance"
                  value={`${(((climb?.avgLevelDist ?? 0) + (descent?.avgLevelDist ?? 0)) / ((climb?.hasData ? 1 : 0) + (descent?.hasData ? 1 : 0) || 1)).toFixed(2)} NM`}
                  sub="per flight, level segments"
                />
              </div>
            </div>

            <div className="border-t border-outline-variant/30"></div>

            {/* Row 2: Holding profile donuts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <ChartCard title="Climb Holding Profile" subtitle="Share of climb flights by holding severity">
                {climb?.hasData ? (
                  <ComplianceDonut data={donutData(climb)} />
                ) : (
                  <EmptyPhase label="No climb data for this period" />
                )}
              </ChartCard>
              <ChartCard title="Descent Holding Profile" subtitle="Share of descent flights by holding severity">
                {descent?.hasData ? (
                  <ComplianceDonut data={donutData(descent)} />
                ) : (
                  <EmptyPhase label="No descent data for this period" />
                )}
              </ChartCard>
            </div>

            <div className="border-t border-outline-variant/30"></div>

            {/* Row 3: Holding-time distribution */}
            <ChartCard
              title="Holding-Time Distribution"
              subtitle="Flight count by total holding time, climb vs descent"
            >
              <GroupedBarChart
                data={data.histogram}
                series={distSeries}
                height={340}
                yLabel="Flights"
                yFormat={v => v.toLocaleString()}
              />
            </ChartCard>

            {/* Monthly trend — only when range spans more than one month */}
            {data.monthly.length > 1 && (
              <ChartCard
                title="Excessive Holding by Month"
                subtitle="Flights with > 4 min holding per month"
              >
                <GroupedBarChart
                  data={data.monthly}
                  series={distSeries}
                  height={300}
                  yLabel="Flights > 4 min"
                  yFormat={v => v.toLocaleString()}
                />
              </ChartCard>
            )}

            <div className="border-t border-outline-variant/30"></div>

            {/* Row 4: Top airports */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <ChartCard
                title="Top Departure Airports — Climb Holding"
                subtitle="Airports with the most > 4 min climb holding"
              >
                {data.topAirportsClimb.length > 0 ? (
                  <HorizontalBarList data={data.topAirportsClimb} />
                ) : (
                  <EmptyPhase label="No climb data for this period" />
                )}
              </ChartCard>
              <ChartCard
                title="Top Arrival Airports — Descent Holding"
                subtitle="Airports with the most > 4 min descent holding"
              >
                {data.topAirportsDescent.length > 0 ? (
                  <HorizontalBarList data={data.topAirportsDescent} />
                ) : (
                  <EmptyPhase label="No descent data for this period" />
                )}
              </ChartCard>
            </div>

            <div className="border-t border-outline-variant/30"></div>

            {/* Row 4b: Geographic heatmap of holding locations */}
            <ChartCard
              title="Where Holding Occurs"
              subtitle="Density of level-off / holding events over the Thai FIR (fine basemap)"
            >
              <HoldingHeatmap points={holdingLoc?.points ?? []} height={560} />
              <p className="text-xs text-on-surface-variant mt-2">
                Location estimated per flight from the track: the mid-point of the positions just
                before and after each &gt; 4&nbsp;min level-off section. Colour intensity reflects
                total holding minutes summed per hex bin (climb &amp; descent combined).
              </p>
            </ChartCard>

            <div className="border-t border-outline-variant/30"></div>

            {/* Row 5: Cruise band */}
            <ChartCard
              title="Excessive Holding Rate by Cruise Level"
              subtitle="Share of flights with > 4 min holding, by cruise altitude band"
            >
              <GroupedBarChart
                data={data.cruiseBands}
                series={distSeries}
                height={320}
                yLabel="% of flights"
                yFormat={v => `${v}%`}
              />
            </ChartCard>
          </div>
        )}
      </div>

      {/* Remarks */}
      <details className="bg-surface-container-lowest border border-outline-variant rounded px-4 py-3 mt-4" open>
        <summary className="cursor-pointer flex items-center gap-2 text-sm font-semibold text-on-surface select-none">
          <span className="material-symbols-outlined text-secondary text-[18px]">sticky_note_2</span>
          Remarks
        </summary>
        <dl className="mt-3 text-sm text-on-surface-variant grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          <div>
            <dt className="font-semibold text-on-surface">Holding</dt>
            <dd>
              Time an aircraft spends held level during the climb or descent phase (the level
              segments of its vertical profile), measured in seconds per flight.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Holding Rate</dt>
            <dd>
              Share of flights that were held level at all during the phase (i.e. not a fully
              continuous climb / descent). Lower is better.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Excessive Holding</dt>
            <dd>
              Flights whose total holding time during climb or descent exceeds 240&nbsp;seconds
              (4&nbsp;min). The headline figure combines both phases.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-on-surface">Top Airports</dt>
            <dd>
              Climb holding is attributed to the <strong>departure</strong> airport; descent holding
              to the <strong>arrival</strong> airport. "Unknown" airports are excluded.
            </dd>
          </div>
        </dl>
      </details>
    </div>
  )
}

function KpiCard({
  label,
  value,
  sub,
  color,
}: {
  label: string
  value: string
  sub?: string
  color?: string
}) {
  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 flex flex-col justify-center">
      <p className="text-xs font-semibold text-on-surface-variant leading-tight">{label}</p>
      <p className="text-2xl font-bold mt-1" style={color ? { color } : undefined}>
        {value}
      </p>
      {sub && <p className="text-xs text-on-surface-variant mt-0.5">{sub}</p>}
    </div>
  )
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-base font-semibold text-on-surface">{title}</h3>
      {subtitle && <p className="text-xs text-on-surface-variant mb-2">{subtitle}</p>}
      {children}
    </div>
  )
}

function EmptyPhase({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center min-h-[200px] rounded border border-dashed border-outline-variant text-sm text-on-surface-variant">
      {label}
    </div>
  )
}
