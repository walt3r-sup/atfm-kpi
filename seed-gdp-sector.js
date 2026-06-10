import { MongoClient } from 'mongodb'

const uri = 'mongodb://localhost:27017'
const client = new MongoClient(uri)

// Deterministic pseudo-randomness so the dashboard is stable per (year, month)
function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s & 0xfffffff) / 0xfffffff
  }
}

const SECTORS = ['1S', '3N', '6N']
const AIRPORT_LABELS = [
  { label: 'Dom', color: '#76b7b2' },
  { label: 'MN-3', color: '#59a14f' },
  { label: 'MN-2', color: '#4e79a7' },
  { label: 'MN-1', color: '#e15759' },
  { label: 'EATMCG', color: '#f48c36' },
  { label: 'Out of Zone', color: '#bab0ac' },
]
const AIRLINES = ['AIQ', 'BKP', 'TLM', 'THA', 'TVJ', 'NOK', 'MXD', 'JAL', 'ANA', 'SIA', 'KLM', 'AFR']
const COMPLIANCE_BUCKETS = [
  { label: 'Compliant', color: '#59a14f' },
  { label: 'Small Late', color: '#bab0ac' },
  { label: 'Large Late', color: '#e15759' },
  { label: 'Small Early', color: '#b07aa1' },
  { label: 'Large Early', color: '#edc948' },
  { label: 'Other', color: '#e1e3e4' },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m)

  // Constrained locations: 1S dominant, 3N/6N smaller
  const sectorBase = [
    { flight: 9000 + Math.round(rand() * 2000), avg: 6 + rand() * 0.8 },
    { flight: 1000 + Math.round(rand() * 400), avg: 5.5 + rand() * 1.2 },
    { flight: 200 + Math.round(rand() * 200), avg: 4.5 + rand() * 1.5 },
  ]
  const constrainedLocations = SECTORS.map((sector, i) => {
    const flightImpact = sectorBase[i].flight
    const averageDla = +sectorBase[i].avg.toFixed(4)
    const totalDla = Math.round(averageDla * flightImpact)
    return { sector, averageDla, totalDla, flightImpact }
  })

  // Departure airports: heavily skewed toward Dom
  const airportWeights = [80, 2.5, 14, 0.75, 0.4, 1.5].map(w => w * (0.9 + rand() * 0.2))
  const totalAirportFlights = 10000 + Math.round(rand() * 2000)
  const totalWeight = airportWeights.reduce((a, b) => a + b, 0)
  const departureAirports = AIRPORT_LABELS.map((entry, i) => {
    const percent = +((airportWeights[i] / totalWeight) * 100).toFixed(2)
    const count = Math.round(totalAirportFlights * percent / 100)
    return { ...entry, count, percent }
  })

  // Airlines: dominant top 3
  const airlineRawWeights = AIRLINES.map((_, i) => {
    const base = [27, 16, 12, 11, 10, 6, 5, 4, 3, 2.5, 2, 1.5][i]
    return base * (0.85 + rand() * 0.3)
  })
  const airlineTotalWeight = airlineRawWeights.reduce((a, b) => a + b, 0)
  const airlineTotalFlights = 8000 + Math.round(rand() * 3000)
  const airlines = AIRLINES.map((name, i) => {
    const percent = +((airlineRawWeights[i] / airlineTotalWeight) * 100).toFixed(2)
    const value = Math.round(airlineTotalFlights * percent / 100)
    return { name, value, percent }
  })

  // CTOT compliance buckets — store counts; client computes percent
  const compRawWeights = [64, 22, 2.2, 2.1, 1.6, 8].map(w => w * (0.9 + rand() * 0.2))
  const compTotal = compRawWeights.reduce((a, b) => a + b, 0)
  const totalCompFlights = 5000 + Math.round(rand() * 2000)
  const ctotCompliance = COMPLIANCE_BUCKETS.map((b, i) => {
    const count = Math.round((compRawWeights[i] / compTotal) * totalCompFlights)
    return { ...b, count }
  })

  return { year, month, constrainedLocations, departureAirports, airlines, ctotCompliance }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('gdp_sector')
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
    console.log(`gdp_sector: ${result.insertedCount} documents inserted (${years.length} × ${months.length}).`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
