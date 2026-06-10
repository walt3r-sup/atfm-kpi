import { createServerFn } from '@tanstack/react-start'
import { MongoClient } from 'mongodb'

const uri = "mongodb://localhost:27017"

export const getOverallImpactData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db("atfm_kpi")
      const collection = db.collection("overall_impact")

      const yearDocs = await collection
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .toArray()

      if (yearDocs.length === 0) {
        const fallback = await collection.findOne({})
        if (!fallback) throw new Error('No data found')
        return { ...fallback, _id: fallback._id.toString() }
      }

      if (yearDocs.length === 1) {
        const data = yearDocs[0]
        return { ...data, _id: data._id.toString() }
      }

      // Aggregate KPIs across the month range
      const aggregatedKPI = {
        programs: { airport: 0, sector: 0, waypoint: 0 },
        impactedFlights: { airport: 0, sector: 0, waypoint: 0 },
        averageDelay: { airport: 0, sector: 0, waypoint: 0 },
        totalDelay: { airport: 0, sector: 0, waypoint: 0 }
      }

      const kpiKeys = ['airport', 'sector', 'waypoint'] as const
      type KPIKey = typeof kpiKeys[number]

      yearDocs.forEach(doc => {
        kpiKeys.forEach((key: KPIKey) => {
          aggregatedKPI.programs[key] += doc.kpi.programs[key]
          aggregatedKPI.impactedFlights[key] += doc.kpi.impactedFlights[key]
          aggregatedKPI.totalDelay[key] += doc.kpi.totalDelay[key]
        })
      })

      // Calculate average delay (Total / Impacted)
      kpiKeys.forEach((key: KPIKey) => {
        aggregatedKPI.averageDelay[key] = aggregatedKPI.impactedFlights[key] > 0
          ? Number((aggregatedKPI.totalDelay[key] / aggregatedKPI.impactedFlights[key]).toFixed(2))
          : 0
      })

      const sortedDocs = yearDocs.sort((a, b) => a.month.localeCompare(b.month))

      const allLeadTimeMonthly: any[] = []
      const allDelayBars: any[] = []
      const allDelayLines: any[] = []
      const allComplianceMonthly: any[] = []

      const leadTimeOverall: Record<string, { value: number; count: number }> = {}
      const complianceOverall: Record<string, { value: number; count: number }> = {}

      sortedDocs.forEach(doc => {
        allLeadTimeMonthly.push(...doc.leadTime.monthly)
        allDelayBars.push(...doc.delay.bars)
        allDelayLines.push(...doc.delay.lines)
        allComplianceMonthly.push(...doc.compliance.monthly)

        doc.leadTime.overall.forEach((item: any) => {
          if (!leadTimeOverall[item.type]) leadTimeOverall[item.type] = { value: 0, count: 0 }
          leadTimeOverall[item.type].count += parseInt(String(item.count).replace(/,/g, ''))
        })
        doc.compliance.overall.forEach((item: any) => {
          if (!complianceOverall[item.type]) complianceOverall[item.type] = { value: 0, count: 0 }
          complianceOverall[item.type].count += parseInt(String(item.count).replace(/,/g, ''))
        })
      })

      const totalLeadTimeFlights = Object.values(leadTimeOverall).reduce((sum, v) => sum + v.count, 0)
      const leadTimeOverallArr = Object.entries(leadTimeOverall).map(([type, v]) => ({
        type,
        value: totalLeadTimeFlights > 0 ? Number(((v.count / totalLeadTimeFlights) * 100).toFixed(2)) : 0,
        count: v.count.toLocaleString()
      }))

      const totalCompFlights = Object.values(complianceOverall).reduce((sum, v) => sum + v.count, 0)
      const complianceOverallArr = Object.entries(complianceOverall).map(([type, v]) => ({
        type,
        value: totalCompFlights > 0 ? Number(((v.count / totalCompFlights) * 100).toFixed(2)) : 0,
        count: v.count.toLocaleString()
      }))

      return {
        year,
        month: `${fromMonth}-${toMonth}`,
        _id: sortedDocs[0]._id.toString(),
        kpi: aggregatedKPI,
        leadTime: {
          monthly: allLeadTimeMonthly,
          overall: leadTimeOverallArr
        },
        delay: {
          bars: allDelayBars,
          lines: allDelayLines
        },
        compliance: {
          monthly: allComplianceMonthly,
          overall: complianceOverallArr
        },
        selectedYear: year,
        selectedMonth: `${fromMonth}-${toMonth}`,
      }
    } catch (error) {
      console.error('Error fetching from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

async function aggregateGDPCollection(
  collectionName: string,
  year: string,
  fromMonth: string,
  toMonth: string,
) {
  const client = new MongoClient(uri)
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const docs = await db
      .collection(collectionName)
      .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
      .toArray()

    if (docs.length === 0) {
      throw new Error(`No data found in ${collectionName} for the selected range`)
    }

    // Aggregate constrained locations by code
    const locMap = new Map<string, { totalDla: number; flightImpact: number }>()
    docs.forEach(d => {
      d.constrainedLocations.forEach((row: any) => {
        const key = row.code ?? row.sector ?? row.airport
        const acc = locMap.get(key) ?? { totalDla: 0, flightImpact: 0 }
        acc.totalDla += row.totalDla
        acc.flightImpact += row.flightImpact
        locMap.set(key, acc)
      })
    })
    const constrainedLocations = Array.from(locMap.entries()).map(([code, v]) => ({
      code,
      totalDla: v.totalDla,
      flightImpact: v.flightImpact,
      averageDla: v.flightImpact > 0 ? +(v.totalDla / v.flightImpact).toFixed(4) : 0,
    }))

    // Aggregate departure airports
    const airportMap = new Map<string, { count: number; color: string }>()
    docs.forEach(d => {
      d.departureAirports.forEach((row: any) => {
        const acc = airportMap.get(row.label) ?? { count: 0, color: row.color }
        acc.count += row.count
        airportMap.set(row.label, acc)
      })
    })
    const airportTotal = Array.from(airportMap.values()).reduce((s, v) => s + v.count, 0)
    const departureAirports = Array.from(airportMap.entries()).map(([label, v]) => ({
      label,
      count: v.count,
      color: v.color,
      percent: airportTotal > 0 ? +((v.count / airportTotal) * 100).toFixed(2) : 0,
    }))

    // Aggregate airlines
    const airlineMap = new Map<string, number>()
    docs.forEach(d => {
      d.airlines.forEach((row: any) => {
        airlineMap.set(row.name, (airlineMap.get(row.name) ?? 0) + row.value)
      })
    })
    const airlineTotal = Array.from(airlineMap.values()).reduce((s, v) => s + v, 0)
    const airlines = Array.from(airlineMap.entries())
      .map(([name, value]) => ({
        name,
        value,
        percent: airlineTotal > 0 ? +((value / airlineTotal) * 100).toFixed(2) : 0,
      }))
      .sort((a, b) => b.value - a.value)

    // Aggregate CTOT compliance — counts → percent
    const compMap = new Map<string, { count: number; color: string }>()
    docs.forEach(d => {
      d.ctotCompliance.forEach((row: any) => {
        const acc = compMap.get(row.label) ?? { count: 0, color: row.color }
        acc.count += row.count
        compMap.set(row.label, acc)
      })
    })
    const compTotal = Array.from(compMap.values()).reduce((s, v) => s + v.count, 0)
    const ctotCompliance = Array.from(compMap.entries()).map(([label, v]) => ({
      label,
      color: v.color,
      value: compTotal > 0 ? +((v.count / compTotal) * 100).toFixed(2) : 0,
    }))

    return { constrainedLocations, departureAirports, airlines, ctotCompliance }
  } catch (error) {
    console.error(`Error fetching ${collectionName} from MongoDB:`, error)
    throw error
  } finally {
    await client.close()
  }
}

export const getGDPSectorData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(({ data: { year, fromMonth, toMonth } }) =>
    aggregateGDPCollection('gdp_sector', year, fromMonth, toMonth),
  )

export const getGDPAirportData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(({ data: { year, fromMonth, toMonth } }) =>
    aggregateGDPCollection('gdp_airport', year, fromMonth, toMonth),
  )

export const getGDPWaypointData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(({ data: { year, fromMonth, toMonth } }) =>
    aggregateGDPCollection('gdp_waypoint', year, fromMonth, toMonth),
  )

// Aggregates per-month rows of {code, color, values: {total, average, max, flights}}.
// average is recomputed as sum(total)/sum(flights); max is max-across-months.
function aggregateMultiMetric(monthlyRows: Array<{ code: string; color: string; values: Record<string, number> }>[]) {
  const map = new Map<string, { color: string; total: number; flights: number; max: number }>()
  monthlyRows.forEach(rows => {
    rows.forEach(r => {
      const acc = map.get(r.code) ?? { color: r.color, total: 0, flights: 0, max: 0 }
      acc.total += r.values.total ?? 0
      acc.flights += r.values.flights ?? 0
      acc.max = Math.max(acc.max, r.values.max ?? 0)
      map.set(r.code, acc)
    })
  })
  return Array.from(map.entries()).map(([code, v]) => ({
    code,
    color: v.color,
    values: {
      total: v.total,
      average: v.flights > 0 ? +(v.total / v.flights).toFixed(3) : 0,
      max: v.max,
      flights: v.flights,
    },
  }))
}

export const getATFMByLocationData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('atfm_by_location')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in atfm_by_location for the selected range')
      }

      const byLocation = aggregateMultiMetric(docs.map(d => d.byLocation))
      const byCarrier = aggregateMultiMetric(docs.map(d => d.byCarrier))

      return { byLocation, byCarrier }
    } catch (error) {
      console.error('Error fetching atfm_by_location from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const getDepartureAirportData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('departure_airport')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in departure_airport for the selected range')
      }

      const gdpTypes = ['airport', 'sector', 'waypoint'] as const
      const byGdpType: Record<string, { monthly: any[]; compliance: any[] }> = {}
      for (const t of gdpTypes) {
        const monthly = docs.map(d => {
          const idx = parseInt(d.month, 10) - 1
          return {
            x: `${MONTH_LABELS[idx] ?? d.month} ${d.year.slice(2)}`,
            values: { flights: d.byGdpType[t].flights },
            lineValue: d.byGdpType[t].avgDelay,
          }
        })

        // Weighted-average compliance segments by flights
        const segmentTotals = { compliant: 0, early: 0, late: 0, noInfo: 0 }
        let totalFlights = 0
        docs.forEach(d => {
          const f = d.byGdpType[t].flights
          totalFlights += f
          segmentTotals.compliant += d.byGdpType[t].compliance.compliant * f
          segmentTotals.early += d.byGdpType[t].compliance.early * f
          segmentTotals.late += d.byGdpType[t].compliance.late * f
          segmentTotals.noInfo += d.byGdpType[t].compliance.noInfo * f
        })
        const compliance = [
          { key: 'compliant', label: 'Compliant', color: '#a5eafe', value: +(segmentTotals.compliant / Math.max(totalFlights, 1)).toFixed(2) },
          { key: 'early', label: 'Early', color: '#ffb783', value: +(segmentTotals.early / Math.max(totalFlights, 1)).toFixed(2) },
          { key: 'late', label: 'Late', color: '#ffdad6', value: +(segmentTotals.late / Math.max(totalFlights, 1)).toFixed(2) },
          { key: 'noInfo', label: 'No Info', color: '#e1e3e4', value: +(segmentTotals.noInfo / Math.max(totalFlights, 1)).toFixed(2) },
        ]
        byGdpType[t] = { monthly, compliance }
      }

      // Aggregate airlines
      const airlineMap = new Map<string, number>()
      docs.forEach(d => {
        d.airlines.forEach((a: any) => {
          airlineMap.set(a.name, (airlineMap.get(a.name) ?? 0) + a.value)
        })
      })
      const total = Array.from(airlineMap.values()).reduce((s, v) => s + v, 0)
      const airlines = Array.from(airlineMap.entries())
        .map(([name, value]) => ({
          name,
          value,
          percent: total > 0 ? +((value / total) * 100).toFixed(2) : 0,
        }))
        .sort((a, b) => b.value - a.value)

      return { byGdpType, airlines }
    } catch (error) {
      console.error('Error fetching departure_airport from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getLocationSpecificStatsData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('location_specific_stats')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in location_specific_stats for the selected range')
      }

      const metrics = docs[0].metrics as Array<{ key: string; label: string }>
      const locations = Object.keys(docs[0].stats)

      // Aggregate stats: sum days/programs/flights, average delays, max max
      const aggStats: Record<string, Record<string, number | null>> = {}
      for (const loc of locations) {
        const agg: Record<string, number | null> = {
          daysActivated: 0,
          programsActivated: 0,
          flightCount: 0,
          avgDelay: 0,
          maxDelay: 0,
          totalDelay: 0,
          finalDla: 0,
        }
        let flightCountSamples = 0
        let avgDelaySamples = 0
        let maxDelayHas = false
        let totalDelaySamples = 0
        let finalDlaSamples = 0
        docs.forEach(d => {
          const s = d.stats[loc]
          agg.daysActivated = (agg.daysActivated as number) + (s.daysActivated ?? 0)
          agg.programsActivated = (agg.programsActivated as number) + (s.programsActivated ?? 0)
          if (s.flightCount != null) {
            agg.flightCount = (agg.flightCount as number) + s.flightCount
            flightCountSamples++
          }
          if (s.avgDelay != null) {
            agg.avgDelay = (agg.avgDelay as number) + s.avgDelay
            avgDelaySamples++
          }
          if (s.maxDelay != null) {
            agg.maxDelay = Math.max(agg.maxDelay as number, s.maxDelay)
            maxDelayHas = true
          }
          if (s.totalDelay != null) {
            agg.totalDelay = (agg.totalDelay as number) + s.totalDelay
            totalDelaySamples++
          }
          if (s.finalDla != null) {
            agg.finalDla = (agg.finalDla as number) + s.finalDla
            finalDlaSamples++
          }
        })
        if (flightCountSamples === 0) agg.flightCount = null
        agg.avgDelay = avgDelaySamples > 0 ? Math.round((agg.avgDelay as number) / avgDelaySamples) : null
        if (!maxDelayHas) agg.maxDelay = null
        if (totalDelaySamples === 0) agg.totalDelay = null
        if (finalDlaSamples === 0) agg.finalDla = null
        aggStats[loc] = agg
      }

      // Aggregate airlines
      const airlineMap = new Map<string, number>()
      docs.forEach(d => {
        d.airlines.forEach((a: any) => {
          airlineMap.set(a.name, (airlineMap.get(a.name) ?? 0) + a.value)
        })
      })
      const airlineTotal = Array.from(airlineMap.values()).reduce((s, v) => s + v, 0)
      const airlines = Array.from(airlineMap.entries())
        .map(([name, value]) => ({
          name,
          value,
          percent: airlineTotal > 0 ? +((value / airlineTotal) * 100).toFixed(2) : 0,
        }))
        .sort((a, b) => b.value - a.value)

      // Aggregate departure airports
      const depMap = new Map<string, { count: number; color: string }>()
      docs.forEach(d => {
        d.depAirports.forEach((a: any) => {
          const acc = depMap.get(a.label) ?? { count: 0, color: a.color }
          acc.count += a.count
          depMap.set(a.label, acc)
        })
      })
      const depTotal = Array.from(depMap.values()).reduce((s, v) => s + v.count, 0)
      const depAirports = Array.from(depMap.entries()).map(([label, v]) => ({
        label,
        count: v.count,
        color: v.color,
        percent: depTotal > 0 ? +((v.count / depTotal) * 100).toFixed(2) : 0,
      }))

      // Monthly trend (flights + avgDelay)
      const monthlyTrend = docs.map(d => {
        const idx = parseInt(d.month, 10) - 1
        return {
          x: `${MONTH_LABELS[idx] ?? d.month} ${d.year.slice(2)}`,
          values: { flights: d.monthlyTrend.flightCount },
          lineValue: d.monthlyTrend.avgDelay,
        }
      })

      return { metrics, locations, stats: aggStats, airlines, depAirports, monthlyTrend }
    } catch (error) {
      console.error('Error fetching location_specific_stats from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getProgramSpecificData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('program_specific')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in program_specific for the selected range')
      }

      // List of unique program ids
      const programIds: string[] = Array.from(
        new Set(docs.flatMap(d => (d.programs as any[]).map(p => p.id))),
      )

      // Return latest snapshot per program from the range
      const programs = programIds.map(id => {
        const sample = docs
          .flatMap(d => d.programs as any[])
          .filter(p => p.id === id)
          .pop()
        return sample
      })

      const delayCategories = docs[0].delayCategories

      return { programs, delayCategories }
    } catch (error) {
      console.error('Error fetching program_specific from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getComplianceWindowData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('compliance_window')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in compliance_window for the selected range')
      }

      // Return raw delta histograms per GDP type so the client can re-bucket
      // compliant/early/late as the window sliders move.
      const histMin = docs[0].histMin ?? -60
      const TYPES = ['all', 'airport', 'sector', 'waypoint'] as const
      const byType: Record<string, Array<{ x: string; hist: number[]; noInfo: number; total: number }>> = {}
      for (const t of TYPES) {
        byType[t] = docs.map(d => ({
          x: `${d.month}/${String(d.year).slice(2)}`,
          hist: d.byType[t].hist as number[],
          noInfo: d.byType[t].noInfo as number,
          total: d.byType[t].total as number,
        }))
      }

      return { histMin, byType }
    } catch (error) {
      console.error('Error fetching compliance_window from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getCTOTRevisionData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('ctot_revision')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in ctot_revision for the selected range')
      }

      // Monthly revision % timeline (one bar per month)
      const monthlyTimeline = docs.map(d => {
        const idx = parseInt(d.month, 10) - 1
        return {
          x: `${MONTH_LABELS[idx] ?? d.month} ${d.year.slice(2)}`,
          values: { revised: d.monthlyRevisionPct },
        }
      })

      // Carrier revision %, weighted by flights
      const carrierMap = new Map<string, { revised: number; flights: number }>()
      docs.forEach(d => {
        d.carriers.forEach((c: any) => {
          const acc = carrierMap.get(c.code) ?? { revised: 0, flights: 0 }
          acc.revised += c.revisedPct * c.flights
          acc.flights += c.flights
          carrierMap.set(c.code, acc)
        })
      })
      const carriers = Array.from(carrierMap.entries())
        .map(([label, v]) => ({
          label,
          count: v.flights,
          percent: v.flights > 0 ? +(v.revised / v.flights).toFixed(2) : 0,
        }))
        .sort((a, b) => b.percent - a.percent)

      // Histogram: sum counts per bin center across months
      const histMap = new Map<number, number>()
      docs.forEach(d => {
        d.histogram.forEach((bin: any) => {
          histMap.set(bin.center, (histMap.get(bin.center) ?? 0) + bin.count)
        })
      })
      const histogram = Array.from(histMap.entries())
        .map(([center, count]) => ({ x: String(center), values: { count } }))
        .sort((a, b) => Number(a.x) - Number(b.x))

      return { monthlyTimeline, carriers, histogram }
    } catch (error) {
      console.error('Error fetching ctot_revision from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getFPLLeadTimeData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('fpl_lead_time')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in fpl_lead_time for the selected range')
      }

      // Lead time timeline: one bar per month with stacked percentages + line
      const leadTimeMonthly = docs.map(d => {
        const idx = parseInt(d.month, 10) - 1
        return {
          x: MONTH_LABELS[idx] ?? d.month,
          values: {
            acceptable: d.leadStatus.acceptable,
            late: d.leadStatus.late,
            null: d.leadStatus.null,
          },
          lineValue: d.leadStatus.totalFlights,
        }
      })

      // Aggregate airline late counts across months
      const airlineMap = new Map<string, number>()
      docs.forEach(d => {
        d.lateAirlines.forEach((r: any) => {
          airlineMap.set(r.code, (airlineMap.get(r.code) ?? 0) + r.count)
        })
      })
      const airlineTotal = Array.from(airlineMap.values()).reduce((s, v) => s + v, 0)
      const lateAirlines = Array.from(airlineMap.entries())
        .map(([label, count]) => ({
          label,
          count,
          percent: airlineTotal > 0 ? +((count / airlineTotal) * 100).toFixed(2) : 0,
        }))
        .sort((a, b) => b.count - a.count)

      // Aggregate aerodrome late counts
      const aeroMap = new Map<string, number>()
      docs.forEach(d => {
        d.lateAerodromes.forEach((r: any) => {
          aeroMap.set(r.code, (aeroMap.get(r.code) ?? 0) + r.count)
        })
      })
      const aeroTotal = Array.from(aeroMap.values()).reduce((s, v) => s + v, 0)
      const lateAerodromes = Array.from(aeroMap.entries())
        .map(([label, count]) => ({
          label,
          count,
          percent: aeroTotal > 0 ? +((count / aeroTotal) * 100).toFixed(2) : 0,
        }))
        .sort((a, b) => b.count - a.count)

      return { leadTimeMonthly, lateAirlines, lateAerodromes }
    } catch (error) {
      console.error('Error fetching fpl_lead_time from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getAirborneDelayData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('airborne_delay')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .sort({ month: 1 })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in airborne_delay for the selected range')
      }

      // Category metadata (5 compliance buckets) from the "all" breakdown
      const categories = docs[0].byType.all.map((c: any) => ({
        key: c.key,
        label: c.label,
        color: c.color,
      }))

      // For each GDP type, a monthly series: [{ x: 'MM/YY', values: {catKey: avgDelay} }]
      const TYPES = ['all', 'airport', 'sector', 'waypoint'] as const
      const byType: Record<string, Array<{ x: string; values: Record<string, number> }>> = {}
      for (const t of TYPES) {
        byType[t] = docs.map(d => {
          const values: Record<string, number> = {}
          d.byType[t].forEach((c: any) => {
            values[c.key] = c.avgDelay
          })
          return { x: `${d.month}/${String(d.year).slice(2)}`, values }
        })
      }

      return { categories, byType }
    } catch (error) {
      console.error('Error fetching airborne_delay from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

// Aggregate compliance rows from any per-month doc field, recomputing the weighted %.
async function aggregateComplianceRows(
  collectionName: string,
  fieldName: string,
  year: string,
  fromMonth: string,
  toMonth: string,
) {
  const client = new MongoClient(uri)
  try {
    await client.connect()
    const db = client.db('atfm_kpi')
    const docs = await db
      .collection(collectionName)
      .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
      .toArray()

    if (docs.length === 0) {
      throw new Error(`No data found in ${collectionName} for the selected range`)
    }

    const map = new Map<string, { color: string; flights: number; compliantFlights: number }>()
    docs.forEach(d => {
      ;(d[fieldName] as any[]).forEach((r: any) => {
        const acc = map.get(r.code) ?? { color: r.color, flights: 0, compliantFlights: 0 }
        acc.flights += r.values.flights ?? 0
        acc.compliantFlights += r.values.compliantFlights ?? 0
        map.set(r.code, acc)
      })
    })
    return Array.from(map.entries())
      .map(([code, v]) => ({
        code,
        color: v.color,
        values: {
          compliance: v.flights > 0 ? +((v.compliantFlights / v.flights) * 100).toFixed(2) : 0,
          flights: v.flights,
        },
      }))
      .sort((a, b) => b.values.compliance - a.values.compliance)
  } finally {
    await client.close()
  }
}

export const getDomesticComplianceData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const centers = await aggregateComplianceRows(
      'domestic_compliance',
      'centers',
      year,
      fromMonth,
      toMonth,
    )
    return { centers }
  })

