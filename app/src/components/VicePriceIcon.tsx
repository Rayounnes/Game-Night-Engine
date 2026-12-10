import {
  CarFront,
  Coffee,
  Gamepad2,
  Headphones,
  ShipWheel,
  Watch,
  type LucideIcon,
} from 'lucide-react'
import type { VicePriceIconId } from '../types'

const icons: Record<VicePriceIconId, LucideIcon> = {
  coffee: Coffee,
  headphones: Headphones,
  gamepad: Gamepad2,
  watch: Watch,
  'ship-wheel': ShipWheel,
  car: CarFront,
}

const labels: Record<VicePriceIconId, string> = {
  coffee: 'café frappé',
  headphones: 'casque audio',
  gamepad: 'console de jeu',
  watch: 'montre de luxe',
  'ship-wheel': 'jet-ski',
  car: 'supercar',
}

export function VicePriceIcon({ icon }: { icon: VicePriceIconId }) {
  const Icon = icons[icon]
  return (
    <div aria-label={labels[icon]} className="vice-price-icon" role="img">
      <Icon aria-hidden="true" />
    </div>
  )
}
