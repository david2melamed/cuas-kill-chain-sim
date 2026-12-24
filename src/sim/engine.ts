import { DEFENSE_CATALOG, THREAT_CATALOG } from './catalog'
import { computeEconomics, computeKillChain, waveAttackerSpend } from './economics'
import { formatLogTime, formatUsd } from './format'
import {
  dist,
  distToAsset,
  headingTo,
  headingTowardAsset,
  inSector,
  polar,
  predictIntercept,
  stepAlong,
} from './geometry'
import { Rng } from './rng'
import {
  ASSET_LEAK_RADIUS_M,
  DT,
  WORLD_RADIUS_M,
  type DefenseKind,
  type DetectBeam,
  type Drone,
  type DroneType,
  type InterceptorFlight,
  type JamLink,
  type KineticKind,
  type LogEntry,
  type PlacedDefense,
  type SimConfig,
  type SimSnapshot,
  type SpendMode,
  type VisualEvent,
  type WaveConfig,
} from './types'

const TRAIL_MAX = 28
const JAM_FADE_S = 3.2
const VISUAL_LIFE_S = 1.4
const INTERCEPT_HIT_M = 18
const MAX_LOG = 240

interface PendingSpawn {
  type: DroneType
  spawnAtS: number
  bearingDeg: number
}

export class Simulation {
  readonly seed: number
  private rng: Rng
  private timeS = 0
  private wave: WaveConfig
  private spendMode: SpendMode
  private defenses: PlacedDefense[] = []
  private drones: Drone[] = []
  private interceptors: InterceptorFlight[] = []
  private pending: PendingSpawn[] = []
  private detectBeams: DetectBeam[] = []
  private jamLinks: JamLink[] = []
  private visuals: VisualEvent[] = []
  private log: LogEntry[] = []
  private launched = 0
  private complete = false
  private attackerSpend: number
  private kindCounts: Record<DefenseKind, number> = {
    radar: 0,
    optical: 0,
    ew: 0,
    interceptor: 0,
    missile: 0,
  }

  constructor(config: SimConfig) {
    this.seed = config.seed
    this.rng = new Rng(config.seed)
    this.wave = { ...config.wave }
    this.spendMode = config.spendMode
    this.attackerSpend = waveAttackerSpend(this.wave)
    for (const node of config.defenses) {
      this.placeDefense(node.kind, node.x, node.y, node.headingDeg, node.id)
    }
    this.queueWave()
    this.pushLog('SYS', 'Scenario armed. Press Play to start the engagement.')
  }

  setSpendMode(mode: SpendMode): void {
    this.spendMode = mode
  }

  getTime(): number {
    return this.timeS
  }

  isComplete(): boolean {
    return this.complete
  }

  placeDefense(kind: DefenseKind, x: number, y: number, headingDeg = 0, forcedId?: string): PlacedDefense {
    this.kindCounts[kind] += 1
    const spec = DEFENSE_CATALOG[kind]
    const prefix = spec.short
    const id = forcedId ?? `${prefix}-${String(this.kindCounts[kind]).padStart(2, '0')}`
    const node: PlacedDefense = {
      id,
      kind,
      x,
      y,
      headingDeg,
      ammo: spec.magazine ?? 0,
      maxAmmo: spec.magazine ?? 0,
      reloadRemainingS: 0,
      kills: 0,
      spend: 0,
      shots: 0,
    }
    this.defenses.push(node)
    return node
  }

  removeDefense(id: string): void {
    this.defenses = this.defenses.filter((d) => d.id !== id)
    this.interceptors = this.interceptors.filter((i) => i.launcherId !== id)
    for (const drone of this.drones) {
      if (drone.engagedByEw === id) drone.engagedByEw = null
    }
  }

  moveDefense(id: string, x: number, y: number): void {
    const node = this.defenses.find((d) => d.id === id)
    if (!node) return
    node.x = x
    node.y = y
  }

  rotateDefense(id: string, headingDeg: number): void {
    const node = this.defenses.find((d) => d.id === id)
    if (!node) return
    node.headingDeg = headingDeg
  }

  nudgeHeading(id: string, deltaDeg: number): void {
    const node = this.defenses.find((d) => d.id === id)
    if (!node) return
    node.headingDeg = (node.headingDeg + deltaDeg + 360) % 360
  }

