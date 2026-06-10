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

const LOCATIONS = ['1S', '3N', '6N', 'BKK', 'VTN', 'VTS']
const METRICS = [
  { key: 'daysActivated',     label: 'Days Activated (days)' },
  { key: 'programsActivated', label: 'Programs Activated (rounds)' },
  { key: 'flightCount',       label: 'Flight Count (flights)' },
  { key: 'avgDelay',          label: 'Avg. Assigned ATFM Delay (min)' },
  { key: 'maxDelay',          label: 'Max Assigned ATFM Delay (min)' },
]
const AIRLINES = ['THA', 'AIQ', 'BKP', 'TVJ', 'NOK', 'TLM', 'JAL', 'ANA']
const DEP_AIRPORTS = [
  { label: 'Dom',         color: '#82B1B1' },
  { label: 'MN-3',        color: '#5E915E' },
  { label: 'MN-2',        color: '#5E7A91' },
  { label: 'MN-1',        color: '#C15E5E' },
  { label: 'EATMCG',      color: '#D18E44' },
  { label: 'Out of Zone', color: '#A9A9A9' },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 1399)

  // Per-location stats for the overview table
  const stats = {}
  LOCATIONS.forEach((loc, i) => {
    const base = [55, 13, 1, 5, 18, 74][i]
    stats[loc] = {
      daysActivated:     Math.round(base * (0.85 + rand() * 0.3) * 0.7),
      programsActivated: Math.round(base * (0.85 + rand() * 0.3)),
      flightCount:       i < 2 ? null : Math.round((20 + rand() * 90) * (i + 1)),
      avgDelay:          Math.round(5 + rand() * 12),
      maxDelay:          i === 3 ? null : Math.round(30 + rand() * 80),
    }
  })

  // Airlines treemap
  const aWeights = [17, 16.5, 13, 10, 8, 6, 4, 3].map(w => w * (0.85 + rand() * 0.3))
  const aTotalFlights = 28000 + Math.round(rand() * 8000)
  const aTotalWeight = aWeights.reduce((a, b) => a + b, 0)
  const airlines = AIRLINES.map((name, i) => ({
    name,
    value: Math.round((aWeights[i] / aTotalWeight) * aTotalFlights / 12),
    percent: +((aWeights[i] / aTotalWeight) * 100).toFixed(2),
  }))

  // Departure airports
  const dWeights = [55, 14, 12, 2, 3, 14].map(w => w * (0.9 + rand() * 0.2))
  const dTotalFlights = 28000 + Math.round(rand() * 6000)
  const dTotalWeight = dWeights.reduce((a, b) => a + b, 0)
  const depAirports = DEP_AIRPORTS.map((d, i) => {
    const percent = +((dWeights[i] / dTotalWeight) * 100).toFixed(2)
    const count = Math.round((dTotalFlights * percent) / 100 / 12)
    return { ...d, count, percent }
  })

  // Flight count & compliance trend (monthly stats)
  const monthIdx = m - 1
  const flightCount = Math.round(1200 + rand() * 600)
  const avgDelayValue = +(8 + rand() * 12).toFixed(2)
  const monthlyTrend = { monthIdx, flightCount, avgDelay: avgDelayValue }

  return { year, month, stats, airlines, depAirports, monthlyTrend, metrics: METRICS }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('location_specific_stats')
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
    console.log(`location_specific_stats: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
