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

// ATC centers + airports with their canonical compliance bars
const CENTERS = [
  { code: 'Udon Thani ATC',     color: '#1B5E20', compliance: 78.71, flights: 2210 },
  { code: 'Suratthani ATC',     color: '#2E7D32', compliance: 74.72, flights: 4737 },
  { code: 'Ubonratchathani ATC', color: '#388E3C', compliance: 74.01, flights: 818 },
  { code: 'Chiang Mai ATC',     color: '#43A047', compliance: 73.41, flights: 3850 },
  { code: 'Bangkok Terminal',   color: '#4CAF50', compliance: 72.69, flights: 539 },
  { code: 'Phitsanulok ATC',    color: '#66BB6A', compliance: 66.01, flights: 438 },
  { code: 'Hat Yai ATC',        color: '#81C784', compliance: 65.15, flights: 2688 },
  { code: 'Phuket ATC',         color: '#A5D6A7', compliance: 64.95, flights: 6672 },
  { code: 'Hua Hin ATC',        color: '#C8E6C9', compliance: 59.58, flights: 187 },
  { code: 'Thai GA Airport',    color: '#DCEDC8', compliance: 7.89,  flights: 38 },
]

function jitter(base, pct, r) {
  return base * (1 + (r() - 0.5) * pct * 2)
}

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 799)
  const monthFactor = 1 / 12

  const centers = CENTERS.map(c => {
    const flights = Math.round(jitter(c.flights * monthFactor, 0.18, rand))
    const compliance = +jitter(c.compliance, 0.05, rand).toFixed(2)
    const compliantFlights = Math.round(flights * compliance / 100)
    return {
      code: c.code,
      color: c.color,
      values: { compliance, flights, compliantFlights },
    }
  })

  return { year, month, centers }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('domestic_compliance')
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
    console.log(`domestic_compliance: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