  snapshot(): SimSnapshot {
    const killChain = computeKillChain(this.drones, this.launched)
    return {
      timeS: this.timeS,
      seed: this.seed,
      complete: this.complete,
      wave: { ...this.wave },
      spendMode: this.spendMode,
      drones: this.drones.map(cloneDrone),
      defenses: this.defenses.map((d) => ({ ...d })),
      interceptors: this.interceptors.map((i) => ({
        ...i,
        trail: i.trail.map((p) => ({ ...p })),
        interceptPoint: i.interceptPoint ? { ...i.interceptPoint } : null,
      })),
      detectBeams: this.detectBeams.map((b) => ({ ...b })),
      jamLinks: this.jamLinks.map((j) => ({ ...j })),
      visuals: this.visuals.map((v) => ({ ...v })),
      log: this.log.map((e) => ({ ...e })),
      killChain,
      economics: computeEconomics(this.defenses, killChain, this.attackerSpend, this.spendMode),
      pendingSpawns: this.pending.length,
    }
  }

  step(): void {
    if (this.complete) return
    this.timeS = roundTime(this.timeS + DT)
    this.spawnDue()
    this.advanceDrones()
    this.updateDetection()
    this.updateEw()
    this.updateKinetic()
    this.advanceInterceptors()
    this.resolveLeaks()
    this.ageEffects()
    this.complete = this.pending.length === 0 && this.drones.every(isTerminal) && this.interceptors.length === 0
    if (this.complete) {
      this.pushLog('SYS', 'Engagement complete.')
    }
  }

  stepMany(ticks: number): void {
    for (let i = 0; i < ticks; i += 1) this.step()
  }

  stepSeconds(seconds: number): void {
    const ticks = Math.round(seconds / DT)
    this.stepMany(ticks)
  }

  runUntilComplete(maxSeconds = 240): SimSnapshot {
    const maxTicks = Math.round(maxSeconds / DT)
    for (let i = 0; i < maxTicks && !this.complete; i += 1) this.step()
    return this.snapshot()
  }

  private queueWave(): void {
    const entries: DroneType[] = []
    for (let i = 0; i < this.wave.rfFpv; i += 1) entries.push('rf_fpv')
    for (let i = 0; i < this.wave.fiberOptic; i += 1) entries.push('fiber_optic')
    for (let i = 0; i < this.wave.owa; i += 1) entries.push('owa')
    shuffleInPlace(entries, this.rng)
    const total = entries.length
    entries.forEach((type, index) => {
      this.pending.push({
        type,
        spawnAtS: index * this.wave.staggerS,
        bearingDeg: this.bearingFor(index, total),
      })
    })
    this.pending.sort((a, b) => a.spawnAtS - b.spawnAtS)
  }

  private bearingFor(index: number, total: number): number {
    const jitter = this.rng.range(-6, 6)
    if (this.wave.approach === 'north') {
      const span = 70
      const t = total <= 1 ? 0.5 : index / (total - 1)
      return -span / 2 + t * span + jitter
    }
    if (this.wave.approach === 'pincer') {
      const north = index % 2 === 0
      const local = Math.floor(index / 2)
      const group = Math.ceil(total / 2)
      const span = 50
      const t = group <= 1 ? 0.5 : local / Math.max(1, group - 1)
      const base = north ? 0 : 180
      return base - span / 2 + t * span + jitter
    }
    const t = total <= 1 ? 0 : index / total
    return t * 360 + jitter
  }

  private spawnDue(): void {
    while (this.pending.length && this.pending[0].spawnAtS <= this.timeS + 1e-9) {
      const next = this.pending.shift()
      if (!next) break
      this.spawnDrone(next)
    }
  }

  private spawnDrone(spawn: PendingSpawn): void {
    const spec = THREAT_CATALOG[spawn.type]
    const pos = polar(WORLD_RADIUS_M - 8, spawn.bearingDeg)
    const serial = this.launched + 1
    const prefix = spec.short
    const drone: Drone = {
      id: `${prefix}-${String(serial).padStart(2, '0')}`,
      type: spawn.type,
      x: pos.x,
      y: pos.y,
      headingDeg: headingTowardAsset(pos.x, pos.y),
      speedMps: spec.speedMps,
      status: 'inbound',
      detected: false,
      lockProgressS: 0,
      lockingSensorId: null,
      engagedByEw: null,
      engagedByKinetic: null,
      spawnAtS: spawn.spawnAtS,
      spawned: true,
      trail: [{ x: pos.x, y: pos.y }],
      jamAgeS: 0,
      fade: 1,
    }
    this.drones.push(drone)
    this.launched += 1
    this.pushLog(drone.id, `LAUNCH ${spec.name} inbound.`)
  }

