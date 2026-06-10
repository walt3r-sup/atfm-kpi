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

const GDP_TYPES = ['airport', 'sector', 'waypoint']
const COMPLIANCE_SEGMENTS = [
  { key: 'compliant', label: 'Compliant', color: '#a5eafe' },
  { key: 'early', label: 'Early', color: '#ffb783' },
  { key: 'late', label: 'Late', color: '#ffdad6' },
  { key: 'noInfo', label: 'No Info', color: '#e1e3e4' },
]
const AIRLINES = ['AIQ', 'THA', 'BKP', 'TVJ', 'NOK', 'TLM', 'JAL', 'SIA']

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 1299)

  // Per-month flight count + avg ATFM delay by gdp type
  const byGdpType = {}
  for (const t of GDP_TYPES) {
    const base = t === 'airport' ? 2800 : t === 'sector' ? 1500 : 350
    const baseDelay = t === 'airport' ? 8 : t === 'sector' ? 11 : 16
    const flights = Math.round(base * (0.85 + rand() * 0.3))
    const avgDelay = +(baseDelay * (0.85 + rand() * 0.3)).toFixed(2)

    // Compliance breakdown
    const compliant = +(t === 'airport' ? 68 + rand() * 6 : t === 'sector' ? 60 + rand() * 8 : 40 + rand() * 12).toFixed(2)
    const early = +(5 + rand() * 10).toFixed(2)
    const late = +(5 + rand() * 8).toFixed(2)
    const noInfo = +(100 - compliant - early - late).toFixed(2)

    byGdpType[t] = {
      flights,
      avgDelay,
      compliance: { compliant, early, late, noInfo: Math.max(noInfo, 0) },
    }
  }

  // Airlines breakdown (flights only)
  const airlineWeights = [22, 20, 14, 10, 7, 6, 5, 4].map(w => w * (0.85 + rand() * 0.3))
  const totalAirlineFlights = 1200 + Math.round(rand() * 600)
  const totalWeight = airlineWeights.reduce((a, b) => a + b, 0)
  const airlines = AIRLINES.map((name, i) => ({
    name,
    value: Math.round((airlineWeights[i] / totalWeight) * totalAirlineFlights),
    percent: +((airlineWeights[i] / totalWeight) * 100).toFixed(2),
  }))

  return { year, month, byGdpType, airlines }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('departure_airport')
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
    console.log(`departure_airport: ${result.insertedCount} documents inserted.`)
    console.log('Compliance segments:', COMPLIANCE_SEGMENTS.map(s => s.key).join(', '))
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
