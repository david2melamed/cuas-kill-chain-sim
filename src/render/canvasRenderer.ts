import { DEFENSE_CATALOG } from '../sim/catalog'
import { WORLD_RADIUS_M, type DefenseKind, type Drone, type PlacedDefense, type SimSnapshot, type Vec2 } from '../sim/types'
import { PALETTE, RANGE_RINGS } from './palette'

export interface ViewState {
  width: number
  height: number
  dpr: number
  showRings: boolean
  showTracks: boolean
  showCostTags: boolean
  hoverId: string | null
  selectedId: string | null
  placingKind: DefenseKind | null
  ghost: { x: number; y: number; headingDeg: number } | null
}

interface Projector {
  cx: number
  cy: number
  scale: number
  toScreen: (x: number, y: number) => Vec2
  toWorld: (sx: number, sy: number) => Vec2
}

export function createProjector(width: number, height: number): Projector {
  const pad = 36
  const scale = Math.max(0.08, (Math.min(width, height) - pad * 2) / (WORLD_RADIUS_M * 2))
  const cx = width / 2
  const cy = height / 2
  return {
    cx,
    cy,
    scale,
    toScreen: (x, y) => ({ x: cx + x * scale, y: cy - y * scale }),
    toWorld: (sx, sy) => ({ x: (sx - cx) / scale, y: (cy - sy) / scale }),
  }
}

