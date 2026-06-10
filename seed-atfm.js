// Builds atfm_by_location + atfm_by_cause MongoDB collections from raw CSVs.
//
// Run: node seed-atfm.js
//
// Per-doc shape (per year+month):
//   atfm_by_location:
//     { year, month,
//       byLocation: [{code, color, values:{total, average, max, flights}}],  // by GDP.Point
//       byCarrier:  [{code, color, values:{total, average, max, flights}}] } // by airline ICAO
//   atfm_by_cause:
//     { year, month,
//       byCause: [{code, color, values:{total, average, max, flights}}] }    // by GDP.Regcause

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CSV_DIR = path.join(__dirname, '..', 'backend', 'example-db')
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

const TYPE_COLOR = { airport: '#4e79a7', sector: '#f48c36', waypoint: '#e15759' }
const CARRIER_PALETTE = ['#e8b6c1', '#cdb9d4', '#bab0ac', '#e2ddd8', '#d4869c', '#e8d8b9', '#a9c4d1', '#c8e0a0', '#d1bba8', '#b7c8de', '#a5eafe', '#ffb783']
const CAUSE_PALETTE  = ['#b91c1c', '#ef4444', '#fb923c', '#fbbf24', '#fdba74', '#fecaca', '#fde68a', '#9ca3af']

// --- Streaming CSV reader (RFC 4180-ish) ---
async function* csvRows(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8', highWaterMark: 256 * 1024 })
  let buffer = ''
  let header = null
  for await (const chunk of stream) {
    buffer += chunk
    let rowStart = 0
    let i = 0
    let inQuotes = false
    while (i < buffer.length) {
      const c = buffer[i]
      if (c === '"') {
        if (inQuotes && buffer[i + 1] === '"') { i += 2; continue }
        inQuotes = !inQuotes
      } else if (c === '\n' && !inQuotes) {
        let line = buffer.slice(rowStart, i)
        if (line.endsWith('\r')) line = line.slice(0, -1)
        const fields = parseRow(line)
        if (header === null) header = fields
        else if (fields.length > 1 || fields[0] !== '') {
          const obj = {}
          for (let j = 0; j < header.length; j++) obj[header[j]] = fields[j] ?? ''
          yield obj
        }
        rowStart = i + 1
      }
      i++
    }
    buffer = buffer.slice(rowStart)
  }
  if (buffer.trim() && header) {
    const fields = parseRow(buffer)
    const obj = {}
    for (let j = 0; j < header.length; j++) obj[header[j]] = fields[j] ?? ''
    yield obj
  }
}

function parseRow(line) {
  const out = []
  let cur = '', inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++ }
      else inQuotes = !inQuotes
    } else if (c === ',' && !inQuotes) { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out
}

// --- Domain helpers ---
const SECTORS = new Set(['1N','2N','3N','4N','5N','6N','1S','2S','3S','4S','5S','6S'])

function classifyPoint(point) {
  if (!point) return null
  if (SECTORS.has(point)) return 'sector'
  if (point.length === 4 && 'VRZU'.includes(point[0])) return 'airport'
  return 'waypoint'
}

function parseDate(s) {
  if (!s || s.startsWith('0001-')) return null
  const t = Date.parse(s.slice(0, 19).replace(' ', 'T') + 'Z')
  return Number.isNaN(t) ? null : t
}

function ymOf(s) {
  if (!s || s.startsWith('0001-')) return null
  return s.slice(0, 7)
}

function delayMins(ctot, etot) {
  const c = parseDate(ctot), e = parseDate(etot)
  if (c == null || e == null) return 0
  return Math.max(0, (c - e) / 60000)
}

function airlineFromCallsign(cs) {
  if (!cs) return null
  let prefix = ''
  for (let i = 0; i < Math.min(3, cs.length); i++) {
    const c = cs[i]
    if (c >= 'A' && c <= 'Z') prefix += c; else break
  }
  return prefix.length === 3 ? prefix : null
}

// Build the {code, color, values:{total, average, max, flights}} array
function buildMetricRows(map, palette) {
  const rows = [...map.entries()]
    .map(([code, agg]) => ({
      code,
      total: agg.total,
      max: agg.max,
      flights: agg.flights,
    }))
    .sort((a, b) => b.total - a.total)

  return rows.map((r, i) => ({
    code: r.code,
    color: palette[i % palette.length],
    values: {
      total: Math.round(r.total),
      average: r.flights > 0 ? +(r.total / r.flights).toFixed(3) : 0,
      max: Math.round(r.max),
      flights: r.flights,
    },
  }))
}

