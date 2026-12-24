import { useCallback, useEffect, useRef, useState } from 'react'
import { createSimulation, type Simulation } from './sim/engine'
import { downloadText, exportCsv, exportJson } from './sim/export'
import { presetConfig } from './sim/presets'
import { DT, type DefenseKind, type PresetId, type SimSpeed, type SpendMode, type WaveConfig } from './sim/types'
import { hitTestDefense } from './render/canvasRenderer'
import { CommandBar } from './ui/CommandBar'
import { ConfigDrawer } from './ui/ConfigDrawer'
import { Legend } from './ui/Legend'
import { TacticalCanvas } from './ui/TacticalCanvas'
import { TelemetryRail } from './ui/TelemetryRail'
import './index.css'

const DEFAULT_PRESET: PresetId = 'fob-baseline'

export default function App() {
  const [presetId, setPresetId] = useState<PresetId>(DEFAULT_PRESET)
  const [wave, setWave] = useState<WaveConfig>(presetConfig(DEFAULT_PRESET).wave)
  const [spendMode, setSpendMode] = useState<SpendMode>('munitions')
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<SimSpeed>(1)
  const [tab, setTab] = useState<'defense' | 'threat'>('defense')
  const [placingKind, setPlacingKind] = useState<DefenseKind | null>(null)
  const [placeHeading, setPlaceHeading] = useState(0)
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [movingId, setMovingId] = useState<string | null>(null)
  const [showRings, setShowRings] = useState(true)
  const [showTracks, setShowTracks] = useState(true)
  const [showCostTags, setShowCostTags] = useState(true)
  const [exportOpen, setExportOpen] = useState(false)

  const [engine, setEngine] = useState(() => boot(DEFAULT_PRESET, 'munitions'))
  const simRef = useRef(engine)
  const playingRef = useRef(playing)
  const speedRef = useRef(speed)
  const [snapshot, setSnapshot] = useState(() => engine.snapshot())
  const selected = snapshot.defenses.find((d) => d.id === selectedId) ?? null

  const refresh = useCallback(() => {
    setSnapshot(simRef.current.snapshot())
  }, [])

  useEffect(() => {
    simRef.current = engine
    playingRef.current = playing
    speedRef.current = speed
  }, [engine, playing, speed])

  const rebuild = useCallback(
    (nextPreset: PresetId, nextWave?: WaveConfig, keepDefenses = false) => {
      const config = presetConfig(nextPreset)
      const defenses = keepDefenses
        ? simRef.current.snapshot().defenses.map((d) => ({
            kind: d.kind,
            x: d.x,
            y: d.y,
            headingDeg: d.headingDeg,
            id: d.id,
          }))
        : config.defenses
      const next = createSimulation({
        seed: config.seed,
        wave: nextWave ?? config.wave,
        defenses,
        spendMode,
      })
      simRef.current = next
      setEngine(next)
      setPlaying(false)
      setSelectedId(null)
      setPlacingKind(null)
      setMovingId(null)
      refresh()
    },
    [refresh, spendMode],
  )

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (playingRef.current) {
        acc += dt * speedRef.current
        let stepped = false
        while (acc >= DT) {
          simRef.current.step()
          acc -= DT
          stepped = true
        }
        if (stepped) refresh()
        if (simRef.current.isComplete()) setPlaying(false)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [refresh])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlacingKind(null)
        setMovingId(null)
        setSelectedId(null)
      }
      if (event.key === 'r' || event.key === 'R') {
        if (placingKind === 'ew') setPlaceHeading((h) => (h + 15) % 360)
        else if (selectedId) {
          simRef.current.nudgeHeading(selectedId, 15)
          refresh()
        }
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId && !placingKind) {
        simRef.current.removeDefense(selectedId)
        setSelectedId(null)
        refresh()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placingKind, refresh, selectedId])

  const onPreset = (id: PresetId) => {
    const config = presetConfig(id)
    setPresetId(id)
    setWave(config.wave)
    rebuild(id, config.wave, false)
  }

  const onWave = (next: WaveConfig) => {
    setWave(next)
    rebuild(presetId, next, true)
  }

  return (
    <div className="app">
      <CommandBar
        presetId={presetId}
        playing={playing}
        speed={speed}
        timeS={snapshot.timeS}
        showRings={showRings}
        showTracks={showTracks}
        showCostTags={showCostTags}
        exportOpen={exportOpen}
        onPreset={onPreset}
        onPlayPause={() => setPlaying((p) => !p)}
        onStep={() => {
          simRef.current.stepSeconds(1)
          refresh()
        }}
        onReset={() => rebuild(presetId, wave, true)}
        onSpeed={setSpeed}
        onToggleRings={() => setShowRings((v) => !v)}
        onToggleTracks={() => setShowTracks((v) => !v)}
        onToggleCostTags={() => setShowCostTags((v) => !v)}
        onToggleExport={() => setExportOpen((v) => !v)}
        onExportJson={() => {
          downloadText('cuas-engagement.json', exportJson(simRef.current.snapshot()), 'application/json')
          setExportOpen(false)
        }}
        onExportCsv={() => {
          downloadText('cuas-engagement.csv', exportCsv(simRef.current.snapshot()), 'text/csv')
          setExportOpen(false)
        }}
      />
      <div className="workspace">
        <ConfigDrawer
          tab={tab}
          placingKind={placingKind}
          wave={wave}
          defenses={snapshot.defenses}
          selected={selected}
          onTab={setTab}
          onPlace={(kind) => {
            setPlacingKind(kind)
            setSelectedId(null)
            setMovingId(null)
          }}
          onWave={onWave}
          onDeleteSelected={() => {
            if (!selectedId) return
            simRef.current.removeDefense(selectedId)
            setSelectedId(null)
            refresh()
          }}
          onRotateSelected={() => {
            if (!selectedId) return
            simRef.current.nudgeHeading(selectedId, 15)
            refresh()
          }}
        />
        <div className="stage">
          <TacticalCanvas
            snapshot={snapshot}
            view={{
              showRings,
              showTracks,
              showCostTags,
              hoverId,
              selectedId,
              placingKind,
              ghost: ghost && placingKind ? { ...ghost, headingDeg: placeHeading } : null,
            }}
            onHover={setHoverId}
            onWorldMove={(x, y) => {
              setGhost({ x, y })
              if (movingId) {
                simRef.current.moveDefense(movingId, x, y)
                refresh()
              }
            }}
            onWorldClick={(x, y) => {
              if (placingKind) {
                const node = simRef.current.placeDefense(placingKind, x, y, placeHeading)
                setSelectedId(node.id)
                setPlacingKind(null)
                refresh()
                return
              }
              if (movingId) {
                simRef.current.moveDefense(movingId, x, y)
                setMovingId(null)
                refresh()
                return
              }
              const hit = hitTestDefense(simRef.current.snapshot(), { x, y })
              if (hit) {
                setSelectedId(hit.id)
                setMovingId(hit.id)
              } else {
                setSelectedId(null)
                setMovingId(null)
              }
            }}
          />
          <Legend />
          {placingKind ? <div className="place-pill mono">{placementLabel(placingKind)}</div> : null}
        </div>
        <TelemetryRail
          snapshot={snapshot}
          spendMode={spendMode}
          onSpendMode={(mode) => {
            setSpendMode(mode)
            simRef.current.setSpendMode(mode)
            refresh()
          }}
        />
      </div>
    </div>
  )
}

function boot(presetId: PresetId, spendMode: SpendMode): Simulation {
  return createSimulation({ ...presetConfig(presetId), spendMode })
}

function placementLabel(kind: DefenseKind): string {
  const names: Record<DefenseKind, string> = {
    radar: 'RADAR',
    optical: 'EO-IR SENSOR',
    ew: 'EW JAMMER',
    interceptor: 'INTERCEPTOR',
    missile: 'C-UAS TURRET',
  }
  const rotate = kind === 'ew' ? ' · R TO ROTATE' : ''
  return `PLACING: ${names[kind]} · CLICK TO PLACE${rotate} · ESC CANCEL`
}
