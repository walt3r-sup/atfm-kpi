// Seeds `ctot_revision_requests` from CTOT_Dashboard.html.
//
// That HTML is a 1 MB Plotly export of the "CTOT Revision Request Dashboard"
// (Jan–May 2026 OBT request/cancel/confirm event log). The underlying event log
// is not in the repo's export CSVs, so we treat the HTML as the source of truth:
// this script parses every Plotly.newPlot(...) payload, decodes Plotly's binary
// typed-array encoding, pre-aggregates the two heavy charts (EOBT-shift histogram
// and per-airline box plots) so no raw per-event arrays are stored, and writes a
// single snapshot document the app renders natively (SVG + d3).
//
//   node seed-ctot-revision-requests.js

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { MongoClient } from 'mongodb'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const HTML_FILE = path.join(__dirname, 'CTOT_Dashboard.html')
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017'
const DB_NAME = 'atfm_kpi'

const html = fs.readFileSync(HTML_FILE, 'utf8')

// ── Plotly payload parsing ───────────────────────────────────────────────────
function matchBracket(s, start) {
  const open = s[start]
  let depth = 0, inStr = false, esc = false
  for (let i = start; i < s.length; i++) {
    const c = s[i]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
    } else if (c === '"') inStr = true
    else if (c === '[' || c === '{') depth++
    else if (c === ']' || c === '}') { depth--; if (depth === 0) return i }
    void open
  }
  return -1
}

// Plotly encodes numeric arrays as { dtype, bdata: <base64 little-endian> }.
const READERS = {
  i1: [1, (b, o) => b.readInt8(o)],
  u1: [1, (b, o) => b.readUInt8(o)],
  i2: [2, (b, o) => b.readInt16LE(o)],
  u2: [2, (b, o) => b.readUInt16LE(o)],
  i4: [4, (b, o) => b.readInt32LE(o)],
  u4: [4, (b, o) => b.readUInt32LE(o)],
  f4: [4, (b, o) => b.readFloatLE(o)],
  f8: [8, (b, o) => b.readDoubleLE(o)],
}
function decode(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && 'bdata' in v && 'dtype' in v) {
    const [sz, read] = READERS[v.dtype]
    const buf = Buffer.from(v.bdata, 'base64')
    const out = []
    for (let o = 0; o + sz <= buf.length; o += sz) out.push(read(buf, o))
    return out
  }
  if (Array.isArray(v)) return v.map(decode)
  return v
}

function parseCharts() {
  const charts = []
  let idx = 0
  while (true) {
    const p = html.indexOf('Plotly.newPlot(', idx)
    if (p < 0) break
    idx = p + 'Plotly.newPlot('.length
    const m = /^\s*"([^"]+)"\s*,\s*/.exec(html.slice(idx))
    if (!m) continue
    let j = idx + m[0].length
    while (' \n\t'.includes(html[j])) j++
    const dataEnd = matchBracket(html, j)
    const data = JSON.parse(html.slice(j, dataEnd + 1))
    let k = dataEnd + 1
    while (' ,\n\t'.includes(html[k])) k++
    const layoutEnd = matchBracket(html, k)
    const layout = JSON.parse(html.slice(k, layoutEnd + 1))
    charts.push({ data, layout })
    idx = layoutEnd + 1
  }
  return charts
}

// ── Aggregation helpers ──────────────────────────────────────────────────────
const MONTH_ABBR = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dec' }
const monthLabel = ym => MONTH_ABBR[ym.slice(5, 7)] ?? ym

function traceByName(chart, name) {
  return chart.data.find(t => t.name === name)
}

// Align several {x:labels, y:values} series onto one sorted label axis.
function alignSeries(series, sortNumeric = false) {
  const labels = new Set()
  series.forEach(s => decode(s.x).forEach(l => labels.add(l)))
  const axis = Array.from(labels).sort(sortNumeric ? (a, b) => a - b : undefined)
  const idxOf = new Map(axis.map((l, i) => [l, i]))
  const out = series.map(s => {
    const arr = new Array(axis.length).fill(0)
    const xs = decode(s.x), ys = decode(s.y)
    xs.forEach((l, i) => { arr[idxOf.get(l)] = ys[i] })
    return arr
  })
  return { axis, out }
}

function hbars(chart) {
  const t = chart.data[0]
  const labels = decode(t.y), values = decode(t.x)
  return labels.map((l, i) => ({ label: l === '' ? '(unattributed)' : l, value: values[i] }))
}

function pie(chart) {
  const t = chart.data[0]
  const labels = decode(t.labels), values = decode(t.values)
  return labels.map((l, i) => ({ label: l, value: values[i] }))
}

function quantileSorted(a, p) {
  const idx = p * (a.length - 1)
  const lo = Math.floor(idx), frac = idx - lo
  return lo + 1 >= a.length ? a[lo] : a[lo] * (1 - frac) + a[lo + 1] * frac
}

function boxSummary(code, raw) {
  const a = raw.slice().sort((x, y) => x - y)
  const q1 = quantileSorted(a, 0.25), median = quantileSorted(a, 0.5), q3 = quantileSorted(a, 0.75)
  const iqr = q3 - q1, loFence = q1 - 1.5 * iqr, hiFence = q3 + 1.5 * iqr
  let whiskerLo = Infinity, whiskerHi = -Infinity
  for (const v of a) {
    if (v >= loFence && v < whiskerLo) whiskerLo = v
    if (v <= hiFence && v > whiskerHi) whiskerHi = v
  }
  const r1 = x => Math.round(x * 10) / 10
  return { code, n: a.length, min: a[0], q1: r1(q1), median: r1(median), q3: r1(q3), max: a[a.length - 1], whiskerLo: r1(whiskerLo), whiskerHi: r1(whiskerHi) }
}

