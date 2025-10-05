"use client"

import { useMemo, useState, useEffect, useRef } from "react"
import useSWR from "swr"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { LocationSearch } from "@/components/location-search"
import { TrendChart } from "@/components/trend-chart"
import { Download } from "lucide-react"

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

type TrendResponse = {
  meta: {
    locationLabel?: string
    yearsRange: string
    windowDays: number
    date: string
    metric: string
    units: string
  }
  series: Array<{ year: number; value: number }>
}

export default function TrendsPage() {
  const [location, setLocation] = useState<{ lat: number; lon: number; label: string } | null>(null)
  const [month, setMonth] = useState<number | undefined>(new Date().getMonth() + 1)
  const [day, setDay] = useState<number | undefined>(new Date().getDate())
  const [windowDays, setWindowDays] = useState<number>(7)
  const [metric, setMetric] = useState<
    "t2m_mean" | "tmax_hot_pct" | "tmin_cold_pct" | "precip_wet_pct" | "wind_windy_pct" | "hi_hot_pct"
  >("t2m_mean")
  const [thresholds, setThresholds] = useState({
    hotC: 32,
    coldC: 0,
    wetMM: 10,
    windMS: 10,
    hiC: 39,
  })

  const qs = useMemo(() => {
    if (!location || !month || !day) return null
    const s = new URLSearchParams()
    s.set("lat", String(location.lat))
    s.set("lon", String(location.lon))
    s.set("month", String(month))
    s.set("day", String(day))
    s.set("windowDays", String(windowDays))
    s.set("metric", metric)
    s.set("hotC", String(thresholds.hotC))
    s.set("coldC", String(thresholds.coldC))
    s.set("wetMM", String(thresholds.wetMM))
    s.set("windMS", String(thresholds.windMS))
    s.set("hiC", String(thresholds.hiC))
    s.set("label", location.label)
    return s.toString()
  }, [location, month, day, windowDays, metric, thresholds])

  const { data, isLoading, error } = useSWR<TrendResponse>(qs ? `/api/trends?${qs}` : null, fetcher, {
    revalidateOnFocus: false,
  })

  const resultsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (data && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [data])

  const onDownload = (format: "csv" | "json") => {
    if (!qs) return
    const a = document.createElement("a")
    a.href = `/api/trends?${qs}&download=${format}`
    a.download = `trend_${metric}.${format}`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-balance">Trends over time</h1>
        <p className="text-muted-foreground text-pretty">
          See how conditions evolve by year for the same date window—mean temperature or the share of days exceeding
          thresholds.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Choose location, date window, and metric</CardTitle>
          <CardDescription>
            Select a place, pick a month/day, and choose what you want to trend by year.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Location</Label>
              <LocationSearch placeholder="Search city, park, or coordinates" onSelect={(loc) => setLocation(loc)} />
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
                <Slider value={[windowDays]} min={0} max={14} step={1} onValueChange={([v]) => setWindowDays(v)} />
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Metric</Label>
              <Select value={metric} onValueChange={(v) => setMetric(v as any)}>
                <SelectTrigger aria-label="Select metric">
                  <SelectValue placeholder="Select metric" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="t2m_mean">Mean T2M (°C)</SelectItem>
                  <SelectItem value="tmax_hot_pct">Pct days Tmax ≥ hot</SelectItem>
                  <SelectItem value="tmin_cold_pct">Pct days Tmin ≤ cold</SelectItem>
                  <SelectItem value="precip_wet_pct">Pct days precip ≥ wet</SelectItem>
                  <SelectItem value="wind_windy_pct">Pct days wind ≥ windy</SelectItem>
                  <SelectItem value="hi_hot_pct">Pct days Heat Index ≥ HI</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hot">Hot ≥ °C</Label>
              <Input
                id="hot"
                type="number"
                value={thresholds.hotC}
                onChange={(e) => setThresholds((t) => ({ ...t, hotC: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cold">Cold ≤ °C</Label>
              <Input
                id="cold"
                type="number"
                value={thresholds.coldC}
                onChange={(e) => setThresholds((t) => ({ ...t, coldC: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wet">Wet ≥ mm/day</Label>
              <Input
                id="wet"
                type="number"
                value={thresholds.wetMM}
                onChange={(e) => setThresholds((t) => ({ ...t, wetMM: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wind">Windy ≥ m/s</Label>
              <Input
                id="wind"
                type="number"
                value={thresholds.windMS}
                onChange={(e) => setThresholds((t) => ({ ...t, windMS: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hi">Heat Index ≥ °C</Label>
              <Input
                id="hi"
                type="number"
                value={thresholds.hiC}
                onChange={(e) => setThresholds((t) => ({ ...t, hiC: Number(e.target.value) }))}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!location || !month || !day}>
              Load trend
            </Button>
            <Button
              variant="outline"
              className="gap-2 bg-transparent"
              disabled={!data}
              onClick={() => onDownload("csv")}
            >
              <Download className="size-4" /> CSV
            </Button>
            <Button
              variant="outline"
              className="gap-2 bg-transparent"
              disabled={!data}
              onClick={() => onDownload("json")}
            >
              <Download className="size-4" /> JSON
            </Button>
          </div>
        </CardContent>
      </Card>

      {!location && <p className="text-muted-foreground">Select a location to get started.</p>}
      {error && <p className="text-destructive">We couldn’t load trend results. Please try again.</p>}
      {isLoading && <p className="text-muted-foreground">Loading trend…</p>}
      {data && (
        <Card ref={resultsRef}>
          <CardHeader>
            <CardTitle>Trend: {data.meta.metric}</CardTitle>
            <CardDescription>
              {data.meta.locationLabel
                ? `${data.meta.locationLabel} • ${data.meta.date} ±${data.meta.windowDays} days`
                : `${data.meta.date} ±${data.meta.windowDays} days`}{" "}
              • {data.meta.yearsRange}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TrendChart data={data.series} unit={data.meta.units} />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
