import { MongoClient } from 'mongodb'

const uri = 'mongodb://localhost:27017'
const client = new MongoClient(uri)

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s & 0xfffffff) / 0xfffffff
  }
}

const SEGMENTS = [
  { key: 'acceptable', label: 'Acceptable', color: '#509E54' },
  { key: 'late', label: 'Late', color: '#E54B4B' },
  { key: 'null', label: 'Null', color: '#D1D5DB' },
]
const AIRLINES = [
  { code: 'MAS', baseCount: 88 },
  { code: 'CQH', baseCount: 76 },
  { code: 'BBC', baseCount: 73 },
  { code: 'AXM', baseCount: 70 },
  { code: 'CAL', baseCount: 63 },
  { code: 'PIC', baseCount: 63 },
  { code: 'BKP', baseCount: 60 },
]
const AERODROMES = [
  { code: 'WMKK', baseCount: 256 },
  { code: 'RCTP', baseCount: 102 },
  { code: 'VGHS', baseCount: 85 },
  { code: 'WSSS', baseCount: 66 },
  { code: 'VVTS', baseCount: 65 },
  { code: 'ZLXY', baseCount: 65 },
  { code: 'VVNB', baseCount: 64 },
]

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 699)

  // Lead time status (stacked): acceptable ~85-92%, late ~3-8%, null ~3-10%
  const acceptable = +(85 + rand() * 8).toFixed(2)
  const late = +(3 + rand() * 5).toFixed(2)
  const nullPct = +(100 - acceptable - late).toFixed(2)
  const totalFlights = Math.round(jitter(20000, 0.15, rand))

  const leadStatus = {
    acceptable,
    late,
    null: Math.max(nullPct, 0),
    totalFlights,
  }

  const lateAirlines = AIRLINES.map(a => ({
    code: a.code,
    count: Math.round(jitter(a.baseCount / 12, 0.2, rand)),
  }))

  const lateAerodromes = AERODROMES.map(a => ({
    code: a.code,
    count: Math.round(jitter(a.baseCount / 12, 0.2, rand)),
  }))

  return { year, month, leadStatus, lateAirlines, lateAerodromes }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('fpl_lead_time')
    await collection.deleteMany({})

    const years = ['2024', '2025', '2026']
    const months = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']
    const docs = []
    for (const year of years) {
      for (const month of months) {
        docs.push(buildDoc(year, month))
      }
    }

    const result = await collection.insertMany(docs)
    console.log(`fpl_lead_time: ${result.insertedCount} documents inserted.`)

    // Export segments + aerodrome palette so client doesn't need to duplicate
    console.log('Segments:', SEGMENTS.map(s => s.key).join(', '))
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
