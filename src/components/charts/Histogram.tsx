import { useState } from "react"
import { scaleLinear } from "d3-scale"

interface Props {
  binEdges: number[] // length = counts.length + 1
  counts: number[]
  width?: number
  height?: number
  xTitle?: string
  yTitle?: string
  negColor?: string // bins left of zero
  posColor?: string // bins at/right of zero
}

const MARGIN = { top: 16, right: 16, bottom: 44, left: 56 }

// Distribution histogram with a zero reference line; bars are coloured by sign
// (earlier vs later shift). Empty edge bins are trimmed so the populated range
// fills the plot.
export function Histogram({
  binEdges,
  counts,
  width = 900,
  height = 340,
  xTitle,
  yTitle,
  negColor = "#59a14f",
  posColor = "#f28e2b",
}: Props) {
  const [hover, setHover] = useState<number | null>(null)

  // Trim leading/trailing empty bins for a tighter view.
  let lo = 0
  let hi = counts.length - 1
  while (lo < hi && counts[lo] === 0) lo++
  while (hi > lo && counts[hi] === 0) hi--

  const innerW = width - MARGIN.left - MARGIN.right
  const innerH = height - MARGIN.top - MARGIN.bottom

  const xMin = binEdges[lo]
  const xMax = binEdges[hi + 1]
  const x = scaleLinear().domain([xMin, xMax]).range([0, innerW])
  const maxCount = Math.max(1, ...counts.slice(lo, hi + 1))
  const y = scaleLinear().domain([0, maxCount]).range([innerH, 0]).nice()

  const yTicks = y.ticks(5)
  const xTicks = x.ticks(9)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="EOBT shift distribution">
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {/* Y grid + labels */}
        {yTicks.map(t => (
          <g key={t} transform={`translate(0, ${y(t)})`}>
            <line x1={0} x2={innerW} stroke="var(--color-outline-variant)" opacity={0.6} />
            <text x={-8} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--color-on-surface-variant)">
              {t.toLocaleString()}
            </text>
          </g>
        ))}

        {/* Bars */}
        {counts.slice(lo, hi + 1).map((cnt, i) => {
          const idx = lo + i
          const x0 = x(binEdges[idx])
          const x1 = x(binEdges[idx + 1])
          const center = (binEdges[idx] + binEdges[idx + 1]) / 2
          const fill = center < 0 ? negColor : posColor
          const active = hover === idx
          return (
            <rect
              key={idx}
              x={x0 + 1}
              y={y(cnt)}
              width={Math.max(x1 - x0 - 2, 1)}
              height={innerH - y(cnt)}
              fill={fill}
              opacity={hover !== null && !active ? 0.5 : 1}
              onMouseEnter={() => setHover(idx)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer", transition: "opacity 120ms" }}
            >
              <title>{`${binEdges[idx]}..${binEdges[idx + 1]} min: ${cnt.toLocaleString()} requests`}</title>
            </rect>
          )
        })}

        {/* Zero reference line */}
        {xMin < 0 && xMax > 0 && (
          <line x1={x(0)} x2={x(0)} y1={0} y2={innerH} stroke="var(--color-on-surface)" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
        )}

        {/* X baseline + ticks */}
        <line x1={0} y1={innerH} x2={innerW} y2={innerH} stroke="var(--color-outline-variant)" />
        {xTicks.map(t => (
          <text key={t} x={x(t)} y={innerH + 16} textAnchor="middle" fontSize={11} fill="var(--color-on-surface-variant)">
            {t}
          </text>
        ))}

        {xTitle && (
          <text x={innerW / 2} y={innerH + 38} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
            {xTitle}
          </text>
        )}
        {yTitle && (
          <text transform={`translate(${-MARGIN.left + 12}, ${innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
            {yTitle}
          </text>
        )}
      </g>
    </svg>
  )
}
