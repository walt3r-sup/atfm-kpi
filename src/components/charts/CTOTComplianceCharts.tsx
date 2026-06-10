import React, { useMemo } from "react";
import * as Plot from "@observablehq/plot";
import * as d3 from "d3";
import { PlotFigure } from "./PlotFigure";

export function CTOTComplianceCharts({ data }: { data: any }) {
  const categories = ["No Info", "Large Late", "Late", "Early", "Large Early", "Compliant"];
  const colors = ["#aaaaaa", "#9b59b6", "#e74c3c", "#f1c40f", "#e67e22", "#4caf50"];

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
      padding: processedData.monthly.length <= 6 ? 0.7 : 0.1, // Dynamic padding (6 categories per month)
      tickFormat: (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`, 
      tickRotate: -90 
    },
    y: { domain: [0, 100], tickFormat: (d: number) => `${d}%` },
    color: {
      domain: categories,
      range: colors
    },
    marks: [
      Plot.barY(processedData.monthly, {
        x: "date",
        y: "value",
        fill: "type",
        tip: true,
        order: categories // maintain specific stack order
      }),
      Plot.ruleY([0])
    ]
  }), [processedData]);

  // D3 Pie Chart setup
  const pieColors: Record<string, string> = {};
  categories.forEach((cat, i) => { pieColors[cat] = colors[i]; });
  
  const size = 250;
  const radius = size / 2;
  const pie = useMemo(() => d3.pie<any>().value(d => d.value).sort(null), []);
  const arc = useMemo(() => d3.arc<d3.PieArcDatum<any>>().innerRadius(0).outerRadius(radius - 30), [radius]);
  const labelArc = useMemo(() => d3.arc<d3.PieArcDatum<any>>().innerRadius(radius - 15).outerRadius(radius - 15), [radius]);
  const arcs = useMemo(() => pie(processedData.overall), [pie, processedData.overall]);

  const [hoveredType, setHoveredType] = React.useState<string | null>(null);

  return (
    <div className="grid grid-cols-2 gap-4 h-full w-full text-on-surface">
      <div className="flex flex-col">
        <h3 className="font-bold text-on-surface text-sm mb-1 h-[40px]">Monthly CTOT Compliance<br/><span className="text-xs text-on-surface-variant font-normal">(Based on flights with long CTOT delivery lead time)</span></h3>
        <div className="flex-1 w-full overflow-hidden">
          <PlotFigure options={monthlyOptions} className="w-full h-full flex justify-center" />
        </div>
      </div>
      
      <div className="flex flex-col">
        <h3 className="font-bold text-on-surface text-sm mb-1 h-[40px]">Overall CTOT Compliance<br/><span className="text-xs text-on-surface-variant font-normal">(Based on flights with long CTOT delivery lead time)</span></h3>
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
                    strokeWidth={1}
                    className="transition-all duration-300 cursor-pointer"
                    style={{
                      opacity: hoveredType ? (isHovered ? 1 : 0.5) : 0.9,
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
                    <tspan x="0" dy="1.2em">{d.data.value.toFixed(1)}%</tspan>
                  </text>
                );
              })}
            </g>
          </svg>
        </div>
      </div>
      
      <div className="col-span-2 flex flex-wrap gap-x-3 gap-y-1 justify-start mt-2">
        {categories.map((cat, i) => (
          <div 
            key={cat} 
            className="flex items-center gap-1 cursor-pointer transition-opacity"
            style={{ opacity: hoveredType ? (hoveredType === cat ? 1 : 0.4) : 1 }}
            onMouseEnter={() => setHoveredType(cat)}
            onMouseLeave={() => setHoveredType(null)}
          >
            <div className="w-3 h-3" style={{ backgroundColor: colors[i] }}></div>
            <span className="text-xs font-semibold text-on-surface">{cat}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