// --- Main ETL ---
async function main() {
  console.log('Reading GDP.csv …')
  // gdpId → {type, point, cause}
  const gdps = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDP.csv'))) {
    const type = classifyPoint(row.Point)
    if (!type) continue
    gdps.set(row.Id, {
      type,
      point: row.Point,
      cause: (row.Regcause || '').trim() || 'Unknown',
    })
  }

  console.log('Reading GDPGDPFlight.csv …')
  const link = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPGDPFlight.csv'))) {
    if (!link.has(row.GDPFlightsId)) link.set(row.GDPFlightsId, [])
    link.get(row.GDPFlightsId).push(row.GDPsId)
  }

  console.log('Reading GDPFlight.csv …')
  // flightId → { points: Set, causes: Set }
  const flightImpact = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPFlight.csv'))) {
    const gdpIds = link.get(row.Id) ?? []
    if (gdpIds.length === 0) continue
    let entry = flightImpact.get(row.FlightId)
    if (!entry) {
      entry = { points: new Map(), causes: new Set() }
      // points: Map<point, type> (type is needed for color)
      flightImpact.set(row.FlightId, entry)
    }
    for (const gid of gdpIds) {
      const g = gdps.get(gid)
      if (!g) continue
      entry.points.set(g.point, g.type)
      entry.causes.add(g.cause)
    }
  }
  console.log(`  ${flightImpact.size} impacted flights`)

  console.log('Reading Flighta.csv (streaming) …')
  const captured = new Map()
  let scanned = 0
  for await (const row of csvRows(path.join(CSV_DIR, 'Flighta.csv'))) {
    scanned++
    if (scanned % 200000 === 0) process.stdout.write(`  …${scanned.toLocaleString()} rows\r`)
    const impact = flightImpact.get(row.Id)
    if (!impact) continue
    const month = ymOf(row.EOBT) || ymOf(row.DateOfFlight)
    if (!month) continue
    captured.set(row.Id, {
      month,
      delay: delayMins(row.CTOT, row.ETOT),
      airline: airlineFromCallsign(row.Callsign) ?? 'UNK',
      points: impact.points,   // Map<point, type>
      causes: impact.causes,   // Set<cause>
    })
  }
  console.log(`\n  ${scanned.toLocaleString()} scanned · ${captured.size} matched`)

  // --- Aggregate per (year, month) ---
  console.log('Aggregating …')
  const monthsSet = new Set()
  for (const c of captured.values()) monthsSet.add(c.month)
  const months = [...monthsSet].sort()

  const locDocs = []
  const causeDocs = []

  for (const ym of months) {
    const [year, month] = ym.split('-')

    // Group accumulators
    // group: Map<key, {total, max, flights, type?}>
    const byLocation = new Map()
    const byCarrier  = new Map()
    const byCause    = new Map()
    const locType    = new Map()  // remember type of each location for coloring

    const bump = (map, key, delay) => {
      let agg = map.get(key)
      if (!agg) { agg = { total: 0, max: 0, flights: 0 }; map.set(key, agg) }
      agg.total += delay
      if (delay > agg.max) agg.max = delay
      agg.flights += 1
    }

    for (const [fid, c] of captured) {
      if (c.month !== ym) continue

      // byLocation (one entry per (flight, point) pair — multi-counting)
      for (const [point, type] of c.points) {
        bump(byLocation, point, c.delay)
        locType.set(point, type)
      }
      // byCause (one entry per (flight, cause) pair — multi-counting)
      for (const cause of c.causes) {
        bump(byCause, cause, c.delay)
      }
      // byCarrier: one entry per flight (each flight belongs to one airline)
      bump(byCarrier, c.airline, c.delay)
    }

    // Build location rows with type-based color
    const locRows = [...byLocation.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([code, agg]) => ({
        code,
        color: TYPE_COLOR[locType.get(code) ?? 'airport'],
        values: {
          total: Math.round(agg.total),
          average: agg.flights > 0 ? +(agg.total / agg.flights).toFixed(3) : 0,
          max: Math.round(agg.max),
          flights: agg.flights,
        },
      }))

    const carrierRows = buildMetricRows(byCarrier, CARRIER_PALETTE)
    const causeRows = buildMetricRows(byCause, CAUSE_PALETTE)

    if (locRows.length > 0 || carrierRows.length > 0) {
      locDocs.push({ year, month, byLocation: locRows, byCarrier: carrierRows })
    }
    if (causeRows.length > 0) {
      causeDocs.push({ year, month, byCause: causeRows })
    }
  }

  console.log(`  atfm_by_location: ${locDocs.length} docs`)
  console.log(`  atfm_by_cause: ${causeDocs.length} docs`)

  // Sanity dump
  if (locDocs.length > 0) {
    const last = locDocs[locDocs.length - 1]
    console.log(`\n--- atfm_by_location sample (${last.year}-${last.month}) ---`)
    console.log(`  top locations: ${last.byLocation.slice(0,5).map(l => `${l.code}(${l.values.flights}f, total=${l.values.total}, avg=${l.values.average}, max=${l.values.max})`).join(' ')}`)
    console.log(`  top carriers: ${last.byCarrier.slice(0,5).map(c => `${c.code}(${c.values.flights}f, avg=${c.values.average})`).join(' ')}`)
  }
  if (causeDocs.length > 0) {
    const last = causeDocs[causeDocs.length - 1]
    console.log(`\n--- atfm_by_cause sample (${last.year}-${last.month}) ---`)
    console.log(`  causes: ${last.byCause.map(c => `${c.code}(${c.values.flights}f, avg=${c.values.average})`).join(' ')}`)
  }

  console.log('\nWriting to MongoDB …')
  const client = new MongoClient(MONGO_URI)
  await client.connect()
  try {
    const db = client.db(DB_NAME)
    await db.collection('atfm_by_location').deleteMany({})
    await db.collection('atfm_by_cause').deleteMany({})
    if (locDocs.length > 0) await db.collection('atfm_by_location').insertMany(locDocs)
    if (causeDocs.length > 0) await db.collection('atfm_by_cause').insertMany(causeDocs)
    console.log(`  atfm_by_location: ${locDocs.length} docs`)
    console.log(`  atfm_by_cause: ${causeDocs.length} docs`)
  } finally {
    await client.close()
  }
}

main().catch(err => { console.error(err); process.exit(1) })
