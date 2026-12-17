import manifest from '../../data/icons.json' with { type: 'json' }

type SymbolStyle = {
  sprite: string
  tint?: string
  background?: string
  fill?: string
  scale?: number
  backgroundScale?: number
  size?: number
}
const layers: Record<string, string> = manifest.categories
const overrides: Record<string, string> = manifest.markers
export const styles: Record<string, SymbolStyle> = manifest.artwork
export const iconRoot = 'https://jeanropke.github.io/GTAVIMap/images/icons/'
export const sprites = [
  ...new Set(Object.values(styles).flatMap((s) => (s.background ? [s.sprite, s.background] : [s.sprite]))),
]

export function symbolFor(cat: string, key?: string) {
  if (key && Object.hasOwn(overrides, key)) return overrides[key]
  if (Object.hasOwn(layers, cat)) return layers[cat]
  if (cat === 'collectible_cards') return layers.native_cards_jack_of_hearts
  if (cat === 'waink_locations') return layers.native_waink_landmarks
  return cat === 'wildlife' || cat === 'personal' ? cat : undefined
}
