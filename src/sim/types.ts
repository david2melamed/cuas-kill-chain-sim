export const DT = 0.05
export const WORLD_RADIUS_M = 2500
export const ASSET_LEAK_RADIUS_M = 28
export const CAPEX_AMORTIZATION = 0.01
export const ASSET_INTEGRITY_PIPS = 8

export type DroneType = 'rf_fpv' | 'fiber_optic' | 'owa'
export type ApproachArc = '360' | 'north' | 'pincer'
export type DefenseKind = 'radar' | 'optical' | 'ew' | 'interceptor' | 'missile'
export type SensorKind = 'radar' | 'optical'
export type KineticKind = 'interceptor' | 'missile'
export type DroneStatus = 'inbound' | 'jammed' | 'intercepted' | 'leaked'
export type SpendMode = 'munitions' | 'amortized'
export type SimSpeed = 1 | 2 | 4
export type PresetId = 'fob-baseline' | 'saturation-swarm' | 'fiber-optic-raid'
export type KillCause = 'ew' | 'kinetic'

export interface Vec2 {
  x: number
  y: number
}

export interface DefenseSpec {
  kind: DefenseKind
  name: string
  short: string
  rangeM: number
  capex: number
  lockTimeS?: number
  sectorDeg?: number
  capacity?: number
  pJamPerSec?: number
  speedMps?: number
  salvoCost?: number
  magazine?: number
  reloadS?: number
  pk?: number
}

export interface ThreatSpec {
  type: DroneType
  name: string
  short: string
  speedMps: number
  unitCost: number
  ewImmune: boolean
  jamFactor: number
  priority: number
}

export interface WaveConfig {
  rfFpv: number
  fiberOptic: number
  owa: number
  approach: ApproachArc
  staggerS: number
}

export interface PlacedDefense {
  id: string
  kind: DefenseKind
  x: number
  y: number
  headingDeg: number
  ammo: number
  maxAmmo: number
  reloadRemainingS: number
  kills: number
  spend: number
  shots: number
}

export interface Drone {
  id: string
  type: DroneType
  x: number
  y: number
  headingDeg: number
  speedMps: number
  status: DroneStatus
  detected: boolean
  lockProgressS: number
  lockingSensorId: string | null
  engagedByEw: string | null
  engagedByKinetic: string | null
  spawnAtS: number
  spawned: boolean
  trail: Vec2[]
  jamAgeS: number
  fade: number
}

export interface InterceptorFlight {
  id: string
  launcherId: string
  launcherKind: KineticKind
  targetId: string
  x: number
  y: number
  speedMps: number
  pk: number
  cost: number
  trail: Vec2[]
  interceptPoint: Vec2 | null
}

export interface DetectBeam {
  sensorId: string
  droneId: string
}

export interface JamLink {
  jammerId: string
  droneId: string
}

export interface VisualEvent {
  id: string
  kind: 'jam' | 'kill' | 'miss' | 'leak'
  x: number
  y: number
  ageS: number
  label: string
  cost?: number
}

export interface LogEntry {
  t: number
  text: string
}

export interface KillChainStats {
  launched: number
  detected: number
  jammed: number
  intercepted: number
  leaked: number
  inbound: number
  ewKills: number
  kineticKills: number
}

export interface EconomicsSnapshot {
  attackerSpend: number
  munitionsSpend: number
  capex: number
  amortizedCapex: number
  defenderSpend: number
  exchangeRatio: number
  costPerKill: number
  costPerKineticKill: number
  leakRate: number
  integrityPips: number
  integrityMax: number
}

export interface SimConfig {
  seed: number
  wave: WaveConfig
  defenses: Array<Pick<PlacedDefense, 'kind' | 'x' | 'y' | 'headingDeg'> & { id?: string }>
  spendMode: SpendMode
}

export interface SimSnapshot {
  timeS: number
  seed: number
  complete: boolean
  wave: WaveConfig
  spendMode: SpendMode
  drones: Drone[]
  defenses: PlacedDefense[]
  interceptors: InterceptorFlight[]
  detectBeams: DetectBeam[]
  jamLinks: JamLink[]
  visuals: VisualEvent[]
  log: LogEntry[]
  killChain: KillChainStats
  economics: EconomicsSnapshot
  pendingSpawns: number
}
