import type { ApproachArc, DefenseKind, PresetId, SimConfig, WaveConfig } from './types'

export interface PresetDefinition {
  id: PresetId
  name: string
  summary: string
  seed: number
  wave: WaveConfig
  defenses: Array<{ kind: DefenseKind; x: number; y: number; headingDeg: number }>
}

export const PRESETS: Record<PresetId, PresetDefinition> = {
  'fob-baseline': {
    id: 'fob-baseline',
    name: 'FOB Baseline',
    summary: 'Balanced 3-layer defense vs. mixed 18-drone wave (14 RF FPV + 4 Fiber-Optic).',
    seed: 18014,
    wave: { rfFpv: 14, fiberOptic: 4, owa: 0, approach: 'north', staggerS: 1.4 },
    defenses: [
      { kind: 'radar', x: 0, y: 40, headingDeg: 0 },
      { kind: 'optical', x: 460, y: -160, headingDeg: 0 },
      { kind: 'optical', x: -430, y: 210, headingDeg: 0 },
      { kind: 'ew', x: 40, y: 480, headingDeg: 0 },
      { kind: 'ew', x: -30, y: -470, headingDeg: 180 },
      { kind: 'interceptor', x: 220, y: 380, headingDeg: 0 },
      { kind: 'interceptor', x: -240, y: 340, headingDeg: 0 },
      { kind: 'missile', x: 20, y: -210, headingDeg: 0 },
    ],
  },
  'saturation-swarm': {
    id: 'saturation-swarm',
    name: 'Saturation Swarm',
    summary: '45 drones (35 RF FPV + 10 Fiber-Optic) testing magazine exhaustion and leak rate.',
    seed: 45035,
    wave: { rfFpv: 35, fiberOptic: 10, owa: 0, approach: 'pincer', staggerS: 0.55 },
    defenses: [
      { kind: 'radar', x: 0, y: 0, headingDeg: 0 },
      { kind: 'optical', x: 280, y: 120, headingDeg: 0 },
      { kind: 'ew', x: 0, y: 420, headingDeg: 0 },
      { kind: 'ew', x: 0, y: -420, headingDeg: 180 },
      { kind: 'interceptor', x: 260, y: -40, headingDeg: 0 },
    ],
  },
  'fiber-optic-raid': {
    id: 'fiber-optic-raid',
    name: 'Fiber-Optic Raid',
    summary: '16 EW-immune fiber-optic drones + 4 OWA drones vs. an EW-heavy laydown.',
    seed: 16004,
    wave: { rfFpv: 0, fiberOptic: 16, owa: 4, approach: 'north', staggerS: 1.1 },
    defenses: [
      { kind: 'radar', x: 0, y: 60, headingDeg: 0 },
      { kind: 'optical', x: 380, y: 240, headingDeg: 0 },
      { kind: 'optical', x: -360, y: 220, headingDeg: 0 },
      { kind: 'ew', x: -220, y: 460, headingDeg: 350 },
      { kind: 'ew', x: 0, y: 520, headingDeg: 0 },
      { kind: 'ew', x: 230, y: 450, headingDeg: 12 },
      { kind: 'missile', x: 0, y: -160, headingDeg: 0 },
    ],
  },
}

export const PRESET_LIST: PresetDefinition[] = [
  PRESETS['fob-baseline'],
  PRESETS['saturation-swarm'],
  PRESETS['fiber-optic-raid'],
]

export function presetConfig(id: PresetId): SimConfig {
  const preset = PRESETS[id]
  return {
    seed: preset.seed,
    wave: { ...preset.wave },
    defenses: preset.defenses.map((d) => ({ ...d })),
    spendMode: 'munitions',
  }
}

export function approachLabel(arc: ApproachArc): string {
  if (arc === 'north') return 'North Sector'
  if (arc === 'pincer') return 'Pincer'
  return '360°'
}
