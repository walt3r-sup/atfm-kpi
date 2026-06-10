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

const PROGRAMS = ['VTBS28MARA', 'VTSM15APRIL', 'VTCC10MAYA', 'VTBD22JUNE']
const AIRLINES = ['THA', 'AIQ', 'BKP', 'TVJ', 'NOK', 'TLM']
const AERODROMES = ['VTCC', 'VTSP', 'VHHH', 'WSSS', 'VTBS']
const DELAY_CATEGORIES = [
  { key: 'compliant',  label: 'Compliant',   color: '#4caf50' },
  { key: 'largeEarly', label: 'Large Early', color: '#e67e22' },
  { key: 'early',      label: 'Early',       color: '#f1c40f' },
  { key: 'late',       label: 'Late',        color: '#e74c3c' },
  { key: 'largeLate',  label: 'Large Late',  color: '#9b59b6' },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 1499)

  // For each program, generate full operational data
  const programs = PROGRAMS.map((id, i) => {
    const flights = Math.round(60 + rand() * 80)
    const avgDelay = Math.round(10 + rand() * 12)
    const totalDelay = flights * avgDelay
    const maxDelay = Math.round(30 + rand() * 30)

    // Airlines per program
    const aWeights = [25, 15, 12, 9, 8, 6].map(w => w * (0.85 + rand() * 0.3))
    const aTotalWeight = aWeights.reduce((a, b) => a + b, 0)
    const airlines = AIRLINES.map((name, j) => {
      const percent = +((aWeights[j] / aTotalWeight) * 100).toFixed(2)
      return {
        name,
        value: Math.round((flights * percent) / 100),
        percent,
      }
    })

    // Aerodromes
    const aerodromes = AERODROMES.map(code => ({
      code,
      count: Math.round(3 + rand() * 15),
    }))

    // CTOT lead time (donut, 2 segments)
    const longLeadPct = +(70 + rand() * 18).toFixed(2)
    const shortLeadPct = +(100 - longLeadPct).toFixed(2)

    // Compliance distribution
    const compliantPct = +(40 + rand() * 14).toFixed(2)
    const largeEarlyPct = +(5 + rand() * 8).toFixed(2)
    const earlyPct = +(8 + rand() * 8).toFixed(2)
    const latePct = +(8 + rand() * 8).toFixed(2)
    const largeLatePct = +(100 - compliantPct - largeEarlyPct - earlyPct - latePct).toFixed(2)

    // Airborne delay by compliance category (mins)
    const airborneDelay = {
      compliant:  +(4 + rand() * 3).toFixed(3),
      largeEarly: +(9 + rand() * 4).toFixed(3),
      early:      +(7 + rand() * 4).toFixed(3),
      late:       +(4 + rand() * 3).toFixed(3),
      largeLate:  +(7 + rand() * 4).toFixed(3),
    }

    return {
      id,
      cause: ['CA 83', 'CE 81', 'PA 83', 'ME 82'][i % 4],
      summary: { flights, totalDelay, avgDelay, maxDelay },
      airlines,
      aerodromes,
      leadTime: { longLead: longLeadPct, shortLead: shortLeadPct },
      compliance: {
        compliant: compliantPct,
        largeEarly: largeEarlyPct,
        early: earlyPct,
        late: latePct,
        largeLate: Math.max(largeLatePct, 0),
      },
      airborneDelay,
    }
  })

  return { year, month, programs, delayCategories: DELAY_CATEGORIES }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('program_specific')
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
    console.log(`program_specific: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
