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
  { code: 'BKP', baseRevised: 70.26 },
  { code: 'NOK', baseRevised: 55.06 },
  { code: 'TVJ', baseRevised: 50.21 },
  { code: 'AIQ', baseRevised: 50.24 },
  { code: 'TLM', baseRevised: 44.23 },
  { code: 'THA', baseRevised: 41.45 },
]

// Histogram bins for difference between Final CTOT and Assigned CTOT (mins).
// Bin centers from -65 to +125 in 10-min steps.
const BIN_CENTERS = Array.from({ length: 20 }, (_, i) => -65 + i * 10)

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function gaussianish(rand) {
  return (rand() + rand() + rand() + rand()) / 4 - 0.5
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 899)

  // Monthly revision %: base value 35-78%
  const monthlyRevisionPct = +(35 + rand() * 43).toFixed(2)
  const monthlyFlights = Math.round(2000 + rand() * 1200)

  const carriers = CARRIERS.map(c => {
    const revisedPct = +jitter(c.baseRevised, 0.1, rand).toFixed(2)
    const carrierFlights = Math.round(jitter(monthlyFlights / 4, 0.4, rand))
    return {
      code: c.code,
      revisedPct,
      flights: carrierFlights,
    }
  })

  // Histogram: most flights cluster around +5 mins (slight late) with long tail
  const N = 3000 + Math.round(rand() * 1500)
  const histogram = BIN_CENTERS.map(center => {
    // Sample frequency from a noisy gaussian peaked near 5
    const diff = center - 5
    const sigma = 14
    const density = Math.exp(-(diff * diff) / (2 * sigma * sigma))
    const noise = 1 + gaussianish(rand) * 0.4
    const raw = density * N * noise * 0.15
    return { center, count: Math.max(0, Math.round(raw)) }
  })

  return { year, month, monthlyRevisionPct, monthlyFlights, carriers, histogram }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('ctot_revision')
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
    console.log(`ctot_revision: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
