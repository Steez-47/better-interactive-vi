import { useEffect, useState } from 'react'
import logo from '../../assets/icon.svg?inline'
import { artwork, artworkUrl } from '../map/artwork'
import { symbolFor } from '../map/symbols'
import {
  ArrowUpRight,
  Banknote,
  BookOpen,
  Boxes,
  Brain,
  Camera,
  Car,
  ChevronRight,
  CircleDot,
  Club,
  Coffee,
  Dices,
  Disc3,
  DoorOpen,
  Dumbbell,
  Fish,
  Flag,
  Gem,
  Glasses,
  Grid2X2,
  HandCoins,
  Headphones,
  Library,
  LucideMapPin,
  MapPinned,
  Medal,
  Orbit,
  Package,
  PawPrint,
  Plane,
  Puzzle,
  ScanLine,
  Shirt,
  ShoppingBag,
  Sparkles,
  Spade,
  Target,
  Ticket,
  Trophy,
  UsersRound,
  Waves,
  Watch,
  type LucideIcon,
} from 'lucide-react'

export const palette: Record<string, [LucideIcon, string]> = {
  collectible_cards: [Spade, '#ffd464'],
  waink_locations: [ScanLine, '#4be0d6'],
  exploration: [Gem, '#ffbc61'],
  stunts: [ArrowUpRight, '#b7a0ff'],
  races: [Flag, '#99e5f4'],
  activities: [Dices, '#addef3'],
  sports: [Trophy, '#9ce279'],
  racing: [Flag, '#beabff'],
  locations: [ShoppingBag, '#8bbaff'],
  vehicles: [Car, '#77bafb'],
  vehicle_spawns: [Car, '#77bafb'],
  wildlife: [PawPrint, '#a6d997'],
  random_encounters: [UsersRound, '#fe959a'],
  robberies: [Banknote, '#81dcb1'],
  illegal_operations: [Boxes, '#ff977e'],
  easter_eggs: [Puzzle, '#e495f7'],
  points_of_interest: [MapPinned, '#80d7f0'],
  style: [Shirt, '#fb9cde'],
  food_drink: [Coffee, '#ff9f76'],
  missions: [Target, '#f99889'],
  goods_dropoffs: [Package, '#e6bca1'],
  vehicle_dropoffs: [HandCoins, '#8badee'],
  personal: [LucideMapPin, '#ffe279'],
}
const specific: Record<string, LucideIcon> = {
  native_unique_playlists: Headphones,
  native_tattoo_magazines: BookOpen,
  native_style_magazines: Glasses,
  native_reading_collectibles: Library,
  native_luxury_watches: Watch,
  native_meteorites: Orbit,
  native_kenton_relics: Gem,
  native_kentons_treasures: Gem,
  native_doubloons: CircleDot,
  native_meditations: Brain,
  native_book_swaps: BookOpen,
  native_ahol_street_art: Sparkles,
  native_1010_murals: Grid2X2,
  native_scoop_containers: Package,
  native_underwater_discoveries: Waves,
  native_fishing_hotspots: Fish,
  native_knife_flights: Plane,
  native_region_clubs: Disc3,
  native_region_gyms: Dumbbell,
  native_region_banks: Banknote,
  native_keypad_safes: DoorOpen,
  native_vehicle_spawns: Car,
  native_wyman_cars: Car,
  native_golf_courses: Club,
  native_world_basketball_hoops: Medal,
  native_movie_theaters: Ticket,
  native_waink_curiosities: Camera,
}
export function groupStyle(group: string) {
  return palette[group.startsWith('native_vehicle_') ? 'vehicles' : group] ?? palette.points_of_interest
}
export function LayerIcon({
  group,
  cat,
  marker,
  size = 18,
}: {
  group: string
  cat?: string
  marker?: string
  size?: number
}) {
  const id = symbolFor(cat ?? group, marker)
  const [loaded, setLoaded] = useState<string>()
  useEffect(() => {
    if (!id) return
    let active = true
    const art = artwork(id)
    art.ready.then(() => {
      if (active && art.original) setLoaded(id)
    })
    return () => {
      active = false
    }
  }, [id])
  if (
    id &&
    (loaded === id ||
      artwork(id).original ||
      group === 'collectible_cards' ||
      group === 'waink_locations' ||
      id === 'cocaine_flamingos_blip')
  ) {
    return (
      <img
        className="layer-icon"
        src={artworkUrl(id)}
        width={size}
        height={size}
        data-icon={id}
        alt=""
        draggable={false}
      />
    )
  }
  const [base, color] = groupStyle(group)
  const Icon = (cat && specific[cat]) || base
  return <Icon size={size} strokeWidth={2} color={color} aria-hidden="true" />
}

export function Brand() {
  return (
    <div className="brand">
      <img src={logo} width="50" height="44" alt="" />
      <div>
        <strong>
          LEONIDA <em>ATLAS</em>
        </strong>
        <small>GTA VI INTERACTIVE MAP</small>
      </div>
    </div>
  )
}
export function Caret({ open }: { open: boolean }) {
  return <ChevronRight size={15} className={open ? 'caret open' : 'caret'} aria-hidden="true" />
}
