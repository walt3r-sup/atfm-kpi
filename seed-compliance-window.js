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

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 1099)

  // Per-month compliance breakdown (in %): noInfo + late + early + compliant = 100
  const noInfo = +(4 + rand() * 6).toFixed(2)
  const late = +(8 + rand() * 8).toFixed(2)
  const early = +(6 + rand() * 8).toFixed(2)
  const compliant = +(100 - noInfo - late - early).toFixed(2)
  const flights = Math.round(900 + rand() * 600)

  return {
    year,
    month,
    flights,
    breakdown: { compliant, early, late, noInfo },
  }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('compliance_window')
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
    console.log(`compliance_window: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
