import {
  Bird,
  CarFront,
  FishSymbol,
  Gem,
  Martini,
  Radio,
  Sunset,
  TreePalm,
  type LucideIcon,
} from 'lucide-react'
import { AVATARS, type AvatarId } from '../types'

type PlayerAvatarProps = {
  avatar: AvatarId
  size?: 'small' | 'medium' | 'large'
}

const avatarIcons: Record<AvatarId, LucideIcon> = {
  sunset: Sunset,
  flamingo: Bird,
  palm: TreePalm,
  shark: FishSymbol,
  'sports-car': CarFront,
  cocktail: Martini,
  radio: Radio,
  diamond: Gem,
}

export function PlayerAvatar({ avatar, size = 'medium' }: PlayerAvatarProps) {
  const selected = AVATARS.find((candidate) => candidate.id === avatar) ?? AVATARS[0]
  const Icon = avatarIcons[selected.id]

  return (
    <span className={`player-avatar player-avatar-${size}`} aria-label={selected.label}>
      <Icon aria-hidden="true" strokeWidth={2.2} />
    </span>
  )
}
