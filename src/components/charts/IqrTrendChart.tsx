import { scaleLinear, scaleBand } from "d3-scale"
import { line as d3Line, curveMonotoneX } from "d3-shape"

interface Props {
  months: string[]
  iqr: number[] // IQR width (q3 − q1), drawn as bars from zero
  mean: number[]
  median: number[]
  width?: number
  height?: number
  yTitle?: string
  barColor?: string
  meanColor?: string
  medianColor?: string
}

const MARGIN = { top: 24, right: 16, bottom: 32, left: 52 }

// Monthly EOBT-shift trend: IQR spread as bars, with mean and median overlaid as
// lines. All values are minutes on one axis, with a zero reference line.
export function IqrTrendChart({
  months,
  iqr,
  mean,
  median,
  width = 900,
  height = 320,
  yTitle = "Diff (min)",
  barColor = "#bab0ac",
  meanColor = "#4e79a7",
  medianColor = "#e15759",
}: Props) {
  const innerW = width - MARGIN.left - MARGIN.right
  const innerH = height - MARGIN.top - MARGIN.bottom

  const xBand = scaleBand<string>().domain(months).range([0, innerW]).padding(0.4)
  const cx = (i: number) => (xBand(months[i]) ?? 0) + xBand.bandwidth() / 2

  const all = [...iqr, ...mean, ...median, 0]
  const y = scaleLinear().domain([Math.min(...all), Math.max(...all)]).range([innerH, 0]).nice()
  const yTicks = y.ticks(6)
  const y0 = y(0)

  const mk = (vals: number[]) =>
    d3Line<number>().x((_, i) => cx(i)).y(v => y(v)).curve(curveMonotoneX)(vals) ?? ""

  const legend = [
    { label: "IQR (25–75th pct)", color: barColor, kind: "bar" as const },
    { label: "Mean", color: meanColor, kind: "line" as const },
    { label: "Median", color: medianColor, kind: "line" as const },
  ]

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Monthly EOBT shift trend">
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {/* Y grid + labels */}
        {yTicks.map(t => (
          <g key={t} transform={`translate(0, ${y(t)})`}>
            <line x1={0} x2={innerW} stroke="var(--color-outline-variant)" opacity={0.6} />
            <text x={-8} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--color-on-surface-variant)">
              {t}
            </text>
          </g>
        ))}

        {/* IQR bars from zero */}
        {iqr.map((v, i) => {
          const bx = xBand(months[i]) ?? 0
          const top = y(Math.max(0, v))
          const bot = y(Math.min(0, v))
          return (
            <rect key={months[i]} x={bx} y={top} width={xBand.bandwidth()} height={Math.max(bot - top, 1)} fill={barColor} opacity={0.7}>
              <title>{`${months[i]} · IQR ${v} min`}</title>
            </rect>
          )
        })}

        {/* Zero reference line */}
        <line x1={0} x2={innerW} y1={y0} y2={y0} stroke="var(--color-on-surface)" strokeWidth={1} opacity={0.5} />

        {/* Mean + median lines */}
        {[{ vals: mean, color: meanColor, label: "Mean" }, { vals: median, color: medianColor, label: "Median" }].map(s => (
          <g key={s.label}>
            <path d={mk(s.vals)} fill="none" stroke={s.color} strokeWidth={2} />
            {s.vals.map((v, i) => (
              <circle key={i} cx={cx(i)} cy={y(v)} r={3.5} fill="var(--color-surface-container-lowest)" stroke={s.color} strokeWidth={2}>
                <title>{`${months[i]} · ${s.label} ${v} min`}</title>
              </circle>
            ))}
          </g>
        ))}

        {/* X labels */}
        {months.map(m => (
          <text key={m} x={(xBand(m) ?? 0) + xBand.bandwidth() / 2} y={innerH + 16} textAnchor="middle" fontSize={11} fill="var(--color-on-surface-variant)">
            {m}
          </text>
        ))}

        {/* Y title */}
        <text transform={`translate(${-MARGIN.left + 12}, ${innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
          {yTitle}
        </text>
      </g>

      {/* Legend */}
      <g transform={`translate(${MARGIN.left}, 8)`}>
        {legend.map((l, i) => (
          <g key={l.label} transform={`translate(${i * 150}, 0)`}>
            {l.kind === "bar" ? (
              <rect x={0} y={0} width={12} height={10} fill={l.color} opacity={0.7} />
            ) : (
              <line x1={0} x2={14} y1={5} y2={5} stroke={l.color} strokeWidth={2} />
            )}
            <text x={18} y={9} fontSize={11} fill="var(--color-on-surface)">
              {l.label}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}
