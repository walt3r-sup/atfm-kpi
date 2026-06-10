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

const WAYPOINTS = ['SAGAG', 'SAV', 'NOBER', 'PAKRI', 'LEBIM']
const DEPARTURE_LABELS = [
  { label: 'Dom', color: '#76b7b2' },
  { label: 'MN-3', color: '#558B2F' },
  { label: 'MN-2', color: '#455A64' },
  { label: 'MN-1', color: '#e15759' },
  { label: 'Out of Zone', color: '#bab0ac' },
]
const AIRLINES = ['AIQ', 'NOK', 'TLM', 'THD', 'BKP', 'THA', 'TVJ', 'OTH', 'JAL', 'ANA', 'SIA', 'KLM']
const COMPLIANCE_BUCKETS = [
  { label: 'Compliant', color: '#558B2F' },
  { label: 'Large Late', color: '#e15759' },
  { label: 'Large Early', color: '#ffb783' },
  { label: 'Other', color: '#bab0ac' },
]

function buildDoc(year, month) {
  const y = parseInt(year)
  const m = parseInt(month)
  const rand = rng(y * 100 + m + 199)

  // Waypoint constrained locations: SAGAG dominant, descending
  const wpBase = [
    { flight: 3500 + Math.round(rand() * 400), avg: 26 + rand() * 4 },
    { flight: 1700 + Math.round(rand() * 300), avg: 11 + rand() * 3 },
    { flight: 5500 + Math.round(rand() * 600), avg: 4.8 + rand() * 1.2 },
    { flight: 450 + Math.round(rand() * 100), avg: 3 + rand() * 1.2 },
    { flight: 10 + Math.round(rand() * 20), avg: 0.8 + rand() * 0.4 },
  ]
  const constrainedLocations = WAYPOINTS.map((code, i) => {
    const flightImpact = wpBase[i].flight
    const averageDla = +wpBase[i].avg.toFixed(2)
    const totalDla = Math.round(averageDla * flightImpact)
    return { code, averageDla, totalDla, flightImpact }
  })

  // Departure breakdown
  const depWeights = [68, 7, 7, 5, 13].map(w => w * (0.9 + rand() * 0.2))
  const depTotalW = depWeights.reduce((a, b) => a + b, 0)
  const totalDepFlights = 14000 + Math.round(rand() * 4000)
  const departureAirports = DEPARTURE_LABELS.map((entry, i) => {
    const percent = +((depWeights[i] / depTotalW) * 100).toFixed(2)
    const count = Math.round(totalDepFlights * percent / 100)
    return { ...entry, count, percent }
  })

  // Airlines mix
  const airlineWeights = [26, 14, 12, 7, 7, 4, 4, 8, 5, 4, 3, 2].map(w => w * (0.85 + rand() * 0.3))
  const airlineTotalW = airlineWeights.reduce((a, b) => a + b, 0)
  const airlineTotalFlights = 14000 + Math.round(rand() * 3000)
  const airlines = AIRLINES.map((name, i) => {
    const percent = +((airlineWeights[i] / airlineTotalW) * 100).toFixed(2)
    const value = Math.round(airlineTotalFlights * percent / 100)
    return { name, value, percent }
  })

  // CTOT (waypoints have lower compliance)
  const compWeights = [60, 6.7, 3, 30].map(w => w * (0.9 + rand() * 0.2))
  const compTotalW = compWeights.reduce((a, b) => a + b, 0)
  const totalCompFlights = 5000 + Math.round(rand() * 1500)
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
    const collection = db.collection('gdp_waypoint')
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
    console.log(`gdp_waypoint: ${result.insertedCount} documents inserted.`)
  } finally {
    await client.close()
  }
}

run().catch(console.dir)
