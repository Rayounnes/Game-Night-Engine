export const AVATARS = [
  { id: 'sunset', emoji: '🌅', label: 'Sunset' },
  { id: 'flamingo', emoji: '🦩', label: 'Flamingo' },
  { id: 'palm', emoji: '🌴', label: 'Palm' },
  { id: 'shark', emoji: '🦈', label: 'Shark' },
  { id: 'sports-car', emoji: '🏎️', label: 'Sports car' },
  { id: 'cocktail', emoji: '🍹', label: 'Cocktail' },
  { id: 'radio', emoji: '📻', label: 'Radio' },
  { id: 'diamond', emoji: '💎', label: 'Diamond' },
] as const

export type AvatarId = (typeof AVATARS)[number]['id']
export type TeamId = 'pink' | 'cyan' | null
export type ShowView = 'lobby' | 'teams' | 'game'

export type Player = {
  id: string
  nickname: string
  avatar: AvatarId
  connected: boolean
  team: TeamId
  quizScore: number
  teamScore: number
}

export type RoomState = {
  roomCode: string
  roomOpen: boolean
  showView: ShowView
  guestUrl: string
  players: Player[]
  updatedAt: number
}

export type JoinRequest = {
  roomCode: string
  nickname: string
  avatar: AvatarId
  playerId?: string
}

export type JoinResult =
  | { ok: true; playerId: string; state: RoomState }
  | { ok: false; error: string }
