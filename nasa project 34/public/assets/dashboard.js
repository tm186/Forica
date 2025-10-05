;(() => {
  const form = document.getElementById("query-form")
  const placeInput = document.getElementById("place")
  const placeSuggest = document.getElementById("place-suggest")
  const dateInput = document.getElementById("date")
  const results = document.getElementById("results")

  // Attach typeahead in English
  window.attachPlaceSuggest(placeInput, placeSuggest)

  // Default date to 30 days from now (gives near-future context)
  const now = new Date()
  dateInput.valueAsDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30)

  const setBusy = (busy) => {
    results.setAttribute("aria-busy", busy ? "true" : "false")
  }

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
      const thr = {
        hot: Number(document.getElementById("thr-hot").value || 32),
        cold: Number(document.getElementById("thr-cold").value || 0),
        wet: Number(document.getElementById("thr-wet").value || 10),
        wind: Number(document.getElementById("thr-wind").value || 10),
        hi: Number(document.getElementById("thr-hi").value || 35),
      }

      setBusy(true)
      results.innerHTML = `<div class="placeholder">Loading NASA POWER data…</div>`

      // Fetch minimal set of parameters for speed
      const params = ["T2M", "PRECTOTCORR", "WS10M", "RH2M"]
      const data = await window.fetchPowerDaily(lat, lon, params, "19950101", "20201231")

      // Build aligned rows by date
      const series = Object.fromEntries(params.map((p) => [p, window.extractSeries(data, p)]))
      const byDate = new Map()
      for (const p of params) {
        for (const { date, value } of series[p]) {
          if (!byDate.has(date)) byDate.set(date, { date })
          byDate.get(date)[p] = value
        }
      }
      const centerDOY = window.dayOfYear(centerDate)
      const inWindow = []
      for (const row of byDate.values()) {
        const d = window.parseYMD(row.date)
        const doy = window.dayOfYear(d)
        const delta = Math.abs(doy - centerDOY)
        const wrap = 366 - Math.max(doy, centerDOY) + Math.min(doy, centerDOY) // handle year wrap
        const dist = Math.min(delta, wrap)
        if (dist <= windowDays) inWindow.push(row)
      }

      const total = inWindow.length || 1
      // Compute metrics
      let hot = 0,
        cold = 0,
        wet = 0,
        wind = 0,
        hi = 0
      for (const r of inWindow) {
        if (typeof r.T2M === "number" && r.T2M >= thr.hot) hot++
        if (typeof r.T2M === "number" && r.T2M <= thr.cold) cold++
        if (typeof r.PRECTOTCORR === "number" && r.PRECTOTCORR >= thr.wet) wet++
        if (typeof r.WS10M === "number" && r.WS10M >= thr.wind) wind++
        if (typeof r.T2M === "number" && typeof r.RH2M === "number") {
          const HI = window.heatIndexC(r.T2M, r.RH2M)
          if (HI >= thr.hi) hi++
        }
      }

      const toPct = (n) => Math.round((n / total) * 100)

      const items = [
        { label: "Very hot", value: toPct(hot), unit: "%" },
        { label: "Very cold", value: toPct(cold), unit: "%" },
        { label: "Very wet", value: toPct(wet), unit: "%" },
        { label: "Very windy", value: toPct(wind), unit: "%" },
        { label: "Uncomfortable", value: toPct(hi), unit: "%" },
      ]

      // Render cards + micro bar chart
      const kpis = `
        <div class="result-grid">
          ${items
            .map(
              (i) => `
            <div class="kpi">
              <div class="label">${i.label}</div>
              <div class="value">${i.value}${i.unit}</div>
              <div class="small-chart" role="img" aria-label="${i.label} ${i.value}%">
                ${renderBars(i.value)}
              </div>
            </div>`,
            )
            .join("")}
        </div>
      `

      results.innerHTML = kpis

      // Auto-scroll to results smoothly
      results.scrollIntoView({ behavior: "smooth", block: "start" })
    } catch (err) {
      console.error(err)
      results.innerHTML = `<div class="placeholder">Something went wrong. Please try again.</div>`
    } finally {
      setBusy(false)
    }
  })

  function renderBars(pct) {
    // simple inline SVG with single filled bar proportional to pct
    const width = 300,
      height = 140,
      pad = 10
    const barW = width - pad * 2
    const barH = 18
    const filled = Math.max(0, Math.min(1, pct / 100)) * barW
    return `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">
        <rect x="${pad}" y="${height / 2 - barH / 2}" width="${barW}" height="${barH}" rx="9" fill="rgba(231,239,233,0.12)"/>
        <rect x="${pad}" y="${height / 2 - barH / 2}" width="${filled}" height="${barH}" rx="9" fill="var(--accent)"/>
      </svg>
    `
  }
})()
