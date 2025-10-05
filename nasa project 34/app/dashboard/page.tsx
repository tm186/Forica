"use client"

import { useMemo, useState, useEffect, useRef } from "react"
import useSWR from "swr"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { LocationSearch } from "@/components/location-search"
import { ProbabilityChart } from "@/components/probability-chart"
import { Download } from "lucide-react"

type Summary = {
  label: string
  probability: number
  threshold: string
  unit: string
  detail?: string
}

type ApiResponse = {
  meta: {
    latitude: number
    longitude: number
    locationLabel?: string
    yearsRange: string
    windowDays: number
    date: string
    source: string
    parameters: string[]
    units: Record<string, string>
  }
  summaries: {
    veryHot: Summary
    veryCold: Summary
    veryWet: Summary
    veryWindy: Summary
    veryUncomfortable: Summary
  }
  chartData: Array<{ category: string; probability: number }>
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const months = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
]

function useProbabilities(params: {
  lat?: number
  lon?: number
  month?: number
  day?: number
  windowDays: number
  thresholds: {
    hotC: number
    coldC: number
    wetMM: number
    windMS: number
    hiC: number
  }
  label?: string
}) {
  const { lat, lon, month, day, windowDays, thresholds, label } = params
  const qs = useMemo(() => {
    if (lat == null || lon == null || month == null || day == null) return null
    const s = new URLSearchParams()
    s.set("lat", String(lat))
    s.set("lon", String(lon))
    s.set("month", String(month))
    s.set("day", String(day))
    s.set("windowDays", String(windowDays))
    s.set("hotC", String(thresholds.hotC))
    s.set("coldC", String(thresholds.coldC))
    s.set("wetMM", String(thresholds.wetMM))
    s.set("windMS", String(thresholds.windMS))
    s.set("hiC", String(thresholds.hiC))
    if (label) s.set("label", label)
    return s.toString()
  }, [lat, lon, month, day, windowDays, thresholds, label])

  const { data, isLoading, error } = useSWR<ApiResponse>(qs ? `/api/probabilities?${qs}` : null, fetcher, {
    revalidateOnFocus: false,
  })

  return { data, isLoading, error }
}

