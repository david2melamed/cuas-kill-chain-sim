import { formatClock, formatRatio, formatUsd } from './format'
import type { SimSnapshot } from './types'

export interface EngagementExport {
  clock: string
  timeS: number
  seed: number
  complete: boolean
  wave: SimSnapshot['wave']
  spendMode: SimSnapshot['spendMode']
  killChain: SimSnapshot['killChain']
  economics: SimSnapshot['economics']
  defenses: Array<{
    id: string
    kind: string
    x: number
    y: number
    headingDeg: number
    ammo: number
    kills: number
    spend: number
    shots: number
  }>
  log: SimSnapshot['log']
}

export function buildExport(snapshot: SimSnapshot): EngagementExport {
  return {
    clock: formatClock(snapshot.timeS),
    timeS: snapshot.timeS,
    seed: snapshot.seed,
    complete: snapshot.complete,
    wave: snapshot.wave,
    spendMode: snapshot.spendMode,
    killChain: snapshot.killChain,
    economics: snapshot.economics,
    defenses: snapshot.defenses.map((d) => ({
      id: d.id,
      kind: d.kind,
      x: d.x,
      y: d.y,
      headingDeg: d.headingDeg,
      ammo: d.ammo,
      kills: d.kills,
      spend: d.spend,
      shots: d.shots,
    })),
    log: snapshot.log,
  }
}

export function exportJson(snapshot: SimSnapshot): string {
  return JSON.stringify(buildExport(snapshot), null, 2)
}

export function exportCsv(snapshot: SimSnapshot): string {
  const e = snapshot.economics
  const k = snapshot.killChain
  const rows = [
    ['field', 'value'],
    ['clock', formatClock(snapshot.timeS)],
    ['time_s', snapshot.timeS.toFixed(2)],
    ['seed', String(snapshot.seed)],
    ['complete', String(snapshot.complete)],
    ['spend_mode', snapshot.spendMode],
    ['launched', String(k.launched)],
    ['detected', String(k.detected)],
    ['jammed', String(k.jammed)],
    ['intercepted', String(k.intercepted)],
    ['leaked', String(k.leaked)],
    ['ew_kills', String(k.ewKills)],
    ['kinetic_kills', String(k.kineticKills)],
    ['attacker_spend', String(e.attackerSpend)],
    ['defender_spend', String(e.defenderSpend)],
    ['munitions_spend', String(e.munitionsSpend)],
    ['capex', String(e.capex)],
    ['amortized_capex', String(e.amortizedCapex)],
    ['exchange_ratio', formatRatio(e.exchangeRatio)],
    ['cost_per_kill', formatUsd(e.costPerKill)],
    ['leak_rate', e.leakRate.toFixed(4)],
    ['integrity_pips', `${e.integrityPips}/${e.integrityMax}`],
  ]
  return rows.map((r) => r.map(csvEscape).join(',')).join('\n')
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
  return value
}

export function downloadText(filename: string, contents: string, mime: string): void {
  const blob = new Blob([contents], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
