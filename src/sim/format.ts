export function formatClock(timeS: number): string {
  const clamped = Math.max(0, timeS)
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped - minutes * 60
  const whole = Math.floor(seconds)
  const tenth = Math.floor((seconds - whole) * 10)
  return `T+${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenth}`
}

export function formatLogTime(timeS: number): string {
  const clamped = Math.max(0, timeS)
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped - minutes * 60
  return `${String(minutes).padStart(2, '0')}:${seconds.toFixed(1).padStart(4, '0')}`
}

export function formatUsd(value: number, compact = false): string {
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  if (compact) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
    if (abs >= 10_000) return `${sign}$${Math.round(abs / 1000)}k`
    if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}k`
  }
  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`
}

export function formatRatio(ratio: number): string {
  if (!Number.isFinite(ratio)) return '— : 1'
  return `${ratio.toFixed(1)} : 1`
}

export function formatPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

export function ratioTone(ratio: number): 'favorable' | 'neutral' | 'unfavorable' {
  if (!Number.isFinite(ratio) || ratio <= 1) return 'favorable'
  if (ratio <= 3) return 'neutral'
  return 'unfavorable'
}
