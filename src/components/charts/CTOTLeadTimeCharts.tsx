import React, { useMemo } from "react";
import * as Plot from "@observablehq/plot";
import * as d3 from "d3";
import { PlotFigure } from "./PlotFigure";

export function CTOTLeadTimeCharts({ data }: { data: any }) {
  const processedData = useMemo(() => {
    if (!data) return { monthly: [], overall: [] };
    
    return {
      monthly: data.monthly.map((d: any) => ({
        ...d,
        date: new Date(d.date)
      })),
      overall: data.overall
    };
  }, [data]);

  const monthlyOptions: Plot.PlotOptions = useMemo(() => ({
    width: 300,
    height: 250,
    marginLeft: 40,
    marginBottom: 40,
    x: { 
      type: "band", 
      padding: processedData.monthly.length <= 2 ? 0.7 : 0.1, // Dynamic padding (2 entries per month)
      tickFormat: (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`, 
      tickRotate: -90 
    },
    y: { domain: [0, 100], tickFormat: (d: number) => `${d}%`, label: "% of Flights" },
    color: {
      domain: ["Short Lead", "Long Lead"],
      range: ["#bcaaa4", "#5c85b1"] // Brownish gray and blue
    },
    marks: [
      Plot.barY(processedData.monthly, {
        x: "date",
        y: "value",
        fill: "type",
        tip: true,
        order: "Short Lead" // Stack order
      }),
      Plot.ruleY([0])
    ]
  }), [processedData]);

  // D3 Pie Chart setup
  const pieColors: Record<string, string> = {
    "Short Lead": "#bcaaa4",
    "Long Lead": "#5c85b1"
  };
  const size = 250;
  const radius = size / 2;
  const pie = useMemo(() => d3.pie<any>().value(d => d.value).sort(null), []);
  const arc = useMemo(() => d3.arc<d3.PieArcDatum<any>>().innerRadius(0).outerRadius(radius - 40), [radius]);
  const labelArc = useMemo(() => d3.arc<d3.PieArcDatum<any>>().innerRadius(radius - 20).outerRadius(radius - 20), [radius]);
  const arcs = useMemo(() => pie(processedData.overall), [pie, processedData.overall]);

  const [hoveredType, setHoveredType] = React.useState<string | null>(null);

  return (
    <div className="grid grid-cols-2 gap-4 h-full w-full text-on-surface">
      <div className="flex flex-col">
        <h3 className="font-bold text-on-surface text-sm mb-2 h-10">Monthly CTOT Delivery Lead Time ({">"}90 minutes)</h3>
        <div className="flex-1 w-full overflow-hidden">
          <PlotFigure options={monthlyOptions} className="w-full h-full flex justify-center" />
        </div>
      </div>
      
      <div className="flex flex-col">
        <h3 className="font-bold text-on-surface text-sm mb-2 h-10">Overall CTOT Delivery Lead Time</h3>
        <div className="flex-1 w-full overflow-hidden flex items-center justify-center relative">
          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
            <g transform={`translate(${radius},${radius})`}>
              {arcs.map((d, i) => {
                const isHovered = hoveredType === d.data.type;
                return (
                  <path 
                    key={i} 
                    d={arc(d) as string} 
                    fill={pieColors[d.data.type]} 
                    stroke="var(--color-surface-container-lowest)" 
                    strokeWidth={2}
                    className="transition-all duration-300 cursor-pointer"
                    style={{
                      opacity: hoveredType ? (isHovered ? 1 : 0.6) : 0.9,
                      transform: isHovered ? "scale(1.05)" : "scale(1)"
                    }}
                    onMouseEnter={() => setHoveredType(d.data.type)}
                    onMouseLeave={() => setHoveredType(null)}
                  />
                );
              })}
              {arcs.map((d, i) => {
                const pos = labelArc.centroid(d);
                const isHovered = hoveredType === d.data.type;
                return (
                  <text 
                    key={`label-${i}`} 
                    transform={`translate(${pos})`} 
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="11"
                    fontWeight="bold"
                    fill="var(--color-on-surface)" // Use theme color instead of hardcoded white
                    className="transition-all duration-300 pointer-events-none drop-shadow-sm"
                    style={{
                      opacity: isHovered ? 1 : 0, // Only show on hover
                      transform: isHovered ? "scale(1.1)" : "scale(0.8)"
                    }}
                  >
                    <tspan x="0" dy="-0.5em">{d.data.type}</tspan>
                    <tspan x="0" dy="1.2em">{d.data.value.toFixed(2)}%</tspan>
                  </text>
                );
              })}
            </g>
          </svg>
        </div>
      </div>
      
      <div className="col-span-2 flex gap-4 justify-start mt-2">
        <div className="flex items-center gap-1">
          <div 
            className="w-4 h-4 bg-[#bcaaa4] transition-opacity cursor-pointer"
            style={{ opacity: hoveredType ? (hoveredType === "Short Lead" ? 1 : 0.4) : 1 }}
            onMouseEnter={() => setHoveredType("Short Lead")}
            onMouseLeave={() => setHoveredType(null)}
          ></div>
          <span className="text-sm font-semibold text-on-surface">Short Lead</span>
        </div>
        <div className="flex items-center gap-1">
          <div 
            className="w-4 h-4 bg-[#5c85b1] transition-opacity cursor-pointer"
            style={{ opacity: hoveredType ? (hoveredType === "Long Lead" ? 1 : 0.4) : 1 }}
            onMouseEnter={() => setHoveredType("Long Lead")}
            onMouseLeave={() => setHoveredType(null)}
          ></div>
          <span className="text-sm font-semibold text-on-surface">Long Lead</span>
        </div>
      </div>
    </div>
  );
}
