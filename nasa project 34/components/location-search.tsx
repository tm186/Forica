"use client"

import { useState } from "react"
import useSWR from "swr"
import { Input } from "@/components/ui/input"
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { Card } from "@/components/ui/card"

type GeocodeItem = {
  display_name: string
  lat: string
  lon: string
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export function LocationSearch({
  id,
  placeholder,
  onSelect,
}: {
  id?: string
  placeholder?: string
  onSelect: (loc: { lat: number; lon: number; label: string }) => void
}) {
  const [q, setQ] = useState("")
  const { data } = useSWR<GeocodeItem[]>(q.length >= 3 ? `/api/geocode?q=${encodeURIComponent(q)}` : null, fetcher, {
    revalidateOnFocus: false,
  })

  const onPick = (item: GeocodeItem) => {
    const lat = Number(item.lat)
    const lon = Number(item.lon)
    const label = item.display_name
    onSelect({ lat, lon, label })
  }

  return (
    <div>
      <Input
        id={id}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-autocomplete="list"
        role="combobox"
      />
      {q.length >= 3 && data && data.length > 0 && (
        <Card className="mt-2">
          <Command>
            <CommandList>
              <CommandEmpty>No places found</CommandEmpty>
              <CommandGroup>
                {data.slice(0, 8).map((item) => (
                  <CommandItem key={`${item.lat},${item.lon},${item.display_name}`} onSelect={() => onPick(item)}>
                    {item.display_name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </Card>
      )}
    </div>
  )
}
