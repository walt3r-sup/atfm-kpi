import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { YearMonthSelector } from '../components/YearMonthSelector'
import { ChartSectionHeader } from '../components/ChartSectionHeader'
import { PageOverview } from '../components/PageOverview'
import { StackedBarChart, type StackedBarSeries } from '../components/charts/StackedBarChart'
import { GroupedBarChart, type GroupedBarSeries } from '../components/charts/GroupedBarChart'
import { HorizontalBarList } from '../components/charts/HorizontalBarList'
import { ComplianceDonut } from '../components/charts/ComplianceDonut'
import { MatrixHeatmap } from '../components/charts/MatrixHeatmap'
import { Histogram } from '../components/charts/Histogram'
import { BoxPlotChart, type BoxRow } from '../components/charts/BoxPlotChart'
import { IqrTrendChart } from '../components/charts/IqrTrendChart'
import { getCTOTRevisionRequestsData } from '../lib/api-server'

export const Route = createFileRoute('/ctot-revision-requests')({
  component: CTOTRevisionRequests,
})

// ── Shared categorical palette (readable in light & dark) ────────────────────
const C = {
  request: '#4e79a7',
  cancel: '#e15759',
  confirm: '#59a14f',
  earlier: '#59a14f',
  noChange: '#bab0ac',
  later: '#f28e2b',
}

const EVENT_SERIES: (StackedBarSeries & GroupedBarSeries)[] = [
  { key: 'request', label: 'Request New OBT', color: C.request },
  { key: 'cancel', label: 'Cancel OBT', color: C.cancel },
  { key: 'confirm', label: 'Confirm New OBT', color: C.confirm },
]

const EARLYLATE_SERIES: StackedBarSeries[] = [
  { key: 'earlier', label: 'Earlier (negative)', color: C.earlier },
  { key: 'noChange', label: 'No change (0)', color: C.noChange },
  { key: 'later', label: 'Later (positive)', color: C.later },
]

// Colour donut segments by their (known) label.
const LABEL_COLOR: Record<string, string> = {
  'Request New OBT': C.request,
  'Cancel OBT': C.cancel,
  'Confirm New OBT': C.confirm,
  'Earlier (negative)': C.earlier,
  'No change (0)': C.noChange,
  'Later (positive)': C.later,
}

interface Slice { label: string; value: number }
interface HRow { label: string; value: number }
const MONTH_NUM: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 }

interface Data {
  period: { label: string; from: string; to: string }
  kpis: { totalEvents: number; requestNewObt: number; cancelObt: number; confirmNewObt: number; uniqueCallsigns: number; uniqueUsers: number }
  dailyEvents: { dates: string[]; series: { request: number[]; cancel: number[]; confirm: number[] } }
  requestTypeBreakdown: Slice[]
  topCallsigns: HRow[]
  topAirlines: HRow[]
  hourly: { hours: string[]; series: { request: number[]; cancel: number[]; confirm: number[] } }
  monthly: { months: string[]; series: { request: number[]; cancel: number[]; confirm: number[] } }
  topUsers: HRow[]
  userAirlineHeatmap: { users: string[]; airlines: string[]; z: number[][] }
  eobtShiftHistogram: { binEdges: number[]; counts: number[] }
  eobtMonthlyTrend: { months: string[]; iqr: number[]; mean: number[]; median: number[] }
  earlyLateOverall: Slice[]
  earlyLateFirstReq: Slice[]
  earlyLateMonthlyPct: { months: string[]; earlier: number[]; noChange: number[]; later: number[] }
  eobtByAirline: BoxRow[]
}

// Counts → donut segments (donut renders values as percentages).
function toDonut(slices: Slice[]) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1
  return slices.map(s => ({ label: s.label, value: +((s.value / total) * 100).toFixed(2), color: LABEL_COLOR[s.label] ?? C.noChange }))
}

const shortDate = (d: string) => d.slice(5) // 'MM-DD'

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <section className={`bg-surface-container-lowest border border-outline-variant rounded p-md ${className}`}>{children}</section>
)

