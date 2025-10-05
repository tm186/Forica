;(() => {
  // NOTE: Client-side exposure per user request
  window.NASA_API_KEY = "TVM6CYI4Pchj5trpylhm2wsNjyHASDy5di43bTph"

  window.$ = (sel, root = document) => root.querySelector(sel)

  const geocodePlace = async function geocodePlace(q) {
    if (!q || q.length < 2) return []
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search")
    url.searchParams.set("name", q)
    url.searchParams.set("count", "5")
    url.searchParams.set("language", "en")
    url.searchParams.set("format", "json")

    const res = await fetch(url.toString(), { headers: { "Accept-Language": "en" } })
    if (!res.ok) return []
    const data = await res.json()
    if (!data || !data.results) return []
    return data.results.map((r) => ({
      name: r.name,
      country: r.country,
      admin1: r.admin1,
      lat: r.latitude,
      lon: r.longitude,
    }))
  }
  window.geocodePlace = geocodePlace // Declare the variable before using it

  window.heatIndexC = function heatIndexC(tC, rh) {
    // convert to Fahrenheit for formula, then back
    const tF = (tC * 9) / 5 + 32
    const HI =
      -42.379 +
      2.04901523 * tF +
      10.14333127 * rh -
      0.22475541 * tF * rh -
      0.00683783 * tF * tF -
      0.05481717 * rh * rh +
      0.00122874 * tF * tF * rh +
      0.00085282 * tF * rh * rh -
      0.00000199 * tF * tF * rh * rh
    return ((HI - 32) * 5) / 9
  }

  window.fetchPowerDaily = async function fetchPowerDaily(lat, lon, params, start = "19950101", end = "20201231") {
    const url = new URL("https://power.larc.nasa.gov/api/temporal/daily/point")
    url.searchParams.set("latitude", String(lat))
    url.searchParams.set("longitude", String(lon))
    url.searchParams.set("parameters", params.join(","))
    url.searchParams.set("start", start)
    url.searchParams.set("end", end)
    url.searchParams.set("community", "AG")
    url.searchParams.set("format", "JSON")
    url.searchParams.set("api_key", window.NASA_API_KEY) // may be ignored by POWER, included by request

    const res = await fetch(url.toString(), {
      headers: { "X-API-KEY": window.NASA_API_KEY, "Accept-Language": "en" },
    })
    if (!res.ok) throw new Error("Failed to fetch NASA POWER data")
    const data = await res.json()
    return data
  }

  window.extractSeries = function extractSeries(powerJson, paramKey) {
    const p = powerJson?.properties?.parameter?.[paramKey] || {}
    // Return [{date:'YYYYMMDD', value:number}, ...]
    return Object.keys(p).map((d) => ({ date: d, value: p[d] }))
  }

  window.dayOfYear = function dayOfYear(date) {
    const start = new Date(date.getFullYear(), 0, 0)
    const diff = date - start
    return Math.floor(diff / 86400000)
  }

  window.parseYMD = function parseYMD(ymd) {
    const y = Number(ymd.slice(0, 4))
    const m = Number(ymd.slice(4, 6)) - 1
    const d = Number(ymd.slice(6, 8))
    return new Date(y, m, d)
  }

  window.attachPlaceSuggest = function attachPlaceSuggest(input, container) {
    let t = null
    let ctrl = null
    const closeList = () => {
      container.innerHTML = ""
    }

    input.addEventListener("input", async () => {
      const q = input.value.trim()
      if (t) clearTimeout(t)
      if (ctrl) {
        try {
          ctrl.abort()
        } catch {}
      }
      if (q.length < 2) return closeList()
      t = setTimeout(async () => {
        ctrl = new AbortController()
        try {
          const url = new URL("https://geocoding-api.open-meteo.com/v1/search")
          url.searchParams.set("name", q)
          url.searchParams.set("count", "5")
          url.searchParams.set("language", "en")
          url.searchParams.set("format", "json")
          const res = await fetch(url.toString(), {
            headers: { "Accept-Language": "en" },
            signal: ctrl.signal,
          })
          if (!res.ok) return closeList()
          const data = await res.json()
          const results = (data?.results || []).map((r) => ({
            name: r.name,
            country: r.country,
            admin1: r.admin1,
            lat: r.latitude,
            lon: r.longitude,
          }))
          if (!results.length) return closeList()
          const ul = document.createElement("ul")
          ul.className = "suggest-list"
          results.forEach((r, idx) => {
            const li = document.createElement("li")
            li.className = "suggest-item"
            li.role = "option"
            li.id = `sugg-${idx}`
            li.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(", ")
            li.addEventListener("click", () => {
              input.value = li.textContent
              input.dataset.lat = r.lat
              input.dataset.lon = r.lon
              closeList()
            })
            ul.appendChild(li)
          })
          container.innerHTML = ""
          container.appendChild(ul)
        } catch (e) {
          // ignore aborts
        }
      }, 180)
    })

    input.addEventListener("blur", () => {
      setTimeout(closeList, 120)
    })
  }
})()
