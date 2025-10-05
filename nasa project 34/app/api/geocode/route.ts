import { NextResponse } from "next/server"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const q = searchParams.get("q")
  if (!q) return NextResponse.json([], { status: 200 })

  const url = new URL("https://nominatim.openstreetmap.org/search")
  url.searchParams.set("q", q)
  url.searchParams.set("format", "jsonv2")
  url.searchParams.set("addressdetails", "0")
  url.searchParams.set("limit", "10")
  url.searchParams.set("accept-language", "en")

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent": "forica-weather/1.0",
      "Accept-Language": "en",
    },
    next: { revalidate: 60 * 60 * 24 },
  })
  const data = await res.json()
  return NextResponse.json(data)
}
