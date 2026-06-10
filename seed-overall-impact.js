// Builds the `overall_impact` MongoDB collection (powering the index page)
// from the raw CSV exports in ../backend/example-db/.
//
// Run: node seed-overall-impact.js
//
// Pipeline:
//   airspace.csv    → set of SECTOR names
//   GDP.csv         → {gdpId → {type, month}}     (type: airport|sector|waypoint)
//   GDPGDPFlight    → many-to-many link (gdpFlightId → [gdpId])
//   GDPFlight.csv   → {flightId → {types, timeSent}}
//   Flighta.csv     → stream; for matched flights capture ETOT/CTOT/ATOT/EOBT
//                     and tally flightsByMonth for the bar chart.
//
// Aggregation per (year, month):
//   programs[type]        = count(GDPs with StartTime in month, classified by type)
//   impactedFlights[type] = count(flights where EOBT in month AND type ∈ flight.types)
//   totalDelay[type]      = Σ max(0, CTOT − ETOT) over those flights
//   averageDelay[type]    = totalDelay / impactedFlights
//   delay.bars            = all flights in month (Flighta count)
//   delay.lines           = avg delay per type per month
//   leadTime              = % of impacted flights where (EOBT − GDPFlight.TimeSent) ≥ 90 min
//   compliance            = ATOT−CTOT bucketed into 6 categories

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CSV_DIR = path.join(__dirname, '..', 'backend', 'example-db')
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

