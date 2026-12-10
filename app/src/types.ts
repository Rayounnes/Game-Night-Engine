export const AVATARS = [
  { id: 'sunset', label: 'Sunset' },
  { id: 'flamingo', label: 'Flamingo' },
  { id: 'palm', label: 'Palm' },
  { id: 'shark', label: 'Shark' },
  { id: 'sports-car', label: 'Sports car' },
  { id: 'cocktail', label: 'Cocktail' },
  { id: 'radio', label: 'Radio' },
  { id: 'diamond', label: 'Diamond' },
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
