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

// Regulation causes: CE = capacity, CA = ATC, PA = weather, ME = misc/equipment
const CAUSES = [
  { code: 'CE 81', color: '#b91c1c', total: 8158, avg: 10.45, max: 35, flights: 781 },
  { code: 'CA 83', color: '#ef4444', total: 7732, avg: 6.97, max: 34, flights: 1109 },
  { code: 'PA 83', color: '#fb923c', total: 1949, avg: 19.30, max: 37, flights: 101 },
  { code: 'ME 82', color: '#fecaca', total: 151, avg: 7.55, max: 16, flights: 20 },
  { code: 'WE 84', color: '#fdba74', total: 320, avg: 8.0, max: 22, flights: 40 },
  { code: 'SE 85', color: '#fbbf24', total: 95, avg: 4.5, max: 12, flights: 21 },
]

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 399)
  const monthFactor = 1 / 12
  const variance = 0.2

  const byCause = CAUSES.map(c => ({
    code: c.code,
    color: c.color,
    values: {
      total: Math.round(jitter(c.total * monthFactor, variance, rand)),
      average: +jitter(c.avg, variance / 2, rand).toFixed(2),
      max: Math.round(jitter(c.max, variance, rand)),
      flights: Math.round(jitter(c.flights * monthFactor, variance, rand)),
    },
  }))

  return { year, month, byCause }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('atfm_by_cause')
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
    console.log(`atfm_by_cause: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
