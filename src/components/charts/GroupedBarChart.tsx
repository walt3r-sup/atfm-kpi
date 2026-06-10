import { useState } from "react"
import { scaleLinear, scaleBand } from "d3-scale"

export interface GroupedBarSeries {
  key: string
  label: string
  color: string
}

export interface GroupedBarDatum {
  x: string
  values: Record<string, number>
}

interface Props {
  data: GroupedBarDatum[]
  series: GroupedBarSeries[]
  width?: number
  height?: number
  yLabel?: string
  yFormat?: (v: number) => string
}

const MARGIN = { top: 16, right: 16, bottom: 36, left: 56 }

export function GroupedBarChart({
  data,
  series,
  width = 900,
  height = 360,
  yLabel,
  yFormat = (v) => v.toString(),
}: Props) {
  const [hovered, setHovered] = useState<{ x: string; key: string } | null>(null)
  const innerW = width - MARGIN.left - MARGIN.right
  const innerH = height - MARGIN.top - MARGIN.bottom

  const xScale = scaleBand<string>()
    .domain(data.map(d => d.x))
    .range([0, innerW])
    .padding(0.2)

  const subScale = scaleBand<string>()
    .domain(series.map(s => s.key))
    .range([0, xScale.bandwidth()])
    .padding(0.08)

  const maxY = Math.max(
    ...data.flatMap(d => series.map(s => d.values[s.key] ?? 0)),
    1,
  )
  const yScale = scaleLinear().domain([0, maxY * 1.1]).range([innerH, 0]).nice()

  const yTicks = yScale.ticks(5)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img">
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {/* Y-axis gridlines + labels */}
        {yTicks.map(t => (
          <g key={t} transform={`translate(0, ${yScale(t)})`}>
            <line x1={0} x2={innerW} stroke="var(--color-outline-variant)" />
            <text
              x={-8}
              y={0}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fill="var(--color-on-surface-variant)"
            >
              {yFormat(t)}
            </text>
          </g>
        ))}

        {/* X-axis baseline */}
        <line x1={0} y1={innerH} x2={innerW} y2={innerH} stroke="var(--color-outline-variant)" />

        {/* Y-axis label */}
        {yLabel && (
          <text
            transform={`translate(${-MARGIN.left + 12}, ${innerH / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill="var(--color-on-surface-variant)"
          >
            {yLabel}
          </text>
        )}

        {/* Bars */}
        {data.map(d => {
          const gx = xScale(d.x) ?? 0
          return (
            <g key={d.x} transform={`translate(${gx}, 0)`}>
              {series.map(s => {
                const v = d.values[s.key] ?? 0
                const bx = subScale(s.key) ?? 0
                const bw = subScale.bandwidth()
                const by = yScale(v)
                const bh = innerH - by
                const isHovered =
                  hovered?.x === d.x && hovered?.key === s.key
                const dimmed = hovered !== null && !isHovered
                return (
                  <g
                    key={s.key}
                    opacity={dimmed ? 0.45 : 1}
                    style={{ transition: "opacity 150ms", cursor: "pointer" }}
                    onMouseEnter={() => setHovered({ x: d.x, key: s.key })}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      fill={s.color}
                      style={{
                        filter: isHovered ? "brightness(1.1)" : "none",
                        transition: "filter 150ms",
                      }}
                    />
                    {isHovered && (
                      <text
                        x={bx + bw / 2}
                        y={by - 4}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={700}
                        fill="var(--color-on-surface)"
                      >
                        {yFormat(v)}
                      </text>
                    )}
                  </g>
                )
              })}
              {/* X-axis label */}
              <text
                x={xScale.bandwidth() / 2}
                y={innerH + 16}
                textAnchor="middle"
                fontSize={11}
                fill="var(--color-on-surface-variant)"
              >
                {d.x}
              </text>
            </g>
          )
        })}
      </g>

      {/* Legend (top-right inside the chart) */}
      <g transform={`translate(${width - MARGIN.right - series.length * 110}, 4)`}>
        {series.map((s, i) => (
          <g
            key={s.key}
            transform={`translate(${i * 110}, 0)`}
            style={{ cursor: "pointer" }}
            onMouseEnter={() =>
              hovered ? setHovered({ x: hovered.x, key: s.key }) : null
            }
            onMouseLeave={() => setHovered(null)}
          >
            <rect x={0} y={0} width={10} height={10} fill={s.color} />
            <text x={14} y={9} fontSize={11} fill="var(--color-on-surface)">
              {s.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}
