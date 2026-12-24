import { DEFENSE_CATALOG, THREAT_CATALOG } from './catalog'
import {
  ASSET_INTEGRITY_PIPS,
  CAPEX_AMORTIZATION,
  type Drone,
  type EconomicsSnapshot,
  type KillChainStats,
  type PlacedDefense,
  type SpendMode,
  type WaveConfig,
} from './types'

export function waveAttackerSpend(wave: WaveConfig): number {
  return (
    wave.rfFpv * THREAT_CATALOG.rf_fpv.unitCost +
    wave.fiberOptic * THREAT_CATALOG.fiber_optic.unitCost +
    wave.owa * THREAT_CATALOG.owa.unitCost
  )
}

export function deployedCapex(defenses: PlacedDefense[]): number {
  return defenses.reduce((sum, node) => sum + DEFENSE_CATALOG[node.kind].capex, 0)
}

export function estimatedSalvoCost(defenses: PlacedDefense[]): number {
  return defenses.reduce((sum, node) => {
    const spec = DEFENSE_CATALOG[node.kind]
    if (!spec.salvoCost || !spec.magazine) return sum
    return sum + node.ammo * spec.salvoCost
  }, 0)
}

export function munitionsSpend(defenses: PlacedDefense[]): number {
  return defenses.reduce((sum, node) => sum + node.spend, 0)
}

export function computeKillChain(drones: Drone[], launched: number): KillChainStats {
  const spawned = drones.filter((d) => d.spawned)
  const detected = spawned.filter((d) => d.detected || d.status !== 'inbound').length
  const jammed = spawned.filter((d) => d.status === 'jammed').length
  const intercepted = spawned.filter((d) => d.status === 'intercepted').length
  const leaked = spawned.filter((d) => d.status === 'leaked').length
  const inbound = spawned.filter((d) => d.status === 'inbound').length
  return {
    launched,
    detected,
    jammed,
    intercepted,
    leaked,
    inbound,
    ewKills: jammed,
    kineticKills: intercepted,
  }
}

export function computeEconomics(
  defenses: PlacedDefense[],
  killChain: KillChainStats,
  attackerSpend: number,
  spendMode: SpendMode,
): EconomicsSnapshot {
  const capex = deployedCapex(defenses)
  const munitions = munitionsSpend(defenses)
  const amortizedCapex = capex * CAPEX_AMORTIZATION
  const defenderSpend = spendMode === 'amortized' ? munitions + amortizedCapex : munitions
  const kills = killChain.ewKills + killChain.kineticKills
  const exchangeRatio = attackerSpend > 0 ? defenderSpend / attackerSpend : 0
  const costPerKill = kills > 0 ? munitions / kills : 0
  const costPerKineticKill = killChain.kineticKills > 0 ? munitions / killChain.kineticKills : 0
  const leakRate = killChain.launched > 0 ? killChain.leaked / killChain.launched : 0
  const integrityPips = Math.max(0, ASSET_INTEGRITY_PIPS - killChain.leaked)
  return {
    attackerSpend,
    munitionsSpend: munitions,
    capex,
    amortizedCapex,
    defenderSpend,
    exchangeRatio,
    costPerKill,
    costPerKineticKill,
    leakRate,
    integrityPips,
    integrityMax: ASSET_INTEGRITY_PIPS,
  }
}

export function killChainShare(count: number, launched: number): number {
  return launched > 0 ? count / launched : 0
}