// --- Streaming CSV reader (RFC 4180-ish: quoted fields with embedded newlines/commas) ---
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
        if (inQuotes && buffer[i + 1] === '"') {
          i += 2
          continue
        }
        inQuotes = !inQuotes
      } else if (c === '\n' && !inQuotes) {
        let line = buffer.slice(rowStart, i)
        if (line.endsWith('\r')) line = line.slice(0, -1)
        const fields = parseRow(line)
        if (header === null) {
          header = fields
        } else if (fields.length > 1 || fields[0] !== '') {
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
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (c === ',' && !inQuotes) {
      out.push(cur)
      cur = ''
    } else {
      cur += c
    }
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
  // CSV format: "2025-10-13 19:40:00.000"
  const t = Date.parse(s.slice(0, 19).replace(' ', 'T') + 'Z')
  return Number.isNaN(t) ? null : t
}

function delayMins(ctot, etot) {
  const c = parseDate(ctot), e = parseDate(etot)
  if (c == null || e == null) return null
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

function ymOf(dateStr) {
  if (!dateStr || dateStr.startsWith('0001-')) return null
  return dateStr.slice(0, 7) // "YYYY-MM"
}

// --- Main ETL ---
async function main() {
  // Sectors are a stable list (1N–6N, 1S–6S). We don't parse airspace.csv
  // because its Geography column contains raw binary bytes (including 0x0A)
  // that break naive line-based CSV streaming.
  const sectors = new Set(['1N','2N','3N','4N','5N','6N','1S','2S','3S','4S','5S','6S'])

  console.log('Reading GDP.csv …')
  const gdps = new Map() // gdpId → {type, month}
  for await (const row of csvRows(path.join(CSV_DIR, 'GDP.csv'))) {
    const month = ymOf(row.StartTime)
    if (!month) continue
    const type = classifyPoint(row.Point, sectors)
    if (!type) continue
    gdps.set(row.Id, { type, month })
  }
  console.log(`  ${gdps.size} regulations classified`)

  console.log('Reading GDPGDPFlight.csv …')
  const link = new Map() // gdpFlightId → [gdpId]
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPGDPFlight.csv'))) {
    if (!link.has(row.GDPFlightsId)) link.set(row.GDPFlightsId, [])
    link.get(row.GDPFlightsId).push(row.GDPsId)
  }
  console.log(`  ${link.size} link records`)

  console.log('Reading GDPFlight.csv …')
  // flightId → { types: Set, timeSent }
  const flightImpact = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPFlight.csv'))) {
    const gdpIds = link.get(row.Id) ?? []
    const types = new Set()
    for (const gid of gdpIds) {
      const g = gdps.get(gid)
      if (g) types.add(g.type)
    }
    if (types.size === 0) continue
    const existing = flightImpact.get(row.FlightId)
    if (existing) {
      for (const t of types) existing.types.add(t)
      if (row.TimeSent && (!existing.timeSent || row.TimeSent > existing.timeSent)) {
        existing.timeSent = row.TimeSent
      }
    } else {
      flightImpact.set(row.FlightId, { types, timeSent: row.TimeSent || null })
    }
  }
  console.log(`  ${flightImpact.size} impacted flights`)

  console.log('Reading Flighta.csv (this is the big one) …')
  const flightsByMonth = new Map() // YYYY-MM → count
  const captured = new Map() // flightId → {month, etot, ctot, atot, eobt, types, timeSent}
  let scanned = 0
  for await (const row of csvRows(path.join(CSV_DIR, 'Flighta.csv'))) {
    scanned++
    if (scanned % 200000 === 0) process.stdout.write(`  …${scanned.toLocaleString()} rows\r`)

    const month = ymOf(row.EOBT) || ymOf(row.DateOfFlight)
    if (month) flightsByMonth.set(month, (flightsByMonth.get(month) ?? 0) + 1)

    const impact = flightImpact.get(row.Id)
    if (impact && month) {
      captured.set(row.Id, {
        month,
        eobt: row.EOBT,
        etot: row.ETOT,
        ctot: row.CTOT,
        atot: row.ATOT,
        types: impact.types,
        timeSent: impact.timeSent,
      })
    }
  }
  console.log(`\n  ${scanned.toLocaleString()} flights scanned · ${captured.size} matched`)

  // --- Aggregate per (year, month) ---
  console.log('Aggregating …')
  const months = new Set()
  for (const g of gdps.values()) months.add(g.month)
  for (const f of captured.values()) months.add(f.month)

  const docs = []
  for (const ym of [...months].sort()) {
    const [year, month] = ym.split('-')
    const dateStr = new Date(Date.UTC(parseInt(year), parseInt(month) - 1, 25)).toISOString()

    // Programs by type
    const programs = { airport: 0, sector: 0, waypoint: 0 }
    for (const g of gdps.values()) {
      if (g.month === ym) programs[g.type]++
    }

    // Impacted flights, total delay per type (with multi-type counting)
    const impactedSets = { airport: new Set(), sector: new Set(), waypoint: new Set() }
    const totalDelay = { airport: 0, sector: 0, waypoint: 0 }

    // Lead time & compliance buckets (per flight, no multi-type)
    let longLead = 0, shortLead = 0
    const buckets = { 'Compliant': 0, 'Early': 0, 'Late': 0, 'Large Early': 0, 'Large Late': 0, 'No Info': 0 }

    for (const [fid, info] of captured) {
      if (info.month !== ym) continue

      const d = delayMins(info.ctot, info.etot) ?? 0
      for (const t of info.types) {
        impactedSets[t].add(fid)
        totalDelay[t] += d
      }

      // Lead time: EOBT − TimeSent
      const eobt = parseDate(info.eobt)
      const sent = parseDate(info.timeSent)
      if (eobt != null && sent != null) {
        const lt = (eobt - sent) / 60000
        if (lt >= 90) longLead++; else shortLead++
      }

      buckets[complianceBucket(info.ctot, info.atot)]++
    }

    const impactedFlights = {
      airport: impactedSets.airport.size,
      sector: impactedSets.sector.size,
      waypoint: impactedSets.waypoint.size,
    }
    const averageDelay = {
      airport: impactedFlights.airport > 0 ? +(totalDelay.airport / impactedFlights.airport).toFixed(2) : 0,
      sector: impactedFlights.sector > 0 ? +(totalDelay.sector / impactedFlights.sector).toFixed(2) : 0,
      waypoint: impactedFlights.waypoint > 0 ? +(totalDelay.waypoint / impactedFlights.waypoint).toFixed(2) : 0,
    }
    const totalDelayInt = {
      airport: Math.round(totalDelay.airport),
      sector: Math.round(totalDelay.sector),
      waypoint: Math.round(totalDelay.waypoint),
    }

    // Lead time percentages
    const ltTotal = longLead + shortLead
    const longPct = ltTotal > 0 ? +(longLead / ltTotal * 100).toFixed(2) : 0
    const shortPct = ltTotal > 0 ? +(100 - longPct).toFixed(2) : 0

    // Compliance percentages
    const compTotal = Object.values(buckets).reduce((a, b) => a + b, 0)
    const compMonthly = ['Compliant', 'Early', 'Late', 'Large Early', 'Large Late', 'No Info']
      .map(type => ({
        date: dateStr,
        type,
        value: compTotal > 0 ? +(buckets[type] / compTotal * 100).toFixed(2) : 0,
      }))
    const compOverall = ['Compliant', 'Early', 'Late', 'Large Early', 'Large Late', 'No Info']
      .map(type => ({
        type,
        value: compTotal > 0 ? +(buckets[type] / compTotal * 100).toFixed(2) : 0,
        count: buckets[type].toLocaleString(),
      }))

    docs.push({
      year,
      month,
      kpi: {
        programs,
        impactedFlights,
        averageDelay,
        totalDelay: totalDelayInt,
      },
      leadTime: {
        monthly: [
          { date: dateStr, type: 'Long Lead', value: longPct },
          { date: dateStr, type: 'Short Lead', value: shortPct },
        ],
        overall: [
          { type: 'Long Lead', value: longPct, count: longLead.toLocaleString() },
          { type: 'Short Lead', value: shortPct, count: shortLead.toLocaleString() },
        ],
      },
      delay: {
        bars: [
          { date: dateStr, value: flightsByMonth.get(ym) ?? 0 },
        ],
        lines: [
          { date: dateStr, type: 'Airport', delay: averageDelay.airport },
          { date: dateStr, type: 'Sector', delay: averageDelay.sector },
          { date: dateStr, type: 'Waypoint', delay: averageDelay.waypoint },
        ],
      },
      compliance: {
        monthly: compMonthly,
        overall: compOverall,
      },
    })
  }

  console.log(`Built ${docs.length} monthly documents`)
  console.table(docs.map(d => ({
    ym: `${d.year}-${d.month}`,
    prog_air: d.kpi.programs.airport,
    prog_sec: d.kpi.programs.sector,
    prog_wp: d.kpi.programs.waypoint,
    flights: d.kpi.impactedFlights.airport + d.kpi.impactedFlights.sector + d.kpi.impactedFlights.waypoint,
    avgDelay_air: d.kpi.averageDelay.airport,
    long_lead_pct: d.leadTime.overall[0].value,
    compliant_pct: d.compliance.overall[0].value,
    bar_flights: d.delay.bars[0].value,
  })))

  console.log('Writing to MongoDB …')
  const client = new MongoClient(MONGO_URI)
  await client.connect()
  try {
    const coll = client.db(DB_NAME).collection('overall_impact')
    await coll.deleteMany({})
    if (docs.length > 0) await coll.insertMany(docs)
    console.log(`  inserted ${docs.length} documents into ${DB_NAME}.overall_impact`)
  } finally {
    await client.close()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