export default function DashboardPage() {
  const [location, setLocation] = useState<{ lat: number; lon: number; label: string } | null>(null)
  const [month, setMonth] = useState<number | undefined>(new Date().getMonth() + 1)
  const [day, setDay] = useState<number | undefined>(new Date().getDate())
  const [windowDays, setWindowDays] = useState<number>(7)
  const [thresholds, setThresholds] = useState({
    hotC: 32,
    coldC: 0,
    wetMM: 10,
    windMS: 10,
    hiC: 39,
  })

  const { data, isLoading, error } = useProbabilities({
    lat: location?.lat,
    lon: location?.lon,
    month,
    day,
    windowDays,
    thresholds,
    label: location?.label,
  })

  const onDownload = (format: "csv" | "json") => {
    if (!location || !month || !day) return
    const s = new URLSearchParams({
      lat: String(location.lat),
      lon: String(location.lon),
      month: String(month),
      day: String(day),
      windowDays: String(windowDays),
      hotC: String(thresholds.hotC),
      coldC: String(thresholds.coldC),
      wetMM: String(thresholds.wetMM),
      windMS: String(thresholds.windMS),
      hiC: String(thresholds.hiC),
      label: location.label,
      download: format,
    })
    const url = `/api/probabilities?${s.toString()}`
    const a = document.createElement("a")
    a.href = url
    a.download = `likelihoods_${encodeURIComponent(location.label)}_${month}-${day}.${format}`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const resultsRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (data && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [data])

  return (
    <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-balance">Plan outdoor days with historical likelihoods</h1>
        <p className="text-muted-foreground text-pretty">
          Explore NASA POWER daily data (1991–2020) to estimate the chances of very hot, very cold, very wet, very
          windy, or very uncomfortable conditions for a specific place and date.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Choose location and date</CardTitle>
          <CardDescription>
            Search a place, pick month/day, and adjust the analysis window and thresholds as needed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <LocationSearch
                id="location"
                placeholder="Search city, park, or coordinates"
                onSelect={(loc) => setLocation(loc)}
              />
              {location && (
                <p className="text-sm text-muted-foreground">
                  Selected: {location.label} ({location.lat.toFixed(4)}, {location.lon.toFixed(4)})
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Month</Label>
                <Select value={month ? String(month) : undefined} onValueChange={(v) => setMonth(Number(v))}>
                  <SelectTrigger aria-label="Select month">
                    <SelectValue placeholder="Select month" />
                  </SelectTrigger>
                  <SelectContent>
                    {months.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="day">Day</Label>
                <Input
                  id="day"
                  type="number"
                  min={1}
                  max={31}
                  value={day ?? ""}
                  onChange={(e) => setDay(Number(e.target.value))}
                />
              </div>
              <div className="col-span-2 space-y-2">
                <Label>Window ± {windowDays} days</Label>
                <Slider
                  value={[windowDays]}
                  min={0}
                  max={14}
                  step={1}
                  onValueChange={([v]) => setWindowDays(v)}
                  aria-label="Window days"
                />
                <p className="text-xs text-muted-foreground">
                  We analyze all days within ±{windowDays} days of your selected date across 1991–2020.
                </p>
              </div>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 md:grid-cols-5">
            <div className="space-y-2">
              <Label htmlFor="hot">Very hot ≥ °C</Label>
              <Input
                id="hot"
                type="number"
                value={thresholds.hotC}
                onChange={(e) => setThresholds((t) => ({ ...t, hotC: Number(e.target.value) }))}
              />
              <p className="text-xs text-muted-foreground">Default 32°C (90°F)</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cold">Very cold ≤ °C</Label>
              <Input
                id="cold"
                type="number"
                value={thresholds.coldC}
                onChange={(e) => setThresholds((t) => ({ ...t, coldC: Number(e.target.value) }))}
              />
              <p className="text-xs text-muted-foreground">Default 0°C (32°F)</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wet">Very wet ≥ mm/day</Label>
              <Input
                id="wet"
                type="number"
                value={thresholds.wetMM}
                onChange={(e) => setThresholds((t) => ({ ...t, wetMM: Number(e.target.value) }))}
              />
              <p className="text-xs text-muted-foreground">Default 10 mm</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wind">Very windy ≥ m/s</Label>
              <Input
                id="wind"
                type="number"
                value={thresholds.windMS}
                onChange={(e) => setThresholds((t) => ({ ...t, windMS: Number(e.target.value) }))}
              />
              <p className="text-xs text-muted-foreground">Default 10 m/s (~22 mph)</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hi">Very uncomfortable HI ≥ °C</Label>
              <Input
                id="hi"
                type="number"
                value={thresholds.hiC}
                onChange={(e) => setThresholds((t) => ({ ...t, hiC: Number(e.target.value) }))}
              />
              <p className="text-xs text-muted-foreground">Default 39°C (Heat Index)</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!location || !month || !day}>
              Run analysis
            </Button>
            <Button
              variant="outline"
              className="gap-2 bg-transparent"
              disabled={!data}
              onClick={() => onDownload("csv")}
              aria-label="Download CSV"
              title="Download CSV"
            >
              <Download className="size-4" /> CSV
            </Button>
            <Button
              variant="outline"
              className="gap-2 bg-transparent"
              disabled={!data}
              onClick={() => onDownload("json")}
              aria-label="Download JSON"
              title="Download JSON"
            >
              <Download className="size-4" /> JSON
            </Button>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-4" ref={resultsRef}>
        {!location && <p className="text-muted-foreground">Select a location to get started.</p>}
        {error && (
          <p className="text-destructive">We couldn’t load results. Please adjust your inputs and try again.</p>
        )}
        {isLoading && <p className="text-muted-foreground">Loading historical analysis…</p>}
        {data && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Likelihoods</CardTitle>
                <CardDescription>
                  {data.meta.locationLabel
                    ? `${data.meta.locationLabel} • ${data.meta.date} ±${data.meta.windowDays} days`
                    : `${data.meta.date} ±${data.meta.windowDays} days`}{" "}
                  • {data.meta.yearsRange}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <ProbabilityChart data={data.chartData} />
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                  {Object.values(data.summaries).map((s) => (
                    <div key={s.label} className={cn("rounded-md border p-3")}>
                      <div className="text-sm text-muted-foreground">{s.label}</div>
                      <div className="text-2xl font-semibold">{s.probability.toFixed(0)}%</div>
                      <div className="text-xs text-muted-foreground">
                        Threshold: {s.threshold} {s.unit}
                      </div>
                      {s.detail && <div className="text-xs text-muted-foreground mt-1">{s.detail}</div>}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Source: NASA POWER Daily Point API. Results show the share of historical days meeting each threshold
                  within the selected window across the specified climate-normal years.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </section>
    </main>
  )
}
