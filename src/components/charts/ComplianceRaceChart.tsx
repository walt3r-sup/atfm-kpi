import { useEffect, useMemo, useRef, useState } from 'react'
import { scaleLinear } from 'd3-scale'
import { line, curveMonotoneX } from 'd3-shape'

export interface RacePoint {
  date: string
  pct: number | null
  cumFlights: number
}

export interface RaceSeries {
  code: string
  name: string
  color: string
  finalPct: number
  totalFlights: number
  points: RacePoint[]
}

interface Props {
  dates: string[]
  series: RaceSeries[]
}

// viewBox geometry — the SVG scales to its container via width:100%.
const VB_W = 1000
const VB_H = 540
const M = { top: 28, right: 224, bottom: 44, left: 48 }
const PLOT_W = VB_W - M.left - M.right
const PLOT_H = VB_H - M.top - M.bottom

const BANNER_W = 208
const BANNER_H = 34
const BANNER_GAP = 4

// Playback: fixed 2× (≈4.4 days/sec → a 31-day month in ~7s), then hold the
// final frame for 30s before replaying from the start. No manual controls.
const SPEED = 2
const DAYS_PER_SEC = 2.2 * SPEED
const END_PAUSE_MS = 30_000

function fmtDate(d: string) {
  // '2026-05-07' -> '7 May'
  const [, mm, dd] = d.split('-')
  const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${Number(dd)} ${months[Number(mm)]}`
}

export function ComplianceRaceChart({ dates, series }: Props) {
  const n = dates.length
  const [frame, setFrame] = useState(0)
  const [holding, setHolding] = useState(false)
  const frameRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const pauseRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const accRef = useRef(0)
  const lastTs = useRef<number | null>(null)

  // Auto-play loop, restarted whenever the underlying data changes.
  useEffect(() => {
    if (n <= 1) {
      setFrame(Math.max(0, n - 1))
      return
    }
    let stopped = false

    const tick = (ts: number) => {
      if (stopped) return
      if (lastTs.current == null) lastTs.current = ts
      const dt = (ts - lastTs.current) / 1000
      lastTs.current = ts
      accRef.current += dt * DAYS_PER_SEC

      if (accRef.current >= 1) {
        const adv = Math.floor(accRef.current)
        accRef.current -= adv
        let next = frameRef.current + adv
        if (next >= n - 1) {
          // Reached the end: pin the final frame, hold, then replay.
          frameRef.current = n - 1
          setFrame(n - 1)
          setHolding(true)
          pauseRef.current = setTimeout(() => {
            if (stopped) return
            accRef.current = 0
            lastTs.current = null
            frameRef.current = 0
            setFrame(0)
            setHolding(false)
            rafRef.current = requestAnimationFrame(tick)
          }, END_PAUSE_MS)
          return // stop the RAF chain during the hold
        }
        frameRef.current = next
        setFrame(next)
      }
      rafRef.current = requestAnimationFrame(tick)
    }

    // (re)start from the beginning
    accRef.current = 0
    lastTs.current = null
    frameRef.current = 0
    setFrame(0)
    setHolding(false)
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      stopped = true
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current)
      if (pauseRef.current != null) clearTimeout(pauseRef.current)
    }
  }, [n, dates[0]])

  const x = useMemo(
    () => scaleLinear().domain([0, Math.max(1, n - 1)]).range([M.left, M.left + PLOT_W]),
    [n],
  )

  const yDomainMin = useMemo(() => {
    let lo = 100
    series.forEach(s => s.points.forEach(p => { if (p.pct != null) lo = Math.min(lo, p.pct) }))
    if (lo === 100) return 0
    return Math.max(0, Math.floor((lo - 4) / 5) * 5)
  }, [series])

  const y = useMemo(
    () => scaleLinear().domain([yDomainMin, 100]).range([M.top + PLOT_H, M.top]),
    [yDomainMin],
  )

  const lineGen = useMemo(
    () =>
      line<RacePoint>()
        .defined(p => p.pct != null)
        .x((_p, i) => x(i))
        .y(p => y(p.pct as number))
        .curve(curveMonotoneX),
    [x, y],
  )

  const yTicks = y.ticks(6)
  const xTickIdx = useMemo(() => {
    const count = Math.min(8, n)
    if (n <= 1) return [0]
    const stepEvery = Math.max(1, Math.round((n - 1) / (count - 1)))
    const out: number[] = []
    for (let i = 0; i < n; i += stepEvery) out.push(i)
    if (out[out.length - 1] !== n - 1) out.push(n - 1)
    return out
  }, [n])

  // Banners for the carriers that have started by the current frame, placed at
  // the right edge and nudged apart so they never overlap.
  const banners = useMemo(() => {
    const active = series
      .map(s => ({ s, pt: s.points[frame] }))
      .filter(({ pt }) => pt && pt.pct != null)
      .map(({ s, pt }) => ({
        code: s.code,
        name: s.name,
        color: s.color,
        pct: pt!.pct as number,
        flights: pt!.cumFlights,
        targetY: y(pt!.pct as number),
      }))
      .sort((a, b) => a.targetY - b.targetY)

    // First pass downward.
    let prevBottom = M.top - BANNER_GAP
    active.forEach(b => {
      let top = b.targetY - BANNER_H / 2
      if (top < prevBottom + BANNER_GAP) top = prevBottom + BANNER_GAP
      ;(b as any).y = top
      prevBottom = top + BANNER_H
    })
    // If we overflowed the bottom, push the stack back up.
    const overflow = prevBottom - (M.top + PLOT_H)
    if (overflow > 0) {
      for (let i = active.length - 1; i >= 0; i--) {
        const b: any = active[i]
        b.y -= overflow
        const below = active[i + 1] as any
        if (below && b.y + BANNER_H + BANNER_GAP > below.y) {
          b.y = below.y - BANNER_H - BANNER_GAP
        }
      }
    }
    return active as Array<(typeof active)[number] & { y: number }>
  }, [series, frame, y])

  const playheadX = x(frame)
  const progress = n > 1 ? frame / (n - 1) : 1

  return (
    <div className="w-full">
      {/* Passive status line + progress (no controls) */}
      <div className="flex items-center gap-3 mb-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
          <span
            className={`inline-block h-2 w-2 rounded-full ${holding ? 'bg-outline' : 'bg-error animate-pulse'}`}
          />
          {holding ? 'Final standings — replaying shortly' : 'Racing · 2×'}
        </span>
        <div className="flex-1 h-1.5 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className="h-full bg-primary"
            style={{ width: `${progress * 100}%`, transition: 'width 120ms linear' }}
          />
        </div>
        <span className="tabular-nums text-sm font-semibold text-on-surface min-w-[132px] text-right">
          {dates[frame] ? fmtDate(dates[frame]) : ''}
          <span className="text-on-surface-variant font-normal"> · day {frame + 1}/{n}</span>
        </span>
      </div>

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="w-full h-auto" role="img" aria-label="Airline CTOT compliance race">
        {/* Y grid + labels */}
        {yTicks.map(t => (
          <g key={t}>
            <line
              x1={M.left}
              x2={M.left + PLOT_W}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--color-outline-variant)"
              strokeWidth={1}
              opacity={0.5}
            />
            <text
              x={M.left - 8}
              y={y(t)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fill="var(--color-on-surface-variant)"
            >
              {t}%
            </text>
          </g>
        ))}

        {/* X labels */}
        {xTickIdx.map(i => (
          <text
            key={i}
            x={x(i)}
            y={M.top + PLOT_H + 20}
            textAnchor="middle"
            fontSize={11}
            fill="var(--color-on-surface-variant)"
          >
            {fmtDate(dates[i])}
          </text>
        ))}

        {/* Playhead */}
        <line
          x1={playheadX}
          x2={playheadX}
          y1={M.top}
          y2={M.top + PLOT_H}
          stroke="var(--color-on-surface-variant)"
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.5}
        />

        {/* Race lines (drawn up to the current frame) */}
        {series.map(s => {
          const sliced = s.points.slice(0, frame + 1)
          const d = lineGen(sliced)
          if (!d) return null
          return (
            <path
              key={s.code}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth={2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )
        })}

        {/* Endpoint dots */}
        {banners.map(b => (
          <circle key={`dot-${b.code}`} cx={playheadX} cy={b.targetY} r={3.5} fill={b.color} stroke="var(--color-surface-container-lowest)" strokeWidth={1.5} />
        ))}

        {/* Banners */}
        {banners.map(b => {
          const bx = M.left + PLOT_W + 12
          return (
            <g key={`banner-${b.code}`}>
              {/* connector from the line endpoint to the banner */}
              <line
                x1={playheadX}
                y1={b.targetY}
                x2={bx}
                y2={b.y + BANNER_H / 2}
                stroke={b.color}
                strokeWidth={1}
                opacity={0.4}
              />
              <rect
                x={bx}
                y={b.y}
                width={BANNER_W}
                height={BANNER_H}
                rx={6}
                fill="var(--color-surface-container-low)"
                stroke="var(--color-outline-variant)"
              />
              {/* left colour mark with code */}
              <rect x={bx} y={b.y} width={42} height={BANNER_H} rx={6} fill={b.color} />
              <rect x={bx + 34} y={b.y} width={8} height={BANNER_H} fill={b.color} />
              <text
                x={bx + 21}
                y={b.y + BANNER_H / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={11}
                fontWeight={700}
                fill="#fff"
              >
                {b.code}
              </text>
              {/* airline name */}
              <text
                x={bx + 50}
                y={b.y + 12}
                fontSize={11}
                fontWeight={600}
                fill="var(--color-on-surface)"
              >
                {b.name.length > 20 ? b.name.slice(0, 19) + '…' : b.name}
              </text>
              {/* value */}
              <text x={bx + 50} y={b.y + 26} fontSize={11} fill="var(--color-on-surface-variant)">
                <tspan fontWeight={700} fontSize={12} fill={b.color}>{b.pct.toFixed(1)}%</tspan>
                <tspan> · {b.flights} flts</tspan>
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}