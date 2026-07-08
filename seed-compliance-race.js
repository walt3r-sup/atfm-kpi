// Seeds the `compliance_race` collection from the real CMCP export.
//
// Each flight in ATFAS2-Monthly-Query-CMCP-*.csv carries an ATOT_CTOT_DIFF
// (actual take-off minus assigned CTOT, in minutes). A flight is CTOT-compliant
// when that difference falls inside the standard window [-5, +10] min.
//
// We roll the flights up per calendar day per airline so the front-end can
// replay a "line-chart race": for any selected date range it accumulates the
// daily counts into a cumulative compliance-% curve for each carrier.
//
// Doc shape (one per day):
//   { date: 'YYYY-MM-DD', carriers: [ { code, flights, compliant } ] }
//
//   node seed-compliance-race.js

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CSV_DIR = path.join(__dirname, '..', 'backend', 'export-csv')
const CSV_FILE = 'ATFAS2-Monthly-Query-CMCP-2026-05.csv'
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

// CTOT tolerance window (minutes): early up to 5, late up to 10.
const WINDOW_EARLY = -5
const WINDOW_LATE = 10

// --- Streaming CSV reader (RFC 4180-ish), same helper used by seed-atfm.js ---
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

async function run() {
  const client = new MongoClient(MONGO_URI)
  try {
    await client.connect()
    const db = client.db(DB_NAME)
    const collection = db.collection('compliance_race')
    await collection.deleteMany({})

    // date -> code -> { flights, compliant }
    const byDate = new Map()

    let considered = 0
    for await (const row of csvRows(path.join(CSV_DIR, CSV_FILE))) {
      const code = (row.AIRLINE || '').trim()
      const ctot = (row.CTOT || '').trim()
      const progDate = (row.prog_date || '').slice(0, 10)
      const diffRaw = (row.ATOT_CTOT_DIFF || '').trim()
      // Only flights that actually received a CTOT can be graded for compliance.
      if (!code || !ctot || !progDate || diffRaw === '') continue
      const diff = Number(diffRaw)
      if (!Number.isFinite(diff)) continue

      considered++
      if (!byDate.has(progDate)) byDate.set(progDate, new Map())
      const perCode = byDate.get(progDate)
      const acc = perCode.get(code) ?? { flights: 0, compliant: 0 }
      acc.flights += 1
      if (diff >= WINDOW_EARLY && diff <= WINDOW_LATE) acc.compliant += 1
      perCode.set(code, acc)
    }

    const docs = Array.from(byDate.keys())
      .sort()
      .map(date => ({
        date,
        carriers: Array.from(byDate.get(date).entries())
          .map(([code, v]) => ({ code, flights: v.flights, compliant: v.compliant }))
          .sort((a, b) => b.flights - a.flights),
      }))

    const result = await collection.insertMany(docs)
    const totalFlights = docs.reduce((s, d) => s + d.carriers.reduce((a, c) => a + c.flights, 0), 0)
    console.log(
      `compliance_race: ${result.insertedCount} day-documents inserted ` +
      `(${considered} graded flights, ${totalFlights} rolled up, ` +
      `${docs[0]?.date} → ${docs[docs.length - 1]?.date}).`
    )
  } finally {
    await client.close()
  }
}

run().catch(err => { console.error(err); process.exit(1) })