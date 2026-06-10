import { createFileRoute, Link } from '@tanstack/react-router'
import FlightGlobe from '../components/FlightGlobe'

export const Route = createFileRoute('/')({
  component: Landing,
})

/* Concept cards — the four ideas the rest of the dashboard is built on. */
const CONCEPTS = [
  {
    icon: 'schedule',
    term: 'CTOT — Calculated Take-Off Time',
    body:
      'The slot a regulated flight is given. It must get airborne inside a narrow window around this time (typically −5 / +10 min). Miss it and the slot is lost.',
  },
  {
    icon: 'flight_takeoff',
    term: 'EOBT & Lead Time',
    body:
      'EOBT is when a flight plans to push back. Lead time is the gap between when its CTOT is issued and its EOBT — long lead lets operators re-plan; short lead means a last-minute scramble.',
  },
  {
    icon: 'rule',
    term: 'Compliance',
    body:
      'Did the aircraft actually take off inside its CTOT window? The core KPI — bucketed as Compliant, Early/Late, Large Early/Late, or No Info.',
  },
  {
    icon: 'location_on',
    term: 'Constrained Location',
    body:
      'Where the bottleneck sits. A regulation can protect an Airport, an en-route Sector, or a single Waypoint — each metered independently.',
  },
] as const

/* Plain-language glossary for the rest of the acronym soup. */
const GLOSSARY = [
  ['ATFM', 'Air Traffic Flow Management — balancing demand against capacity so no airport or sector is overloaded.'],
  ['GDP', 'Ground Delay Program — an ATFM measure that holds flights on the ground at origin instead of stacking them in the air.'],
  ['Regulation', 'A capacity cap on a location for a time window. Flights crossing it are issued CTOTs to meter the flow.'],
  ['Slot', 'A flight’s reserved place in the metered flow — expressed to the crew as a CTOT.'],
  ['Recovery Rate', 'The higher throughput allowed once the constraint eases, used to clear the backlog.'],
  ['Exemption', 'Flights a regulation deliberately spares (e.g. certain origins, airlines, or already-airborne traffic).'],
] as const

