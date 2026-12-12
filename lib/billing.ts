// billedMinutes = round(audioSeconds / 60, 2)
export function billedMinutes(seconds: number): number {
  return Math.round((seconds / 60) * 100) / 100;
}
