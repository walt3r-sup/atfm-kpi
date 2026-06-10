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

const AIRPORT_CODES = ['VTBD', 'VTBS', 'VTSP']
const DEPARTURE_LABELS = [
  { label: 'Dom', color: '#76b7b2' },
  { label: 'MN-3', color: '#59a14f' },
  { label: 'MN-2', color: '#4e79a7' },
  { label: 'MN-1', color: '#e15759' },
  { label: 'EATMCG', color: '#f48c36' },
  { label: 'Out of Zone', color: '#bab0ac' },
]
const AIRLINES = ['AIQ', 'THA', 'BKP', 'TVJ', 'TLM', 'NOK', 'CPA', 'JAL', 'ANA', 'SIA', 'KLM', 'AFR']
const COMPLIANCE_BUCKETS = [
  { label: 'Compliant', color: '#59a14f' },
  { label: 'Small Late', color: '#bab0ac' },
  { label: 'Large Late', color: '#edc948' },
  { label: 'Small Early', color: '#b07aa1' },
  { label: 'Large Early', color: '#f28e2b' },
  { label: 'Other', color: '#e15759' },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 99)

  // Airport-level constrained locations: VTBS dominant (Bangkok), VTBD smaller, VTSP smallest
  const airportBase = [
    { flight: 650 + Math.round(rand() * 150), avg: 8 + rand() * 1.2 },
    { flight: 1800 + Math.round(rand() * 400), avg: 7.8 + rand() * 1.5 },
    { flight: 15 + Math.round(rand() * 20), avg: 7.5 + rand() * 1.5 },
  ]
  const constrainedLocations = AIRPORT_CODES.map((code, i) => {
    const flightImpact = airportBase[i].flight
    const averageDla = +airportBase[i].avg.toFixed(2)
    const totalDla = Math.round(averageDla * flightImpact)
    return { code, averageDla, totalDla, flightImpact }
  })

  // Departure airport breakdown (different mix than sectors)
  const depWeights = [44, 20, 9, 2, 5, 20].map(w => w * (0.9 + rand() * 0.2))
  const depTotal = depWeights.reduce((a, b) => a + b, 0)
  const totalDepFlights = 2400 + Math.round(rand() * 600)
  const departureAirports = DEPARTURE_LABELS.map((entry, i) => {
    const percent = +((depWeights[i] / depTotal) * 100).toFixed(2)
    const count = Math.round(totalDepFlights * percent / 100)
    return { ...entry, count, percent }
  })

  // Airlines treemap (different distribution than sector)
  const airlineWeights = [16, 16, 10, 9, 8, 7, 6, 5, 4, 3, 2.5, 2].map(w => w * (0.85 + rand() * 0.3))
  const airlineTotal = airlineWeights.reduce((a, b) => a + b, 0)
  const airlineTotalFlights = 2200 + Math.round(rand() * 800)
  const airlines = AIRLINES.map((name, i) => {
    const percent = +((airlineWeights[i] / airlineTotal) * 100).toFixed(2)
    const value = Math.round(airlineTotalFlights * percent / 100)
    return { name, value, percent }
  })

  // CTOT compliance (higher compliance than sector)
  const compWeights = [71, 14, 4.4, 3, 2.7, 5].map(w => w * (0.9 + rand() * 0.2))
  const compTotalW = compWeights.reduce((a, b) => a + b, 0)
  const totalCompFlights = 2000 + Math.round(rand() * 800)
  const ctotCompliance = COMPLIANCE_BUCKETS.map((b, i) => {
    const count = Math.round((compWeights[i] / compTotalW) * totalCompFlights)
    return { ...b, count }
  })

  return { year, month, constrainedLocations, departureAirports, airlines, ctotCompliance }
}

async function run() {
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const collection = db.collection('gdp_airport')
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
    console.log(`gdp_airport: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
