import { scaleLinear, scalePoint } from "d3-scale"
import { line as d3Line, curveMonotoneX } from "d3-shape"

export interface AirborneCategory {
  key: string
  label: string
  color: string
}

export interface AirborneMonth {
  x: string // "MM/YY"
  values: Record<string, number>
}

interface Props {
  categories: AirborneCategory[]
  months: AirborneMonth[]
  width?: number
  height?: number
  yLabel?: string
}

const MARGIN = { top: 36, right: 16, bottom: 52, left: 56 }
const PANEL_GAP = 20

export function AirborneDelayFacets({
  categories,
  months,
  width = 1400,
  height = 480,
  yLabel = "Avg. Airborne Delay Estimate",
}: Props) {
  const innerW = width - MARGIN.left - MARGIN.right
  const innerH = height - MARGIN.top - MARGIN.bottom
  const n = categories.length
  const panelW = (innerW - PANEL_GAP * (n - 1)) / n

  // Shared Y scale across all panels
  const allValues = categories.flatMap(c => months.map(m => m.values[c.key] ?? 0))
  const yMax = Math.max(...allValues, 1)
  const yScale = scaleLinear().domain([0, yMax]).range([innerH, 0]).nice()
  const yTicks = yScale.ticks(8)

  const xScale = scalePoint<string>()
    .domain(months.map(m => m.x))
    .range([0, panelW])
    .padding(0.5)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img">
      {/* Y axis label */}
      <text
        transform={`translate(14, ${MARGIN.top + innerH / 2}) rotate(-90)`}
        textAnchor="middle"
        fontSize={12}
        fontWeight={600}
        fill="var(--color-on-surface-variant)"
      >
        {yLabel}
      </text>

      {/* Shared Y gridlines + tick labels (span all panels) */}
      {yTicks.map(t => (
        <g key={t} transform={`translate(${MARGIN.left}, ${MARGIN.top + yScale(t)})`}>
          <line x1={0} x2={innerW} stroke="var(--color-outline-variant)" strokeOpacity={0.4} />
          <text x={-8} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--color-on-surface-variant)">
            {t}
          </text>
        </g>
      ))}

      {categories.map((cat, i) => {
        const panelX = MARGIN.left + i * (panelW + PANEL_GAP)
        const pts = months.map(m => ({ x: m.x, v: m.values[cat.key] ?? 0 }))

        // Average + std-dev band for this category
        const vals = pts.map(p => p.v)
        const avg = vals.reduce((a, b) => a + b, 0) / Math.max(vals.length, 1)
        const variance = vals.reduce((a, b) => a + (b - avg) ** 2, 0) / Math.max(vals.length, 1)
        const sd = Math.sqrt(variance)
        const bandTop = yScale(Math.min(avg + sd, yMax))
        const bandBottom = yScale(Math.max(avg - sd, 0))

        const path = d3Line<{ x: string; v: number }>()
          .x(p => xScale(p.x) ?? 0)
          .y(p => yScale(p.v))
          .curve(curveMonotoneX)(pts)

        return (
          <g key={cat.key} transform={`translate(${panelX}, ${MARGIN.top})`}>
            {/* Panel title */}
            <text x={panelW / 2} y={-16} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--color-on-surface)">
              {cat.label}
            </text>

            {/* Std-dev band */}
            <rect
              x={0}
              y={bandTop}
              width={panelW}
              height={Math.max(bandBottom - bandTop, 0)}
              fill="var(--color-on-surface)"
              fillOpacity={0.06}
            />

            {/* Average line + label */}
            <line x1={0} x2={panelW} y1={yScale(avg)} y2={yScale(avg)} stroke="var(--color-on-surface-variant)" strokeWidth={1} />
            <text x={4} y={yScale(avg) - 4} fontSize={10} fill="var(--color-on-surface-variant)">
              Average: {avg.toFixed(3)}
            </text>

            {/* Line */}
            <path d={path ?? ""} fill="none" stroke={cat.color} strokeWidth={2.5} />

            {/* Points + value labels */}
            {pts.map((p) => {
              const cx = xScale(p.x) ?? 0
              const cy = yScale(p.v)
              return (
                <g key={p.x}>
                  <circle cx={cx} cy={cy} r={3} fill={cat.color} />
                  <text
                    x={cx}
                    y={cy - 8}
                    textAnchor="middle"
                    fontSize={8.5}
                    fill={cat.color}
                  >
                    {p.v.toFixed(3)}
                  </text>
                  {/* X label (rotated), drawn once per point at the bottom */}
                  <text
                    transform={`translate(${cx}, ${innerH + 8}) rotate(-90)`}
                    textAnchor="end"
                    dominantBaseline="middle"
                    fontSize={9}
                    fill="var(--color-on-surface-variant)"
                  >
                    {p.x}
                  </text>
                </g>
              )
            })}

            {/* Panel baseline */}
            <line x1={0} y1={innerH} x2={panelW} y2={innerH} stroke="var(--color-outline-variant)" />
          </g>
        )
      })}
    </svg>
  )
}
