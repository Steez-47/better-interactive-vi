import { RoadNetwork } from './network'
import { paintRoads, type TilePosition } from './streets'

let roads: RoadNetwork
self.onmessage = ({ data }: MessageEvent<Uint8Array | { id: number; position: TilePosition }>) => {
  if (data instanceof Uint8Array) {
    roads = new RoadNetwork(data)
    return
  }
  const { id, position } = data
  const canvas = new OffscreenCanvas(256, 256)
  paintRoads(canvas, position, roads)
  const image = canvas.transferToImageBitmap()
  self.postMessage({ id, image }, { transfer: [image] })
}
