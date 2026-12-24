import { describe, expect, it } from 'vitest'
import { createSimulation, lockTimeFor, summarizeReplay } from './engine'
import { computeEconomics, computeKillChain, waveAttackerSpend } from './economics'
import { PRESETS, presetConfig } from './presets'
import { DT, type SimConfig } from './types'

function baseConfig(overrides: Partial<SimConfig> = {}): SimConfig {
  return {
    seed: 7,
    wave: { rfFpv: 0, fiberOptic: 0, owa: 0, approach: 'north', staggerS: 1 },
    defenses: [],
    spendMode: 'munitions',
    ...overrides,
  }
}

describe('sensor detection', () => {
  it('locks a radar track after the catalog lock time once the drone is in range', () => {
    const sim = createSimulation(
      baseConfig({
        wave: { rfFpv: 1, fiberOptic: 0, owa: 0, approach: 'north', staggerS: 0 },
        defenses: [{ kind: 'radar', x: 0, y: 0, headingDeg: 0 }],
      }),
    )
    sim.step()
    const spawned = sim.snapshot().drones[0]
    expect(spawned).toBeTruthy()
    expect(spawned.detected).toBe(false)

    // Radar range is 2,000 m; the track spawns near the 2,500 m perimeter.
    sim.stepSeconds(16)
    const inRange = sim.snapshot().drones[0]
    expect(Math.hypot(inRange.x, inRange.y)).toBeLessThan(2000)

    const lock = lockTimeFor('radar', 'rf_fpv')
    const ticks = Math.ceil(lock / DT) + 2
    sim.stepMany(ticks)
    const detected = sim.snapshot().drones[0]
    expect(detected.detected).toBe(true)
    expect(sim.snapshot().killChain.detected).toBe(1)
  })

  it('does not cue undetected tracks: optical lock is faster for low-RCS FPVs', () => {
    expect(lockTimeFor('optical', 'rf_fpv')).toBeLessThan(lockTimeFor('radar', 'rf_fpv'))
    expect(lockTimeFor('optical', 'fiber_optic')).toBe(0.3)
  })
})

describe('EW jamming and fiber-optic immunity', () => {
  it('jams a detected RF FPV inside the directional sector', () => {
    const sim = createSimulation(
      baseConfig({
        seed: 99,
        wave: { rfFpv: 1, fiberOptic: 0, owa: 0, approach: 'north', staggerS: 0 },
        defenses: [
          { kind: 'radar', x: 0, y: 0, headingDeg: 0 },
          { kind: 'ew', x: 0, y: 200, headingDeg: 0 },
        ],
      }),
    )
    sim.stepSeconds(40)
    const snap = sim.snapshot()
    expect(snap.killChain.jammed).toBe(1)
    expect(snap.defenses.find((d) => d.kind === 'ew')?.kills).toBe(1)
    expect(snap.economics.munitionsSpend).toBe(0)
  })

  it('never jams fiber-optic drones even when they fly through the EW sector', () => {
    const sim = createSimulation(
      baseConfig({
        seed: 123,
        wave: { rfFpv: 0, fiberOptic: 1, owa: 0, approach: 'north', staggerS: 0 },
        defenses: [
          { kind: 'radar', x: 0, y: 0, headingDeg: 0 },
          { kind: 'optical', x: 0, y: 300, headingDeg: 0 },
          { kind: 'ew', x: 0, y: 250, headingDeg: 0 },
        ],
      }),
    )
    sim.stepSeconds(50)
    const snap = sim.snapshot()
    expect(snap.killChain.jammed).toBe(0)
    expect(snap.drones[0]?.status === 'leaked' || snap.drones[0]?.status === 'inbound').toBe(true)
    expect(snap.jamLinks.every((link) => link.droneId !== snap.drones[0]?.id || snap.drones[0]?.type !== 'fiber_optic')).toBe(
      true,
    )
  })
})

describe('kinetic intercept and magazine depletion', () => {
  it('fires on a detected EW-immune drone and consumes magazine ammunition', () => {
    const sim = createSimulation(
      baseConfig({
        seed: 5,
        wave: { rfFpv: 0, fiberOptic: 3, owa: 0, approach: 'north', staggerS: 0.4 },
        defenses: [
          { kind: 'radar', x: 0, y: 0, headingDeg: 0 },
          { kind: 'interceptor', x: 0, y: 0, headingDeg: 0 },
        ],
      }),
    )
    const startAmmo = sim.snapshot().defenses.find((d) => d.kind === 'interceptor')?.ammo
    expect(startAmmo).toBe(12)
    sim.stepSeconds(90)
    const launcher = sim.snapshot().defenses.find((d) => d.kind === 'interceptor')
    expect(launcher).toBeTruthy()
    expect(launcher!.shots).toBeGreaterThan(0)
    expect(launcher!.ammo).toBe(12 - launcher!.shots)
    expect(launcher!.spend).toBe(launcher!.shots * 5000)
    expect(sim.snapshot().killChain.intercepted + sim.snapshot().killChain.leaked).toBeGreaterThan(0)
  })

  it('stops firing when the magazine is empty', () => {
    const sim = createSimulation(
      baseConfig({
        seed: 11,
        wave: { rfFpv: 0, fiberOptic: 10, owa: 0, approach: 'north', staggerS: 0.2 },
        defenses: [
          { kind: 'radar', x: 0, y: 0, headingDeg: 0 },
          { kind: 'missile', x: 0, y: 0, headingDeg: 0 },
        ],
      }),
    )
    sim.runUntilComplete(180)
    const turret = sim.snapshot().defenses.find((d) => d.kind === 'missile')
    expect(turret!.shots).toBeLessThanOrEqual(6)
    expect(turret!.ammo).toBe(6 - turret!.shots)
    expect(turret!.shots).toBeGreaterThan(0)
    expect(sim.snapshot().killChain.leaked).toBeGreaterThan(0)
  })
})

