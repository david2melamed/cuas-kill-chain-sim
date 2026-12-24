export const PALETTE = {
  canvas: '#0B0F14',
  panel: '#111720',
  elevated: '#171F2B',
  border: '#232E3E',
  borderActive: '#324156',
  ringMinor: '#182230',
  ringMajor: '#243244',
  ink: '#EAE7DF',
  inkSecondary: '#94A3B8',
  inkMuted: '#64748B',
  sensor: '#5B9BD5',
  sensorFill: 'rgba(91,155,213,0.04)',
  ew: '#C8A055',
  ewFill: 'rgba(200,160,85,0.08)',
  kinetic: '#4FA89B',
  kineticTrack: '#7DD3C7',
  rf: '#D95B43',
  fiber: '#A78BFA',
  sage: '#52A675',
  crimson: '#C84B4B',
} as const

export const RANGE_RINGS = [
  { rangeM: 250, label: '250m', major: false },
  { rangeM: 500, label: '500m', major: false },
  { rangeM: 1000, label: '1km', major: true },
  { rangeM: 2000, label: '2km', major: true },
] as const
