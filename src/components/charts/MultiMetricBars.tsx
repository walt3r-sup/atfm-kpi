import { useState } from "react"
import { scaleLinear } from "d3-scale"

export interface MultiMetricRow {
  code: string
  color: string // hex
  values: Record<string, number>
}

export interface MetricColumn {
  key: string
  label: string
  unit?: string
  format?: (v: number) => string
  color?: string // if set, all bars in this column use this color (overrides row color)
}

interface Props {
  data: MultiMetricRow[]
  metrics: MetricColumn[]
  width?: number
  rowHeight?: number
  codeColWidth?: number
  maxRows?: number
}

const DEFAULT_PALETTE = ["#4e79a7", "#f48c36", "#e15759", "#76b7b2"]

export function MultiMetricBars({
  data,
  metrics,
  width = 1100,
  rowHeight = 64,
  codeColWidth = 90,
  maxRows = 10,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  const height = data.length * rowHeight + 8

  const plotWidth = width - codeColWidth
  const colWidth = plotWidth / metrics.length
  // Right-side zone in each column reserved for the label/value text so a long
  // bar never pushes its text into the neighbouring column.
  const TEXT_ZONE = 104
  const barMax = Math.max(colWidth - 16 - TEXT_ZONE, 24)

  // Each metric has its own scale based on max across rows
  const scales = metrics.reduce<Record<string, (v: number) => number>>((acc, m) => {
    const max = Math.max(...data.map(r => r.values[m.key] ?? 0), 1)
    acc[m.key] = scaleLinear()
      .domain([0, max])
      .range([0, barMax])
    return acc
  }, {})

  const fmt = (m: MetricColumn, v: number) =>
    m.format ? m.format(v) : v.toLocaleString()

  const svg = (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
    >
      {data.map((row, i) => {
        const isHovered = hovered === row.code
        const dimmed = hovered !== null && !isHovered
        const y = i * rowHeight
        const color = row.color || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]

        return (
          <g
            key={row.code}
            opacity={dimmed ? 0.45 : 1}
            style={{ transition: "opacity 150ms", cursor: "pointer" }}
            onMouseEnter={() => setHovered(row.code)}
            onMouseLeave={() => setHovered(null)}
            tabIndex={0}
            onFocus={() => setHovered(row.code)}
            onBlur={() => setHovered(null)}
          >
            {/* Row hit area + background for hover */}
            <rect
              x={0}
              y={y}
              width={width}
              height={rowHeight}
              fill={isHovered ? "var(--color-surface-container-low)" : "transparent"}
            />

            {/* Code label */}
            <text
              x={codeColWidth - 10}
              y={y + rowHeight / 2}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={14}
              fontWeight={600}
              fill="var(--color-on-surface)"
            >
              {row.code}
            </text>

            {/* Vertical separators */}
            <line
              x1={codeColWidth}
              y1={y + 4}
              x2={codeColWidth}
              y2={y + rowHeight - 4}
              stroke="var(--color-outline-variant)"
            />
            {metrics.slice(0, -1).map((_, j) => {
              const x = codeColWidth + (j + 1) * colWidth
              return (
                <line
                  key={j}
                  x1={x}
                  y1={y + 4}
                  x2={x}
                  y2={y + rowHeight - 4}
                  stroke="var(--color-outline-variant)"
                />
              )
            })}

            {metrics.map((m, j) => {
              const v = row.values[m.key] ?? 0
              const cellX = codeColWidth + j * colWidth + 8
              const barW = Math.max(scales[m.key](v), 2)
              const barY = y + rowHeight / 2 - 7
              const fill = m.color ?? color
              // Show label+value for the hovered row, or for the first row as a
              // column header when nothing is hovered.
              const showText = isHovered || (hovered === null && i === 0)
              // Text is pinned to the right edge of the column (right-aligned),
              // independent of bar length, so it never crosses the separator.
              const textRight = codeColWidth + (j + 1) * colWidth - 10
              return (
                <g key={m.key}>
                  <rect
                    x={cellX}
                    y={barY}
                    width={barW}
                    height={14}
                    fill={fill}
                    style={{
                      filter: isHovered ? "brightness(1.08)" : "none",
                      transition: "filter 150ms",
                    }}
                  />
                  {showText && (
                    <>
                      <text
                        x={textRight}
                        y={y + 17}
                        textAnchor="end"
                        dominantBaseline="middle"
                        fontSize={11}
                        fill="var(--color-on-surface-variant)"
                      >
                        {m.label}
                      </text>
                      <text
                        x={textRight}
                        y={y + rowHeight - 13}
                        textAnchor="end"
                        fontSize={14}
                        fontWeight={700}
                        fill="var(--color-on-surface)"
                      >
                        {fmt(m, v)}
                        {m.unit && (
                          <tspan fontSize={11} fontWeight={400} fill="var(--color-on-surface-variant)">
                            {" "}
                            {m.unit}
                          </tspan>
                        )}
                      </text>
                    </>
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )

  if (data.length <= maxRows) return svg

  return (
    <div
      className="overflow-y-auto"
      style={{ aspectRatio: `${width} / ${maxRows * rowHeight + 8}`, minHeight: 0 }}
    >
      {svg}
    </div>
  )
}