  private advanceDrones(): void {
    for (const drone of this.drones) {
      if (drone.status === 'intercepted' || drone.status === 'leaked') continue
      if (drone.status === 'jammed') {
        drone.jamAgeS += DT
        drone.fade = Math.max(0, 1 - drone.jamAgeS / JAM_FADE_S)
        const next = stepAlong(drone.x, drone.y, drone.headingDeg, drone.speedMps * 0.55 * DT)
        drone.x = next.x
        drone.y = next.y
        pushTrail(drone.trail, drone.x, drone.y)
        continue
      }
      drone.headingDeg = headingTowardAsset(drone.x, drone.y)
      const next = stepAlong(drone.x, drone.y, drone.headingDeg, drone.speedMps * DT)
      drone.x = next.x
      drone.y = next.y
      pushTrail(drone.trail, drone.x, drone.y)
    }
  }

  private updateDetection(): void {
    this.detectBeams = []
    const sensors = this.defenses.filter((d) => d.kind === 'radar' || d.kind === 'optical')
    for (const drone of this.drones) {
      if (!drone.spawned || drone.status !== 'inbound') continue
      if (drone.detected) {
        const locker = sensors.find((s) => dist(s.x, s.y, drone.x, drone.y) <= DEFENSE_CATALOG[s.kind].rangeM)
        if (locker) this.detectBeams.push({ sensorId: locker.id, droneId: drone.id })
        continue
      }
      let best: { sensor: PlacedDefense; lock: number } | null = null
      for (const sensor of sensors) {
        const spec = DEFENSE_CATALOG[sensor.kind]
        if (dist(sensor.x, sensor.y, drone.x, drone.y) > spec.rangeM) continue
        const lock = lockTimeFor(sensor.kind, drone.type)
        if (!best || lock < best.lock) best = { sensor, lock }
      }
      if (!best) {
        drone.lockProgressS = 0
        drone.lockingSensorId = null
        continue
      }
      if (drone.lockingSensorId !== best.sensor.id) {
        drone.lockingSensorId = best.sensor.id
        drone.lockProgressS = 0
      }
      drone.lockProgressS += DT
      if (drone.lockProgressS + 1e-9 >= best.lock) {
        drone.detected = true
        this.detectBeams.push({ sensorId: best.sensor.id, droneId: drone.id })
        this.pushLog(best.sensor.id, `DETECT ${drone.id}`)
      }
    }
  }

  private updateEw(): void {
    this.jamLinks = []
    const jammers = this.defenses.filter((d) => d.kind === 'ew')
    for (const drone of this.drones) drone.engagedByEw = null

    for (const jammer of jammers) {
      const spec = DEFENSE_CATALOG.ew
      const candidates = this.drones
        .filter((drone) => this.ewEligible(drone, jammer))
        .sort((a, b) => distToAsset(a.x, a.y) - distToAsset(b.x, b.y) || a.id.localeCompare(b.id))
        .slice(0, spec.capacity ?? 6)

      for (const drone of candidates) {
        drone.engagedByEw = jammer.id
        this.jamLinks.push({ jammerId: jammer.id, droneId: drone.id })
        const threat = THREAT_CATALOG[drone.type]
        const pSec = (spec.pJamPerSec ?? 0.72) * threat.jamFactor
        if (pSec <= 0) continue
        const pTick = 1 - (1 - pSec) ** DT
        if (this.rng.chance(pTick)) {
          this.jamDrone(drone, jammer)
        }
      }
    }
  }

  private ewEligible(drone: Drone, jammer: PlacedDefense): boolean {
    if (drone.status !== 'inbound' || !drone.detected) return false
    const threat = THREAT_CATALOG[drone.type]
    if (threat.ewImmune || threat.jamFactor <= 0) return false
    const spec = DEFENSE_CATALOG.ew
    if (dist(jammer.x, jammer.y, drone.x, drone.y) > spec.rangeM) return false
    return inSector(jammer.x, jammer.y, jammer.headingDeg, spec.sectorDeg ?? 70, drone.x, drone.y)
  }

