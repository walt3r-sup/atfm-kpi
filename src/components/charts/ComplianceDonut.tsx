import { useMemo, useState } from "react"
import { pie as d3Pie, arc as d3Arc } from "d3-shape"

export interface DonutSegment {
  label: string
  value: number
  color: string
}

interface Props {
  data: DonutSegment[]
  size?: number
  thickness?: number
}

export function ComplianceDonut({ data, size = 256, thickness = 56 }: Props) {
  const [hovered, setHovered] = useState<number | null>(null)
  const radius = size / 2
  const innerRadius = radius - thickness

  const arcs = useMemo(() => {
    const pieGen = d3Pie<DonutSegment>().value(d => d.value).sort(null)
    const baseArc = d3Arc<d3.PieArcDatum<DonutSegment>>()
      .innerRadius(innerRadius)
      .outerRadius(radius)
    const hoverArc = d3Arc<d3.PieArcDatum<DonutSegment>>()
      .innerRadius(innerRadius)
      .outerRadius(radius + 8)
    const pies = pieGen(data)
    return pies.map((p, i) => ({
      base: baseArc(p) ?? "",
      expanded: hoverArc(p) ?? "",
      centroid: baseArc.centroid(p),
      segment: p.data,
      pct: p.data.value,
      idx: i,
    }))
  }, [data, radius, innerRadius])

  const total = data.reduce((a, b) => a + b.value, 0)
  const hoveredSeg = hovered !== null ? arcs[hovered] : null

  return (
    <div className="flex-1 flex items-center justify-center relative min-h-[300px]">
      <svg width={size} height={size} viewBox={`-${radius + 10} -${radius + 10} ${size + 20} ${size + 20}`}>
        {arcs.map(a => {
          const isHovered = hovered === a.idx
          const dimmed = hovered !== null && !isHovered
          return (
            <path
              key={a.idx}
              d={isHovered ? a.expanded : a.base}
              fill={a.segment.color}
              opacity={dimmed ? 0.5 : 1}
              style={{ transition: "opacity 150ms, d 150ms", cursor: "pointer" }}
              onMouseEnter={() => setHovered(a.idx)}
              onMouseLeave={() => setHovered(null)}
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
        {hoveredSeg ? (
          <div className="text-center">
            <div className="text-sm text-on-surface-variant">{hoveredSeg.segment.label}</div>
            <div className="text-2xl font-bold" style={{ color: hoveredSeg.segment.color }}>
              {hoveredSeg.pct.toFixed(2)}%
            </div>
          </div>
        ) : (
          <div className="text-center">
            <div className="text-xs text-on-surface-variant">Total</div>
            <div className="text-xl font-bold">{total.toFixed(0)}%</div>
          </div>
        )}
      </div>
      <ul className="absolute bottom-0 left-0 right-0 flex flex-wrap justify-center gap-x-md gap-y-xs text-xs -mb-8">
        {data.map((s, i) => (
          <li
            key={s.label}
            className={`flex items-center gap-1 cursor-pointer transition-opacity ${hovered !== null && hovered !== i ? "opacity-40" : ""}`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="inline-block w-3 h-3 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
