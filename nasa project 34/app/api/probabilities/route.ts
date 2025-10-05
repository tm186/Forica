import { NextResponse } from "next/server"
import { heatIndexCelsius } from "@/lib/heat-index"
import { toCSV } from "@/lib/csv"

// POWER daily endpoint. API key is not required for POWER.
// If you have a NASA API key, you can optionally pass it via headers (not required).
const POWER_BASE = "https://power.larc.nasa.gov/api/temporal/daily/point"
const YEARS_START = 1991
const YEARS_END = 2020

function buildWindow(month: number, day: number, windowDays: number): Set<string> {
  const d = new Date(2001, month - 1, day) // 2001 non-leap
  const keys = new Set<string>()
  for (let i = -windowDays; i <= windowDays; i++) {
    const dd = new Date(d)
    dd.setDate(d.getDate() + i)
    const key = `${dd.getMonth() + 1}-${dd.getDate()}`
    keys.add(key)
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

  // Build one request for daily data across 1991-2020 for chosen variables.
  // Parameters: T2M (mean), T2M_MAX, T2M_MIN, PRECTOTCORR, WS10M, RH2M
  const params = ["T2M", "T2M_MAX", "T2M_MIN", "PRECTOTCORR", "WS10M", "RH2M"]
  const start = `${YEARS_START}0101`
  const end = `${YEARS_END}1231`
  const url = new URL(POWER_BASE)
  url.searchParams.set("parameters", params.join(","))
  url.searchParams.set("community", "SB")
  url.searchParams.set("longitude", String(lon))
  url.searchParams.set("latitude", String(lat))
  url.searchParams.set("start", start)
  url.searchParams.set("end", end)
  url.searchParams.set("format", "JSON")

  const headers: Record<string, string> = {}
  const nasaKey = process.env.NASA_API_KEY
  if (nasaKey) {
    headers["X-Api-Key"] = nasaKey
  }
  headers["Accept-Language"] = "en"

  const res = await fetch(url.toString(), {
    headers,
    // cache daily series for a day to reduce API calls; server computes windows
    next: { revalidate: 60 * 60 * 24 },
  })

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    console.log("[v0] POWER fetch error:", res.status, text.slice(0, 200))
    return NextResponse.json({ error: "Failed to fetch NASA POWER data" }, { status: 502 })
  }

  const json = await res.json()

  // POWER returns { properties: { parameter: { T2M: { "19910101": 12.3, ... }, ... } } }
  const parameter = json?.properties?.parameter ?? {}

  type Row = {
    date: string // YYYYMMDD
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
  // Build rows by iterating over one parameter key set (T2M)
  const t2m = parameter["T2M"] as Record<string, number> | undefined
  if (!t2m) {
    return NextResponse.json({ error: "Unexpected POWER payload (missing T2M)" }, { status: 500 })
  }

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
    if (row.T2M != null && row.RH2M != null) {
      row.HI_C = heatIndexCelsius(row.T2M, row.RH2M)
    }
    rows.push(row)
  }

  const n = rows.length

  const pct = (count: number) => (n === 0 ? 0 : (count / n) * 100)

  const countHot = rows.filter((r) => (r.T2M_MAX ?? -999) >= hotC).length
  const countCold = rows.filter((r) => (r.T2M_MIN ?? 999) <= coldC).length
  const countWet = rows.filter((r) => (r.PRECTOTCORR ?? 0) >= wetMM).length
  const countWind = rows.filter((r) => (r.WS10M ?? 0) >= windMS).length
  const countUncomfortable = rows.filter((r) => (r.HI_C ?? -999) >= hiC).length

  const summaries = {
    veryHot: {
      label: "Very hot",
      probability: pct(countHot),
      threshold: String(hotC),
      unit: "°C (Tmax)",
      detail: n ? `Days meeting ≥${hotC}°C: ${countHot}/${n}` : undefined,
    },
    veryCold: {
      label: "Very cold",
      probability: pct(countCold),
      threshold: String(coldC),
      unit: "°C (Tmin)",
      detail: n ? `Days meeting ≤${coldC}°C: ${countCold}/${n}` : undefined,
    },
    veryWet: {
      label: "Very wet",
      probability: pct(countWet),
      threshold: String(wetMM),
      unit: "mm/day",
      detail: n ? `Days meeting ≥${wetMM} mm: ${countWet}/${n}` : undefined,
    },
    veryWindy: {
      label: "Very windy",
      probability: pct(countWind),
      threshold: String(windMS),
      unit: "m/s",
      detail: n ? `Days meeting ≥${windMS} m/s: ${countWind}/${n}` : undefined,
    },
    veryUncomfortable: {
      label: "Very uncomfortable",
      probability: pct(countUncomfortable),
      threshold: String(hiC),
      unit: "°C (Heat Index)",
      detail: n ? `Days meeting HI ≥${hiC}°C: ${countUncomfortable}/${n}` : undefined,
    },
  }

  const chartData = [
    { category: "Very hot", probability: summaries.veryHot.probability },
    { category: "Very cold", probability: summaries.veryCold.probability },
    { category: "Very wet", probability: summaries.veryWet.probability },
    { category: "Very windy", probability: summaries.veryWindy.probability },
    { category: "Uncomfortable", probability: summaries.veryUncomfortable.probability },
  ]

  const payload = {
    meta: {
      latitude: lat,
      longitude: lon,
      locationLabel: label,
      yearsRange: `${YEARS_START}–${YEARS_END}`,
      windowDays,
      date: `${month}-${day}`,
      source: POWER_BASE,
      parameters: params,
      units: {
        T2M: "°C",
        T2M_MAX: "°C",
        T2M_MIN: "°C",
        PRECTOTCORR: "mm/day",
        WS10M: "m/s",
        RH2M: "%",
        HI_C: "°C",
      },
    },
    summaries,
    chartData,
  }

  if (download === "json") {
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="likelihoods.json"`,
      },
    })
  }

  if (download === "csv") {
    const rowsCsv = rows.map((r) => ({
      date: r.date,
      year: r.year,
      month: r.month,
      day: r.day,
      T2M: r.T2M ?? "",
      T2M_MAX: r.T2M_MAX ?? "",
      T2M_MIN: r.T2M_MIN ?? "",
      PRECTOTCORR: r.PRECTOTCORR ?? "",
      WS10M: r.WS10M ?? "",
      RH2M: r.RH2M ?? "",
      HI_C: r.HI_C ?? "",
    }))
    const csv = toCSV(rowsCsv)
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="power_daily_subset.csv"`,
      },
    })
  }

  return NextResponse.json(payload)
}
