import { useEffect, useRef, type MouseEvent } from 'react'
import { createProjector, hitTestDefense, renderTacticalCanvas, type ViewState } from '../render/canvasRenderer'
import type { SimSnapshot } from '../sim/types'

interface Props {
  snapshot: SimSnapshot
  view: Omit<ViewState, 'width' | 'height' | 'dpr'>
  onWorldClick: (x: number, y: number) => void
  onWorldMove: (x: number, y: number) => void
  onHover: (id: string | null) => void
}

export function TacticalCanvas({ snapshot, view, onWorldClick, onWorldMove, onHover }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const snapshotRef = useRef(snapshot)
  const viewRef = useRef(view)

  useEffect(() => {
    snapshotRef.current = snapshot
    viewRef.current = view
  }, [snapshot, view])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return

    const draw = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const width = Math.max(1, Math.floor(rect.width))
      const height = Math.max(1, Math.floor(rect.height))
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      renderTacticalCanvas(ctx, snapshotRef.current, {
        ...viewRef.current,
        width,
        height,
        dpr,
      })
    }

    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(wrap)
    let raf = 0
    const loop = () => {
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  const worldFromEvent = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const proj = createProjector(rect.width, rect.height)
    return proj.toWorld(event.clientX - rect.left, event.clientY - rect.top)
  }

  return (
    <div className="stage-canvas" ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        onMouseMove={(event) => {
          const world = worldFromEvent(event)
          if (!world) return
          onWorldMove(world.x, world.y)
          const hit = hitTestDefense(snapshot, world)
          onHover(hit?.id ?? null)
        }}
        onMouseLeave={() => onHover(null)}
        onClick={(event) => {
          const world = worldFromEvent(event)
          if (!world) return
          onWorldClick(world.x, world.y)
        }}
      />
    </div>
  )
}

