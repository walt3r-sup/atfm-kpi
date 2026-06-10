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

const CATEGORIES = [
  { key: 'compliant', label: 'Compliant', color: '#4CAF50', baseDelay: 1.5 },
  { key: 'early', label: 'Early', color: '#FFC107', baseDelay: 2.6 },
  { key: 'late', label: 'Late', color: '#F44336', baseDelay: 5.8 },
  { key: 'large-early', label: 'Large Early', color: '#FF9800', baseDelay: 9.2 },
  { key: 'large-late', label: 'Large Late', color: '#9C27B0', baseDelay: 17.4 },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 599)

  const categories = CATEGORIES.map(c => ({
    key: c.key,
    label: c.label,
    color: c.color,
    avgDelay: +(c.baseDelay * (0.85 + rand() * 0.3)).toFixed(2),
  }))

  return { year, month, categories }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('airborne_delay')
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
    console.log(`airborne_delay: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
