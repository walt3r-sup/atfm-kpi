import { useState, useRef, useLayoutEffect } from "react"
import { scaleLinear, scaleBand } from "d3-scale"
import { line as d3Line, curveMonotoneX } from "d3-shape"

export interface StackedBarSeries {
  key: string
  label: string
  color: string
}

export interface StackedBarDatum {
  x: string
  values: Record<string, number>
  lineValue?: number
}

interface Props {
  data: StackedBarDatum[]
  series: StackedBarSeries[]
  width?: number
  height?: number
  yLabel?: string
  yFormat?: (v: number) => string
  lineLabel?: string
  lineColor?: string
  lineFormat?: (v: number) => string
  /** Fill the parent container's width AND height instead of locking to the
   *  width/height aspect ratio. Recomputes the d3 layout to the measured size
   *  (no distortion). The parent must have a definite height. */
  fill?: boolean
  /** Cap the number of x-axis labels; when the category count exceeds this, only
   *  every Nth label is drawn (bars are unaffected). Default: show all. */
  maxXLabels?: number
}

const MARGIN = { top: 20, right: 60, bottom: 36, left: 56 }

export function StackedBarChart({
  data,
  series,
  width = 1000,
  height = 360,
  yLabel,
  yFormat = (v) => v.toString(),
  lineLabel,
  lineColor = "#176778",
  lineFormat = (v) => v.toLocaleString(),
  fill = false,
  maxXLabels,
}: Props) {
  const labelEvery = maxXLabels && data.length > maxXLabels ? Math.ceil(data.length / maxXLabels) : 1
  const [hoveredX, setHoveredX] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null)

  useLayoutEffect(() => {
    if (!fill || !containerRef.current) return
    const el = containerRef.current
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      if (w > 0 && h > 0) setMeasured({ w, h })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [fill])

  // When filling, drive the layout off the measured container size so the d3
  // scales recompute to the real dimensions (no aspect-ratio letterboxing).
  const W = fill && measured ? measured.w : width
  const H = fill && measured ? measured.h : height
  const hasLine = data.some(d => d.lineValue !== undefined)
  const innerW = W - MARGIN.left - MARGIN.right
  const innerH = H - MARGIN.top - MARGIN.bottom

  const xScale = scaleBand<string>()
    .domain(data.map(d => d.x))
    .range([0, innerW])
    .padding(0.25)

  const maxStack = Math.max(
    ...data.map(d => series.reduce((s, ser) => s + (d.values[ser.key] ?? 0), 0)),
    1,
  )
  const yScale = scaleLinear().domain([0, maxStack]).range([innerH, 0]).nice()
  const yTicks = yScale.ticks(5)

  const maxLine = hasLine
    ? Math.max(...data.map(d => d.lineValue ?? 0), 1)
    : 1
  const lineScale = scaleLinear().domain([0, maxLine * 1.1]).range([innerH, 0]).nice()
  const lineTicks = lineScale.ticks(5)

  const linePath = hasLine
    ? d3Line<StackedBarDatum>()
        .x(d => (xScale(d.x) ?? 0) + xScale.bandwidth() / 2)
        .y(d => lineScale(d.lineValue ?? 0))
        .curve(curveMonotoneX)(data)
    : null

  const svg = (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={fill ? "w-full h-full" : "w-full h-auto"}
      preserveAspectRatio={fill ? "none" : "xMidYMid meet"}
      role="img"
    >
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {/* Y gridlines + left axis labels */}
        {yTicks.map(t => (
          <g key={t} transform={`translate(0, ${yScale(t)})`}>
            <line x1={0} x2={innerW} stroke="var(--color-outline-variant)" />
            <text
              x={-8}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fill="var(--color-on-surface-variant)"
            >
              {yFormat(t)}
            </text>
          </g>
        ))}

        {/* X baseline */}
        <line x1={0} y1={innerH} x2={innerW} y2={innerH} stroke="var(--color-outline-variant)" />

        {/* Stacked bars */}
        {data.map(d => {
          const bx = xScale(d.x) ?? 0
          let yCursor = innerH
          const isHovered = hoveredX === d.x
          return (
            <g
              key={d.x}
              onMouseEnter={() => setHoveredX(d.x)}
              onMouseLeave={() => setHoveredX(null)}
              style={{ cursor: "pointer" }}
              opacity={hoveredX !== null && !isHovered ? 0.5 : 1}
            >
              <rect
                x={bx}
                y={0}
                width={xScale.bandwidth()}
                height={innerH}
                fill="transparent"
              />
              {series.map(s => {
                const v = d.values[s.key] ?? 0
                const segH = Math.abs(yScale(0) - yScale(v))
                yCursor -= segH
                return (
                  <rect
                    key={s.key}
                    x={bx}
                    y={yCursor}
                    width={xScale.bandwidth()}
                    height={segH}
                    fill={s.color}
                    style={{
                      filter: isHovered ? "brightness(1.08)" : "none",
                      transition: "filter 150ms",
                    }}
                  >
                    <title>{`${d.x} · ${s.label}: ${yFormat(v)}`}</title>
                  </rect>
                )
              })}
            </g>
          )
        })}

        {/* Line + dots */}
        {linePath && (
          <>
            <path
              d={linePath}
              fill="none"
              stroke={lineColor}
              strokeWidth={2}
            />
            {data.map(d => {
              const cx = (xScale(d.x) ?? 0) + xScale.bandwidth() / 2
              const cy = lineScale(d.lineValue ?? 0)
              return (
                <circle
                  key={d.x}
                  cx={cx}
                  cy={cy}
                  r={4}
                  fill="var(--color-surface-container-lowest)"
                  stroke={lineColor}
                  strokeWidth={2}
                >
                  <title>{`${d.x} · ${lineLabel ?? "value"}: ${lineFormat(d.lineValue ?? 0)}`}</title>
                </circle>
              )
            })}
          </>
        )}

        {/* X labels */}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text
              key={d.x}
              x={(xScale(d.x) ?? 0) + xScale.bandwidth() / 2}
              y={innerH + 16}
              textAnchor="middle"
              fontSize={11}
              fill="var(--color-on-surface-variant)"
            >
              {d.x}
            </text>
          ) : null,
        )}

        {/* Y label */}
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

        {/* Right axis (line scale) */}
        {hasLine &&
          lineTicks.map(t => (
            <g key={t} transform={`translate(${innerW}, ${lineScale(t)})`}>
              <line x1={0} x2={4} stroke="var(--color-outline-variant)" />
              <text
                x={8}
                dominantBaseline="middle"
                fontSize={11}
                fill="var(--color-on-surface-variant)"
              >
                {lineFormat(t)}
              </text>
            </g>
          ))}
        {hasLine && lineLabel && (
          <text
            transform={`translate(${innerW + MARGIN.right - 12}, ${innerH / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill={lineColor}
          >
            {lineLabel}
          </text>
        )}
      </g>
    </svg>
  )

  if (!fill) return svg

  return (
    <div ref={containerRef} className="w-full h-full">
      {svg}
    </div>
  )
}
