import type { RoadNetwork } from './network'
import { LEFT, TOP, UNIT } from './geometry'

export type TilePosition = { x: number; y: number; z: number; dpr: number }

export function paintRoads(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  coords: TilePosition,
  net: RoadNetwork,
) {
  const dpr = coords.dpr,
    scale = 2 ** coords.z / UNIT
  canvas.width = canvas.height = 256 * dpr
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#111c2b'
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#293649'
  for (let x = 0; x < 256; x += 32) for (let y = 0; y < 256; y += 32) ctx.fillRect(x, y, 1, 1)
  const x0 = LEFT + (coords.x * 256) / scale,
    y0 = TOP - (coords.y * 256) / scale
  const margin = 240
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < net.nodes.length; i++) {
    const node = net.nodes[i]
    if (
      node.x < x0 - margin ||
      node.y > y0 + margin ||
      node.x > x0 + 256 / scale + margin ||
      node.y < y0 - 256 / scale - margin
    )
      continue
    for (const k of node.links) {
      const j = k < 0 ? ~k : k
      const next = net.nodes[j]
      ctx.moveTo((node.x - x0) * scale, (y0 - node.y) * scale)
      const via = net.via(i, j)
      if (via) for (const p of via) ctx.lineTo((p.x - x0) * scale, (y0 - p.y) * scale)
      ctx.lineTo((next.x - x0) * scale, (y0 - next.y) * scale)
    }
  }
  ctx.strokeStyle = '#2f4356'
  ctx.lineWidth = Math.max(1.5, scale * 9)
  ctx.stroke()
  ctx.strokeStyle = '#5d758d'
  ctx.lineWidth = Math.max(0.75, scale * 5.5)
  ctx.stroke()
}