// Marks a chart that stays on the full snapshot regardless of the selector.
const FullPeriod = () => (
  <span className="ml-2 align-middle text-[11px] font-normal text-on-surface-variant" title="This chart reflects the full snapshot period, not the selected range">
    · full period
  </span>
)

function KpiTile({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded p-4 text-center">
      <div className="text-2xl font-bold tabular-nums" style={{ color }}>{value.toLocaleString()}</div>
      <div className="text-xs text-on-surface-variant mt-1">{label}</div>
    </div>
  )
}

function CTOTRevisionRequests() {
  const { data: raw, isLoading, isFetching, error } = useQuery({
    queryKey: ['ctotRevisionRequests'],
    queryFn: () => getCTOTRevisionRequestsData(),
    retry: false,
  })
  const data = raw as unknown as Data | undefined

  // The snapshot is a single fixed period; the selector filters everything that
  // is month-resolved (time-series charts, event KPIs, request-type split). The
  // ranking/heatmap/histogram/box charts are period-wide aggregates from the
  // source and stay on the full snapshot (tagged "· full period").
  const snapshotYear = data?.period.from?.slice(0, 4) ?? '2026'
  const [year, setYear] = useState('2026')
  const [fromMonth, setFromMonth] = useState('01')
  const [toMonth, setToMonth] = useState('05')

  // Full-period total drives the ranking-list percentages (those lists are full-period).
  const fullTotal = data?.kpis.totalEvents ?? 1
  const pct = (v: number) => (v / fullTotal) * 100

  const view = useMemo(() => {
    if (!data) return null
    const fromN = Number(fromMonth)
    const toN = Number(toMonth)
    const yearMatch = year === snapshotYear
    const idxInRange = (months: string[]) =>
      months.map((_, i) => i).filter(i => yearMatch && MONTH_NUM[months[i]] >= fromN && MONTH_NUM[months[i]] <= toN)
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

    // Monthly-resolved event series
    const mi = idxInRange(data.monthly.months)
    const req = mi.map(i => data.monthly.series.request[i])
    const can = mi.map(i => data.monthly.series.cancel[i])
    const con = mi.map(i => data.monthly.series.confirm[i])
    const kReq = sum(req), kCancel = sum(can), kConfirm = sum(con)

    const monthly = mi.map((i, k) => ({
      x: data.monthly.months[i],
      values: { request: req[k], cancel: can[k], confirm: con[k] },
    }))

    // Daily events within the selected year + month range
    const daily = data.dailyEvents.dates
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.slice(0, 4) === year && Number(d.slice(5, 7)) >= fromN && Number(d.slice(5, 7)) <= toN)
      .map(({ d, i }) => ({
        x: shortDate(d),
        values: { request: data.dailyEvents.series.request[i], cancel: data.dailyEvents.series.cancel[i], confirm: data.dailyEvents.series.confirm[i] },
      }))

    // EOBT monthly trend
    const ti = idxInRange(data.eobtMonthlyTrend.months)
    const eobtTrend = {
      months: ti.map(i => data.eobtMonthlyTrend.months[i]),
      iqr: ti.map(i => data.eobtMonthlyTrend.iqr[i]),
      mean: ti.map(i => data.eobtMonthlyTrend.mean[i]),
      median: ti.map(i => data.eobtMonthlyTrend.median[i]),
    }

    // Early vs late monthly %
    const ei = idxInRange(data.earlyLateMonthlyPct.months)
    const earlyLateMonthly = ei.map(i => ({
      x: data.earlyLateMonthlyPct.months[i],
      values: { earlier: data.earlyLateMonthlyPct.earlier[i], noChange: data.earlyLateMonthlyPct.noChange[i], later: data.earlyLateMonthlyPct.later[i] },
    }))

    return {
      empty: mi.length === 0,
      kpis: { totalEvents: kReq + kCancel + kConfirm, requestNewObt: kReq, cancelObt: kCancel, confirmNewObt: kConfirm },
      requestTypeBreakdown: [
        { label: 'Request New OBT', value: kReq },
        { label: 'Cancel OBT', value: kCancel },
        { label: 'Confirm New OBT', value: kConfirm },
      ],
      daily,
      monthly,
      eobtTrend,
      earlyLateMonthly,
    }
  }, [data, year, fromMonth, toMonth, snapshotYear])

  const hourly = data
    ? data.hourly.hours.map((h, i) => ({
        x: h,
        values: { request: data.hourly.series.request[i], cancel: data.hourly.series.cancel[i], confirm: data.hourly.series.confirm[i] },
      }))
    : []

  return (
    <main className="flex-1 p-md md:p-xl overflow-y-auto w-full max-w-[1440px] mx-auto bg-surface-container-lowest">
      <header className="mb-lg">
        <h2 className="text-2xl font-bold text-on-background tracking-tight mb-2">CTOT Revision Request Dashboard</h2>
        <div className="bg-surface-container-lowest border border-error/30 rounded p-4 mb-3">
          <YearMonthSelector
            year={year}
            fromMonth={fromMonth}
            toMonth={toMonth}
            onYearChange={setYear}
            onFromMonthChange={setFromMonth}
            onToMonthChange={setToMonth}
          />
        </div>
        {data && (
          <p className="text-xs text-on-surface-variant">
            Snapshot: {data.period.label} · {data.kpis.totalEvents.toLocaleString()} events · {data.kpis.uniqueCallsigns} flights · {data.kpis.uniqueUsers} users.
            The selector filters the time-series charts, event KPIs and request-type split; ranking, distribution, heatmap and box-plot charts are period-wide.
          </p>
        )}
      </header>

      <div className="mb-xl">
        <PageOverview title="CTOT Revision Requests">
          How airline ops desks work their CTOTs: every request to move (or cancel/confirm) an off-block time,
          who files them, when, for which carriers — and whether they're asking to depart <strong>earlier</strong> or <strong>later</strong>.
        </PageOverview>
      </div>

      {error && (
        <div className="bg-error-container text-on-error-container border border-error/40 rounded p-4 mb-4">
          <p className="font-semibold">No data.</p>
          <p className="text-sm mt-1">Seed the <code className="font-mono">ctot_revision_requests</code> collection first:</p>
          <pre className="text-xs mt-2 bg-surface-container-low text-on-surface p-2 rounded">cd frontend && node seed-ctot-revision-requests.js</pre>
        </div>
      )}

      <div className="relative">
        {(isLoading || isFetching) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm rounded">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        )}

        {data && view && (
          <div className="space-y-2xl">
            {/* ── Overview ─────────────────────────────────────────────── */}
            <div>
              <ChartSectionHeader icon="dashboard" title="Overview" subtitle="Event volumes and how requests break down by type, callsign, airline, hour and month" />
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-md mb-lg">
                <KpiTile value={view.kpis.totalEvents} label="Total Events" color={C.request} />
                <KpiTile value={view.kpis.requestNewObt} label="Request New OBT" color={C.request} />
                <KpiTile value={view.kpis.cancelObt} label="Cancel OBT" color={C.cancel} />
                <KpiTile value={view.kpis.confirmNewObt} label="Confirm New OBT" color={C.confirm} />
                <KpiTile value={data.kpis.uniqueCallsigns} label="Unique Callsigns" color="#b07aa1" />
                <KpiTile value={data.kpis.uniqueUsers} label="Unique Users" color="#f2a900" />
              </div>

              {view.empty && (
                <div className="bg-surface-container-low border border-outline-variant rounded p-3 mb-lg text-sm text-on-surface-variant">
                  No events in the selected period — the snapshot only covers {data.period.label}. The full-period charts below are unaffected.
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
                <Card className="lg:col-span-2 overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Daily Events by Request Type</h4>
                  <StackedBarChart data={view.daily} series={EVENT_SERIES} yLabel="Events" maxXLabels={14} yFormat={v => v.toLocaleString()} />
                </Card>
                <Card>
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Request Type Breakdown</h4>
                  <ComplianceDonut data={toDonut(view.requestTypeBreakdown)} />
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg mt-lg">
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Top 15 Callsigns<FullPeriod /></h4>
                  <HorizontalBarList data={data.topCallsigns.map(r => ({ label: r.label, count: r.value, percent: pct(r.value) }))} maxRows={15} />
                </Card>
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Top 15 Airlines (callsign prefix)<FullPeriod /></h4>
                  <HorizontalBarList data={data.topAirlines.map(r => ({ label: r.label, count: r.value, percent: pct(r.value) }))} maxRows={15} />
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg mt-lg">
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Hourly Distribution (UTC)<FullPeriod /></h4>
                  <GroupedBarChart data={hourly} series={EVENT_SERIES} yLabel="Events" yFormat={v => v.toLocaleString()} />
                </Card>
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Monthly Trend</h4>
                  <GroupedBarChart data={view.monthly} series={EVENT_SERIES} yLabel="Events" yFormat={v => v.toLocaleString()} />
                </Card>
              </div>
            </div>

            {/* ── User × Airline Responsibility ────────────────────────── */}
            <div>
              <ChartSectionHeader icon="groups" title="User × Airline Responsibility" subtitle="Which ops users file the most requests, and for which carriers" />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Top 15 Users<FullPeriod /></h4>
                  <HorizontalBarList data={data.topUsers.map(r => ({ label: r.label, count: r.value, percent: pct(r.value) }))} maxRows={15} labelWidth={130} />
                </Card>
                <Card className="lg:col-span-2 overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">User × Airline (unique callsigns handled)<FullPeriod /></h4>
                  <MatrixHeatmap xLabels={data.userAirlineHeatmap.airlines} yLabels={data.userAirlineHeatmap.users} z={data.userAirlineHeatmap.z} xTitle="Airline code (first 3 chars)" />
                </Card>
              </div>
            </div>

            {/* ── EOBT Shift Analysis ──────────────────────────────────── */}
            <div>
              <ChartSectionHeader icon="schedule" title="EOBT Shift Analysis" subtitle="Requested new EOBT minus current EOBT — negative = earlier, positive = later" />
              <Card className="overflow-x-auto">
                <h4 className="text-sm font-semibold text-on-surface mb-2">Distribution of Requested EOBT Shift<FullPeriod /></h4>
                <Histogram binEdges={data.eobtShiftHistogram.binEdges} counts={data.eobtShiftHistogram.counts} xTitle="Diff (min) — negative = earlier, positive = later" yTitle="Requests" />
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg mt-lg">
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Monthly Trend of Requested Shift</h4>
                  <IqrTrendChart months={view.eobtTrend.months} iqr={view.eobtTrend.iqr} mean={view.eobtTrend.mean} median={view.eobtTrend.median} />
                </Card>
                <Card className="overflow-x-auto">
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Early vs Late — Monthly % Breakdown</h4>
                  <StackedBarChart data={view.earlyLateMonthly} series={EARLYLATE_SERIES} yLabel="Share (%)" yFormat={v => `${v}%`} />
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg mt-lg">
                <Card>
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Early vs Late — Overall %<FullPeriod /></h4>
                  <ComplianceDonut data={toDonut(data.earlyLateOverall)} />
                </Card>
                <Card>
                  <h4 className="text-sm font-semibold text-on-surface mb-2">Early vs Late — First Request per Callsign<FullPeriod /></h4>
                  <ComplianceDonut data={toDonut(data.earlyLateFirstReq)} />
                </Card>
              </div>

              <Card className="mt-lg overflow-x-auto">
                <h4 className="text-sm font-semibold text-on-surface mb-2">EOBT Shift by Airline (top 15 by request volume)<FullPeriod /></h4>
                <BoxPlotChart rows={data.eobtByAirline} xTitle="Diff (min) — negative = earlier, positive = later" />
              </Card>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
