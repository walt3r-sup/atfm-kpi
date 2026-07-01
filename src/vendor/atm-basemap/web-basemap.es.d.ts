// Minimal hand-written types for the vendored web-basemap (atm-basemap) bundle.
// Source: http://172.16.21.110/panuwat.pu/atm-basemap (prebuilt dist).

export interface AtmRadarStyles {
  fir?: { lineColor?: number[]; lineWidth?: number }
  sector?: { lineColor?: number[]; lineWidth?: number }
  tma?: { lineColor?: number[]; lineWidth?: number }
  pdr?: { fillColor?: number[]; lineColor?: number[]; lineWidth?: number }
  routes?: { color?: number[]; width?: number }
  waypoints?: { fillColor?: number[]; radiusMinPixels?: number; radiusMaxPixels?: number }
}

export interface AtmRadarOptions {
  container: string | HTMLElement
  center?: [number, number]
  zoom?: number
  pitch?: number
  bearing?: number
  /** 'fine' = full-detail boundaries (lazy-loaded), 'grain' = coarse/legacy */
  quality?: 'fine' | 'grain'
  showFIR?: boolean
  showSector?: boolean
  showTMA?: boolean
  showPDR?: boolean
  showWaypoints?: boolean
  showRoutes?: boolean
  styles?: AtmRadarStyles
  dataUrls?: Record<string, string>
  onReady?: () => void
}

export interface LayerManager {
  addCustomHexagonLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addCustomScatterplotLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addCustomPolygonLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addCustomPathLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
}

export interface MapController {
  updateLayers(): void
  resetView(): void
}

export class AtmRadar {
  constructor(options: AtmRadarOptions)
  layerManager: LayerManager
  mapController: MapController
  toggleBaseLayer(layerName: string, isVisible: boolean): void
  addScatterplotLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addPathLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addPolygonLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addTextLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  addTriangleLayer(id: string, data: unknown[], options?: Record<string, unknown>): void
  destroy(): void
}
