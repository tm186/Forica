;(() => {
  const form = document.getElementById("trend-form")
  const placeInput = document.getElementById("place")
  const placeSuggest = document.getElementById("place-suggest")
  const dateInput = document.getElementById("date")
  const results = document.getElementById("trend-results")

  window.attachPlaceSuggest(placeInput, placeSuggest)
  const now = new Date()
  dateInput.valueAsDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30)

  const setBusy = (b) => results.setAttribute("aria-busy", b ? "true" : "false")

  form?.addEventListener("submit", async (e) => {
    e.preventDefault()
    try {
      const lat = Number(placeInput.dataset.lat)
      const lon = Number(placeInput.dataset.lon)
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        alert("Please select a suggested place to fix coordinates.")
        return
      }
      const centerDate = new Date(dateInput.value)
      const windowDays = Number(document.getElementById("window").value || 7)
      const metric = document.getElementById("metric").value
      const thr = Number(document.getElementById("threshold").value || 32)

      setBusy(true)
      results.innerHTML = `<div class="placeholder">Loading NASA POWER data…</div>`

      const params = ["T2M", "PRECTOTCORR", "WS10M", "RH2M"]
      const data = await window.fetchPowerDaily(lat, lon, params, "19950101", "20201231")

      const series = Object.fromEntries(params.map((p) => [p, window.extractSeries(data, p)]))
      const byDate = new Map()
      for (const p of params) {
        for (const { date, value } of series[p]) {
          if (!byDate.has(date)) byDate.set(date, { date })
          byDate.get(date)[p] = value
        }
      }

      const centerDOY = window.dayOfYear(centerDate)
      // Group by year -> {count, exceed}
      const yearly = new Map()
      for (const row of byDate.values()) {
        const d = window.parseYMD(row.date)
        const y = d.getFullYear()
        const doy = window.dayOfYear(d)
        const delta = Math.abs(doy - centerDOY)
        const wrap = 366 - Math.max(doy, centerDOY) + Math.min(doy, centerDOY)
        const dist = Math.min(delta, wrap)
        if (dist <= windowDays) {
          if (!yearly.has(y)) yearly.set(y, { count: 0, exceed: 0 })
          const agg = yearly.get(y)
          agg.count++
          if (isExceed(metric, thr, row)) agg.exceed++
        }
      }

      const entries = Array.from(yearly.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([year, { count, exceed }]) => ({
          year,
          pct: count ? Math.round((exceed / count) * 100) : 0,
        }))

      results.innerHTML = `
        <div class="panel">
          <h2 style="margin-top:0">Trend</h2>
          <div class="small-chart" role="img" aria-label="Yearly ${metric} probability trend">
            ${renderLine(entries)}
          </div>
        </div>
      `

      // Auto-scroll to results
      results.scrollIntoView({ behavior: "smooth", block: "start" })
    } catch (err) {
      console.error(err)
      results.innerHTML = `<div class="placeholder">Something went wrong. Please try again.</div>`
    } finally {
      setBusy(false)
    }
  })

  function isExceed(metric, thr, r) {
    if (metric === "hot") return typeof r.T2M === "number" && r.T2M >= thr
    if (metric === "cold") return typeof r.T2M === "number" && r.T2M <= thr
    if (metric === "wet") return typeof r.PRECTOTCORR === "number" && r.PRECTOTCORR >= thr
    if (metric === "wind") return typeof r.WS10M === "number" && r.WS10M >= thr
    if (metric === "hi") {
      if (typeof r.T2M === "number" && typeof r.RH2M === "number") {
        const HI = window.heatIndexC(r.T2M, r.RH2M)
        return HI >= thr
      }
      return false
    }
    return false
  }

  function renderLine(points) {
    const width = 640,
      height = 140,
      pad = 20
    if (!points.length) {
      return `<svg width="${width}" height="${height}"></svg>`
    }
    const xs = points.map((p) => p.year)
    const ys = points.map((p) => p.pct)
    const minX = Math.min(...xs),
      maxX = Math.max(...xs)
    const minY = 0,
      maxY = Math.max(100, Math.max(...ys))

    const xScale = (x) => pad + ((x - minX) / Math.max(1, maxX - minX)) * (width - pad * 2)
    const yScale = (y) => height - pad - ((y - minY) / Math.max(1, maxY - minY)) * (height - pad * 2)

    let d = ""
    points.forEach((p, i) => {
      const X = xScale(p.year),
        Y = yScale(p.pct)
      d += i === 0 ? `M ${X} ${Y}` : ` L ${X} ${Y}`
    })

    const ticks = []
    for (let y = 0; y <= 100; y += 25) {
      const Y = yScale(y)
      ticks.push(`<line x1="${pad}" y1="${Y}" x2="${width - pad}" y2="${Y}" stroke="rgba(231,239,233,.08)" />`)
      ticks.push(
        `<text x="${width - pad}" y="${Y - 4}" fill="rgba(231,239,233,.6)" font-size="10" text-anchor="end">${y}%</text>`,
      )
    }

    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
        <rect x="0" y="0" width="${width}" height="${height}" fill="#0f1f16"/>
        ${ticks.join("")}
        <path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.5" />
        ${points
          .map((p) => {
            const X = xScale(p.year),
              Y = yScale(p.pct)
            return `<circle cx="${X}" cy="${Y}" r="2.8" fill="var(--accent)"/>`
          })
          .join("")}
      </svg>
    `
  }
})()
