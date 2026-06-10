import { useState } from "react"
import { scaleLinear } from "d3-scale"

export interface ConstrainedLocationRow {
  code: string
  averageDla: number
  totalDla: number
  flightImpact: number
}

interface Props {
  data: ConstrainedLocationRow[]
  width?: number
  rowHeight?: number
  maxRows?: number
}

const COL_BAR_COLOR = "#f48c36"
const COL_FLIGHT_COLOR = "var(--color-outline-variant)"
const CODE_COL = 80

export function ConstrainedLocationBars({
  data,
  width = 720,
  rowHeight = 80,
  maxRows = 10,
}: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  const height = data.length * rowHeight
  const cellWidth = (width - CODE_COL) / 3

  const maxAvg = Math.max(...data.map(d => d.averageDla), 1)
  const maxTotal = Math.max(...data.map(d => d.totalDla), 1)
  const maxFlights = Math.max(...data.map(d => d.flightImpact), 1)

  const avgScale = scaleLinear().domain([0, maxAvg]).range([0, cellWidth - 16])
  const totalScale = scaleLinear().domain([0, maxTotal]).range([0, cellWidth - 16])
  const flightScale = scaleLinear().domain([0, maxFlights]).range([0, cellWidth - 16])

  const svg = (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img">
      {data.map((row, i) => {
        const isHovered = hovered === row.code
        const dimmed = hovered !== null && !isHovered
        const y = i * rowHeight

        return (
          <g
            key={row.code}
            opacity={dimmed ? 0.5 : 1}
            style={{ transition: "opacity 150ms", cursor: "pointer" }}
            onMouseEnter={() => setHovered(row.code)}
            onMouseLeave={() => setHovered(null)}
            tabIndex={0}
            onFocus={() => setHovered(row.code)}
            onBlur={() => setHovered(null)}
          >
            <rect x={0} y={y} width={width} height={rowHeight} fill="transparent" />

            {/* Code label */}
            <text
              x={CODE_COL / 2}
              y={y + rowHeight / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={18}
              fontWeight={700}
              fill="var(--color-on-surface)"
            >
              {row.code}
            </text>

            <Cell
              x={CODE_COL}
              y={y}
              rowHeight={rowHeight}
              label="Average DLA"
              value={row.averageDla.toFixed(4)}
              unit="mins"
              barWidth={avgScale(row.averageDla)}
              color={COL_BAR_COLOR}
              highlight={isHovered}
            />
            <Cell
              x={CODE_COL + cellWidth}
              y={y}
              rowHeight={rowHeight}
              label="Total DLA"
              value={row.totalDla.toLocaleString()}
              unit="mins"
              barWidth={totalScale(row.totalDla)}
              color={COL_BAR_COLOR}
              highlight={isHovered}
              divider
            />
            <Cell
              x={CODE_COL + cellWidth * 2}
              y={y}
              rowHeight={rowHeight}
              label="Flight Impact"
              value={row.flightImpact.toLocaleString()}
              barWidth={flightScale(row.flightImpact)}
              color={COL_FLIGHT_COLOR}
              highlight={isHovered}
              divider
            />
          </g>
        )
      })}
    </svg>
  )

  if (data.length <= maxRows) return svg

  return (
    <div
      className="overflow-y-auto"
      style={{ aspectRatio: `${width} / ${maxRows * rowHeight}`, minHeight: 0 }}
    >
      {svg}
    </div>
  )
}

function Cell({
  x,
  y,
  rowHeight,
  label,
  value,
  unit,
  barWidth,
  color,
  highlight,
  divider,
}: {
  x: number
  y: number
  rowHeight: number
  label: string
  value: string
  unit?: string
  barWidth: number
  color: string
  highlight?: boolean
  divider?: boolean
}) {
  const barH = rowHeight - 24
  const barY = y + 12

  return (
    <g>
      {divider && (
        <line
          x1={x}
          x2={x}
          y1={y + 8}
          y2={y + rowHeight - 8}
          stroke="var(--color-outline-variant)"
          strokeWidth={1}
        />
      )}
      <rect
        x={x + 8}
        y={barY}
        width={Math.max(barWidth, 4)}
        height={barH}
        fill={color}
        style={{
          filter: highlight ? "brightness(1.1)" : "none",
          transition: "filter 150ms",
        }}
      />
      <text x={x + 16} y={y + rowHeight / 2 - 6} fontSize={12} fill="var(--color-on-surface)">
        {label}
      </text>
      <text
        x={x + 16}
        y={y + rowHeight / 2 + 12}
        fontSize={15}
        fontWeight={700}
        fill="var(--color-on-surface)"
      >
        {value}
        {unit && (
          <tspan fontSize={11} fontWeight={400}>
            {" "}
            {unit}
          </tspan>
        )}
      </text>
    </g>
  )
}