function buildDoc(charts) {
  // KPI card values (6 numbers), in document order.
  const kpiVals = [...html.matchAll(/<div class="val"[^>]*>([\d,]+)<\/div>/g)].map(m => Number(m[1].replace(/,/g, '')))
  const subMatch = /<div class="sub">([^<]*)</.exec(html)
  const periodLabel = subMatch ? subMatch[1].split('·')[0].replace(/&nbsp;/g, '').trim() : 'Jan – May 2026'

  // [0] daily events (stacked)
  const daily = alignSeries([traceByName(charts[0], 'Request New OBT'), traceByName(charts[0], 'Cancel OBT'), traceByName(charts[0], 'Confirm New OBT')])
  const dailyEvents = { dates: daily.axis, series: { request: daily.out[0], cancel: daily.out[1], confirm: daily.out[2] } }

  // [4] hourly (grouped)
  const hourly = alignSeries([traceByName(charts[4], 'Request New OBT'), traceByName(charts[4], 'Cancel OBT'), traceByName(charts[4], 'Confirm New OBT')], true)
  const hourlyOut = { hours: hourly.axis.map(h => String(h).padStart(2, '0')), series: { request: hourly.out[0], cancel: hourly.out[1], confirm: hourly.out[2] } }

  // [5] monthly (grouped)
  const monthly = alignSeries([traceByName(charts[5], 'Request New OBT'), traceByName(charts[5], 'Cancel OBT'), traceByName(charts[5], 'Confirm New OBT')])
  const monthlyOut = { months: monthly.axis.map(monthLabel), series: { request: monthly.out[0], cancel: monthly.out[1], confirm: monthly.out[2] } }

  // [7] heatmap 20×20 (z is flat row-major, one row per user)
  const h = charts[7].data[0]
  const users = decode(h.y).map(u => (u === '' ? '(unattributed)' : u))
  const airlines = decode(h.x)
  const zFlat = decode(h.z)
  const cols = airlines.length
  const z = users.map((_, r) => zFlat.slice(r * cols, r * cols + cols))

  // [8] EOBT-shift histogram — bin combined diffs into 10-min bins over [-120,120]
  const diffs = charts[8].data.flatMap(t => decode(t.x))
  const LO = -120, HI = 120, W = 10
  const binEdges = []
  for (let e = LO; e <= HI; e += W) binEdges.push(e)
  const counts = new Array(binEdges.length - 1).fill(0)
  for (const v of diffs) {
    if (v < LO || v >= HI) continue
    counts[Math.floor((v - LO) / W)]++
  }

  // [9] monthly EOBT-shift trend (IQR width bars + mean + median lines)
  const emMonths = decode(traceByName(charts[9], 'Mean').x)
  const eobtMonthlyTrend = {
    months: emMonths.map(monthLabel),
    iqr: decode(traceByName(charts[9], 'IQR (25th–75th pct)').y),
    mean: decode(traceByName(charts[9], 'Mean').y).map(v => Math.round(v * 100) / 100),
    median: decode(traceByName(charts[9], 'Median').y),
  }

  // [12] early-vs-late monthly % (stacked)
  const elMonths = decode(charts[12].data[0].x)
  const earlyLateMonthlyPct = {
    months: elMonths.map(monthLabel),
    earlier: decode(traceByName(charts[12], 'Earlier (negative)').y),
    noChange: decode(traceByName(charts[12], 'No change (0)').y),
    later: decode(traceByName(charts[12], 'Later (positive)').y),
  }

  // [13] per-airline box plots
  const eobtByAirline = charts[13].data.map(t => boxSummary(t.name, decode(t.x)))

  return {
    _id: 'snapshot',
    period: { label: periodLabel, from: '2026-01', to: '2026-05' },
    kpis: {
      totalEvents: kpiVals[0], requestNewObt: kpiVals[1], cancelObt: kpiVals[2],
      confirmNewObt: kpiVals[3], uniqueCallsigns: kpiVals[4], uniqueUsers: kpiVals[5],
    },
    dailyEvents,
    requestTypeBreakdown: pie(charts[1]),
    topCallsigns: hbars(charts[2]),
    topAirlines: hbars(charts[3]),
    hourly: hourlyOut,
    monthly: monthlyOut,
    topUsers: hbars(charts[6]),
    userAirlineHeatmap: { users, airlines, z },
    eobtShiftHistogram: { binEdges, counts },
    eobtMonthlyTrend,
    earlyLateOverall: pie(charts[10]),
    earlyLateFirstReq: pie(charts[11]),
    earlyLateMonthlyPct,
    eobtByAirline,
  }
}

async function run() {
  const charts = parseCharts()
  if (charts.length !== 14) console.warn(`⚠ expected 14 charts, parsed ${charts.length}`)
  const doc = buildDoc(charts)

  const client = new MongoClient(MONGO_URI)
  try {
    await client.connect()
    const coll = client.db(DB_NAME).collection('ctot_revision_requests')
    await coll.deleteMany({})
    await coll.insertOne(doc)
    const k = doc.kpis
    console.log(
      `ctot_revision_requests: snapshot inserted — ${k.totalEvents} events ` +
      `(req ${k.requestNewObt}, cancel ${k.cancelObt}, confirm ${k.confirmNewObt}), ` +
      `${k.uniqueCallsigns} callsigns, ${k.uniqueUsers} users; ` +
      `${doc.dailyEvents.dates.length} days, ${doc.eobtByAirline.length} airline boxes, ` +
      `${doc.eobtShiftHistogram.counts.reduce((a, b) => a + b, 0)} binned diffs.`
    )
  } finally {
    await client.close()
  }
}

run().catch(err => { console.error(err); process.exit(1) })
