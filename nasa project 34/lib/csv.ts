export function toCSV(rows: Array<Record<string, string | number | null | undefined>>): string {
  if (!rows.length) return ""
  const headers = Object.keys(rows[0]!)
  const escape = (v: any) => {
    if (v == null) return ""
    const s = String(v)
    if (/[" ,\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
    return s
  }
  const lines = [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))]
  return lines.join("\n")
}
