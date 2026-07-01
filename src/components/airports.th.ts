// Major Thai airports — reference overlay for the holding heatmap.
//
// The atm-basemap library ships no airport layer (and there is no airport.json
// in its aero-data), so we render these ourselves via the library's public
// scatterplot + text APIs. ICAO → [longitude, latitude].

export interface Airport {
  icao: string
  name: string
  coordinates: [number, number]
}

export const TH_AIRPORTS: Airport[] = [
  { icao: 'VTBS', name: 'Suvarnabhumi', coordinates: [100.747, 13.681] },
  { icao: 'VTBD', name: 'Don Mueang', coordinates: [100.607, 13.912] },
  { icao: 'VTBU', name: 'U-Tapao', coordinates: [101.005, 12.68] },
  { icao: 'VTCC', name: 'Chiang Mai', coordinates: [98.963, 18.767] },
  { icao: 'VTCT', name: 'Chiang Rai', coordinates: [99.883, 19.952] },
  { icao: 'VTCH', name: 'Mae Hong Son', coordinates: [97.975, 19.301] },
  { icao: 'VTPP', name: 'Phitsanulok', coordinates: [100.279, 16.783] },
  { icao: 'VTUD', name: 'Udon Thani', coordinates: [102.788, 17.386] },
  { icao: 'VTUK', name: 'Khon Kaen', coordinates: [102.784, 16.466] },
  { icao: 'VTUU', name: 'Ubon Ratchathani', coordinates: [104.87, 15.251] },
  { icao: 'VTSP', name: 'Phuket', coordinates: [98.317, 8.113] },
  { icao: 'VTSG', name: 'Krabi', coordinates: [98.986, 8.099] },
  { icao: 'VTSB', name: 'Surat Thani', coordinates: [99.136, 9.133] },
  { icao: 'VTSS', name: 'Hat Yai', coordinates: [100.393, 6.933] },
  { icao: 'VTST', name: 'Trang', coordinates: [99.617, 7.509] },
  { icao: 'VTSF', name: 'Nakhon Si Thammarat', coordinates: [99.945, 8.54] },
  { icao: 'VTSC', name: 'Narathiwat', coordinates: [101.743, 6.52] },
  { icao: 'VTBO', name: 'Trat', coordinates: [102.319, 12.274] },
]
