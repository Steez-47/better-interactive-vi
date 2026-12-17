import { gunzipSync } from 'fflate'
import TinyQueue from 'tinyqueue'
import { sqDist, type XY } from './geometry'

export const meters = (a: XY, b: XY) => Math.sqrt(sqDist(a, b))
export const distanceText = (d: number) => (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km')

type RoadNode = XY & { links: number[] }
export type Leg = { points: XY[]; road: boolean; distance: number }
export type Trip = { legs: Leg[]; distance: number; offroad: number }
const leg = (points: XY[], road: boolean): Leg => ({
  points,
  road,
  distance: points.reduce((sum, p, i) => (i ? sum + meters(points[i - 1], p) : 0), 0),
})

// The routing graph is independent of the streamed map tiles. It also
// provides a readable road layer when imagery is unavailable.
export class RoadNetwork {
  readonly nodes: RoadNode[] = []
  private bends = new Map<number, XY[]>()
  private lengths = new Map<number, number>()

  constructor(gzip: Uint8Array) {
    const bytes = gunzipSync(gzip),
      d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let head = 0
    const u16 = () => {
      head += 2
      return d.getUint16(head - 2, true)
    }
    const coord = () => {
      head += 2
      return d.getInt16(head - 2, true) / 2
    }
    const count = u16(),
      curves = d.getUint32(head, true)
    head += 4
    for (let i = 0; i < count; i++) {
      const x = coord(),
        y = coord(),
        n = bytes[head++],
        links = []
      for (let j = 0; j < n; j++) {
        const to = u16(),
          noGPS = bytes[head++]
        // Keep pedestrian and non-GPS edges for drawing only.
        links.push(noGPS ? ~to : to)
      }
      this.nodes.push({ x, y, links })
    }
    for (let i = 0; i < curves; i++) {
      const from = u16(),
        to = u16(),
        count = u16()
      const via = Array.from({ length: count }, () => ({ x: coord(), y: coord() }))
      const dist = leg([this.nodes[from], ...via, this.nodes[to]], true).distance
      this.bends.set(from * 65536 + to, via)
      this.bends.set(to * 65536 + from, [...via].reverse())
      this.lengths.set(from * 65536 + to, dist)
      this.lengths.set(to * 65536 + from, dist)
    }
  }
  via(from: number, to: number) {
    return this.bends.get(from * 65536 + to)
  }

  private nearest(at: XY) {
    let index = -1,
      best = 350 ** 2
    this.nodes.forEach((p, i) => {
      const d = sqDist(p, at)
      if (d < best && p.links.some((k) => k >= 0)) {
        index = i
        best = d
      }
    })
    return index
  }
  private path(src: number, dst: number): XY[] {
    if (src < 0 || dst < 0 || src === dst) return []
    const costs = new Float64Array(this.nodes.length).fill(Infinity)
    const prev = new Int32Array(this.nodes.length).fill(-1)
    const queue = new TinyQueue<{ id: number; cost: number; estimate: number }>(
      [],
      (a, b) => a.estimate - b.estimate,
    )
    costs[src] = 0
    queue.push({ id: src, cost: 0, estimate: 0 })
    while (queue.length) {
      const { id, cost } = queue.pop()!
      if (cost > costs[id]) continue
      if (id === dst) {
        const sequence = [dst]
        while (sequence[sequence.length - 1] !== src) sequence.push(prev[sequence[sequence.length - 1]])
        sequence.reverse()
        const line: XY[] = [this.nodes[src]]
        for (let i = 1; i < sequence.length; i++) {
          const via = this.via(sequence[i - 1], sequence[i])
          if (via) line.push(...via)
          line.push(this.nodes[sequence[i]])
        }
        return line
      }
      const from = this.nodes[id]
      for (const to of from.links) {
        if (to < 0) continue
        const distance = this.lengths.get(id * 65536 + to) ?? meters(from, this.nodes[to])
        const candidate = cost + distance
        if (candidate >= costs[to]) continue
        prev[to] = id
        costs[to] = candidate
        queue.push({ id: to, cost: candidate, estimate: candidate + meters(this.nodes[to], this.nodes[dst]) })
      }
    }
    return []
  }
  route(stops: XY[]): Trip {
    const anchors = stops.map((p) => this.nearest(p))
    const legs: Leg[] = []
    for (let i = 1; i < stops.length; i++) {
      const start = stops[i - 1],
        end = stops[i],
        path = this.path(anchors[i - 1], anchors[i])
      if (!path.length || meters(start, end) < 25) {
        legs.push(leg([start, end], false))
      } else {
        legs.push(leg([start, path[0]], false), leg(path, true), leg([path.at(-1)!, end], false))
      }
    }
    return {
      legs,
      distance: legs.reduce((n, l) => n + l.distance, 0),
      offroad: legs.filter((l) => !l.road).reduce((n, l) => n + l.distance, 0),
    }
  }
}
