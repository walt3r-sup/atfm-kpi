import { MongoClient } from 'mongodb';

const uri = "mongodb://localhost:27017";
const client = new MongoClient(uri);

async function run() {
  try {
    await client.connect();
    const db = client.db("atfm_kpi");
    const collection = db.collection("overall_impact");

    // Clear existing data
    await collection.deleteMany({});

    const years = ["2024", "2025", "2026"];
    const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
    
    const documents = [];

    for (const year of years) {
      for (const month of months) {
        const y = parseInt(year);
        const m = parseInt(month);
        const seed = y * 100 + m;
        
        // Pseudo-random but deterministic helper
        const rand = (base, range) => Math.round(base + ((seed * 7 + 13) % range));
        const randF = (base, range) => +(base + ((seed * 7 + 13) % range) / 10).toFixed(2);
        
        // --- KPI values for this single month ---
        const kpi = {
          programs: { 
            airport: rand(40, 80), 
            sector: rand(20, 50), 
            waypoint: rand(0, 5) 
          },
          impactedFlights: { 
            airport: rand(2000, 3000), 
            sector: rand(800, 1500), 
            waypoint: rand(2, 15) 
          },
          averageDelay: { 
            airport: randF(7, 40), 
            sector: randF(6, 40), 
            waypoint: randF(2, 20) 
          },
          totalDelay: { 
            airport: rand(20000, 15000), 
            sector: rand(8000, 8000), 
            waypoint: rand(10, 30) 
          }
        };

        // --- Lead Time: only THIS month ---
        const dateStr = new Date(y, m - 1, 25).toISOString();
        const longLeadPct = randF(60, 150);
        const shortLeadPct = +(100 - longLeadPct).toFixed(2);
        const totalLeadFlights = rand(3000, 2000);
        const longLeadCount = Math.round(totalLeadFlights * longLeadPct / 100);
        const shortLeadCount = totalLeadFlights - longLeadCount;

        const leadTime = {
          monthly: [
            { date: dateStr, type: "Long Lead", value: longLeadPct },
            { date: dateStr, type: "Short Lead", value: shortLeadPct }
          ],
          overall: [
            { type: "Long Lead", value: longLeadPct, count: longLeadCount.toLocaleString() },
            { type: "Short Lead", value: shortLeadPct, count: shortLeadCount.toLocaleString() }
          ]
        };

        // --- Delay: only THIS month ---
        const flightCount = rand(3000, 4000);
        const airportDelay = randF(7, 40);
        const sectorDelay = randF(6, 40);
        const waypointDelay = randF(1, 30);

        const delay = {
          bars: [
            { date: dateStr, value: flightCount }
          ],
          lines: [
            { date: dateStr, type: "Airport", delay: airportDelay },
            { date: dateStr, type: "Sector", delay: sectorDelay },
            { date: dateStr, type: "Waypoint", delay: waypointDelay }
          ]
        };

        // --- Compliance: only THIS month ---
        const compliantPct = randF(60, 200);
        const noInfoPct = randF(5, 50);
        const latePct = randF(3, 40);
        const earlyPct = randF(2, 30);
        const largeLatePct = randF(1, 20);
        const largeEarlyPct = +(100 - compliantPct - noInfoPct - latePct - earlyPct - largeLatePct).toFixed(2);
        
        const totalCompFlights = rand(2500, 2000);
        
        const compliance = {
          monthly: [
            { date: dateStr, type: "Compliant", value: compliantPct },
            { date: dateStr, type: "No Info", value: noInfoPct },
            { date: dateStr, type: "Late", value: latePct },
            { date: dateStr, type: "Early", value: earlyPct },
            { date: dateStr, type: "Large Late", value: largeLatePct },
            { date: dateStr, type: "Large Early", value: Math.max(0, largeEarlyPct) }
          ],
          overall: [
            { type: "No Info", value: noInfoPct, count: Math.round(totalCompFlights * noInfoPct / 100).toLocaleString() },
            { type: "Large Late", value: largeLatePct, count: Math.round(totalCompFlights * largeLatePct / 100).toLocaleString() },
            { type: "Late", value: latePct, count: Math.round(totalCompFlights * latePct / 100).toLocaleString() },
            { type: "Early", value: earlyPct, count: Math.round(totalCompFlights * earlyPct / 100).toLocaleString() },
            { type: "Large Early", value: Math.max(0, largeEarlyPct), count: Math.round(totalCompFlights * Math.max(0, largeEarlyPct) / 100).toLocaleString() },
            { type: "Compliant", value: compliantPct, count: Math.round(totalCompFlights * compliantPct / 100).toLocaleString() }
          ]
        };

        documents.push({
          year,
          month,
          kpi,
          leadTime,
          delay,
          compliance
        });
      }
    }

    const result = await collection.insertMany(documents);
    console.log(`${result.insertedCount} documents inserted (${years.length} years × ${months.length} months).`);
  } finally {
    await client.close();
  }
}

run().catch(console.dir);
