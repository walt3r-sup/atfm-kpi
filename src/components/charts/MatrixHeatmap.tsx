import { useMemo, useState } from "react"

interface Props {
  xLabels: string[]
  yLabels: string[]
  z: number[][] // z[row][col], row = yLabels index, col = xLabels index
  xTitle?: string
  yTitle?: string
  /** Base colour the intensity ramp blends toward (defaults to chart blue). */
  color?: string
}

// A user × airline responsibility matrix. Intensity is encoded with opacity over
// a single hue so it reads correctly on both light and dark surfaces (no fixed
// light/dark endpoints to fight the theme). Exact counts live in the hover title.
export function MatrixHeatmap({ xLabels, yLabels, z, xTitle, yTitle, color = "#4e79a7" }: Props) {
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null)

  const M = { top: 8, right: 16, bottom: 44, left: 150 }
  const cell = 24
  const gap = 2
  const cols = xLabels.length
  const rows = yLabels.length
  const plotW = cols * cell
  const plotH = rows * cell
  const W = M.left + plotW + M.right
  const H = M.top + plotH + M.bottom

  const max = useMemo(() => Math.max(1, ...z.flat()), [z])
  const opacityFor = (v: number) => (v <= 0 ? 0 : 0.08 + 0.9 * (v / max))

  const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="User by airline heatmap">
      {/* Y (user) labels */}
      {yLabels.map((label, r) => {
        const active = hover?.r === r
        return (
          <text
            key={label}
            x={M.left - 8}
            y={M.top + r * cell + cell / 2}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize={11}
            fontWeight={active ? 700 : 400}
            fill={active ? "var(--color-on-surface)" : "var(--color-on-surface-variant)"}
          >
            {truncate(label, 22)}
          </text>
        )
      })}

      {/* Cells */}
      {z.map((row, r) =>
        row.map((v, c) => {
          const active = hover?.r === r || hover?.c === c
          return (
            <rect
              key={`${r}-${c}`}
              x={M.left + c * cell + gap / 2}
              y={M.top + r * cell + gap / 2}
              width={cell - gap}
              height={cell - gap}
              rx={2}
              fill={color}
              fillOpacity={opacityFor(v)}
              stroke={hover?.r === r && hover?.c === c ? "var(--color-on-surface)" : "none"}
              strokeWidth={1.5}
              opacity={hover && !active ? 0.5 : 1}
              onMouseEnter={() => setHover({ r, c })}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer", transition: "opacity 120ms" }}
            >
              <title>{`${yLabels[r]} · ${xLabels[c]}: ${v} callsign${v === 1 ? "" : "s"}`}</title>
            </rect>
          )
        }),
      )}

      {/* X (airline) labels */}
      {xLabels.map((label, c) => {
        const active = hover?.c === c
        return (
          <text
            key={label}
            x={M.left + c * cell + cell / 2}
            y={M.top + plotH + 14}
            textAnchor="middle"
            fontSize={10}
            fontWeight={active ? 700 : 400}
            fill={active ? "var(--color-on-surface)" : "var(--color-on-surface-variant)"}
          >
            {label}
          </text>
        )
      })}

      {xTitle && (
        <text x={M.left + plotW / 2} y={H - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
          {xTitle}
        </text>
      )}
      {yTitle && (
        <text transform={`translate(12, ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-on-surface-variant)">
          {yTitle}
        </text>
      )}
    </svg>
  )
}