export const getComplianceComparisonData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('compliance_comparison')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in compliance_comparison for the selected range')
      }

      // Aggregate carriers: sum flights + compliantFlights, recompute weighted %
      const map = new Map<string, { color: string; flights: number; compliantFlights: number }>()
      docs.forEach(d => {
        d.carriers.forEach((r: any) => {
          const acc = map.get(r.code) ?? { color: r.color, flights: 0, compliantFlights: 0 }
          acc.flights += r.values.flights ?? 0
          acc.compliantFlights += r.values.compliantFlights ?? 0
          map.set(r.code, acc)
        })
      })
      const carriers = Array.from(map.entries())
        .map(([code, v]) => ({
          code,
          color: v.color,
          values: {
            compliance: v.flights > 0 ? +((v.compliantFlights / v.flights) * 100).toFixed(2) : 0,
            flights: v.flights,
          },
        }))
        .sort((a, b) => b.values.compliance - a.values.compliance)

      return { carriers }
    } catch (error) {
      console.error('Error fetching compliance_comparison from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })

export const getATFMByCauseData = createServerFn({ method: 'GET' })
  .inputValidator((input: { year: string; fromMonth: string; toMonth: string }) => input)
  .handler(async ({ data: { year, fromMonth, toMonth } }) => {
    const client = new MongoClient(uri)
    try {
      await client.connect()
      const db = client.db('atfm_kpi')
      const docs = await db
        .collection('atfm_by_cause')
        .find({ year, month: { $gte: fromMonth, $lte: toMonth } })
        .toArray()

      if (docs.length === 0) {
        throw new Error('No data found in atfm_by_cause for the selected range')
      }

      return { byCause: aggregateMultiMetric(docs.map(d => d.byCause)) }
    } catch (error) {
      console.error('Error fetching atfm_by_cause from MongoDB:', error)
      throw error
    } finally {
      await client.close()
    }
  })
