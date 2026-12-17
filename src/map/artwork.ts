import { iconRoot, styles } from './symbols'

const offline = document.getElementById('atlas-icons')
const embedded: Record<string, string> = JSON.parse(offline?.textContent || '{}')
offline?.remove()

// A marker, its layer row and its detail panel share the same decoded artwork.
const images = new Map<string, Promise<HTMLImageElement>>()
const textures = new Map<string, Texture>()
const listeners = new Set<() => void>()
export function observeIcons(change: () => void) {
  listeners.add(change)
  return () => listeners.delete(change)
}
type Texture = { image: HTMLCanvasElement; ready: Promise<void>; original: boolean; url?: string }
function source(id: string) {
  let image = images.get(id)
  if (!image) {
    image = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.referrerPolicy = 'no-referrer'
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Icon unavailable'))
      img.src = embedded[id] ? 'data:image/png;base64,' + embedded[id] : iconRoot + id + '.png'
    })
    images.set(id, image)
  }
  return image
}

const resolution = 96
function square() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = resolution
  return canvas
}

// Tint the light pixels of the published masks, keeping their dark outlines.
function layer(img: HTMLImageElement, tint?: string) {
  if (!tint) return img
  const canvas = square()
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, resolution, resolution)
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, resolution, resolution)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(img, 0, 0, resolution, resolution)
  return canvas
}
async function render(id: string) {
  const s = styles[id]
  const [front, back] = await Promise.all([source(s.sprite), s.background ? source(s.background) : undefined])
  const canvas = square()
  const ctx = canvas.getContext('2d')!
  function paint(img: HTMLImageElement, scale: number, color?: string) {
    const size = resolution * scale,
      offset = (resolution - size) / 2
    ctx.drawImage(layer(img, color), offset, offset, size, size)
  }
  if (back) paint(back, s.backgroundScale ?? 1, s.fill)
  paint(front, s.scale ?? (back ? 0.875 : 1), s.tint ?? (back ? '#000000' : undefined))
  return canvas
}

// The portable HTML may be opened without any network connection. These
// built-in symbols also cover personal notes and wildlife observations.
function fallback(id: string) {
  const canvas = square()
  const ctx = canvas.getContext('2d')!
  ctx.scale(3, 3)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  function shape(path: string, fill: string) {
    const p = new Path2D(path)
    ctx.lineWidth = 2.8
    ctx.strokeStyle = '#101420'
    ctx.stroke(p)
    ctx.fillStyle = fill
    ctx.fill(p)
  }
  switch (id) {
    case 'jack_of_hearts_blip':
    case 'nine1nine_blip':
    case 'delights_blip':
      shape('M4 12L14 9L20 24L9 28Z', '#ffd464')
      shape('M16 4L27 7L23 22L12 19Z', '#ffd464')
      break
    case 'cocaine_flamingos_blip':
      shape('M6 12Q10 1 20 5Q30 10 21 18Q15 23 17 28H12Q11 21 18 15Q21 12 17 11L13 14Z', '#ff83a5')
      shape('M10 9Q4 9 5 18L11 12Z', '#fff')
      ctx.fillStyle = '#111321'
      ctx.beginPath()
      ctx.arc(16, 8, 1.5, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'sculptures_blip':
    case 'curiosities_blip':
    case 'landmarks_blip':
      shape('M16 4L19 12L27 10L21 16L27 23L19 20L16 28L13 20L5 23L11 16L5 10L13 12Z', '#fafafa')
      break
    case '1010_murals_blip':
      shape('M4 10H10L12 7H20L22 10H28V25H4Z M10 17A6 6 0 1 0 22 17A6 6 0 1 0 10 17', '#fff')
      break
    case 'no_flusher_tags_blip':
      shape('M10 4H22V13H25Q25 20 20 22V27H12V22Q7 20 7 13H10ZM11 15Q16 20 21 15Z', '#fff')
      break
    case 'wildlife':
      shape(
        'M7 23Q16 5 25 23Q26 29 16 26Q6 29 7 23Z M5 14a2 3 0 1 0 4 0a2 3 0 1 0-4 0 M11 9a2 3 0 1 0 4 0a2 3 0 1 0-4 0 M17 9a2 3 0 1 0 4 0a2 3 0 1 0-4 0 M23 14a2 3 0 1 0 4 0a2 3 0 1 0-4 0',
        '#b0e78b',
      )
      break
    case 'scoop_containers_blip':
      shape('M4 9H28V24H4Z M9 12V21M14 12V21M19 12V21M24 12V21', '#ffd464')
      break
    default:
      shape(
        'M16 29C13 25 6 19 6 13A10 10 0 0 1 26 13C26 19 19 25 16 29Z M12 13A4 4 0 1 0 20 13A4 4 0 1 0 12 13',
        styles[id]?.tint || styles[id]?.fill || '#ffda7e',
      )
  }
  return canvas
}
export function artwork(id: string): Texture {
  const existing = textures.get(id)
  if (existing) return existing
  const art: Texture = { image: fallback(id), original: false, ready: Promise.resolve() }
  textures.set(id, art)
  if (styles[id]) {
    art.ready = render(id)
      .then((image) => {
        art.image = image
        art.original = true
        art.url = undefined
        for (const change of listeners) change()
      })
      .catch(() => {
        /* Keep the built-in symbol offline. */
      })
  }
  return art
}
export function artworkUrl(id: string) {
  const art = artwork(id)
  return (art.url ??= art.image.toDataURL())
}
