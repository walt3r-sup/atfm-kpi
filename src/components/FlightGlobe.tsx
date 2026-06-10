import { useEffect, useRef, useState, type ReactNode } from "react"
import * as THREE from "three"
import { AIRPORTS, FLIGHTS, BORDERS, FLIGHT_DATE } from "./FlightGlobe.data"

/* ------------------------------------------------------------------ *
 *  FlightGlobe — real flight data (2026-02-18) on a 3D globe.
 *  Fully offline: flights + airport coordinates embedded (see
 *  FlightGlobe.data.ts), no network. Drag to spin · scroll to zoom ·
 *  24h+ replay with travelling arcs.
 * ------------------------------------------------------------------ */

const R = 100 // globe radius (world units)

function latLngToVec3(lat: number, lng: number, r: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lng + 180) * (Math.PI / 180)
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  )
}

function slerpDir(a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  const av = a.clone().normalize()
  const bv = b.clone().normalize()
  const dot = THREE.MathUtils.clamp(av.dot(bv), -1, 1)
  const omega = Math.acos(dot)
  if (omega < 1e-6) return av
  const so = Math.sin(omega)
  return av
    .multiplyScalar(Math.sin((1 - t) * omega) / so)
    .add(bv.multiplyScalar(Math.sin(t * omega) / so))
    .normalize()
}

function softSprite(): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const g = c.getContext("2d")!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, "rgba(255,255,255,1)")
  grad.addColorStop(0.35, "rgba(255,255,255,0.85)")
  grad.addColorStop(1, "rgba(255,255,255,0)")
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function textSprite(text: string): THREE.Sprite {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 64
  const g = c.getContext("2d")!
  g.font = "600 30px 'JetBrains Mono', monospace"
  g.fillStyle = "rgba(190,226,255,0.95)"
  g.textAlign = "center"
  g.textBaseline = "middle"
  g.shadowColor = "rgba(0,0,0,0.9)"
  g.shadowBlur = 8
  g.fillText(text, 128, 32)
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthTest: true,
    }),
  )
  s.scale.set(22, 5.5, 1)
  return s
}

const ARC_VERT = `
  attribute float aAlong, aDep, aSpan, aAmber;
  uniform float uTime, uTrail;
  varying float vA, vAmber;
  void main(){
    float p = (uTime - aDep) / aSpan;
    float d = p - aAlong;
    float a = (d >= 0.0 && d <= uTrail) ? (1.0 - d / uTrail) : 0.0;
    vA = a; vAmber = aAmber;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const ARC_FRAG = `
  precision highp float;
  varying float vA, vAmber;
  void main(){
    if (vA <= 0.002) discard;
    vec3 col = mix(vec3(0.40,0.90,1.0), vec3(1.0,0.78,0.42), vAmber);
    gl_FragColor = vec4(col, pow(vA, 0.6));
  }
`
const PT_VERT = `
  attribute float aSize;
  uniform float uPulse;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPulse * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`
const PT_FRAG = `
  precision highp float;
  uniform sampler2D uMap;
  void main(){
    vec4 t = texture2D(uMap, gl_PointCoord);
    if (t.a < 0.05) discard;
    gl_FragColor = vec4(vec3(0.55,0.85,1.0), t.a);
  }