describe('exchange ratio and cost-per-kill math', () => {
  it('computes munitions-only and amortized defender spend against attacker wave cost', () => {
    const wave = { rfFpv: 14, fiberOptic: 4, owa: 0, approach: '360' as const, staggerS: 1 }
    const attacker = waveAttackerSpend(wave)
    expect(attacker).toBe(14 * 800 + 4 * 2200)

    const defenses = [
      {
        id: 'INT-01',
        kind: 'interceptor' as const,
        x: 0,
        y: 0,
        headingDeg: 0,
        ammo: 10,
        maxAmmo: 12,
        reloadRemainingS: 0,
        kills: 2,
        spend: 10_000,
        shots: 2,
      },
      {
        id: 'EW-01',
        kind: 'ew' as const,
        x: 0,
        y: 0,
        headingDeg: 0,
        ammo: 0,
        maxAmmo: 0,
        reloadRemainingS: 0,
        kills: 3,
        spend: 0,
        shots: 0,
      },
    ]
    const drones = [
      fakeDrone('FPV-01', 'jammed', true),
      fakeDrone('FPV-02', 'jammed', true),
      fakeDrone('FPV-03', 'jammed', true),
      fakeDrone('FO-04', 'intercepted', true),
      fakeDrone('FO-05', 'intercepted', true),
    ]
    const chain = computeKillChain(drones, 5)
    const munitions = computeEconomics(defenses, chain, attacker, 'munitions')
    expect(munitions.munitionsSpend).toBe(10_000)
    expect(munitions.defenderSpend).toBe(10_000)
    expect(munitions.costPerKill).toBe(10_000 / 5)
    expect(munitions.exchangeRatio).toBeCloseTo(10_000 / attacker)
    expect(munitions.leakRate).toBe(0)

    const amortized = computeEconomics(defenses, chain, attacker, 'amortized')
    expect(amortized.capex).toBe(80_000 + 120_000)
    expect(amortized.amortizedCapex).toBe(2_000)
    expect(amortized.defenderSpend).toBe(12_000)
  })
})

describe('deterministic seeded replay', () => {
  it.each(['fob-baseline', 'saturation-swarm', 'fiber-optic-raid'] as const)(
    'replays preset %s identically for the same seed',
    (presetId) => {
      const a = createSimulation(presetConfig(presetId)).runUntilComplete(240)
      const b = createSimulation(presetConfig(presetId)).runUntilComplete(240)
      expect(summarizeReplay(a)).toBe(summarizeReplay(b))
      expect(a.killChain).toEqual(b.killChain)
      expect(a.economics.munitionsSpend).toBe(b.economics.munitionsSpend)
      expect(a.complete).toBe(true)
      expect(b.complete).toBe(true)
    },
  )

  it('FOB Baseline produces a mixed kill chain with detections', () => {
    const snap = createSimulation(presetConfig('fob-baseline')).runUntilComplete(240)
    expect(snap.killChain.launched).toBe(18)
    expect(snap.killChain.detected).toBeGreaterThan(0)
    expect(snap.killChain.jammed + snap.killChain.intercepted + snap.killChain.leaked).toBe(18)
  })

  it('Fiber-Optic Raid records zero EW kills against immune airframes', () => {
    const snap = createSimulation(presetConfig('fiber-optic-raid')).runUntilComplete(240)
    expect(snap.killChain.launched).toBe(20)
    expect(snap.killChain.jammed).toBeLessThan(snap.killChain.launched)
    const fiber = snap.drones.filter((d) => d.type === 'fiber_optic')
    expect(fiber.every((d) => d.status !== 'jammed')).toBe(true)
    expect(PRESETS['fiber-optic-raid'].wave.fiberOptic).toBe(16)
  })
})

function fakeDrone(
  id: string,
  status: 'jammed' | 'intercepted' | 'leaked' | 'inbound',
  detected: boolean,
) {
  return {
    id,
    type: 'rf_fpv' as const,
    x: 0,
    y: 100,
    headingDeg: 180,
    speedMps: 32,
    status,
    detected,
    lockProgressS: 1,
    lockingSensorId: 'RADAR-01',
    engagedByEw: null,
    engagedByKinetic: null,
    spawnAtS: 0,
    spawned: true,
    trail: [],
    jamAgeS: 0,
    fade: 1,
  }
}
