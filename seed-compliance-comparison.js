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

const CARRIERS = [
  { code: 'BKP', color: '#4a7a9e', compliantPct: 73.69, flightCount: 5322 },
  { code: 'NOK', color: '#e3c148', compliantPct: 72.76, flightCount: 1259 },
  { code: 'TVJ', color: '#a37c62', compliantPct: 71.42, flightCount: 3681 },
  { code: 'AIQ', color: '#ea5d63', compliantPct: 70.92, flightCount: 7651 },
  { code: 'TLM', color: '#fc9cb0', compliantPct: 68.00, flightCount: 2947 },
  { code: 'THA', color: '#a876a1', compliantPct: 66.81, flightCount: 5628 },
]

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 499)
  const monthFactor = 1 / 12

  const carriers = CARRIERS.map(c => {
    const flightCount = Math.round(jitter(c.flightCount * monthFactor, 0.18, rand))
    const compliantPct = +jitter(c.compliantPct, 0.04, rand).toFixed(2)
    const compliantFlights = Math.round(flightCount * compliantPct / 100)
    return {
      code: c.code,
      color: c.color,
      // store raw counts so aggregation can recompute the weighted percentage
      values: { compliance: compliantPct, flights: flightCount, compliantFlights },
    }
  })

  return { year, month, carriers }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('compliance_comparison')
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
    console.log(`compliance_comparison: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