  private jamDrone(drone: Drone, jammer: PlacedDefense): void {
    drone.status = 'jammed'
    drone.engagedByEw = jammer.id
    drone.engagedByKinetic = null
    drone.jamAgeS = 0
    const offset = this.rng.range(48, 78) * (this.rng.chance(0.5) ? 1 : -1)
    drone.headingDeg = (drone.headingDeg + offset + 360) % 360
    jammer.kills += 1
    this.visuals.push({
      id: `jam-${drone.id}`,
      kind: 'jam',
      x: drone.x,
      y: drone.y,
      ageS: 0,
      label: 'JAM',
    })
    this.pushLog(jammer.id, `${jammer.id} -> ${drone.id} · JAM · $0`)
  }

  private updateKinetic(): void {
    const ready: PlacedDefense[] = []
    for (const launcher of this.defenses) {
      if (launcher.kind !== 'interceptor' && launcher.kind !== 'missile') continue
      if (launcher.reloadRemainingS > 0) {
        launcher.reloadRemainingS = Math.max(0, launcher.reloadRemainingS - DT)
      }
      if (launcher.ammo <= 0 || launcher.reloadRemainingS > 0) continue
      if (this.interceptors.some((i) => i.launcherId === launcher.id)) continue
      ready.push(launcher)
    }

    const threats = this.drones
      .filter((drone) => drone.status === 'inbound' && drone.detected && !drone.engagedByKinetic && this.kineticCleared(drone))
      .sort((a, b) => {
        const pa = THREAT_CATALOG[a.type].priority
        const pb = THREAT_CATALOG[b.type].priority
        if (pb !== pa) return pb - pa
        const da = distToAsset(a.x, a.y)
        const db = distToAsset(b.x, b.y)
        if (da !== db) return da - db
        return a.id.localeCompare(b.id)
      })

    for (const target of threats) {
      const launcher = ready
        .filter((node) => dist(node.x, node.y, target.x, target.y) <= DEFENSE_CATALOG[node.kind].rangeM)
        .sort((a, b) => {
          const costA = DEFENSE_CATALOG[a.kind].salvoCost ?? 0
          const costB = DEFENSE_CATALOG[b.kind].salvoCost ?? 0
          if (costA !== costB) return costA - costB
          return dist(a.x, a.y, target.x, target.y) - dist(b.x, b.y, target.x, target.y)
        })[0]
      if (!launcher) continue
      if (this.holdExpensiveShot(launcher, target)) continue
      this.launchInterceptor(launcher, target)
      ready.splice(ready.indexOf(launcher), 1)
    }
  }

  private holdExpensiveShot(launcher: PlacedDefense, target: Drone): boolean {
    if (launcher.kind !== 'missile') return false
    if (THREAT_CATALOG[target.type].priority >= 3) return false
    if (distToAsset(target.x, target.y) <= 780) return false
    return this.defenses.some((node) => node.kind === 'interceptor' && node.ammo > 0)
  }

  private kineticCleared(drone: Drone): boolean {
    const threat = THREAT_CATALOG[drone.type]
    if (threat.ewImmune) return true
    if (drone.engagedByEw) return false
    return true
  }

  private launchInterceptor(launcher: PlacedDefense, target: Drone): void {
    const spec = DEFENSE_CATALOG[launcher.kind]
    const cost = spec.salvoCost ?? 0
    launcher.ammo -= 1
    launcher.shots += 1
    launcher.spend += cost
    launcher.reloadRemainingS = spec.reloadS ?? 0
    target.engagedByKinetic = launcher.id
    const interceptPoint = predictIntercept(
      { x: launcher.x, y: launcher.y },
      spec.speedMps ?? 75,
      { x: target.x, y: target.y },
      target.headingDeg,
      target.speedMps,
    )
    const flight: InterceptorFlight = {
      id: `SHOT-${launcher.id}-${launcher.shots}`,
      launcherId: launcher.id,
      launcherKind: launcher.kind as KineticKind,
      targetId: target.id,
      x: launcher.x,
      y: launcher.y,
      speedMps: spec.speedMps ?? 75,
      pk: spec.pk ?? 0.85,
      cost,
      trail: [{ x: launcher.x, y: launcher.y }],
      interceptPoint,
    }
    this.interceptors.push(flight)
    this.pushLog(launcher.id, `${launcher.id} -> ${target.id} · LAUNCH · -${formatUsd(cost, true)}`)
  }