`

export interface FlightGlobeProps {
  /** Extra classes for the outer container (e.g. margins). */
  className?: string
  /** Container height — number (px) or any CSS length. Defaults to "74vh". */
  height?: number | string
  /** Heading shown top-left over the globe. */
  title?: string
}

export default function FlightGlobe({
  className = "",
  height = "74vh",
  title = "Flight Network · Bangkok & beyond",
}: FlightGlobeProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [clock, setClock] = useState("Feb 18 · 00:00")
  const [stats, setStats] = useState<{ used: number; airports: number } | null>(null)
  const pausedRef = useRef(false)
  const autoRef = useRef(true)
  const [paused, setPaused] = useState(false)
  const [auto, setAuto] = useState(true)
  useEffect(() => void (pausedRef.current = paused), [paused])
  useEffect(() => void (autoRef.current = auto), [auto])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    let W = mount.clientWidth
    let H = mount.clientHeight

    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    renderer.setSize(W, H)
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 5000)
    camera.position.set(0, 0, 300)
    const globe = new THREE.Group()
    scene.add(globe)

    // ocean
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(R, 64, 64),
        new THREE.MeshBasicMaterial({ color: 0x081325 }),
      ),
    )
    // atmosphere
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(R * 1.16, 64, 64),
        new THREE.ShaderMaterial({
          transparent: true,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          uniforms: { c: { value: new THREE.Color(0x3aa0ff) } },
          vertexShader: `varying vec3 n; void main(){ n=normalize(normalMatrix*normal);
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
          fragmentShader: `varying vec3 n; uniform vec3 c; void main(){
            float i=pow(0.7-dot(n,vec3(0.0,0.0,1.0)),3.0);
            gl_FragColor=vec4(c, clamp(i,0.0,1.0)*0.85);}`,
        }),
      ),
    )
    // real country borders (simplified from Natural Earth, merged to one draw call)
    {
      const seg: number[] = []
      for (const ring of BORDERS) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]
          const b = ring[(i + 1) % ring.length]
          const va = latLngToVec3(a[1], a[0], R * 1.003)
          const vb = latLngToVec3(b[1], b[0], R * 1.003)
          seg.push(va.x, va.y, va.z, vb.x, vb.y, vb.z)
        }
      }
      const bgeo = new THREE.BufferGeometry()
      bgeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(seg), 3))
      globe.add(
        new THREE.LineSegments(
          bgeo,
          new THREE.LineBasicMaterial({ color: 0x4f8fc4, transparent: true, opacity: 0.66 }),
        ),
      )
    }
    // stars
    {
      const sp = new Float32Array(1400 * 3)
      for (let i = 0; i < 1400; i++) {
        const u = Math.random() * 2 - 1
        const a = Math.random() * Math.PI * 2
        const s = Math.sqrt(1 - u * u)
        const rr = 900 + Math.random() * 900
        sp.set([Math.cos(a) * s * rr, Math.sin(a) * s * rr, u * rr], i * 3)
      }
      const gg = new THREE.BufferGeometry()
      gg.setAttribute("position", new THREE.BufferAttribute(sp, 3))
      scene.add(
        new THREE.Points(
          gg,
          new THREE.PointsMaterial({ color: 0x555566, size: 1.3, sizeAttenuation: false }),
        ),
      )
    }

    // --- orientation & spin axis -------------------------------------
    // The globe rotates about its polar (N–S) axis, and the angle is
    // driven by the replay clock: it sweeps SPIN_MIN -> SPIN_MAX across
    // one day, so the rotation "complies with time".
    const SPIN_TILT = 0.35
    const SPIN_MIN = -Math.PI / 6 // globe angle at the start of the day
    const SPIN_MAX = Math.PI / 6 // globe angle at the end of the day (rotation tracks the clock)
    const REPLAY_SECONDS = 96 // real seconds for one full day replay
    const FRONT_LNG = 100.6
    const frontDir = latLngToVec3(0, FRONT_LNG, 1).normalize() // equator point -> pure yaw, poles stay vertical
    const qFace = new THREE.Quaternion().setFromUnitVectors(frontDir, new THREE.Vector3(0, 0, 1))
    const qTilt0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), SPIN_TILT)
    const qBase = new THREE.Quaternion().copy(qTilt0).multiply(qFace)
    const qUser = new THREE.Quaternion() // persists manual drag
    const qTime = new THREE.Quaternion() // time-driven spin about the polar axis
    globe.quaternion.copy(qBase)

    // ---- build arcs (single LineSegments draw call) -----------------
    const SEG = 22
    const pos: number[] = []
    const along: number[] = []
    const dep: number[] = []
    const span: number[] = []
    const amber: number[] = []
    const counts: Record<string, number> = {}
    let maxArr = 86400
    let used = 0
    const getLL = (c: string): [number, number] | undefined => AIRPORTS[c]
    for (const [adep, ades, td, ta] of FLIGHTS) {
      if (adep === ades) continue
      const A = getLL(adep)
      const B = getLL(ades)
      if (!A || !B) continue
      const s = latLngToVec3(A[0], A[1], R * 1.01)
      const e = latLngToVec3(B[0], B[1], R * 1.01)
      const lift = R + s.distanceTo(e) * 0.42
      const c1 = slerpDir(s, e, 0.25).multiplyScalar(lift)
      const c2 = slerpDir(s, e, 0.75).multiplyScalar(lift)
      const pts = new THREE.CubicBezierCurve3(s, c1, c2, e).getPoints(SEG)
      const isLong = s.distanceTo(e) > R * 0.9 ? 1 : 0
      const sp = Math.max(ta - td, 60)
      for (let i = 0; i < SEG; i++) {
        const p0 = pts[i]
        const p1 = pts[i + 1]
        pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
        along.push(i / SEG, (i + 1) / SEG)
        dep.push(td, td)
        span.push(sp, sp)
        amber.push(isLong, isLong)
      }
      counts[adep] = (counts[adep] || 0) + 1
      counts[ades] = (counts[ades] || 0) + 1
      maxArr = Math.max(maxArr, ta)
      used++
    }
    const loopSpan = maxArr + 1200

    const ag = new THREE.BufferGeometry()
    ag.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3))
    ag.setAttribute("aAlong", new THREE.BufferAttribute(new Float32Array(along), 1))
    ag.setAttribute("aDep", new THREE.BufferAttribute(new Float32Array(dep), 1))
    ag.setAttribute("aSpan", new THREE.BufferAttribute(new Float32Array(span), 1))
    ag.setAttribute("aAmber", new THREE.BufferAttribute(new Float32Array(amber), 1))
    const arcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: ARC_VERT,
      fragmentShader: ARC_FRAG,
      uniforms: { uTime: { value: 0 }, uTrail: { value: 0.45 } },
    })
    globe.add(new THREE.LineSegments(ag, arcMat))

    // airport nodes (one Points layer, sized by traffic)
    const codes = Object.keys(counts)
    const ppos: number[] = []
    const psize: number[] = []
    for (const c of codes) {
      const A = getLL(c)
      if (!A) continue
      const v = latLngToVec3(A[0], A[1], R * 1.012)
      ppos.push(v.x, v.y, v.z)
      psize.push(1.2 + Math.sqrt(counts[c]) * 0.9)
    }
    const pg = new THREE.BufferGeometry()
    pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ppos), 3))
    pg.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(psize), 1))
    const ptMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: PT_VERT,
      fragmentShader: PT_FRAG,
      uniforms: { uMap: { value: softSprite() }, uPulse: { value: 1 } },
    })
    globe.add(new THREE.Points(pg, ptMat))

    // labels for busiest hubs
    for (const c of codes.sort((a, b) => counts[b] - counts[a]).slice(0, 12)) {
      const A = getLL(c)
      if (!A) continue
      const lab = textSprite(c)
      lab.position.copy(latLngToVec3(A[0], A[1], R * 1.05))
      globe.add(lab)
    }
    setStats({ used, airports: codes.length })

    // ---- controls (quaternion trackball) ----------------------------
    let dragging = false
    let px = 0
    let py = 0
    let idle = 0
    const qx = new THREE.Quaternion()
    const qy = new THREE.Quaternion()
    const xAxis = new THREE.Vector3(1, 0, 0)
    const yAxis = new THREE.Vector3(0, 1, 0)
    const onDown = (e: PointerEvent) => {
      dragging = true
      idle = 0
      px = e.clientX
      py = e.clientY
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const cx = e.clientX
      const cy = e.clientY
      qy.setFromAxisAngle(yAxis, (cx - px) * 0.005)
      qx.setFromAxisAngle(xAxis, (cy - py) * 0.005)
      qUser.premultiply(qy).premultiply(qx)
      px = cx
      py = cy
    }
    const onUp = () => {
      dragging = false
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      camera.position.z = THREE.MathUtils.clamp(camera.position.z + e.deltaY * 0.22, 150, 520)
    }
    const el = renderer.domElement
    el.addEventListener("pointerdown", onDown)
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    el.addEventListener("wheel", onWheel, { passive: false })
    const ro = new ResizeObserver(() => {
      W = mount.clientWidth
      H = mount.clientHeight
      camera.aspect = W / H
      camera.updateProjectionMatrix()
      renderer.setSize(W, H)
    })
    ro.observe(mount)

    // ---- loop -------------------------------------------------------
    const base = new Date(`${FLIGHT_DATE}T00:00:00`)
    let raf = 0
    let lastLbl = ""
    let simT = 0 // pausable replay clock (seconds into the day)
    let lastNow = 0
    let spinAngle = SPIN_MIN // current globe angle, driven by the clock
    const tick = () => {
      const now = performance.now()
      const dt = lastNow ? (now - lastNow) / 1000 : 0
      lastNow = now
      if (!pausedRef.current) simT = (simT + dt * (loopSpan / REPLAY_SECONDS)) % loopSpan
      const t = simT
      idle += 0.016
      if (autoRef.current) spinAngle = SPIN_MIN + (t / loopSpan) * (SPIN_MAX - SPIN_MIN)
      qTime.setFromAxisAngle(yAxis, spinAngle) // angle tracks the time of day...
      globe.quaternion.copy(qUser).multiply(qBase).multiply(qTime) // ...spin about polar axis, drag preserved
      if (!pausedRef.current) arcMat.uniforms.uTime.value = t
      ptMat.uniforms.uPulse.value = 1 + Math.sin(now * 0.003) * 0.12
      renderer.render(scene, camera)

      const d = new Date(base.getTime() + Math.floor(t) * 1000)
      const lbl =
        d.toLocaleString("en-US", { month: "short", day: "2-digit" }) +
        " · " +
        String(d.getHours()).padStart(2, "0") +
        ":" +
        String(d.getMinutes()).padStart(2, "0")
      if (lbl !== lastLbl) {
        lastLbl = lbl
        setClock(lbl)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      el.removeEventListener("pointerdown", onDown)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      el.removeEventListener("wheel", onWheel)
      renderer.dispose()
      if (el.parentNode) el.parentNode.removeChild(el)
    }
  }, [])

  return (
    <div
      className={className}
      style={{
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        position: "relative",
        width: "100%",
        height: typeof height === "number" ? `${height}px` : height,
        minHeight: 580,
        borderRadius: 18,
        overflow: "hidden",
        color: "#cfe3ff",
        background: "radial-gradient(120% 100% at 50% 0%, #0a1426 0%, #05080f 60%, #03050a 100%)",
        border: "1px solid #14233b",
        boxShadow: "0 30px 80px -30px rgba(0,0,0,0.9)",
      }}
    >
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=JetBrains+Mono:wght@400;500&display=swap');`}</style>
      <div ref={mountRef} style={{ position: "absolute", inset: 0, cursor: "grab" }} />

      <div style={{ position: "absolute", top: 22, left: 26, pointerEvents: "none" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontSize: 26, fontWeight: 600, color: "#eaf3ff", lineHeight: 1 }}>
          {title}
        </div>
        <div style={{ fontSize: 11, color: "#5d7da8", marginTop: 6, letterSpacing: 2 }}>
          {stats ? `${stats.used.toLocaleString()} FLIGHTS · ${stats.airports} AIRPORTS · ${FLIGHT_DATE}` : "…"}
        </div>
      </div>

      <div style={{ position: "absolute", top: 24, right: 26, textAlign: "right", pointerEvents: "none" }}>
        <div style={{ fontSize: 28, fontWeight: 500, color: "#eaf3ff", lineHeight: 1 }}>{clock}</div>
        <div style={{ fontSize: 10, color: "#5d7da8", letterSpacing: 2 }}>LOCAL CLOCK</div>
      </div>

      <div style={{ position: "absolute", bottom: 22, left: 26, display: "flex", gap: 10 }}>
        <Btn onClick={() => setPaused((p) => !p)}>{paused ? "▶ Play" : "❚❚ Pause"}</Btn>
        <Btn onClick={() => setAuto((r) => !r)}>{auto ? "◉ Auto-spin" : "○ Auto-spin"}</Btn>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 24,
          right: 26,
          fontSize: 10,
          color: "#4f6a92",
          letterSpacing: 1,
          textAlign: "right",
          pointerEvents: "none",
        }}
      >
        <span style={{ color: "#66e8ff" }}>—</span> domestic&nbsp;&nbsp;
        <span style={{ color: "#ffc77a" }}>—</span> long-haul
        <br />
        drag · scroll to zoom
      </div>
    </div>
  )
}

function Btn({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
        letterSpacing: 1,
        color: "#cfe3ff",
        background: "rgba(15,28,48,0.75)",
        border: "1px solid #21324d",
        borderRadius: 8,
        padding: "7px 12px",
        cursor: "pointer",
        backdropFilter: "blur(6px)",
      }}
    >
      {children}
    </button>
  )
}
