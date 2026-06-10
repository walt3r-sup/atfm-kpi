import React, { useMemo } from "react";
import * as Plot from "@observablehq/plot";
import { PlotFigure } from "./PlotFigure";

export function MonthlyDelayChart({ data }: { data: any }) {
  const processedData = useMemo(() => {
    if (!data) return { lines: [], bars: [] };
    
    return {
      bars: data.bars.map((d: any) => ({
        ...d,
        date: new Date(d.date)
      })),
      lines: data.lines.map((d: any) => ({
        ...d,
        date: new Date(d.date)
      }))
    };
  }, [data]);

  const options: Plot.PlotOptions = useMemo(() => ({
    width: 600,
    height: 350,
    marginLeft: 0,
    marginRight: 0,
    marginTop: 20,
    marginBottom: 40,
    x: { 
      type: "band", 
      padding: processedData.bars.length === 1 ? 0.8 : 0.2, // Dynamic padding to prevent huge bars
      tickFormat: (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`, 
      tickRotate: -90 
    },
    y: { 
      axis: null,
      domain: [0, 15] // Explicit domain to cover both delays and scaled flight counts
    },
    color: {
      domain: ["Airport", "Sector", "Waypoint"],
      range: ["#4a82b4", "#ee8b22", "#d9534f"] 
    },
    marks: [
      // Background bars
      Plot.barY(processedData.bars, {
        x: "date",
        y: (d) => d.value / 400, // Scaled to fit on 0-15 scale
        fill: "var(--color-surface-container-highest)", 
        fillOpacity: 0.8,
      }),
      // Text for bars (rotated)
      Plot.text(processedData.bars, {
        x: "date",
        y: (d) => d.value / 400,
        text: (d) => Math.round(d.value).toString(),
        rotate: -90,
        textAnchor: "start",
        dy: -10,
        fill: "var(--color-on-surface)",
        fontSize: 10
      }),
      
      // Lines
      Plot.lineY(processedData.lines, {
        x: "date",
        y: "delay",
        stroke: "type",
        strokeWidth: 3,
        curve: "monotone-x"
      }),
      
      // Dots on lines
      Plot.dot(processedData.lines, {
        x: "date",
        y: "delay",
        fill: "type",
        r: 4,
        tip: true 
      }),
      
      // Value text labels for lines
      Plot.text(processedData.lines, {
        x: "date",
        y: "delay",
        text: (d) => d.delay.toFixed(2),
        fill: "type",
        dy: -12,
        fontWeight: "bold",
        fontSize: 11
      })
    ]
  }), [processedData]);

  return (
    <div className="flex flex-col h-full w-full relative">
      <div className="flex justify-between items-start mb-2">
        <h3 className="font-bold text-on-surface text-base max-w-[300px]">Monthly Flight Count and Average Assigned ATFM Delay</h3>
      </div>
      
      <div className="flex-1 w-full overflow-hidden">
        <PlotFigure options={options} className="w-full h-full" />
      </div>
      
      {/* Legend */}
      <div className="flex gap-4 justify-center mt-2 pb-2">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-[#4a82b4]"></div>
          <span className="text-sm font-semibold text-on-surface">Airport</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-[#ee8b22]"></div>
          <span className="text-sm font-semibold text-on-surface">Sector</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-[#d9534f]"></div>
          <span className="text-sm font-semibold text-on-surface">Waypoint</span>
        </div>
      </div>
    </div>
  );
}
