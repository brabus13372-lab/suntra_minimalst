export const SCREEN_COVER = 0.62

export function screenCover(phase: number) {
  if (!Number.isFinite(phase)) return 0
  return Math.min(1, Math.max(0, phase / SCREEN_COVER))
}
