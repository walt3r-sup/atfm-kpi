import { useMemo, useState } from "react"
import { hierarchy, treemap as d3Treemap } from "d3-hierarchy"
import { scaleSequential } from "d3-scale"
import { interpolateBlues } from "d3-scale-chromatic"

export interface TreemapDatum {
  name: string
  value: number
  percent: number
}

interface Props {
  data: TreemapDatum[]
  width?: number
  height?: number
}

export function Treemap({ data, width = 600, height = 300 }: Props) {
  const [hovered, setHovered] = useState<number | null>(null)

  const leaves = useMemo(() => {
    const root = hierarchy({ children: data } as any)
      .sum((d: any) => d.value ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))

    d3Treemap<{ name: string; value: number; percent: number }>()
      .size([width, height])
      .padding(2)(root as any)

    return root.leaves() as Array<d3.HierarchyRectangularNode<TreemapDatum>>
  }, [data, width, height])

  const maxValue = Math.max(...data.map(d => d.value), 1)
  const color = scaleSequential(interpolateBlues).domain([0, maxValue * 1.2])

  return (
    <div className="relative w-full h-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full"
        preserveAspectRatio="none"
      >
        {leaves.map((leaf, i) => {
          const w = leaf.x1 - leaf.x0
          const h = leaf.y1 - leaf.y0
          const fill = color(leaf.data.value)
          const isDark = leaf.data.value > maxValue * 0.5
          const textColor = isDark ? "white" : "#0b1d2d"
          const showFull = w > 60 && h > 50
          const showName = w > 30 && h > 24
          const isHovered = hovered === i
          const dimmed = hovered !== null && !isHovered

          return (
            <g
              key={i}
              transform={`translate(${leaf.x0}, ${leaf.y0})`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "pointer", opacity: dimmed ? 0.5 : 1, transition: "opacity 150ms" }}
            >
              <rect
                width={w}
                height={h}
                fill={fill}
                stroke={isHovered ? "#041627" : "white"}
                strokeWidth={isHovered ? 2 : 1}
              />
              {showName && (
                <text
                  x={6}
                  y={18}
                  fill={textColor}
                  fontSize={showFull ? 16 : 11}
                  fontWeight="bold"
                  pointerEvents="none"
                >
                  {leaf.data.name}
                </text>
              )}
              {showFull && (
                <>
                  <text x={6} y={h - 22} fill={textColor} fontSize={13} fontWeight="bold" pointerEvents="none">
                    {leaf.data.value.toLocaleString()}
                  </text>
                  <text x={6} y={h - 8} fill={textColor} fontSize={13} fontWeight="bold" pointerEvents="none">
                    {leaf.data.percent.toFixed(2)}%
                  </text>
                </>
              )}
            </g>
          )
        })}
      </svg>
      {hovered !== null && (
        <div className="absolute top-2 right-2 bg-surface text-on-surface border border-outline-variant rounded px-3 py-2 shadow-md pointer-events-none text-sm">
          <div className="font-bold text-base">{leaves[hovered].data.name}</div>
          <div className="font-data-mono">{leaves[hovered].data.value.toLocaleString()} flights</div>
          <div className="font-data-mono">{leaves[hovered].data.percent.toFixed(2)}%</div>
        </div>
      )}
    </div>
  )
}
