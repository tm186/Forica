import type { NextRequest } from "next/server"

function toDOY(d: Date) {
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const diff = Math.floor((+d - +start) / 86400000) + 1
  return diff
}
function doyDistance(a: number, b: number) {
  const diff = Math.abs(a - b)
  return Math.min(diff, 365 - diff)
}
function mphToMps(mph: number) {
  return mph * 0.44704
}
function heatIndexF(tF: number, rh: number) {
  // Rothfusz regression (approx)
  const T = tF
  const R = rh
  const c =
    -42.379 +
    2.04901523 * T +
    10.14333127 * R -
    0.22475541 * T * R -
    0.00683783 * T * T -
    0.05481717 * R * R +
    0.00122874 * T * T * R +
    0.00085282 * T * R * R -
    0.00000199 * T * T * R * R
  return c
}

export async function POST(req: NextRequest) {
  const { lat, lon, date, windowDays = 10, thresholds } = await req.json()

  if (typeof lat !== "number" || typeof lon !== "number" || !date) {
    return new Response(JSON.stringify({ error: "Invalid input" }), { status: 400 })
  }

  // Years to consider (1991-2020 climatology)
  const start = 19910101
  const end = 20201231
  const params = ["T2M", "T2M_MAX", "T2M_MIN", "RH2M", "PRECTOTCORR", "WS10M"].join(",")
  const apiKey = process.env.NASA_API_KEY || "TVM6CYI4Pchj5trpylhm2wsNjyHASDy5di43bTph" // uses provided key if env missing

  const url = new URL("https://power.larc.nasa.gov/api/temporal/daily/point")
  url.searchParams.set("parameters", params)
  url.searchParams.set("community", "RE")
  url.searchParams.set("latitude", String(lat))
  url.searchParams.set("longitude", String(lon))
  url.searchParams.set("start", String(start))
  url.searchParams.set("end", String(end))
  url.searchParams.set("format", "JSON")
  // Not all POWER endpoints use api_key, but add if present
  if (apiKey) url.searchParams.set("api_key", apiKey)

  const r = await fetch(url.toString(), { headers: { "Accept-Language": "en" } })
  if (!r.ok) {
    return new Response(JSON.stringify({ error: "NASA POWER fetch failed" }), { status: 500 })
  }
  const j = await r.json()

  const records = j?.properties?.parameter || {}
  const t2m: Record<string, number> = records?.T2M || {}
  const t2mMax: Record<string, number> = records?.T2M_MAX || {}
  const t2mMin: Record<string, number> = records?.T2M_MIN || {}
  const rh2m: Record<string, number> = records?.RH2M || {}
  const pr: Record<string, number> = records?.PRECTOTCORR || {}
  const ws10: Record<string, number> = records?.WS10M || {}

  const target = new Date(date + "T00:00:00Z")
  const targetDoy = toDOY(target)

  const keys = Object.keys(t2m).sort() // YYYYMMDD
  const windowKeys = keys.filter((k) => {
    const y = Number(k.slice(0, 4))
    const m = Number(k.slice(4, 6)) - 1
    const d = Number(k.slice(6, 8))
    const doy = toDOY(new Date(Date.UTC(y, m, d)))
    return doyDistance(doy, targetDoy) <= windowDays
  })

  const windyMps = mphToMps(Number(thresholds?.windyMph ?? 20))
  const hotF = Number(thresholds?.hotF ?? 90)
  const coldF = Number(thresholds?.coldF ?? 32)
  const wetMm = Number(thresholds?.wetMm ?? 10)
  const hiF = Number(thresholds?.heatIndexF ?? 95)

  let countHot = 0
  let countCold = 0
  let countWet = 0
  let countWindy = 0
  let countHI = 0

  for (const k of windowKeys) {
    const tF = t2m[k] !== undefined ? t2m[k] : t2mMax[k] // fallback
    const tMaxF = t2mMax[k]
    const tMinF = t2mMin[k]
    const rh = rh2m[k]
    const p = pr[k] // mm/day
    const w = ws10[k] // m/s
    if (tMaxF !== undefined && tMaxF >= hotF) countHot++
    if (tMinF !== undefined && tMinF <= coldF) countCold++
    if (p !== undefined && p >= wetMm) countWet++
    if (w !== undefined && w >= windyMps) countWindy++
    if (tF !== undefined && rh !== undefined && heatIndexF(tF, rh) >= hiF) countHI++
  }

  const n = windowKeys.length
  const categories = [
    { key: "very_hot", label: "Very Hot", count: countHot, probability: n ? countHot / n : 0 },
    { key: "very_cold", label: "Very Cold", count: countCold, probability: n ? countCold / n : 0 },
    { key: "very_wet", label: "Very Wet", count: countWet, probability: n ? countWet / n : 0 },
    { key: "very_windy", label: "Very Windy", count: countWindy, probability: n ? countWindy / n : 0 },
    { key: "very_uncomfortable", label: "Very Uncomfortable (HI)", count: countHI, probability: n ? countHI / n : 0 },
  ]

  return new Response(JSON.stringify({ sampleSize: n, windowDays, categories, meta: { lat, lon, date } }, null, 2), {
    headers: { "content-type": "application/json" },
  })
}