  private advanceInterceptors(): void {
    const remaining: InterceptorFlight[] = []
    for (const shot of this.interceptors) {
      const target = this.drones.find((d) => d.id === shot.targetId)
      if (!target || target.status !== 'inbound') {
        if (target) target.engagedByKinetic = null
        continue
      }
      const aim = predictIntercept(
        { x: shot.x, y: shot.y },
        shot.speedMps,
        { x: target.x, y: target.y },
        target.headingDeg,
        target.speedMps,
      )
      shot.interceptPoint = aim
      const heading = headingTo(shot.x, shot.y, aim.x, aim.y)
      const travel = shot.speedMps * DT
      const next = stepAlong(shot.x, shot.y, heading, travel)
      shot.x = next.x
      shot.y = next.y
      pushTrail(shot.trail, shot.x, shot.y)
      if (dist(shot.x, shot.y, target.x, target.y) <= INTERCEPT_HIT_M) {
        this.resolveShot(shot, target)
        continue
      }
      remaining.push(shot)
    }
    this.interceptors = remaining
  }

  private resolveShot(shot: InterceptorFlight, target: Drone): void {
    const launcher = this.defenses.find((d) => d.id === shot.launcherId)
    const hit = this.rng.chance(shot.pk)
    target.engagedByKinetic = null
    if (hit) {
      target.status = 'intercepted'
      target.fade = 1
      if (launcher) launcher.kills += 1
      this.visuals.push({
        id: `kill-${target.id}-${shot.id}`,
        kind: 'kill',
        x: target.x,
        y: target.y,
        ageS: 0,
        label: '×',
        cost: shot.cost,
      })
      this.pushLog(shot.launcherId, `${shot.launcherId} -> ${target.id} · KILL · -${formatUsd(shot.cost, true)}`)
    } else {
      this.visuals.push({
        id: `miss-${target.id}-${shot.id}`,
        kind: 'miss',
        x: target.x,
        y: target.y,
        ageS: 0,
        label: 'MISS',
      })
      this.pushLog(shot.launcherId, `${shot.launcherId} -> ${target.id} · MISS`)
    }
  }

  private resolveLeaks(): void {
    for (const drone of this.drones) {
      if (drone.status !== 'inbound') continue
      if (distToAsset(drone.x, drone.y) > ASSET_LEAK_RADIUS_M) continue
      drone.status = 'leaked'
      drone.engagedByEw = null
      drone.engagedByKinetic = null
      this.visuals.push({
        id: `leak-${drone.id}`,
        kind: 'leak',
        x: 0,
        y: 0,
        ageS: 0,
        label: 'LEAK',
      })
      this.pushLog(drone.id, `${drone.id} · LEAK · asset perimeter breached`)
    }
  }

  private ageEffects(): void {
    this.visuals = this.visuals
      .map((v) => ({ ...v, ageS: v.ageS + DT }))
      .filter((v) => v.ageS <= VISUAL_LIFE_S)
  }

  private pushLog(source: string, text: string): void {
    const line = `${formatLogTime(this.timeS)} · ${text.startsWith(source) ? text : `${source} · ${text}`}`
    this.log.push({ t: this.timeS, text: line })
    if (this.log.length > MAX_LOG) this.log.shift()
  }
}

export function createSimulation(config: SimConfig): Simulation {
  return new Simulation(config)
}

export function lockTimeFor(kind: DefenseKind, type: DroneType): number {
  const spec = DEFENSE_CATALOG[kind]
  const base = spec.lockTimeS ?? 0.5
  if (kind === 'optical' && (type === 'rf_fpv' || type === 'fiber_optic')) return base
  if (kind === 'radar' && (type === 'rf_fpv' || type === 'fiber_optic')) return base + 0.15
  return base
}

function cloneDrone(drone: Drone): Drone {
  return { ...drone, trail: drone.trail.map((p) => ({ ...p })) }
}

function pushTrail(trail: { x: number; y: number }[], x: number, y: number): void {
  trail.push({ x, y })
  if (trail.length > TRAIL_MAX) trail.shift()
}

function isTerminal(drone: Drone): boolean {
  return drone.status === 'jammed' || drone.status === 'intercepted' || drone.status === 'leaked'
}

function roundTime(t: number): number {
  return Math.round(t * 1000) / 1000
}

function shuffleInPlace<T>(items: T[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i)
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
}

export function summarizeReplay(snapshot: SimSnapshot): string {
  const k = snapshot.killChain
  const e = snapshot.economics
  return [
    snapshot.seed,
    snapshot.timeS.toFixed(2),
    k.detected,
    k.jammed,
    k.intercepted,
    k.leaked,
    e.munitionsSpend,
    e.attackerSpend,
    e.exchangeRatio.toFixed(4),
  ].join('|')
}
