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
export type QuizStatus = 'idle' | 'question' | 'reveal' | 'leaderboard' | 'teams'

export type Player = {
  id: string
  nickname: string
  avatar: AvatarId
  connected: boolean
  team: TeamId
  quizScore: number
  teamScore: number
}

export type PublicQuizQuestion = {
  id: string
  prompt: string
  options: string[]
}

export type QuizState = {
  status: QuizStatus
  runId: string | null
  questionIndex: number
  totalQuestions: number
  question: PublicQuizQuestion | null
  startedAt: number | null
  durationMs: number
  correctIndex: number | null
  answerCount: number
  optionCounts: number[]
  ranking: string[]
}

export type RoomState = {
  roomCode: string
  roomOpen: boolean
  showView: ShowView
  guestUrl: string
  players: Player[]
  quiz: QuizState
  updatedAt: number
  serverNow: number
}

export type JoinRequest = {
  roomCode: string
  nickname: string
  avatar: AvatarId
  playerId?: string
  resumeToken?: string
}

export type CurrentAnswer = {
  questionId: string
  optionIndex: number
}

export type JoinResult =
  | {
      ok: true
      playerId: string
      resumeToken: string
      currentAnswer: CurrentAnswer | null
      state: RoomState
    }
  | { ok: false; error: string }

export type AnswerResult =
  | { ok: true; optionIndex: number }
  | { ok: false; error: string }
