import type { VicePriceIconId } from '../src/types.ts'

export type VicePriceRoundDefinition = {
  id: string
  publicId: string
  name: string
  detail: string
  image: string | null
  icon: VicePriceIconId
  priceCents: number
}

export const vicePriceRounds: VicePriceRoundDefinition[] = [
  {
    id: 'cafe-frappe',
    publicId: 'price-01',
    name: 'Café frappé',
    detail: 'Boisson glacée grand format',
    image: null,
    icon: 'coffee',
    priceCents: 650,
  },
  {
    id: 'casque-audio',
    publicId: 'price-02',
    name: 'Casque audio premium',
    detail: 'Bluetooth avec réduction de bruit',
    image: null,
    icon: 'headphones',
    priceCents: 34_900,
  },
  {
    id: 'console-jeu',
    publicId: 'price-03',
    name: 'Console de jeu',
    detail: 'Édition numérique avec une manette',
    image: null,
    icon: 'gamepad',
    priceCents: 54_999,
  },
  {
    id: 'montre-luxe',
    publicId: 'price-04',
    name: 'Montre de luxe',
    detail: 'Acier, céramique et mouvement automatique',
    image: null,
    icon: 'watch',
    priceCents: 1_090_000,
  },
  {
    id: 'jet-ski',
    publicId: 'price-05',
    name: 'Jet-ski sport',
    detail: 'Modèle trois places haute performance',
    image: null,
    icon: 'ship-wheel',
    priceCents: 1_899_900,
  },
  {
    id: 'supercar',
    publicId: 'price-06',
    name: 'Supercar',
    detail: 'Modèle haute performance neuf',
    image: null,
    icon: 'car',
    priceCents: 42_500_000,
  },
]
