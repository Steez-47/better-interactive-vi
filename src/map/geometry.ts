export type XY = { x: number; y: number }
export const sqDist = (a: XY, b: XY) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

// Leonida occupies exactly one z8 PMTiles tile. Use a flat metric grid
// throughout the app, including labels, POIs, player positions and routing.
export const LEFT = -15872,
  TOP = 13312,
  UNIT = 96
export const origin = { x: LEFT, y: TOP }
