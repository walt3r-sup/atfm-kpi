import { useEffect, useRef, useState } from 'react'
import type { AtmRadar as AtmRadarType } from '../vendor/atm-basemap/web-basemap.es.js'
import { TH_AIRPORTS } from './airports.th'

export interface HeatPoint {
  /** [longitude, latitude] */
  coordinates: [number, number]
  /** intensity (holding minutes) */
  weight: number
}

// Warm sequential ramp (low → high holding density) used by the hexbin heatmap.
const HEAT_COLOR_RANGE: [number, number, number][] = [
  [255, 237, 160],
  [254, 217, 118],
  [254, 178, 76],
  [253, 141, 60],
  [240, 59, 32],
  [189, 0, 38],
]

type Status = 'loading' | 'ready' | 'error'

/**
 * Client-only Deck.gl basemap (the internal `atm-basemap` library) rendering a
 * density heatmap of where level-off / holding events occur over the Thai FIR.
 *
 * The map touches `window`/WebGL, so the heavy bundle is dynamically imported
 * inside an effect — it never runs during SSR and is code-split out of the
 * initial route bundle. The map instance is created once; the holding overlay
 * is (re)applied whenever `points` changes.
 */
export function HoldingHeatmap({
  points,
  height = 560,
}: {
  points: HeatPoint[]
  height?: number
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const radarRef = useRef<AtmRadarType | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [ready, setReady] = useState(false)

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return
    let cancelled = false

    ;(async () => {
      try {
        const { AtmRadar } = await import('../vendor/atm-basemap/web-basemap.es.js')
        if (cancelled || !containerRef.current) return

        radarRef.current = new AtmRadar({
          container: containerRef.current,
          center: [100.6, 13.5],
          zoom: 7,
          quality: 'fine', // full-detail FIR / sector boundaries
          showFIR: true,
          showSector: true,
          showTMA: true,
          showPDR: false,
          showWaypoints: true,
          showRoutes: true,
          styles: {
            fir: { lineColor: [120, 170, 255, 90], lineWidth: 1.5 },
            sector: { lineColor: [120, 170, 255, 35], lineWidth: 1 },
            tma: { lineColor: [180, 200, 255, 60], lineWidth: 1 },
          },
          onReady: () => {
            if (cancelled) return
            setReady(true)
            setStatus('ready')
          },
        })
      } catch (err) {
        console.error('[HoldingHeatmap] failed to load basemap', err)
        if (!cancelled) setStatus('error')
      }
    })()

    return () => {
      cancelled = true
      setReady(false)
      if (radarRef.current) radarRef.current.destroy()
      radarRef.current = null
    }
  }, [])

  // (Re)apply the holding overlay whenever the data or readiness changes.
  useEffect(() => {
    const radar = radarRef.current
    if (!ready || !radar) return
    // Hexbin density heatmap, coloured + summed by holding-minute weight.
    // Flat (extruded:false) and semi-transparent so the basemap reads through.
    radar.layerManager.addCustomHexagonLayer('holding', points, {
      radius: 5000, // metres per hex bin
      extruded: false,
      opacity: 0.1,
      coverage: 0.9,
      colorRange: HEAT_COLOR_RANGE,
      colorAggregation: 'SUM',
      getColorWeight: (d: HeatPoint) => d.weight,
      pickable: true,
    })
    radar.mapController.updateLayers()
  }, [points, ready])

  // Airport reference overlay. The library has no native airport layer, so we
  // draw our own markers + ICAO labels via its public scatter/text APIs.
  useEffect(() => {
    const radar = radarRef.current
    if (!ready || !radar) return
    radar.addScatterplotLayer('airports', TH_AIRPORTS, {
      stroked: true,
      filled: true,
      getFillColor: [56, 189, 248],
      getLineColor: [255, 255, 255],
      lineWidthMinPixels: 1.5,
      radiusMinPixels: 5,
      radiusMaxPixels: 5,
    })
    radar.addTextLayer(
      'airports',
      TH_AIRPORTS.map(a => ({ coordinates: a.coordinates, text: a.icao })),
      {
        getColor: [226, 232, 240],
        getSize: 11,
        getPixelOffset: [0, 14],
        background: true,
        getBackgroundColor: [15, 23, 42, 180],
        backgroundPadding: [4, 2],
        fontWeight: 'bold',
      },
    )
    radar.mapController.updateLayers()
  }, [ready])

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg border border-outline-variant bg-[#111827]"
      style={{ height }}
    >
      <div ref={containerRef} className="absolute inset-0" />

      {status === 'loading' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#111827]/70 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            <p className="text-sm font-medium text-white/80">Loading fine basemap…</p>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center text-center text-error">
          <p className="text-sm">Could not load the basemap library.</p>
        </div>
      )}

      {/* Legend */}
      {status === 'ready' && (
        <div className="absolute bottom-3 left-3 z-10 rounded-md bg-black/55 px-3 py-2 text-[11px] text-white/90 backdrop-blur-sm">
          <p className="mb-1 font-semibold">
            Holding density{points.length ? ` · ${points.length.toLocaleString()} flights` : ''}
          </p>
          <div className="flex items-center gap-2">
            <span>Low</span>
            <div
              className="h-2 w-28 rounded-sm"
              style={{
                background: `linear-gradient(to right, ${HEAT_COLOR_RANGE.map(
                  c => `rgb(${c[0]},${c[1]},${c[2]})`,
                ).join(',')})`,
              }}
            />
            <span>High</span>
          </div>
        </div>
      )}
    </div>
  )
}
