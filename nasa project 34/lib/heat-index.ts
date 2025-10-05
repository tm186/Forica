export function heatIndexCelsius(tC: number, rh: number): number {
  // Convert to Fahrenheit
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

  const hiF = tF < 80 ? tF + 0.33 * rh - 0.7 - 4.0 : HI // simple adjustment for lower temps
  const hiC = ((hiF - 32) * 5) / 9
  return hiC
}
