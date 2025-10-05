import { NextResponse } from "next/server"
import { heatIndexCelsius } from "@/lib/heat-index"
import { toCSV } from "@/lib/csv"

const POWER_BASE = "https://power.larc.nasa.gov/api/temporal/daily/point"
const YEARS_START = 1991
const YEARS_END = 2020

function buildWindow(month: number, day: number, windowDays: number): Set<string> {
  const d = new Date(2001, month - 1, day)
  const keys = new Set<string>()
  for (let i = -windowDays; i <= windowDays; i++) {
    const dd = new Date(d)
    dd.setDate(d.getDate() + i)
    keys.add(`${dd.getMonth() + 1}-${dd.getDate()}`)
  }
  return keys
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const lat = Number(searchParams.get("lat"))
  const lon = Number(searchParams.get("lon"))
  const month = Number(searchParams.get("month"))
  const day = Number(searchParams.get("day"))
  const windowDays = Number(searchParams.get("windowDays") ?? 7)
  const label = searchParams.get("label") ?? undefined
  const metric = (searchParams.get("metric") ?? "t2m_mean") as
    | "t2m_mean"
    | "tmax_hot_pct"
    | "tmin_cold_pct"
    | "precip_wet_pct"
    | "wind_windy_pct"
    | "hi_hot_pct"

  const hotC = Number(searchParams.get("hotC") ?? 32)
  const coldC = Number(searchParams.get("coldC") ?? 0)
  const wetMM = Number(searchParams.get("wetMM") ?? 10)
  const windMS = Number(searchParams.get("windMS") ?? 10)
  const hiC = Number(searchParams.get("hiC") ?? 39)
  const download = searchParams.get("download") as "csv" | "json" | null

  if (Number.isNaN(lat) || Number.isNaN(lon) || Number.isNaN(month) || Number.isNaN(day)) {
    return NextResponse.json({ error: "Missing or invalid parameters" }, { status: 400 })
  }

  const windowKeys = buildWindow(month, day, windowDays)
  const params = ["T2M", "T2M_MAX", "T2M_MIN", "PRECTOTCORR", "WS10M", "RH2M"]
  const url = new URL(POWER_BASE)
  url.searchParams.set("parameters", params.join(","))
  url.searchParams.set("community", "SB")
  url.searchParams.set("longitude", String(lon))
  url.searchParams.set("latitude", String(lat))
  url.searchParams.set("start", `${YEARS_START}0101`)
  url.searchParams.set("end", `${YEARS_END}1231`)
  url.searchParams.set("format", "JSON")

  const headers: Record<string, string> = {}
  const nasaKey = process.env.NASA_API_KEY
  if (nasaKey) headers["X-Api-Key"] = nasaKey
  headers["Accept-Language"] = "en"

  const res = await fetch(url.toString(), { headers, next: { revalidate: 60 * 60 * 24 } })
  if (!res.ok) {
    const t = await res.text().catch(() => "")
    console.log("[v0] POWER trends error", res.status, t.slice(0, 200))
    return NextResponse.json({ error: "Failed to fetch NASA POWER data" }, { status: 502 })
  }
  const json = await res.json()
  const parameter = json?.properties?.parameter ?? {}

  type Row = {
    date: string
    year: number
    month: number
    day: number
    T2M?: number
    T2M_MAX?: number
    T2M_MIN?: number
    PRECTOTCORR?: number
    WS10M?: number
    RH2M?: number
    HI_C?: number
  }

  const rows: Row[] = []
  const t2m = parameter["T2M"] as Record<string, number> | undefined
  if (!t2m) return NextResponse.json({ error: "Unexpected POWER payload (missing T2M)" }, { status: 500 })

  for (const dateStr of Object.keys(t2m)) {
    const y = Number(dateStr.slice(0, 4))
    const m = Number(dateStr.slice(4, 6))
    const d = Number(dateStr.slice(6, 8))
    const key = `${m}-${d}`
    if (!windowKeys.has(key)) continue
    if (y < YEARS_START || y > YEARS_END) continue
    const row: Row = {
      date: dateStr,
      year: y,
      month: m,
      day: d,
      T2M: parameter["T2M"]?.[dateStr],
      T2M_MAX: parameter["T2M_MAX"]?.[dateStr],
      T2M_MIN: parameter["T2M_MIN"]?.[dateStr],
      PRECTOTCORR: parameter["PRECTOTCORR"]?.[dateStr],
      WS10M: parameter["WS10M"]?.[dateStr],
      RH2M: parameter["RH2M"]?.[dateStr],
    }
    if (row.T2M != null && row.RH2M != null) row.HI_C = heatIndexCelsius(row.T2M, row.RH2M)
    rows.push(row)
  }

  // Group by year
  const byYear = new Map<number, Row[]>()
  for (const r of rows) {
    if (!byYear.has(r.year)) byYear.set(r.year, [])
    byYear.get(r.year)!.push(r)
  }

  const series: Array<{ year: number; value: number }> = []
  for (const y of [...byYear.keys()].sort((a, b) => a - b)) {
    const yr = byYear.get(y)!
    const total = yr.length || 1
    let value = 0
    switch (metric) {
      case "t2m_mean": {
        const sum = yr.reduce((acc, r) => acc + (r.T2M ?? 0), 0)
        value = sum / total
        break
      }
      case "tmax_hot_pct": {
        const cnt = yr.filter((r) => (r.T2M_MAX ?? -999) >= hotC).length
        value = (cnt / total) * 100
        break
      }
      case "tmin_cold_pct": {
        const cnt = yr.filter((r) => (r.T2M_MIN ?? 999) <= coldC).length
        value = (cnt / total) * 100
        break
      }
      case "precip_wet_pct": {
        const cnt = yr.filter((r) => (r.PRECTOTCORR ?? 0) >= wetMM).length
        value = (cnt / total) * 100
        break
      }
      case "wind_windy_pct": {
        const cnt = yr.filter((r) => (r.WS10M ?? 0) >= windMS).length
        value = (cnt / total) * 100
        break
      }
      case "hi_hot_pct": {
        const cnt = yr.filter((r) => (r.HI_C ?? -999) >= hiC).length
        value = (cnt / total) * 100
        break
      }
    }
    series.push({ year: y, value })
  }

  const meta = {
    latitude: lat,
    longitude: lon,
    locationLabel: label,
    yearsRange: `${YEARS_START}–${YEARS_END}`,
    windowDays,
    date: `${month}-${day}`,
    metric,
    units: metric === "t2m_mean" ? "°C" : "%",
    thresholds: { hotC, coldC, wetMM, windMS, hiC },
    source: POWER_BASE,
    parameters: ["T2M", "T2M_MAX", "T2M_MIN", "PRECTOTCORR", "WS10M", "RH2M"],
  }

  if (download === "csv") {
    const csv = toCSV(series.map((s) => ({ year: s.year, value: s.value })))
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="trend_${metric}.csv"`,
      },
    })
  }

  if (download === "json") {
    return new NextResponse(JSON.stringify({ meta, series }, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="trend_${metric}.json"`,
      },
    })
  }

  return NextResponse.json({ meta, series })
}
