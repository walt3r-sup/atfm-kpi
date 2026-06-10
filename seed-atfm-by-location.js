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

const LOCATIONS = [
  { code: 'VTBS', color: '#4e79a7', total: 263305, avg: 9.658, max: 85, flights: 27267 },
  { code: '1S', color: '#f48c36', total: 56000, avg: 6.5, max: 60, flights: 8800 },
  { code: 'VTBD', color: '#4e79a7', total: 38000, avg: 7.2, max: 50, flights: 5300 },
  { code: 'VTSP', color: '#4e79a7', total: 18000, avg: 8.0, max: 55, flights: 2250 },
  { code: '3N', color: '#f48c36', total: 12846, avg: 7.8, max: 32, flights: 1640 },
  { code: '6N', color: '#f48c36', total: 9500, avg: 6.0, max: 48, flights: 1583 },
  { code: '2S', color: '#f48c36', total: 446, avg: 8.92, max: 20, flights: 50 },
  { code: 'VTCC', color: '#4e79a7', total: 220, avg: 4.4, max: 30, flights: 50 },
  { code: 'SAV', color: '#e15759', total: 90, avg: 5.0, max: 18, flights: 18 },
  { code: 'BUTRA', color: '#e15759', total: 84, avg: 6.0, max: 14, flights: 14 },
  { code: 'IKELA', color: '#e15759', total: 0, avg: 0, max: 0, flights: 0 },
]

const CARRIERS = [
  { code: 'AIQ', color: '#e8b6c1', total: 107477, avg: 11.33, max: 80, flights: 9485 },
  { code: 'THA', color: '#cdb9d4', total: 78900, avg: 9.972, max: 85, flights: 7912 },
  { code: 'BKP', color: '#bab0ac', total: 63976, avg: 10.79, max: 75, flights: 5927 },
  { code: 'TVJ', color: '#e2ddd8', total: 50300, avg: 10.04, max: 78, flights: 5010 },
  { code: 'TLM', color: '#d4869c', total: 33838, avg: 9.49, max: 46, flights: 3566 },
  { code: 'NOK', color: '#e8d8b9', total: 16600, avg: 7.339, max: 38, flights: 2262 },
]

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 299)

  const monthFactor = 1 / 12 // each month is ~1/12 of the annual numbers
  const variance = 0.18

  const byLocation = LOCATIONS.map(loc => ({
    code: loc.code,
    color: loc.color,
    values: {
      total: Math.round(jitter(loc.total * monthFactor, variance, rand)),
      average: +jitter(loc.avg, variance / 2, rand).toFixed(3),
      max: Math.round(jitter(loc.max, variance, rand)),
      flights: Math.round(jitter(loc.flights * monthFactor, variance, rand)),
    },
  }))

  const byCarrier = CARRIERS.map(c => ({
    code: c.code,
    color: c.color,
    values: {
      total: Math.round(jitter(c.total * monthFactor, variance, rand)),
      average: +jitter(c.avg, variance / 2, rand).toFixed(3),
      max: Math.round(jitter(c.max, variance, rand)),
      flights: Math.round(jitter(c.flights * monthFactor, variance, rand)),
    },
  }))

  return { year, month, byLocation, byCarrier }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('atfm_by_location')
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
    console.log(`atfm_by_location: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
