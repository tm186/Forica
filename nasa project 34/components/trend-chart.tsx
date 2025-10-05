"use client"

import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts"

export function TrendChart({
  data,
  unit,
}: {
  data: Array<{ year: number; value: number }>
  unit: string
}) {
  return (
    <div className="w-full h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="year" />
          <YAxis unit={unit === "%" ? "%" : unit} domain={unit === "%" ? [0, 100] : ["auto", "auto"]} />
          <Tooltip formatter={(v: number) => (unit === "%" ? `${v.toFixed(0)}%` : `${v.toFixed(1)} ${unit}`)} />
          <Line
            type="monotone"
            dataKey="value"
            stroke="oklch(var(--color-chart-1))"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
