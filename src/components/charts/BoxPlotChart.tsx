import { useState } from "react"
import { scaleLinear } from "d3-scale"

export interface BoxRow {
  code: string
  n: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  whiskerLo: number
  whiskerHi: number
}

interface Props {
  rows: BoxRow[]
  width?: number
  rowHeight?: number
  xTitle?: string
  color?: string
}

const MARGIN = { top: 12, right: 20, bottom: 40, left: 96 }

// Horizontal box plots (one per airline): whiskers to the Tukey fences, a box for
// the IQR, a median rule, and faint min/max outlier ticks. A zero reference line
// marks "no shift".
export function BoxPlotChart({ rows, width = 900, rowHeight = 34, xTitle, color = "#4e79a7" }: Props) {
  const [hover, setHover] = useState<number | null>(null)

  const innerW = width - MARGIN.left - MARGIN.right
  const plotH = rows.length * rowHeight
  const height = MARGIN.top + plotH + MARGIN.bottom

  const domainMin = Math.min(...rows.map(r => r.min))
  const domainMax = Math.max(...rows.map(r => r.max))
  const x = scaleLinear().domain([domainMin, domainMax]).range([0, innerW]).nice()
  const xTicks = x.ticks(9)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="EOBT shift by airline">
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {/* Vertical gridlines */}
        {xTicks.map(t => (
          <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={plotH} stroke="var(--color-outline-variant)" opacity={0.5} />
        ))}

        {/* Zero reference line */}
        {domainMin < 0 && domainMax > 0 && (
          <line x1={x(0)} x2={x(0)} y1={0} y2={plotH} stroke="var(--color-on-surface)" strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        )}

        {rows.map((r, i) => {
          const cy = i * rowHeight + rowHeight / 2
          const boxH = rowHeight * 0.5
          const active = hover === i
          return (
            <g
              key={r.code}
              opacity={hover !== null && !active ? 0.45 : 1}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer", transition: "opacity 120ms" }}
            >
              {/* Row label */}
              <text x={-MARGIN.left + 8} y={cy} dominantBaseline="middle" fontSize={12} fontWeight={600} fill="var(--color-on-surface)">
                {r.code}
              </text>
              <text x={-8} y={cy} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--color-on-surface-variant)">
                {r.n.toLocaleString()}
              </text>

              {/* min/max outlier ticks */}
              <line x1={x(r.min)} x2={x(r.max)} y1={cy} y2={cy} stroke={color} strokeWidth={1} opacity={0.25} />

              {/* Whiskers */}
              <line x1={x(r.whiskerLo)} x2={x(r.q1)} y1={cy} y2={cy} stroke={color} strokeWidth={1.5} />
              <line x1={x(r.q3)} x2={x(r.whiskerHi)} y1={cy} y2={cy} stroke={color} strokeWidth={1.5} />
              <line x1={x(r.whiskerLo)} x2={x(r.whiskerLo)} y1={cy - boxH / 3} y2={cy + boxH / 3} stroke={color} strokeWidth={1.5} />
              <line x1={x(r.whiskerHi)} x2={x(r.whiskerHi)} y1={cy - boxH / 3} y2={cy + boxH / 3} stroke={color} strokeWidth={1.5} />

              {/* IQR box */}
              <rect
                x={x(r.q1)}
                y={cy - boxH / 2}
                width={Math.max(x(r.q3) - x(r.q1), 1)}
                height={boxH}
                fill={color}
                fillOpacity={0.28}
                stroke={color}
                strokeWidth={1.5}
              >
                <title>{`${r.code} — median ${r.median}, IQR ${r.q1}..${r.q3}, whiskers ${r.whiskerLo}..${r.whiskerHi} (n=${r.n})`}</title>
              </rect>

              {/* Median rule */}
              <line x1={x(r.median)} x2={x(r.median)} y1={cy - boxH / 2} y2={cy + boxH / 2} stroke="var(--color-on-surface)" strokeWidth={2} />
            </g>
          )
        })}

        {/* X ticks + baseline */}
        <line x1={0} y1={plotH} x2={innerW} y2={plotH} stroke="var(--color-outline-variant)" />
        {xTicks.map(t => (
          <text key={t} x={x(t)} y={plotH + 16} textAnchor="middle" fontSize={11} fill="var(--color-on-surface-variant)">
            {t}
          </text>
        ))}
        {xTitle && (
          <text x={innerW / 2} y={plotH + 34} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
            {xTitle}
          </text>
        )}
      </g>
    </svg>
  )
}
