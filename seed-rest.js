// Builds the remaining 9 MongoDB collections from raw CSVs in one Flighta pass:
//   departure_airport · location_specific_stats · program_specific
//   compliance_window · compliance_comparison · domestic_compliance
//   ctot_revision · fpl_lead_time · airborne_delay
//
// Run: node seed-rest.js

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CSV_DIR = path.join(__dirname, '..', 'backend', 'example-db')
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

const SECTORS = new Set(['1N','2N','3N','4N','5N','6N','1S','2S','3S','4S','5S','6S'])
const TOP_AIRLINES = 12
const TOP_AIRPORTS = 6
const TOP_LATE = 7

const PALETTE = ['#76b7b2','#59a14f','#4e79a7','#e15759','#f48c36','#bab0ac','#edc948','#b07aa1','#a5eafe','#ffb783','#ffdad6','#e1e3e4']
const OTHERS_COLOR = '#9ca3af'
const CARRIER_PALETTE = ['#4a7a9e','#e3c148','#a37c62','#ea5d63','#fc9cb0','#a876a1','#7aa6c2','#82B1B1','#A876A1','#c8e6c9','#ffb783','#d4869c']

// --- Streaming CSV reader ---
async function* csvRows(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf8', highWaterMark: 256 * 1024 })
  let buffer = ''; let header = null
  for await (const chunk of stream) {
    buffer += chunk
    let rowStart = 0, i = 0, inQuotes = false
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
  const out = []; let cur = '', inQuotes = false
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
function parseEET(s) {
  // "04:01:00" → minutes
  if (!s) return null
  const m = /^(\d{1,2}):(\d{2}):(\d{2})/.exec(s)
  if (!m) return null
  return parseInt(m[1]) * 60 + parseInt(m[2]) + parseInt(m[3]) / 60
}
function ymOf(s) {
  if (!s || s.startsWith('0001-')) return null
  return s.slice(0, 7)
}
function dayOf(s) {
  if (!s || s.startsWith('0001-')) return null
  return s.slice(0, 10)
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
    if (c >= 'A' && c <= 'Z') prefix += c; else break
  }
  return prefix.length === 3 ? prefix : null
}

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
  console.log('Reading GDP.csv …')
  // gdpId → { type, point, cause, designator, startTime, daysActive }
  const gdps = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDP.csv'))) {
    const type = classifyPoint(row.Point)
    if (!type) continue
    // Build a human-readable program id: "<Point>-<MMDD>" e.g. "VTBS-1014"
    const date = (row.StartTime || '').slice(5, 10).replace('-', '')
    gdps.set(row.Id, {
      id: row.Id,
      type,
      point: row.Point,
      cause: (row.Regcause || '').trim() || 'Unknown',
      designator: `${row.Point}-${date}`,
      // REGUL is the real regulation code (e.g. VTBD05FEB01). Fall back to the
      // synthesized designator when it's empty.
      regul: (row.Regul || '').trim() || `${row.Point}-${date}`,
      startTime: row.StartTime,
      startMonth: ymOf(row.StartTime),
      startDay: dayOf(row.StartTime),
    })
  }

  console.log('Reading GDPGDPFlight.csv …')
  const link = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPGDPFlight.csv'))) {
    if (!link.has(row.GDPFlightsId)) link.set(row.GDPFlightsId, [])
    link.get(row.GDPFlightsId).push(row.GDPsId)
  }

  console.log('Reading GDPFlight.csv …')
  // flightId → { gdps: Set<gdpId>, ctot, ctotSaved, revised, points: Map<point,type>, causes: Set, types: Set }
  const flightImpact = new Map()
  for await (const row of csvRows(path.join(CSV_DIR, 'GDPFlight.csv'))) {
    const gdpIds = link.get(row.Id) ?? []
    if (gdpIds.length === 0) continue
    let entry = flightImpact.get(row.FlightId)
    if (!entry) {
      entry = {
        gdps: new Set(),
        points: new Map(),
        types: new Set(),
        causes: new Set(),
        ctot: row.CTOT,
        ctotSaved: row.CTOTSaved,
      }
      flightImpact.set(row.FlightId, entry)
    } else {
      // Prefer the most recent CTOT/CTOTSaved (later GDPFlight wins)
      if (row.CTOT) entry.ctot = row.CTOT
      if (row.CTOTSaved) entry.ctotSaved = row.CTOTSaved
    }
    for (const gid of gdpIds) {
      const g = gdps.get(gid)
      if (!g) continue
      entry.gdps.add(gid)
      entry.points.set(g.point, g.type)
      entry.types.add(g.type)
      entry.causes.add(g.cause)
    }
  }
  console.log(`  ${flightImpact.size} impacted flights`)

  console.log('Reading Flighta.csv (streaming) …')
  // Per-month all-flight aggregates (for fpl_lead_time totalFlights, location_specific_stats monthlyTrend)
  const allByMonth = new Map() // ym → { flights, lateFPL: Map<airline, count>, lateAero: Map<airport, count>, leadStatus: {acceptable, late, null} }
  const captured = new Map() // flightId → row of interest

  let scanned = 0
  for await (const row of csvRows(path.join(CSV_DIR, 'Flighta.csv'))) {
    scanned++
    if (scanned % 200000 === 0) process.stdout.write(`  …${scanned.toLocaleString()} rows\r`)

    const month = ymOf(row.EOBT) || ymOf(row.DateOfFlight)
    if (!month) continue

    // --- ALL-flight aggregate for fpl_lead_time ---
    let bucket = allByMonth.get(month)
    if (!bucket) {
      bucket = { flights: 0, acceptable: 0, late: 0, nullFiling: 0,
                 lateAirlines: new Map(), lateAerodromes: new Map() }
      allByMonth.set(month, bucket)
    }
    bucket.flights++

    const filing = parseDate(row.TimeFiling)
    const eobt = parseDate(row.EOBT)
    if (filing != null && eobt != null) {
      const leadMin = (eobt - filing) / 60000
      if (leadMin >= 180) bucket.acceptable++
      else {
        bucket.late++
        const air = airlineFromCallsign(row.Callsign)
        if (air) bucket.lateAirlines.set(air, (bucket.lateAirlines.get(air) ?? 0) + 1)
        if (row.AirportDeparture) bucket.lateAerodromes.set(row.AirportDeparture, (bucket.lateAerodromes.get(row.AirportDeparture) ?? 0) + 1)
      }
    } else {
      bucket.nullFiling++
    }

    // --- Per-impacted-flight capture ---
    const impact = flightImpact.get(row.Id)
    if (!impact) continue

    captured.set(row.Id, {
      month,
      dep: row.AirportDeparture || 'UNK',
      airline: airlineFromCallsign(row.Callsign) ?? 'UNK',
      delay: delayMins(row.CTOT, row.ETOT),
      bucket: complianceBucket(impact.ctot || row.CTOT, row.ATOT),
      eobt: row.EOBT,
      etot: row.ETOT,
      ctot: impact.ctot || row.CTOT,
      ctotSaved: impact.ctotSaved,
      atot: row.ATOT,
      aldt: row.ALDT,
      eetMin: parseEET(row.EET),
      types: impact.types,
      points: impact.points,
      causes: impact.causes,
      gdpIds: impact.gdps,
    })
  }
  console.log(`\n  ${scanned.toLocaleString()} scanned · ${captured.size} matched`)

  // --- Build aggregates per (year, month) ---
  console.log('Aggregating …')
  const monthsSet = new Set()
  for (const c of captured.values()) monthsSet.add(c.month)
  for (const m of allByMonth.keys()) monthsSet.add(m)
  const months = [...monthsSet].sort()

  // GDP per-month aggregate maps: ym → (point → {daysActive: Set, programCount})
  const locDays = new Map()        // ym → Map<point, Set<day>>
  const locPrograms = new Map()    // ym → Map<point, count>
  for (const g of gdps.values()) {
    if (!g.startMonth) continue
    if (!locDays.has(g.startMonth)) {
      locDays.set(g.startMonth, new Map())
      locPrograms.set(g.startMonth, new Map())
    }
    const dMap = locDays.get(g.startMonth)
    const pMap = locPrograms.get(g.startMonth)
    if (!dMap.has(g.point)) dMap.set(g.point, new Set())
    if (g.startDay) dMap.get(g.point).add(g.startDay)
    pMap.set(g.point, (pMap.get(g.point) ?? 0) + 1)
  }

  // Output buckets
  const docs = {
    departure_airport: [],
    location_specific_stats: [],
    program_specific: [],
    compliance_window: [],
    compliance_comparison: [],
    domestic_compliance: [],
    ctot_revision: [],
    fpl_lead_time: [],
    airborne_delay: [],
  }

  // Constants used by some collections
  const LOC_STATS_METRICS = [
    { key: 'daysActivated',     label: 'Days Activated (days)' },
    { key: 'programsActivated', label: 'Programs Activated (rounds)' },
    { key: 'flightCount',       label: 'Flight Count (flights)' },
    { key: 'avgDelay',          label: 'Avg. Assigned ATFM Delay (min)' },
    { key: 'maxDelay',          label: 'Max Assigned ATFM Delay (min)' },
    { key: 'totalDelay',        label: 'Total Assigned ATFM Delays (mins)' },
    { key: 'finalDla',          label: 'Final DLA' },
  ]
  const DELAY_CATEGORIES = [
    { key: 'compliant',  label: 'Compliant',   color: '#4caf50' },
    { key: 'largeEarly', label: 'Large Early', color: '#e67e22' },
    { key: 'early',      label: 'Early',       color: '#f1c40f' },
    { key: 'late',       label: 'Late',        color: '#e74c3c' },
    { key: 'largeLate',  label: 'Large Late',  color: '#9b59b6' },
  ]
  const BIN_CENTERS = Array.from({ length: 20 }, (_, i) => -65 + i * 10)
  const FPL_AERO_PALETTE = PALETTE

  for (const ym of months) {
    const [year, month] = ym.split('-')

    // Filter to flights with EOBT in this month
    const flightsThisMonth = [...captured.entries()].filter(([, c]) => c.month === ym)

    // -------- departure_airport --------
    const dep = {
      airport:  { flights: 0, delay: 0, bucket: { Compliant: 0, Early: 0, Late: 0, 'No Info': 0 } },
      sector:   { flights: 0, delay: 0, bucket: { Compliant: 0, Early: 0, Late: 0, 'No Info': 0 } },
      waypoint: { flights: 0, delay: 0, bucket: { Compliant: 0, Early: 0, Late: 0, 'No Info': 0 } },
    }
    const airlineGlobal = new Map()

    for (const [, c] of flightsThisMonth) {
      // 4-way compliance for the page (page expects 4 buckets, not 6)
      let b4 = c.bucket
      if (b4 === 'Large Early') b4 = 'Early'
      if (b4 === 'Large Late') b4 = 'Late'

      for (const t of c.types) {
        dep[t].flights++
        dep[t].delay += c.delay
        dep[t].bucket[b4]++
      }
      airlineGlobal.set(c.airline, (airlineGlobal.get(c.airline) ?? 0) + 1)
    }

    const byGdpType = {}
    for (const t of ['airport','sector','waypoint']) {
      const d = dep[t]
      const total = d.flights
      const pct = k => total > 0 ? +(d.bucket[k] / total * 100).toFixed(2) : 0
      byGdpType[t] = {
        flights: d.flights,
        avgDelay: d.flights > 0 ? +(d.delay / d.flights).toFixed(2) : 0,
        compliance: {
          compliant: pct('Compliant'),
          early: pct('Early'),
          late: pct('Late'),
          noInfo: pct('No Info'),
        },
      }
    }
    const airlineRanked = topNWithOthers(airlineGlobal, TOP_AIRLINES)
    const airlineTotal = airlineRanked.reduce((s, e) => s + e.value, 0)
    docs.departure_airport.push({
      year, month, byGdpType,
      airlines: airlineRanked.map(e => ({
        name: e.key, value: e.value,
        percent: airlineTotal > 0 ? +(e.value / airlineTotal * 100).toFixed(2) : 0,
      })),
    })

    // -------- location_specific_stats --------
    // Per-point flight count, avg/max/total assigned delay + final (realized) DLA
    const locFlights = new Map() // point → Set<flightId>
    const locDelay = new Map()   // Σ assigned delay = max(0, CTOT−ETOT)
    const locMax = new Map()
    const locFinal = new Map()   // Σ final/realized DLA = max(0, ATOT−ETOT)
    for (const [fid, c] of flightsThisMonth) {
      const finalDelay = delayMins(c.atot, c.etot)
      for (const [point] of c.points) {
        if (!locFlights.has(point)) {
          locFlights.set(point, new Set())
          locDelay.set(point, 0)
          locMax.set(point, 0)
          locFinal.set(point, 0)
        }
        locFlights.get(point).add(fid)
        locDelay.set(point, locDelay.get(point) + c.delay)
        locFinal.set(point, locFinal.get(point) + finalDelay)
        if (c.delay > locMax.get(point)) locMax.set(point, c.delay)
      }
    }

    const stats = {}
    const dayMap = locDays.get(ym) ?? new Map()
    const progMap = locPrograms.get(ym) ?? new Map()
    const allPoints = new Set([...locFlights.keys(), ...dayMap.keys()])
    for (const p of allPoints) {
      const flights = locFlights.get(p)?.size ?? 0
      const total = locDelay.get(p) ?? 0
      stats[p] = {
        daysActivated: dayMap.get(p)?.size ?? 0,
        programsActivated: progMap.get(p) ?? 0,
        flightCount: flights || null,
        avgDelay: flights > 0 ? Math.round(total / flights) : null,
        maxDelay: flights > 0 ? Math.round(locMax.get(p) ?? 0) : null,
        totalDelay: flights > 0 ? Math.round(total) : null,
        finalDla: flights > 0 ? Math.round(locFinal.get(p) ?? 0) : null,
      }
    }

    // airlines + depAirports across all impacted flights this month
    const depMap = new Map()
    for (const [, c] of flightsThisMonth) {
      depMap.set(c.dep, (depMap.get(c.dep) ?? 0) + 1)
    }
    const depRanked = topNWithOthers(depMap, TOP_AIRPORTS)
    const depTotal = depRanked.reduce((s, e) => s + e.value, 0)
    const locAirlines = topNWithOthers(airlineGlobal, TOP_AIRLINES)
    const locAirlinesTotal = locAirlines.reduce((s, e) => s + e.value, 0)

    // monthlyTrend (this month's overall numbers)
    const monthIdx = parseInt(month, 10) - 1
    const totalFlightsM = flightsThisMonth.length
    const totalDelayM = flightsThisMonth.reduce((s, [, c]) => s + c.delay, 0)
    docs.location_specific_stats.push({
      year, month,
      metrics: LOC_STATS_METRICS,
      stats,
      airlines: locAirlines.map(e => ({
        name: e.key, value: e.value,
        percent: locAirlinesTotal > 0 ? +(e.value / locAirlinesTotal * 100).toFixed(2) : 0,
      })),
      depAirports: depRanked.map(e => ({
        label: e.key, color: e.color, count: e.value,
        percent: depTotal > 0 ? +(e.value / depTotal * 100).toFixed(2) : 0,
      })),
      monthlyTrend: {
        monthIdx,
        flightCount: totalFlightsM,
        avgDelay: totalFlightsM > 0 ? +(totalDelayM / totalFlightsM).toFixed(2) : 0,
      },
    })

    // -------- program_specific --------
    // Group impacted flights by GDP id
    // Group by REGUL (merging GDPs that share a regulation code).
    const programData = new Map() // regul → {type, cause, point, flights:Set, …}
    for (const [fid, c] of flightsThisMonth) {
      for (const gid of c.gdpIds) {
        const g = gdps.get(gid)
        if (!g) continue
        const progKey = g.regul
        let p = programData.get(progKey)
        if (!p) {
          p = {
            regul: g.regul,
            type: g.type,
            cause: g.cause,
            point: g.point,
            flights: new Set(),
            delaysSum: 0,
            delayMax: 0,
            airlines: new Map(),
            aerodromes: new Map(),
            compliance: { compliant: 0, largeEarly: 0, early: 0, late: 0, largeLate: 0, noInfo: 0 },
            airborneSum: { compliant: 0, largeEarly: 0, early: 0, late: 0, largeLate: 0 },
            airborneCount: { compliant: 0, largeEarly: 0, early: 0, late: 0, largeLate: 0 },
            leadLong: 0, leadShort: 0,
          }
          programData.set(progKey, p)
        }
        if (!p.flights.has(fid)) {
          p.flights.add(fid)
          p.delaysSum += c.delay
          if (c.delay > p.delayMax) p.delayMax = c.delay
          p.airlines.set(c.airline, (p.airlines.get(c.airline) ?? 0) + 1)
          p.aerodromes.set(c.dep, (p.aerodromes.get(c.dep) ?? 0) + 1)
          // 5-way compliance + No Info
          const key = { 'Compliant': 'compliant', 'Large Early': 'largeEarly', 'Early': 'early',
                        'Late': 'late', 'Large Late': 'largeLate', 'No Info': 'noInfo' }[c.bucket]
          p.compliance[key]++
          // Airborne delay = max(0, (ALDT-ATOT) - EET) for non-NoInfo flights
          if (key !== 'noInfo') {
            const atot = parseDate(c.atot), aldt = parseDate(c.aldt)
            if (atot != null && aldt != null && c.eetMin != null) {
              const actualMin = (aldt - atot) / 60000
              const airborne = Math.max(0, actualMin - c.eetMin)
              p.airborneSum[key] += airborne
              p.airborneCount[key]++
            }
          }
          // Lead time using EOBT - TimeFiling? No, here it's CTOT lead = TimeSent - EOBT (the donut on this page is "long vs short CTOT lead time").
          // We don't have TimeSent reliably; approximate using same threshold as overall page (use a constant placeholder)
          // For now, leave 50/50 if not measurable
        }
      }
    }

    const programs = []
    for (const [, p] of programData) {
      const flightCount = p.flights.size
      if (flightCount === 0) continue

      // Compliance percentages
      const total = Object.values(p.compliance).reduce((a, b) => a + b, 0)
      const pct = k => total > 0 ? +(p.compliance[k] / total * 100).toFixed(2) : 0
      const compliance = {
        compliant: pct('compliant'),
        largeEarly: pct('largeEarly'),
        early: pct('early'),
        late: pct('late'),
        largeLate: pct('largeLate'),
      }
      const airborneDelay = {}
      for (const k of ['compliant','largeEarly','early','late','largeLate']) {
        airborneDelay[k] = p.airborneCount[k] > 0
          ? +(p.airborneSum[k] / p.airborneCount[k]).toFixed(3)
          : 0
      }

      // Top airlines for this program
      const aRanked = topNWithOthers(p.airlines, 6)
      const aTotal = aRanked.reduce((s, e) => s + e.value, 0)
      const airlines = aRanked.map(e => ({
        name: e.key, value: e.value,
        percent: aTotal > 0 ? +(e.value / aTotal * 100).toFixed(2) : 0,
      }))
      const aero = [...p.aerodromes.entries()].sort((a,b)=>b[1]-a[1]).slice(0, 5)
      const aerodromes = aero.map(([code, count]) => ({ code, count }))

      programs.push({
        id: p.regul,
        type: p.type,
        cause: p.cause,
        summary: {
          flights: flightCount,
          totalDelay: Math.round(p.delaysSum),
          avgDelay: flightCount > 0 ? Math.round(p.delaysSum / flightCount) : 0,
          maxDelay: Math.round(p.delayMax),
        },
        airlines,
        aerodromes,
        leadTime: { longLead: 50, shortLead: 50 }, // see note in seed-overall-impact about TimeSent sparsity
        compliance,
        airborneDelay,
      })
    }
    docs.program_specific.push({
      year, month, programs, delayCategories: DELAY_CATEGORIES,
    })

    // -------- compliance_window --------
    // Store a histogram of (ATOT − CTOT) deltas per GDP type so the page can
    // re-bucket compliant/early/late as the user drags the window sliders.
    // hist index i ↔ delta (i + CW_MIN) minutes, clamped to [CW_MIN, CW_MAX].
    const CW_MIN = -60, CW_MAX = 60
    const CW_BINS = CW_MAX - CW_MIN + 1
    const cwTypes = ['all', 'airport', 'sector', 'waypoint']
    const cw = {}
    for (const t of cwTypes) cw[t] = { hist: new Array(CW_BINS).fill(0), noInfo: 0 }

    const bump = (t, delta, hasAtot) => {
      if (!hasAtot) { cw[t].noInfo++; return }
      let d = Math.round(delta)
      if (d < CW_MIN) d = CW_MIN
      if (d > CW_MAX) d = CW_MAX
      cw[t].hist[d - CW_MIN]++
    }

    for (const [, c] of flightsThisMonth) {
      const ctot = parseDate(c.ctot), atot = parseDate(c.atot)
      const hasAtot = ctot != null && atot != null
      const delta = hasAtot ? (atot - ctot) / 60000 : 0
      bump('all', delta, hasAtot)
      for (const t of c.types) bump(t, delta, hasAtot)
    }

    const cwByType = {}
    for (const t of cwTypes) {
      const total = cw[t].hist.reduce((a, b) => a + b, 0) + cw[t].noInfo
      cwByType[t] = { hist: cw[t].hist, noInfo: cw[t].noInfo, total }
    }
    docs.compliance_window.push({
      year, month,
      histMin: CW_MIN,
      byType: cwByType,
    })

    // -------- compliance_comparison --------
    const carrierComp = new Map() // airline → {flights, compliant}
    for (const [, c] of flightsThisMonth) {
      let cur = carrierComp.get(c.airline) ?? { flights: 0, compliant: 0 }
      cur.flights++
      if (c.bucket === 'Compliant') cur.compliant++
      carrierComp.set(c.airline, cur)
    }
    const carriers = [...carrierComp.entries()]
      .sort((a, b) => b[1].flights - a[1].flights)
      .slice(0, TOP_AIRLINES)
      .map(([code, v], i) => ({
        code, color: CARRIER_PALETTE[i % CARRIER_PALETTE.length],
        values: {
          compliance: v.flights > 0 ? +(v.compliant / v.flights * 100).toFixed(2) : 0,
          flights: v.flights,
          compliantFlights: v.compliant,
        },
      }))
    if (carriers.length > 0) docs.compliance_comparison.push({ year, month, carriers })

    // -------- domestic_compliance --------
    // Group by departure airport (Thai VT* airports only)
    const centerMap = new Map() // dep → {flights, compliant}
    for (const [, c] of flightsThisMonth) {
      if (!c.dep.startsWith('VT')) continue
      let cur = centerMap.get(c.dep) ?? { flights: 0, compliant: 0 }
      cur.flights++
      if (c.bucket === 'Compliant') cur.compliant++
      centerMap.set(c.dep, cur)
    }
    const centers = [...centerMap.entries()]
      .sort((a, b) => b[1].flights - a[1].flights)
      .map(([code, v], i) => ({
        code, color: PALETTE[i % PALETTE.length],
        values: {
          compliance: v.flights > 0 ? +(v.compliant / v.flights * 100).toFixed(2) : 0,
          flights: v.flights,
          compliantFlights: v.compliant,
        },
      }))
    if (centers.length > 0) docs.domestic_compliance.push({ year, month, centers })

    // -------- ctot_revision --------
    // A flight is "revised" if CTOTSaved is non-empty and differs from CTOT
    let revised = 0, revTotal = 0
    const carrierRev = new Map() // airline → {flights, revised}
    const histCounts = new Map() // bin center → count
    for (const c0 of BIN_CENTERS) histCounts.set(c0, 0)

    for (const [, c] of flightsThisMonth) {
      const ctot = parseDate(c.ctot)
      const saved = parseDate(c.ctotSaved)
      if (ctot == null) continue
      revTotal++
      let cur = carrierRev.get(c.airline) ?? { flights: 0, revised: 0 }
      cur.flights++
      if (saved != null && saved !== ctot) {
        revised++
        cur.revised++
        const diffMin = (ctot - saved) / 60000
        // Find nearest bin center
        let best = BIN_CENTERS[0], bestDist = Infinity
        for (const ctr of BIN_CENTERS) {
          const d = Math.abs(diffMin - ctr)
          if (d < bestDist) { bestDist = d; best = ctr }
        }
        histCounts.set(best, histCounts.get(best) + 1)
      }
      carrierRev.set(c.airline, cur)
    }
    const monthlyRevisionPct = revTotal > 0 ? +(revised / revTotal * 100).toFixed(2) : 0
    const revCarriers = [...carrierRev.entries()]
      .sort((a, b) => b[1].flights - a[1].flights)
      .slice(0, TOP_AIRLINES)
      .map(([code, v]) => ({
        code,
        revisedPct: v.flights > 0 ? +(v.revised / v.flights * 100).toFixed(2) : 0,
        flights: v.flights,
      }))
    const histogram = BIN_CENTERS.map(c => ({ center: c, count: histCounts.get(c) ?? 0 }))
    docs.ctot_revision.push({
      year, month, monthlyRevisionPct, monthlyFlights: revTotal,
      carriers: revCarriers, histogram,
    })

    // -------- fpl_lead_time --------
    const fpl = allByMonth.get(ym)
    if (fpl) {
      const total = fpl.flights
      const acceptablePct = total > 0 ? +(fpl.acceptable / total * 100).toFixed(2) : 0
      const latePct = total > 0 ? +(fpl.late / total * 100).toFixed(2) : 0
      const nullPct = total > 0 ? +(fpl.nullFiling / total * 100).toFixed(2) : 0
      const lateAirlines = [...fpl.lateAirlines.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, TOP_LATE)
        .map(([code, count]) => ({ code, count }))
      const lateAerodromes = [...fpl.lateAerodromes.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, TOP_LATE)
        .map(([code, count]) => ({ code, count }))
      docs.fpl_lead_time.push({
        year, month,
        leadStatus: {
          acceptable: acceptablePct,
          late: latePct,
          null: nullPct,
          totalFlights: total,
        },
        lateAirlines,
        lateAerodromes,
      })
    }

    // -------- airborne_delay --------
    // Airborne delay = max(0, (ALDT−ATOT) − EET), per compliance category,
    // broken down by GDP type so the page can filter (All / Airport / Sector / Waypoint).
    const AIRBORNE_LABELS = [
      { key: 'compliant',   label: 'Compliant',   color: '#4CAF50' },
      { key: 'early',       label: 'Early',       color: '#FFC107' },
      { key: 'late',        label: 'Late',        color: '#F44336' },
      { key: 'large-early', label: 'Large Early', color: '#FF9800' },
      { key: 'large-late',  label: 'Large Late',  color: '#9C27B0' },
    ]
    const keyMap = {
      'Compliant': 'compliant',
      'Early': 'early',
      'Late': 'late',
      'Large Early': 'large-early',
      'Large Late': 'large-late',
    }
    const AD_TYPES = ['all', 'airport', 'sector', 'waypoint']
    const adSum = {}, adCnt = {}
    for (const t of AD_TYPES) {
      adSum[t] = { compliant: 0, early: 0, late: 0, 'large-early': 0, 'large-late': 0 }
      adCnt[t] = { compliant: 0, early: 0, late: 0, 'large-early': 0, 'large-late': 0 }
    }
    for (const [, c] of flightsThisMonth) {
      const k = keyMap[c.bucket]
      if (!k) continue
      const atot = parseDate(c.atot), aldt = parseDate(c.aldt)
      if (atot == null || aldt == null || c.eetMin == null) continue
      const airborne = Math.max(0, (aldt - atot) / 60000 - c.eetMin)
      adSum.all[k] += airborne; adCnt.all[k]++
      for (const t of c.types) { adSum[t][k] += airborne; adCnt[t][k]++ }
    }
    const mkCats = (t) => AIRBORNE_LABELS.map(({ key, label, color }) => ({
      key, label, color,
      avgDelay: adCnt[t][key] > 0 ? +(adSum[t][key] / adCnt[t][key]).toFixed(3) : 0,
    }))
    docs.airborne_delay.push({
      year, month,
      byType: { all: mkCats('all'), airport: mkCats('airport'), sector: mkCats('sector'), waypoint: mkCats('waypoint') },
    })
  }

  // --- Write all ---
  console.log('\nDoc counts:')
  for (const [name, arr] of Object.entries(docs)) console.log(`  ${name}: ${arr.length}`)

  console.log('\nSanity (2026-04 sample):')
  for (const name of Object.keys(docs)) {
    const d = docs[name].find(x => x.year === '2026' && x.month === '04')
    if (!d) continue
    console.log(`  ${name}: keys = [${Object.keys(d).filter(k=>k!=='year'&&k!=='month').join(', ')}]`)
  }

  console.log('\nWriting to MongoDB …')
  const client = new MongoClient(MONGO_URI)
  await client.connect()
  try {
    const db = client.db(DB_NAME)
    for (const [name, arr] of Object.entries(docs)) {
      await db.collection(name).deleteMany({})
      if (arr.length > 0) await db.collection(name).insertMany(arr)
      console.log(`  ${DB_NAME}.${name}: ${arr.length}`)
    }
  } finally {
    await client.close()
  }
}

main().catch(err => { console.error(err); process.exit(1) })