function Landing() {
  return (
    <div className="bg-background min-h-screen">
      {/* Hero */}
      <section className="max-w-[1100px] mx-auto px-6 md:px-8 pt-16 pb-10 text-center">
        <p className="text-primary font-semibold tracking-tight text-[15px] mb-3">
          Thailand · Post-Operations Analysis
        </p>
        <h1 className="font-headline-lg text-on-surface text-[40px] md:text-[52px] leading-[1.05] tracking-[-0.025em] font-semibold">
          The flow behind every flight.
        </h1>
        <p className="mt-5 text-on-surface-variant text-[19px] md:text-[21px] leading-relaxed max-w-[640px] mx-auto">
          When skies get busy, Air Traffic Flow Management keeps them safe — metering
          departures on the ground instead of crowding them in the air. This is how it works,
          and how we measure it.
        </p>
      </section>

      {/* Globe hero tile */}
      <section className="max-w-[1280px] mx-auto px-6 md:px-8 pb-20">
        <FlightGlobe height="68vh" title="One day over Thai airspace · 18 Feb 2026" />
        <p className="mt-4 text-center text-on-surface-variant text-[13px]">
          Every arc is a real flight from a single day. Drag to spin · scroll to zoom · watch a
          full day replay.
        </p>
      </section>

      {/* What is ATFM */}
      <section className="bg-surface-container-lowest border-y border-outline-variant">
        <div className="max-w-[980px] mx-auto px-6 md:px-8 py-20 grid md:grid-cols-[1fr_1.3fr] gap-10 items-start">
          <div>
            <span className="material-symbols-outlined text-primary text-[40px]">conversion_path</span>
            <h2 className="mt-3 font-headline-lg text-on-surface text-[32px] leading-[1.1] tracking-[-0.02em] font-semibold">
              What is ATFM?
            </h2>
          </div>
          <div className="text-on-surface-variant text-[17px] leading-[1.6] flex flex-col gap-4">
            <p>
              <strong className="text-on-surface">Air Traffic Flow Management</strong> is the art of
              matching how much traffic <em>wants</em> to use a piece of airspace or a runway against
              how much that piece can <em>safely</em> handle. When demand outstrips capacity — bad
              weather, a runway closure, a saturated sector — something has to give.
            </p>
            <p>
              Rather than let aircraft pile up in holding patterns (burning fuel, raising risk), ATFM
              reaches back in time and space: it slows the flow at the source. Flights are sequenced,
              re-routed, or held on the ground so that arrivals trickle in at a rate the system can
              absorb. Safer, cheaper, and far less carbon than circling at 30,000 ft.
            </p>
          </div>
        </div>
      </section>

      {/* What is GDP */}
      <section>
        <div className="max-w-[980px] mx-auto px-6 md:px-8 py-20 grid md:grid-cols-[1.3fr_1fr] gap-10 items-start">
          <div className="text-on-surface-variant text-[17px] leading-[1.6] flex flex-col gap-4 order-2 md:order-1">
            <p>
              A <strong className="text-on-surface">Ground Delay Program</strong> is ATFM&rsquo;s most
              common tool. When a destination — say an airport, sector, or waypoint — can only accept,
              for example, 20 flights an hour instead of 30, a GDP issues each affected flight a
              <strong className="text-on-surface"> CTOT</strong>: a precise take-off slot calculated so
              everyone arrives within capacity.
            </p>
            <p>
              The delay is taken comfortably at the gate, not anxiously in the air. As the constraint
              clears, a higher <em>recovery rate</em> drains the backlog. Some flights are
              <em> exempted</em>; the rest fly to their slots — and how well they hit those slots is
              exactly what this dashboard measures.
            </p>
          </div>
          <div className="order-1 md:order-2">
            <span className="material-symbols-outlined text-primary text-[40px]">flight_land</span>
            <h2 className="mt-3 font-headline-lg text-on-surface text-[32px] leading-[1.1] tracking-[-0.02em] font-semibold">
              What is a GDP?
            </h2>
          </div>
        </div>
      </section>

      {/* Core concepts grid */}
      <section className="bg-surface-container-lowest border-y border-outline-variant">
        <div className="max-w-[1100px] mx-auto px-6 md:px-8 py-20">
          <h2 className="font-headline-lg text-on-surface text-[28px] tracking-[-0.02em] font-semibold mb-2">
            Four ideas to know
          </h2>
          <p className="text-on-surface-variant text-[17px] mb-10">
            Everything in the reports below is built on these.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {CONCEPTS.map((c) => (
              <div
                key={c.term}
                className="bg-surface border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
              >
                <span className="material-symbols-outlined text-primary text-[28px]">{c.icon}</span>
                <h3 className="text-on-surface font-semibold text-[17px] tracking-[-0.01em]">{c.term}</h3>
                <p className="text-on-surface-variant text-[15px] leading-[1.5]">{c.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Glossary */}
      <section>
        <div className="max-w-[980px] mx-auto px-6 md:px-8 py-20">
          <h2 className="font-headline-lg text-on-surface text-[28px] tracking-[-0.02em] font-semibold mb-10">
            The acronym soup, decoded
          </h2>
          <dl className="divide-y divide-outline-variant border-t border-outline-variant">
            {GLOSSARY.map(([term, def]) => (
              <div key={term} className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 md:gap-8 py-5">
                <dt className="font-data-mono text-primary font-semibold text-[15px]">{term}</dt>
                <dd className="text-on-surface-variant text-[16px] leading-[1.55]">{def}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* CTA into the dashboards */}
      <section className="bg-surface-container-lowest border-t border-outline-variant">
        <div className="max-w-[980px] mx-auto px-6 md:px-8 py-20 text-center">
          <h2 className="font-headline-lg text-on-surface text-[32px] tracking-[-0.02em] font-semibold">
            See it in the numbers.
          </h2>
          <p className="mt-4 text-on-surface-variant text-[18px] max-w-[560px] mx-auto">
            Programs activated, flights impacted, delay absorbed, and how tightly crews flew their
            slots — across every constrained airport, sector, and waypoint in Thai airspace.
          </p>
          <Link
            to="/overall-impact"
            className="inline-flex items-center gap-2 mt-8 rounded-full bg-primary text-on-primary px-6 py-3 text-[17px] font-medium tracking-[-0.01em] transition-transform active:scale-95"
          >
            Open the dashboard
            <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
