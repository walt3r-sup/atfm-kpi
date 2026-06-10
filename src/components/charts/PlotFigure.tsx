import React, { useEffect, useRef } from "react";
import * as Plot from "@observablehq/plot";

interface PlotFigureProps {
  options: Plot.PlotOptions;
  className?: string;
}

export function PlotFigure({ options, className }: PlotFigureProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    
    // Default style overrides for dark mode/theme consistency
    const defaultOptions: Plot.PlotOptions = {
      style: {
        background: "transparent",
        color: "currentColor",
        fontFamily: "inherit",
        fontSize: "12px",
      },
      ...options,
    };

    const plot = Plot.plot(defaultOptions);
    containerRef.current.append(plot);

    return () => {
      plot.remove();
    };
  }, [options]);

  return <div ref={containerRef} className={className} />;
}