export function renderTacticalCanvas(
  ctx: CanvasRenderingContext2D,
  snapshot: SimSnapshot,
  view: ViewState,
): void {
  const { width, height, dpr } = view
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = PALETTE.canvas
  ctx.fillRect(0, 0, width, height)

  const proj = createProjector(width, height)
  drawGrid(ctx, proj, view.showRings)
  drawAsset(ctx, proj)

  const dimOthers = Boolean(view.hoverId)
  for (const node of snapshot.defenses) {
    const dim = dimOthers && node.id !== view.hoverId && node.id !== view.selectedId
    drawDefense(ctx, proj, node, snapshot, view, dim ? 0.15 : 1)
  }

  if (view.placingKind && view.ghost) {
    drawGhost(ctx, proj, view.placingKind, view.ghost)
  }

  if (view.showTracks) {
    for (const beam of snapshot.detectBeams) {
      const sensor = snapshot.defenses.find((d) => d.id === beam.sensorId)
      const drone = snapshot.drones.find((d) => d.id === beam.droneId)
      if (!sensor || !drone || drone.fade <= 0.05) continue
      drawBearingTick(ctx, proj, sensor, drone)
    }
  }

  for (const shot of snapshot.interceptors) {
    drawInterceptor(ctx, proj, shot, view.showTracks)
  }

  for (const drone of snapshot.drones) {
    if (!drone.spawned) continue
    if (drone.status === 'jammed' && drone.fade <= 0.02) continue
    if (drone.status === 'intercepted' || drone.status === 'leaked') continue
    drawDrone(ctx, proj, drone, view.showTracks)
  }

  for (const visual of snapshot.visuals) {
    drawVisual(ctx, proj, visual, view.showCostTags)
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, proj: Projector, showRings: boolean): void {
  ctx.save()
  ctx.strokeStyle = PALETTE.ringMinor
  ctx.lineWidth = 1
  ctx.beginPath()
  const left = proj.toScreen(-WORLD_RADIUS_M, 0)
  const right = proj.toScreen(WORLD_RADIUS_M, 0)
  const top = proj.toScreen(0, WORLD_RADIUS_M)
  const bottom = proj.toScreen(0, -WORLD_RADIUS_M)
  ctx.moveTo(left.x, left.y)
  ctx.lineTo(right.x, right.y)
  ctx.moveTo(top.x, top.y)
  ctx.lineTo(bottom.x, bottom.y)
  ctx.stroke()

  ctx.fillStyle = PALETTE.inkMuted
  ctx.font = '10px "IBM Plex Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('N', top.x, top.y - 8)
  ctx.fillText('S', bottom.x, bottom.y + 14)
  ctx.textAlign = 'left'
  ctx.fillText('E', right.x + 6, right.y + 3)
  ctx.textAlign = 'right'
  ctx.fillText('W', left.x - 6, left.y + 3)

  if (showRings) {
    for (const ring of RANGE_RINGS) {
      ctx.beginPath()
      ctx.strokeStyle = ring.major ? PALETTE.ringMajor : PALETTE.ringMinor
      ctx.lineWidth = 1
      ctx.setLineDash(ring.major ? [] : [3, 5])
      ctx.arc(proj.cx, proj.cy, ring.rangeM * proj.scale, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      const label = proj.toScreen(0, ring.rangeM)
      ctx.fillStyle = PALETTE.inkMuted
      ctx.font = '10px "IBM Plex Mono", monospace'
      ctx.textAlign = 'center'
      ctx.fillText(ring.label, label.x, label.y - 4)
    }
  }
  ctx.restore()
}

function drawAsset(ctx: CanvasRenderingContext2D, proj: Projector): void {
  const c = proj.toScreen(0, 0)
  ctx.save()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 1
  octagon(ctx, c.x, c.y, 8)
  ctx.stroke()
  octagon(ctx, c.x, c.y, 11)
  ctx.stroke()
  ctx.fillStyle = PALETTE.inkMuted
  ctx.font = '10px "IBM Plex Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText('ASSET', c.x, c.y + 24)
  ctx.restore()
}

function octagon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 8) + (i * Math.PI) / 4
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function drawDefense(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  node: PlacedDefense,
  snapshot: SimSnapshot,
  view: ViewState,
  opacity: number,
): void {
  const spec = DEFENSE_CATALOG[node.kind]
  const p = proj.toScreen(node.x, node.y)
  const selected = view.selectedId === node.id
  ctx.save()
  ctx.globalAlpha = opacity

  if (node.kind === 'radar' || node.kind === 'optical') {
    ctx.beginPath()
    ctx.fillStyle = PALETTE.sensorFill
    ctx.strokeStyle = PALETTE.sensor
    ctx.lineWidth = 1
    ctx.arc(p.x, p.y, spec.rangeM * proj.scale, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = PALETTE.sensor
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6)
  } else if (node.kind === 'ew') {
    drawEwCone(ctx, proj, node, snapshot.jamLinks.some((j) => j.jammerId === node.id), snapshot.timeS)
    ctx.fillStyle = PALETTE.ew
    ctx.beginPath()
    ctx.moveTo(p.x, p.y - 5)
    ctx.lineTo(p.x + 4, p.y + 4)
    ctx.lineTo(p.x - 4, p.y + 4)
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.strokeStyle = PALETTE.kinetic
    ctx.lineWidth = 1
    ctx.arc(p.x, p.y, spec.rangeM * proj.scale, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = PALETTE.kinetic
    ctx.fillRect(p.x - 3.5, p.y - 3.5, 7, 7)
  }

  if (selected) {
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 1
    ctx.strokeRect(p.x - 8, p.y - 8, 16, 16)
  }

  ctx.fillStyle = PALETTE.inkSecondary
  ctx.font = '10px "IBM Plex Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(node.id, p.x, p.y + 16)
  ctx.restore()
}

function drawEwCone(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  node: PlacedDefense,
  jamming: boolean,
  timeS: number,
): void {
  const spec = DEFENSE_CATALOG.ew
  const rangePx = spec.rangeM * proj.scale
  const half = ((spec.sectorDeg ?? 70) / 2) * (Math.PI / 180)
  const heading = (node.headingDeg * Math.PI) / 180
  const p = proj.toScreen(node.x, node.y)
  const canvasHeading = heading - Math.PI / 2
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(p.x, p.y)
  ctx.arc(p.x, p.y, rangePx, canvasHeading - half, canvasHeading + half)
  ctx.closePath()
  ctx.fillStyle = PALETTE.ewFill
  ctx.fill()
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = PALETTE.ew
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.setLineDash([])

  if (jamming) {
    const pulse = 0.35 + 0.25 * Math.sin(timeS * 6)
    ctx.strokeStyle = PALETTE.ew
    ctx.globalAlpha *= pulse
    for (const frac of [0.35, 0.55, 0.75]) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, rangePx * frac, canvasHeading - half, canvasHeading + half)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  kind: DefenseKind,
  ghost: { x: number; y: number; headingDeg: number },
): void {
  const fake: PlacedDefense = {
    id: 'GHOST',
    kind,
    x: ghost.x,
    y: ghost.y,
    headingDeg: ghost.headingDeg,
    ammo: 0,
    maxAmmo: 0,
    reloadRemainingS: 0,
    kills: 0,
    spend: 0,
    shots: 0,
  }
  ctx.save()
  ctx.globalAlpha = 0.7
  drawDefense(ctx, proj, fake, emptySnapshot(), {
    width: 0,
    height: 0,
    dpr: 1,
    showRings: false,
    showTracks: false,
    showCostTags: false,
    hoverId: null,
    selectedId: null,
    placingKind: kind,
    ghost,
  }, 0.7)
  ctx.restore()
}

function emptySnapshot(): SimSnapshot {
  return {
    timeS: 0,
    seed: 0,
    complete: false,
    wave: { rfFpv: 0, fiberOptic: 0, owa: 0, approach: '360', staggerS: 1 },
    spendMode: 'munitions',
    drones: [],
    defenses: [],
    interceptors: [],
    detectBeams: [],
    jamLinks: [],
    visuals: [],
    log: [],
    killChain: {
      launched: 0,
      detected: 0,
      jammed: 0,
      intercepted: 0,
      leaked: 0,
      inbound: 0,
      ewKills: 0,
      kineticKills: 0,
    },
    economics: {
      attackerSpend: 0,
      munitionsSpend: 0,
      capex: 0,
      amortizedCapex: 0,
      defenderSpend: 0,
      exchangeRatio: 0,
      costPerKill: 0,
      costPerKineticKill: 0,
      leakRate: 0,
      integrityPips: 8,
      integrityMax: 8,
    },
    pendingSpawns: 0,
  }
}

function drawBearingTick(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  sensor: PlacedDefense,
  drone: Drone,
): void {
  const a = proj.toScreen(sensor.x, sensor.y)
  const b = proj.toScreen(drone.x, drone.y)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  ctx.save()
  ctx.strokeStyle = PALETTE.sensor
  ctx.globalAlpha = 0.7
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(b.x - ux * 10, b.y - uy * 10)
  ctx.lineTo(b.x - ux * 2, b.y - uy * 2)
  ctx.stroke()
  ctx.restore()
}

function drawInterceptor(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  shot: SimSnapshot['interceptors'][number],
  showTracks: boolean,
): void {
  ctx.save()
  ctx.strokeStyle = PALETTE.kineticTrack
  ctx.lineWidth = 1.5
  ctx.beginPath()
  shot.trail.forEach((pt, i) => {
    const s = proj.toScreen(pt.x, pt.y)
    if (i === 0) ctx.moveTo(s.x, s.y)
    else ctx.lineTo(s.x, s.y)
  })
  if (shot.interceptPoint) {
    const ip = proj.toScreen(shot.interceptPoint.x, shot.interceptPoint.y)
    ctx.lineTo(ip.x, ip.y)
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(ip.x - 4, ip.y - 4)
    ctx.lineTo(ip.x + 4, ip.y + 4)
    ctx.moveTo(ip.x + 4, ip.y - 4)
    ctx.lineTo(ip.x - 4, ip.y + 4)
    ctx.stroke()
  } else {
    ctx.stroke()
  }
  const p = proj.toScreen(shot.x, shot.y)
  ctx.fillStyle = PALETTE.kineticTrack
  ctx.fillRect(p.x - 2, p.y - 2, 4, 4)
  if (showTracks) {
    ctx.fillStyle = PALETTE.inkMuted
    ctx.font = '10px "IBM Plex Mono", monospace'
    ctx.fillText(shot.launcherId, p.x + 6, p.y - 4)
  }
  ctx.restore()
}

function drawDrone(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  drone: Drone,
  showTracks: boolean,
): void {
  const p = proj.toScreen(drone.x, drone.y)
  ctx.save()
  ctx.globalAlpha = drone.status === 'jammed' ? Math.max(0.15, drone.fade) : 1

  if (showTracks && drone.trail.length > 1 && drone.detected) {
    ctx.beginPath()
    drone.trail.forEach((pt, i) => {
      const s = proj.toScreen(pt.x, pt.y)
      if (i === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    })
    ctx.strokeStyle = drone.status === 'jammed' ? PALETTE.ew : drone.type === 'fiber_optic' ? PALETTE.fiber : PALETTE.rf
    ctx.globalAlpha *= 0.35
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.globalAlpha = drone.status === 'jammed' ? Math.max(0.15, drone.fade) : 1
  }

  if (!drone.detected && drone.status === 'inbound') {
    ctx.strokeStyle = PALETTE.inkMuted
    ctx.globalAlpha = 0.3
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    return
  }

  if (drone.type === 'fiber_optic') {
    drawFiberGlyph(ctx, p.x, p.y, drone.headingDeg)
    drawTether(ctx, proj, drone)
  } else if (drone.status === 'jammed') {
    drawChevron(ctx, p.x, p.y, drone.headingDeg, PALETTE.ew, false)
    ctx.fillStyle = PALETTE.ew
    ctx.font = '10px "IBM Plex Mono", monospace'
    ctx.fillText('JAM', p.x + 8, p.y - 8)
  } else if (drone.type === 'owa') {
    drawOwaGlyph(ctx, p.x, p.y, drone.headingDeg)
  } else {
    drawChevron(ctx, p.x, p.y, drone.headingDeg, PALETTE.rf, true)
  }

  ctx.fillStyle = PALETTE.inkMuted
  ctx.font = '10px "IBM Plex Mono", monospace'
  ctx.fillText(drone.id, p.x + 8, p.y + 10)
  ctx.restore()
}

function drawChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  headingDeg: number,
  color: string,
  filled: boolean,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((headingDeg * Math.PI) / 180)
  ctx.beginPath()
  ctx.moveTo(0, -6)
  ctx.lineTo(4.5, 5)
  ctx.lineTo(0, 2.5)
  ctx.lineTo(-4.5, 5)
  ctx.closePath()
  if (filled) {
    ctx.fillStyle = color
    ctx.fill()
  } else {
    ctx.strokeStyle = color
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.restore()
}

function drawFiberGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, headingDeg: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((headingDeg * Math.PI) / 180)
  ctx.strokeStyle = PALETTE.fiber
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, -7)
  ctx.lineTo(5, 0)
  ctx.lineTo(0, 7)
  ctx.lineTo(-5, 0)
  ctx.closePath()
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(0, -4)
  ctx.lineTo(2.6, 2.4)
  ctx.lineTo(0, 1)
  ctx.lineTo(-2.6, 2.4)
  ctx.closePath()
  ctx.stroke()
  ctx.restore()
}

function drawOwaGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, headingDeg: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((headingDeg * Math.PI) / 180)
  ctx.fillStyle = PALETTE.rf
  ctx.beginPath()
  ctx.moveTo(0, -8)
  ctx.lineTo(6, 6)
  ctx.lineTo(0, 3)
  ctx.lineTo(-6, 6)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawTether(ctx: CanvasRenderingContext2D, proj: Projector, drone: Drone): void {
  if (drone.trail.length < 2) return
  ctx.save()
  ctx.strokeStyle = PALETTE.fiber
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 0.75
  ctx.setLineDash([1.5, 3])
  ctx.beginPath()
  drone.trail.forEach((pt, i) => {
    const s = proj.toScreen(pt.x, pt.y)
    if (i === 0) ctx.moveTo(s.x, s.y)
    else ctx.lineTo(s.x, s.y)
  })
  ctx.stroke()
  ctx.restore()
}

function drawVisual(
  ctx: CanvasRenderingContext2D,
  proj: Projector,
  visual: SimSnapshot['visuals'][number],
  showCostTags: boolean,
): void {
  const p = proj.toScreen(visual.x, visual.y)
  const t = Math.min(1, visual.ageS / 0.3)
  ctx.save()
  if (visual.kind === 'kill') {
    const r = 8 + 14 * t
    ctx.strokeStyle = PALETTE.kinetic
    ctx.globalAlpha = 1 - visual.ageS / 1.4
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(p.x - 4, p.y - 4)
    ctx.lineTo(p.x + 4, p.y + 4)
    ctx.moveTo(p.x + 4, p.y - 4)
    ctx.lineTo(p.x - 4, p.y + 4)
    ctx.stroke()
    if (showCostTags && visual.cost) {
      ctx.fillStyle = PALETTE.inkSecondary
      ctx.font = '10px "IBM Plex Mono", monospace'
      ctx.fillText(`-$${Math.round(visual.cost / 1000)}k`, p.x + 8, p.y - 10)
    }
  } else if (visual.kind === 'leak') {
    const r = 12 + 18 * t
    ctx.strokeStyle = PALETTE.crimson
    ctx.globalAlpha = 1 - visual.ageS / 1.4
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.stroke()
  } else if (visual.kind === 'jam') {
    ctx.fillStyle = PALETTE.ew
    ctx.globalAlpha = 1 - visual.ageS / 1.4
    ctx.font = '10px "IBM Plex Mono", monospace'
    ctx.fillText('JAM', p.x + 8, p.y - 8)
  }
  ctx.restore()
}

export function hitTestDefense(
  snapshot: SimSnapshot,
  world: Vec2,
  thresholdM = 70,
): PlacedDefense | null {
  let best: PlacedDefense | null = null
  let bestD = thresholdM
  for (const node of snapshot.defenses) {
    const d = Math.hypot(node.x - world.x, node.y - world.y)
    if (d < bestD) {
      best = node
      bestD = d
    }
  }
  return best
}
