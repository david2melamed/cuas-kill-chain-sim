import { formatPct, formatRatio, formatUsd, ratioTone } from '../sim/format'
import { killChainShare } from '../sim/economics'
import type { SimSnapshot, SpendMode } from '../sim/types'

interface Props {
  snapshot: SimSnapshot
  spendMode: SpendMode
  onSpendMode: (mode: SpendMode) => void
}

export function TelemetryRail({ snapshot, spendMode, onSpendMode }: Props) {
  const e = snapshot.economics
  const k = snapshot.killChain
  const tone = ratioTone(e.exchangeRatio)
  const maxSpend = Math.max(e.defenderSpend, e.attackerSpend, 1)
  const launched = Math.max(k.launched, 1)

  return (
    <aside className="rail">
      <div className="rail-body" style={{ display: 'flex', flexDirection: 'column', padding: 0 }}>
        <section className="rail-section">
          <p className="kicker">Exchange economics</p>
          <div className="hero-kpis">
            <div>
              <div className="meta">Exchange Ratio</div>
              <p className={`hero-value mono ${tone}`}>{formatRatio(e.exchangeRatio)}</p>
            </div>
            <div>
              <div className="meta">Cost-Per-Kill</div>
              <p className="hero-value mono">{k.ewKills + k.kineticKills ? formatUsd(e.costPerKill, true) : '—'}</p>
            </div>
          </div>
          <div className="spend-toggle">
            <button className={`btn${spendMode === 'munitions' ? ' active' : ''}`} type="button" onClick={() => onSpendMode('munitions')}>
              Munitions-Only
            </button>
            <button className={`btn${spendMode === 'amortized' ? ' active' : ''}`} type="button" onClick={() => onSpendMode('amortized')}>
              Amortized CapEx
            </button>
          </div>
          <div className="bars">
            <Bar label="Defender" value={e.defenderSpend} max={maxSpend} color="#4FA89B" />
            <Bar label="Attacker" value={e.attackerSpend} max={maxSpend} color="#D95B43" />
          </div>
          <div className="meta" style={{ marginTop: 8 }}>
            EW kills {k.ewKills} at $0 · Kinetic kills {k.kineticKills}
            {spendMode === 'amortized' ? ` · CapEx 1% ${formatUsd(e.amortizedCapex)}` : ''}
          </div>
        </section>

        <section className="rail-section">
          <p className="kicker">Defense integrity</p>
          <div className="hero-kpis">
            <div>
              <div className="meta">Leak Rate</div>
              <p className={`hero-value mono ${e.leakRate > 0 ? 'unfavorable' : 'favorable'}`}>{formatPct(e.leakRate)}</p>
            </div>
            <div>
              <div className="meta">Assets Protected</div>
              <p className="hero-value mono">
                {e.integrityPips}/{e.integrityMax}
              </p>
            </div>
          </div>
          <div className="pips" aria-label="Asset integrity pips">
            {Array.from({ length: e.integrityMax }, (_, i) => (
              <span key={i} className={`pip ${i < e.integrityPips ? 'on' : 'off'}`} />
            ))}
          </div>
        </section>

        <section className="rail-section">
          <p className="kicker">Kill-chain breakdown</p>
          <div className="chain">
            <Chain label="DETECTED" count={k.detected} launched={launched} color="#5B9BD5" />
            <Chain label="JAMMED" count={k.jammed} launched={launched} color="#C8A055" />
            <Chain label="INTERCEPTED" count={k.intercepted} launched={launched} color="#4FA89B" />
            <Chain label="LEAKED" count={k.leaked} launched={launched} color="#C84B4B" />
          </div>
        </section>

        <section className="rail-section" style={{ borderBottom: 0, paddingBottom: 6 }}>
          <p className="kicker">Engagement log</p>
        </section>
        <div className="log mono">
          {snapshot.log
            .slice()
            .reverse()
            .map((entry, i) => (
              <div className="log-line" key={`${entry.t}-${i}`}>
                {entry.text}
              </div>
            ))}
        </div>
      </div>
    </aside>
  )
}

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div className="bar-row">
      <span className="meta">{label}</span>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${(value / max) * 100}%`, background: color }} />
      </div>
      <span className="mono">{formatUsd(value, true)}</span>
    </div>
  )
}

function Chain({
  label,
  count,
  launched,
  color,
}: {
  label: string
  count: number
  launched: number
  color: string
}) {
  const share = killChainShare(count, launched)
  return (
    <div className="chain-step">
      <span className="meta">{label}</span>
      <div className="chain-bar">
        <div className="chain-fill" style={{ width: `${share * 100}%`, background: color }} />
      </div>
      <span className="mono">
        {count} · {formatPct(share)}
      </span>
    </div>
  )
}
