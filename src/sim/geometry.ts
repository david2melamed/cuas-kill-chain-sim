import type { Vec2 } from './types'

export function dist(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  return Math.hypot(dx, dy)
}

export function distToAsset(x: number, y: number): number {
  return Math.hypot(x, y)
}

export function headingTo(fromX: number, fromY: number, toX: number, toY: number): number {
  return (Math.atan2(toX - fromX, toY - fromY) * 180) / Math.PI
}

export function headingTowardAsset(x: number, y: number): number {
  return headingTo(x, y, 0, 0)
}

export function normalizeDeg(deg: number): number {
  let d = deg % 360
  if (d < 0) d += 360
  return d
}

export function angleDeltaDeg(a: number, b: number): number {
  let d = normalizeDeg(a) - normalizeDeg(b)
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return d
}

export function inSector(
  originX: number,
  originY: number,
  headingDeg: number,
  sectorDeg: number,
  x: number,
  y: number,
): boolean {
  const bearing = headingTo(originX, originY, x, y)
  return Math.abs(angleDeltaDeg(bearing, headingDeg)) <= sectorDeg / 2
}

export function stepAlong(x: number, y: number, headingDeg: number, distance: number): Vec2 {
  const rad = (headingDeg * Math.PI) / 180
  return {
    x: x + Math.sin(rad) * distance,
    y: y + Math.cos(rad) * distance,
  }
}

export function polar(rangeM: number, bearingDeg: number): Vec2 {
  return stepAlong(0, 0, bearingDeg, rangeM)
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function predictIntercept(
  launcher: Vec2,
  interceptorSpeed: number,
  target: Vec2,
  targetHeadingDeg: number,
  targetSpeed: number,
): Vec2 {
  const dx = target.x - launcher.x
  const dy = target.y - launcher.y
  const rad = (targetHeadingDeg * Math.PI) / 180
  const tvx = Math.sin(rad) * targetSpeed
  const tvy = Math.cos(rad) * targetSpeed
  const a = tvx * tvx + tvy * tvy - interceptorSpeed * interceptorSpeed
  const b = 2 * (dx * tvx + dy * tvy)
  const c = dx * dx + dy * dy
  let t = 0
  if (Math.abs(a) < 1e-6) {
    t = b === 0 ? 0 : -c / b
  } else {
    const disc = b * b - 4 * a * c
    if (disc >= 0) {
      const sqrt = Math.sqrt(disc)
      const t1 = (-b - sqrt) / (2 * a)
      const t2 = (-b + sqrt) / (2 * a)
      const candidates = [t1, t2].filter((v) => v > 0.05)
      t = candidates.length ? Math.min(...candidates) : 0
    }
  }
  if (t <= 0) {
    const fallback = dist(launcher.x, launcher.y, target.x, target.y) / Math.max(interceptorSpeed, 1)
    t = fallback
  }
  return { x: target.x + tvx * t, y: target.y + tvy * t }
}
