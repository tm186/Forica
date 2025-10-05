export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <h1 className="text-3xl font-semibold">About Earth Weather Odds</h1>
      <p className="text-pretty text-muted-foreground">
        This tool summarizes historical odds for “very hot,” “very cold,” “very wet,” “very windy,” and “very
        uncomfortable” days for a selected place and date window. It uses NASA POWER daily point data spanning 1991–2020
        and computes probabilities or yearly trends within a ±N day window around your date.
      </p>
      <ul className="list-disc pl-6 text-muted-foreground space-y-2">
        <li>Data Source: NASA POWER Daily Point API</li>
        <li>Variables: T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, WS10M, RH2M; derived Heat Index</li>
        <li>Downloads: CSV or JSON with units and metadata</li>
        <li>Privacy: Queries are computed on the server; no personal data stored</li>
      </ul>
      <p className="text-sm text-muted-foreground">
        Tip: Set thresholds that match your activity. For example, “Very wet ≥ 10 mm/day” for hiking, or “Very windy ≥
        10 m/s” for boating safety.
      </p>
    </div>
  )
}
