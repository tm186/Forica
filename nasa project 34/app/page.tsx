"use client"

import { CardDescription } from "@/components/ui/card"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useMemo, useState } from "react"
import useSWR from "swr"
import { cn } from "@/lib/utils"
import { ProbabilityChart } from "@/components/probability-chart"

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

export default function Page() {
  // form state
  const [location, setLocation] = useState<{ lat: number; lon: number; label: string } | null>(null)
  const [month, setMonth] = useState<number | undefined>(new Date().getMonth() + 1)
  const [day, setDay] = useState<number | undefined>(new Date().getDate())
  const [windowDays, setWindowDays] = useState<number>(7)
  const [thresholds, setThresholds] = useState({
    hotC: 32, // 90F
    coldC: 0, // 32F
    wetMM: 10, // ~0.4in
    windMS: 10, // ~22 mph
    hiC: 39, // Heat Index ~103F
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

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 space-y-12">
      <section className="grid gap-8 md:grid-cols-2 items-center">
        <div className="space-y-6">
          <h1 className="text-4xl md:text-5xl font-semibold text-balance">Plan better outdoor days with Earth data</h1>
          <p className="text-muted-foreground text-pretty">
            Explore NASA historical observations to estimate the likelihood of very hot, cold, wet, windy, or
            uncomfortable conditions for your exact place and date—months in advance.
          </p>
          <div className="flex gap-3">
            <Button asChild>
              <Link href="/dashboard">Open Dashboard</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/trends">View Trends</Link>
            </Button>
          </div>
        </div>
        <div className="rounded-xl overflow-hidden border bg-card">
          <img
            src="/earth-satellite-view-clouds-green-blue.jpg"
            alt="Earth satellite view"
            className="w-full h-auto"
            loading="lazy"
            decoding="async"
          />
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Personalized</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">
            Pick a place and date. Set your own thresholds for “very hot,” “very wet,” and more.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Transparent</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">
            Uses NASA POWER daily data (1991–2020). Download CSV/JSON with units and metadata.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Actionable</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground">
            Understand odds months ahead to avoid risky days—or chase the conditions you want.
          </CardContent>
        </Card>
      </section>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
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
      </main>
    </div>
  )
}
