import { AVATARS, type AvatarId } from '../types'

type PlayerAvatarProps = {
  avatar: AvatarId
  size?: 'small' | 'medium' | 'large'
}

export function PlayerAvatar({ avatar, size = 'medium' }: PlayerAvatarProps) {
  const selected = AVATARS.find((candidate) => candidate.id === avatar) ?? AVATARS[0]

  return (
    <span className={`player-avatar player-avatar-${size}`} aria-label={selected.label}>
      {selected.emoji}
    </span>
  )
}
