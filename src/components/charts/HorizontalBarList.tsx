import { useState } from "react"
import { scaleLinear } from "d3-scale"

export interface HorizontalBarRow {
  label: string
  count: number
  percent: number
  color?: string
}

const DEFAULT_PALETTE = [
  "#76b7b2", "#59a14f", "#4e79a7", "#e15759",
  "#f48c36", "#bab0ac", "#edc948", "#b07aa1",
]

interface Props {
  data: HorizontalBarRow[]
  width?: number
  rowHeight?: number
  barHeight?: number
  labelWidth?: number
  valueWidth?: number
  maxRows?: number
}

export function HorizontalBarList({
  data,
  width = 640,
  rowHeight = 40,
  barHeight = 24,
  labelWidth = 80,
  valueWidth = 100,
  maxRows = 10,
}: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const height = data.length * rowHeight + 16
  const plotX = labelWidth
  const plotWidth = width - labelWidth - valueWidth
  const max = Math.max(...data.map(d => d.percent), 1)
  const xScale = scaleLinear().domain([0, max]).range([0, plotWidth])

  const colorFor = (row: HorizontalBarRow, i: number) => {
    if (row.color && /^#|^rgb|^hsl/i.test(row.color)) return row.color
    return DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]
  }

  const gridTicks = xScale.ticks(4)

  const svg = (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto"
      role="img"
    >
      {/* Vertical gridlines */}
      {gridTicks.map(t => (
        <line
          key={t}
          x1={plotX + xScale(t)}
          x2={plotX + xScale(t)}
          y1={0}
          y2={height - 16}
          stroke="var(--color-outline-variant)"
          strokeWidth={1}
        />
      ))}

      {/* Plot baseline */}
      <line
        x1={plotX}
        x2={plotX}
        y1={0}
        y2={height - 16}
        stroke="var(--color-outline-variant)"
        strokeWidth={1}
      />

      {data.map((row, i) => {
        const isHovered = hovered === i
        const dimmed = hovered !== null && !isHovered
        const fill = colorFor(row, i)
        const yCenter = i * rowHeight + rowHeight / 2 + 4
        const barW = Math.max(xScale(row.percent), 2)

        return (
          <g
            key={row.label}
            opacity={dimmed ? 0.4 : 1}
            style={{ transition: "opacity 150ms", cursor: "pointer" }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            tabIndex={0}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            aria-label={`${row.label}: ${row.count.toLocaleString()} flights, ${row.percent.toFixed(2)}%`}
          >
            {/* Row hit area for hover (transparent) */}
            <rect
              x={0}
              y={i * rowHeight + 4}
              width={width}
              height={rowHeight - 4}
              fill="transparent"
            />

            {/* Label */}
            <text
              x={labelWidth - 8}
              y={yCenter}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={13}
              fontWeight={600}
              fill="var(--color-on-surface)"
            >
              {row.label}
            </text>

            {/* Bar */}
            <rect
              x={plotX}
              y={yCenter - barHeight / 2}
              width={barW}
              height={barHeight}
              fill={fill}
              stroke={isHovered ? "var(--color-on-surface)" : "none"}
              strokeWidth={isHovered ? 1.5 : 0}
              style={{ filter: isHovered ? "brightness(1.1)" : "none", transition: "filter 150ms" }}
            />

            {/* Value labels */}
            <text
              x={plotX + barW + 8}
              y={yCenter - 4}
              dominantBaseline="middle"
              fontSize={13}
              fontWeight={700}
              fill="var(--color-on-surface)"
            >
              {row.count.toLocaleString()}
            </text>
            <text
              x={plotX + barW + 8}
              y={yCenter + 10}
              dominantBaseline="middle"
              fontSize={12}
              fontWeight={700}
              fill="var(--color-on-surface)"
            >
              {row.percent.toFixed(2)}%
            </text>
          </g>
        )
      })}
    </svg>
  )

  if (data.length <= maxRows) return svg

  return (
    <div
      className="overflow-y-auto"
      style={{ aspectRatio: `${width} / ${maxRows * rowHeight + 16}`, minHeight: 0 }}
    >
      {svg}
    </div>
  )
}
