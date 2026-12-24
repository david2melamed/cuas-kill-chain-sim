import { PRESET_LIST } from '../sim/presets'
import { formatClock } from '../sim/format'
import type { PresetId, SimSpeed } from '../sim/types'

interface Props {
  presetId: PresetId
  playing: boolean
  speed: SimSpeed
  timeS: number
  showRings: boolean
  showTracks: boolean
  showCostTags: boolean
  exportOpen: boolean
  onPreset: (id: PresetId) => void
  onPlayPause: () => void
  onStep: () => void
  onReset: () => void
  onSpeed: (speed: SimSpeed) => void
  onToggleRings: () => void
  onToggleTracks: () => void
  onToggleCostTags: () => void
  onToggleExport: () => void
  onExportJson: () => void
  onExportCsv: () => void
}

export function CommandBar(props: Props) {
  return (
    <header className="command-bar">
      <div className="brand">
        <h1>C-UAS KILL-CHAIN SIMULATOR</h1>
        <select
          className="preset-select"
          value={props.presetId}
          onChange={(e) => props.onPreset(e.target.value as PresetId)}
          aria-label="Scenario preset"
        >
          {PRESET_LIST.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </div>
      <div className="transport">
        <button className="btn" type="button" onClick={props.onPlayPause}>
          {props.playing ? 'Pause' : 'Play'}
        </button>
        <button className="btn" type="button" onClick={props.onStep}>
          Step +1s
        </button>
        <button className="btn" type="button" onClick={props.onReset}>
          Reset
        </button>
        {([1, 2, 4] as SimSpeed[]).map((speed) => (
          <button
            key={speed}
            className={`btn${props.speed === speed ? ' active' : ''}`}
            type="button"
            onClick={() => props.onSpeed(speed)}
          >
            {speed}×
          </button>
        ))}
        <span className="clock mono">{formatClock(props.timeS)}</span>
      </div>
      <div className="bar-right">
        <button className={`btn${props.showRings ? ' active' : ''}`} type="button" onClick={props.onToggleRings}>
          Rings
        </button>
        <button className={`btn${props.showTracks ? ' active' : ''}`} type="button" onClick={props.onToggleTracks}>
          Tracks
        </button>
        <button className={`btn${props.showCostTags ? ' active' : ''}`} type="button" onClick={props.onToggleCostTags}>
          Cost Tags
        </button>
        <div className="export-menu">
          <button className="btn" type="button" onClick={props.onToggleExport}>
            Export
          </button>
          {props.exportOpen ? (
            <div className="export-pop">
              <button type="button" onClick={props.onExportJson}>
                JSON
              </button>
              <button type="button" onClick={props.onExportCsv}>
                CSV
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  )
}
