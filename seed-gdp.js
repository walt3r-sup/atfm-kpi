// Builds gdp_airport / gdp_sector / gdp_waypoint MongoDB collections
// (powering the GDP Airport/Sector/Waypoint pages) from raw CSVs.
//
// Run: node seed-gdp.js
//
// One scan over Flighta produces all three collections.
//
// Per-doc shape (per year+month, per collection):
//   {
//     year, month,
//     constrainedLocations: [{code, averageDla, totalDla, flightImpact}],
//     departureAirports:    [{label, count, color, percent}],   // top 6 + Others
//     airlines:             [{name,  value, percent}],          // top 12 + Others
//     ctotCompliance:       [{label, count, color}]             // 6 EUROCONTROL buckets
//   }

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CSV_DIR = path.join(__dirname, '..', 'backend', 'example-db')
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

const TOP_AIRPORTS = 6
const TOP_AIRLINES = 12

// Stable palette for airport bars / airline tiles / compliance segments
const PALETTE = ['#76b7b2', '#59a14f', '#4e79a7', '#e15759', '#f48c36', '#bab0ac', '#edc948', '#b07aa1']
const OTHERS_COLOR = '#9ca3af'

const COMPLIANCE_COLORS = {
  'Compliant':   '#59a14f',
  'Early':       '#b07aa1',
  'Late':        '#bab0ac',
  'Large Early': '#f28e2b',
  'Large Late':  '#edc948',
  'No Info':     '#e15759',
}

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
function classifyPoint(point, sectors) {
  if (!point) return null
  if (sectors.has(point)) return 'sector'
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

function complianceBucket(ctot, atot) {
  const c = parseDate(ctot), a = parseDate(atot)
  if (a == null || c == null) return 'No Info'
  const diff = (a - c) / 60000
  if (diff < -15) return 'Large Early'
  if (diff < -5) return 'Early'
  if (diff <= 10) return 'Compliant'
  if (diff <= 15) return 'Late'
  return 'Large Late'
}

function airlineFromCallsign(cs) {
  if (!cs) return null
  let prefix = ''
  for (let i = 0; i < Math.min(3, cs.length); i++) {
    const c = cs[i]
    if (c >= 'A' && c <= 'Z') prefix += c
    else break
  }
  return prefix.length === 3 ? prefix : null
}

// Convert a {key → count} map into [{key, value, color}] with top-N + Others
function topNWithOthers(map, n, palette = PALETTE) {
  const entries = [...map.entries()].sort((a, b) => b[1] - a[1])
  if (entries.length <= n) {
    return entries.map(([key, value], i) => ({ key, value, color: palette[i % palette.length] }))
  }
  const top = entries.slice(0, n)
  const otherSum = entries.slice(n).reduce((s, [, v]) => s + v, 0)
  return [
    ...top.map(([key, value], i) => ({ key, value, color: palette[i % palette.length] })),
    { key: 'Others', value: otherSum, color: OTHERS_COLOR },
  ]
}

// --- Main ETL ---
async function main() {
  // Sectors are a stable list (1N–6N, 1S–6S). We don't parse airspace.csv
  // because its Geography column contains raw binary bytes (including 0x0A)
  // that break naive line-based CSV streaming.
  const sectors = new Set(['1N','2N','3N','4N','5N','6N','1S','2S','3S','4S','5S','6S'])

  console.log('Reading GDP.csv …')
  // gdpId → {type, point}
  const gdps = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDP.csv'))) {
    const type = classifyPoint(row.Point, sectors)
    if (!type) continue
    gdps.set(row.Id, { type, point: row.Point })
  }
  console.log(`  ${gdps.size} regulations classified`)

  console.log('Reading GDPGDPFlight.csv …')
  const link = new Map() // gdpFlightId → [gdpId]
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPGDPFlight.csv'))) {
    if (!link.has(row.GDPFlightsId)) link.set(row.GDPFlightsId, [])
    link.get(row.GDPFlightsId).push(row.GDPsId)
  }

  console.log('Reading GDPFlight.csv …')
  // flightId → { airport: Set<point>, sector: Set<point>, waypoint: Set<point> }
  const flightImpact = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPFlight.csv'))) {
    const gdpIds = link.get(row.Id) ?? []
    if (gdpIds.length === 0) continue
    let entry = flightImpact.get(row.FlightId)
    if (!entry) {
      entry = { airport: new Set(), sector: new Set(), waypoint: new Set() }
      flightImpact.set(row.FlightId, entry)
    }
    for (const gid of gdpIds) {
      const g = gdps.get(gid)
      if (g) entry[g.type].add(g.point)
    }
  }
  console.log(`  ${flightImpact.size} impacted flights`)

  console.log('Reading Flighta.csv (streaming) …')
  // flightId → captured fields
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
      airline: airlineFromCallsign(row.Callsign) ?? 'UNK',
      dep: row.AirportDeparture || 'UNK',
      delay: delayMins(row.CTOT, row.ETOT),
      bucket: complianceBucket(row.CTOT, row.ATOT),
      points: impact, // {airport, sector, waypoint}
    })
  }
  console.log(`\n  ${scanned.toLocaleString()} scanned · ${captured.size} matched`)

  // --- Aggregate per type per (year, month) ---
  console.log('Aggregating …')
  const TYPES = ['airport', 'sector', 'waypoint']
  const docsByType = { airport: [], sector: [], waypoint: [] }

  // Group captured flights by month
  const monthsSet = new Set()
  for (const c of captured.values()) monthsSet.add(c.month)
  const months = [...monthsSet].sort()

  for (const ym of months) {
    const [year, month] = ym.split('-')

    // Per-type accumulators
    const acc = {}
    for (const t of TYPES) {
      acc[t] = {
        locDelay: new Map(),     // point → totalDelay
        locImpact: new Map(),    // point → flightImpact (count)
        depCount: new Map(),     // ICAO → count
        airlineCount: new Map(), // ICAO → count
        bucketCount: new Map(),  // bucket → count
        countedFlights: new Set(),
      }
    }

    for (const [fid, c] of captured) {
      if (c.month !== ym) continue
      for (const t of TYPES) {
        const pts = c.points[t]
        if (pts.size === 0) continue
        const a = acc[t]
        // Each constrained location this flight touches
        for (const point of pts) {
          a.locDelay.set(point, (a.locDelay.get(point) ?? 0) + c.delay)
          a.locImpact.set(point, (a.locImpact.get(point) ?? 0) + 1)
        }
        // Per-flight counts (only once per flight per type)
        if (!a.countedFlights.has(fid)) {
          a.countedFlights.add(fid)
          a.depCount.set(c.dep, (a.depCount.get(c.dep) ?? 0) + 1)
          a.airlineCount.set(c.airline, (a.airlineCount.get(c.airline) ?? 0) + 1)
          a.bucketCount.set(c.bucket, (a.bucketCount.get(c.bucket) ?? 0) + 1)
        }
      }
    }

    // Build docs
    for (const t of TYPES) {
      const a = acc[t]
      if (a.countedFlights.size === 0) continue // no data for this type in this month

      // constrainedLocations: every point that was touched this month
      const constrainedLocations = [...a.locImpact.entries()]
        .map(([code, flightImpact]) => {
          const totalDla = a.locDelay.get(code) ?? 0
          const averageDla = flightImpact > 0 ? +(totalDla / flightImpact).toFixed(4) : 0
          return { code, averageDla, totalDla: Math.round(totalDla), flightImpact }
        })
        .sort((x, y) => y.flightImpact - x.flightImpact)

      // departureAirports: top 6 + Others
      const depRanked = topNWithOthers(a.depCount, TOP_AIRPORTS)
      const depTotal = depRanked.reduce((s, e) => s + e.value, 0)
      const departureAirports = depRanked.map(e => ({
        label: e.key,
        count: e.value,
        color: e.color,
        percent: depTotal > 0 ? +((e.value / depTotal) * 100).toFixed(2) : 0,
      }))

      // airlines: top 12 + Others
      const airRanked = topNWithOthers(a.airlineCount, TOP_AIRLINES)
      const airTotal = airRanked.reduce((s, e) => s + e.value, 0)
      const airlines = airRanked.map(e => ({
        name: e.key,
        value: e.value,
        percent: airTotal > 0 ? +((e.value / airTotal) * 100).toFixed(2) : 0,
      }))

      // ctotCompliance: 6 EUROCONTROL buckets (preserve canonical order)
      const ORDER = ['Compliant', 'Early', 'Late', 'Large Early', 'Large Late', 'No Info']
      const ctotCompliance = ORDER.map(label => ({
        label,
        count: a.bucketCount.get(label) ?? 0,
        color: COMPLIANCE_COLORS[label],
      }))

      docsByType[t].push({
        year, month,
        constrainedLocations,
        departureAirports,
        airlines,
        ctotCompliance,
      })
    }
  }

  for (const t of TYPES) {
    console.log(`  ${t}: ${docsByType[t].length} monthly docs`)
  }

  // Sanity dump
  for (const t of TYPES) {
    if (docsByType[t].length === 0) continue
    const sample = docsByType[t][docsByType[t].length - 1]
    console.log(`\n--- gdp_${t} sample (${sample.year}-${sample.month}) ---`)
    console.log(`  constrainedLocations: ${sample.constrainedLocations.slice(0,5).map(c => `${c.code}(${c.flightImpact}f,${c.averageDla}min)`).join(' ')}`)
    console.log(`  top departure: ${sample.departureAirports.slice(0,3).map(d => `${d.label}=${d.count}`).join(' ')}`)
    console.log(`  top airlines: ${sample.airlines.slice(0,3).map(a => `${a.name}=${a.value}`).join(' ')}`)
    console.log(`  compliance: ${sample.ctotCompliance.map(c => `${c.label}=${c.count}`).join(' ')}`)
  }

  // Write
  console.log('\nWriting to MongoDB …')
  const client = new MongoClient(MONGO_URI)
  await client.connect()
  try {
    const db = client.db(DB_NAME)
    for (const t of TYPES) {
      const coll = db.collection(`gdp_${t}`)
      await coll.deleteMany({})
      if (docsByType[t].length > 0) await coll.insertMany(docsByType[t])
      console.log(`  ${DB_NAME}.gdp_${t}: ${docsByType[t].length} docs`)
    }
  } finally {
    await client.close()
  }
}

main().catch(err => { console.error(err); process.exit(1) })
