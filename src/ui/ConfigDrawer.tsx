import { DEFENSE_CATALOG, DEFENSE_ORDER, THREAT_CATALOG } from '../sim/catalog'
import { deployedCapex, estimatedSalvoCost } from '../sim/economics'
import { formatUsd } from '../sim/format'
import type { ApproachArc, DefenseKind, PlacedDefense, WaveConfig } from '../sim/types'

interface Props {
  tab: 'defense' | 'threat'
  placingKind: DefenseKind | null
  wave: WaveConfig
  defenses: PlacedDefense[]
  selected: PlacedDefense | null
  onTab: (tab: 'defense' | 'threat') => void
  onPlace: (kind: DefenseKind) => void
  onWave: (wave: WaveConfig) => void
  onDeleteSelected: () => void
  onRotateSelected: () => void
}

export function ConfigDrawer(props: Props) {
  const capex = deployedCapex(props.defenses)
  const salvo = estimatedSalvoCost(props.defenses)

  return (
    <aside className="drawer">
      <div className="tabs">
        <button className={`tab${props.tab === 'defense' ? ' active' : ''}`} type="button" onClick={() => props.onTab('defense')}>
          DEFENSE
        </button>
        <button className={`tab${props.tab === 'threat' ? ' active' : ''}`} type="button" onClick={() => props.onTab('threat')}>
          THREAT WAVE
        </button>
      </div>
      <div className="drawer-body">
        {props.tab === 'defense' ? (
          <>
            <p className="kicker">Placeable layers</p>
            {DEFENSE_ORDER.map((kind) => {
              const spec = DEFENSE_CATALOG[kind]
              return (
                <button
                  key={kind}
                  className={`catalog-item${props.placingKind === kind ? ' active' : ''}`}
                  type="button"
                  onClick={() => props.onPlace(kind)}
                >
                  <h3>{spec.name}</h3>
                  <div className="meta mono">
                    {formatUsd(spec.capex, true)} · {spec.rangeM}m
                    {spec.salvoCost ? ` · salvo ${formatUsd(spec.salvoCost, true)}` : ''}
                    {spec.magazine ? ` · mag ${spec.magazine}` : ''}
                    {spec.sectorDeg ? ` · ${spec.sectorDeg}°` : ''}
                  </div>
                </button>
              )
            })}
            {props.selected ? (
              <div className="inspect">
                <p className="kicker">Selected node</p>
                <h3 className="mono">{props.selected.id}</h3>
                <div className="meta">
                  {DEFENSE_CATALOG[props.selected.kind].name}
                  <br />
                  Kills {props.selected.kills} · Ammo {props.selected.ammo}/{props.selected.maxAmmo || '—'}
                  <br />
                  Spend {formatUsd(props.selected.spend)} · Hdg {Math.round(props.selected.headingDeg)}°
                </div>
                <div className="inspect-actions">
                  {props.selected.kind === 'ew' ? (
                    <button className="btn" type="button" onClick={props.onRotateSelected}>
                      Rotate 15°
                    </button>
                  ) : null}
                  <button className="btn" type="button" onClick={props.onDeleteSelected}>
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <p className="meta">Click a catalog item, then click the canvas to place. Select a node to inspect, move, or delete.</p>
            )}
          </>
        ) : (
          <>
            <p className="kicker">Wave composition</p>
            <WaveField
              label="RF FPV"
              cost={THREAT_CATALOG.rf_fpv.unitCost}
              value={props.wave.rfFpv}
              onChange={(rfFpv) => props.onWave({ ...props.wave, rfFpv })}
            />
            <WaveField
              label="Fiber-Optic"
              cost={THREAT_CATALOG.fiber_optic.unitCost}
              value={props.wave.fiberOptic}
              onChange={(fiberOptic) => props.onWave({ ...props.wave, fiberOptic })}
            />
            <WaveField
              label="OWA / Shahed"
              cost={THREAT_CATALOG.owa.unitCost}
              value={props.wave.owa}
              onChange={(owa) => props.onWave({ ...props.wave, owa })}
            />
            <div className="field">
              <label htmlFor="approach">Approach arc</label>
              <select
                id="approach"
                value={props.wave.approach}
                onChange={(e) => props.onWave({ ...props.wave, approach: e.target.value as ApproachArc })}
              >
                <option value="360">360°</option>
                <option value="north">North Sector</option>
                <option value="pincer">Pincer</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="stagger">Stagger (s)</label>
              <input
                id="stagger"
                type="number"
                min={0.2}
                max={8}
                step={0.1}
                value={props.wave.staggerS}
                onChange={(e) => props.onWave({ ...props.wave, staggerS: Number(e.target.value) || 0.2 })}
              />
            </div>
          </>
        )}
      </div>
      <div className="drawer-footer">
        <p className="kicker">Deployed laydown</p>
        <div className="summary-line">
          <span>CapEx</span>
          <span className="mono">{formatUsd(capex)}</span>
        </div>
        <div className="summary-line">
          <span>Est. salvo cost</span>
          <span className="mono">{formatUsd(salvo)}</span>
        </div>
      </div>
    </aside>
  )
}

function WaveField({
  label,
  cost,
  value,
  onChange,
}: {
  label: string
  cost: number
  value: number
  onChange: (n: number) => void
}) {
  return (
    <div className="wave-row">
      <h3>{label}</h3>
      <div className="meta mono">{formatUsd(cost)} / unit</div>
      <div className="field" style={{ marginTop: 6, marginBottom: 0 }}>
        <label>Count</label>
        <input
          type="number"
          min={0}
          max={80}
          value={value}
          onChange={(e) => onChange(Math.max(0, Math.min(80, Number(e.target.value) || 0)))}
        />
      </div>
    </div>
  )
}
