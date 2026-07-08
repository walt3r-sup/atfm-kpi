// Airline lookup for CTOT-compliance charts. Keys are the ICAO operator codes
// that appear in the CMCP export (the `AIRLINE` column). Only names we are
// reasonably confident about are filled in; for anything else the badge falls
// back to showing the raw code and a deterministic palette colour, so a new
// carrier appearing in the data still renders cleanly.

export interface AirlineInfo {
  code: string
  name: string
  color: string
}

// Brand-ish colours, kept distinct so overlapping race lines stay legible.
const KNOWN: Record<string, { name: string; color: string }> = {
  THA: { name: 'Thai Airways', color: '#6a1f7a' },
  ANA: { name: 'All Nippon Airways', color: '#13448f' },
  TVJ: { name: 'Thai Vietjet Air', color: '#ed1c24' },
  EVA: { name: 'EVA Air', color: '#0f7a4d' },
  KAL: { name: 'Korean Air', color: '#3aa0dc' },
  CAL: { name: 'China Airlines', color: '#c0143c' },
  AIQ: { name: 'Thai AirAsia', color: '#e8462f' },
  JAL: { name: 'Japan Airlines', color: '#b0122b' },
  AAR: { name: 'Asiana Airlines', color: '#8a7d6b' },
  TAX: { name: 'Thai AirAsia X', color: '#f0752b' },
  CES: { name: 'China Eastern', color: '#1f6bb0' },
  CRK: { name: 'Hong Kong Airlines', color: '#c0392b' },
  TLM: { name: 'Thai Lion Air', color: '#d81f3f' },
  SJX: { name: 'STARLUX Airlines', color: '#9a7b3f' },
  JJA: { name: 'Jeju Air', color: '#e77f2a' },
  CSN: { name: 'China Southern', color: '#0a5aa0' },
  CQH: { name: 'Spring Airlines', color: '#00a651' },
  APJ: { name: 'Peach Aviation', color: '#d5008f' },
  CSZ: { name: 'Shenzhen Airlines', color: '#c8102e' },
  CXA: { name: 'Xiamen Airlines', color: '#0072bc' },
  JNA: { name: 'Jin Air', color: '#3ea54b' },
  HVN: { name: 'Vietnam Airlines', color: '#1a6aa8' },
  CPA: { name: 'Cathay Pacific', color: '#046a38' },
  VJC: { name: 'VietJet Air', color: '#e30613' },
  SIA: { name: 'Singapore Airlines', color: '#f9a01b' },
  HKE: { name: 'HK Express', color: '#4b2e83' },
  UAE: { name: 'Emirates', color: '#d71921' },
  UAL: { name: 'United Airlines', color: '#005daa' },
  ACA: { name: 'Air Canada', color: '#d0112b' },
  TWB: { name: "T'way Air", color: '#00a95c' },
  TGW: { name: 'Scoot', color: '#f2a900' },
  HGB: { name: 'Greater Bay Airlines', color: '#0aa0b0' },
  UPS: { name: 'UPS Airlines', color: '#644117' },
  NCA: { name: 'Nippon Cargo', color: '#8a6d3b' },
  CLX: { name: 'Cargolux', color: '#0a4d8c' },
  FDX: { name: 'FedEx', color: '#4d148c' },
  GTI: { name: 'Atlas Air', color: '#0f4c81' },
  ETH: { name: 'Ethiopian Airlines', color: '#0a8a3f' },
}

// Fallback categorical palette for unmapped codes.
const FALLBACK_PALETTE = [
  '#4e79a7', '#f28e2b', '#59a14f', '#b07aa1', '#76b7b2',
  '#edc948', '#e15759', '#9c755f', '#bab0ac', '#ff9da7',
]

function hashCode(code: string): number {
  let h = 0
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0
  return h
}

export function getAirline(code: string): AirlineInfo {
  const known = KNOWN[code]
  if (known) return { code, name: known.name, color: known.color }
  const color = FALLBACK_PALETTE[hashCode(code) % FALLBACK_PALETTE.length]
  return { code, name: code, color }
}