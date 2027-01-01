// Shared by the four chapter files. Do not put texts here.
export type IntroCard = {
  title: string // at most 24 characters
  line: string // at most 60 characters
  icon?: string // one emoji, or a lucide icon name already used in the repo
}

export type GameKey =
  | 'quiz' | 'emoji' | 'street' | 'price' | 'bar' | 'wanted' | 'focus'
  | 'heist' | 'safe' | 'dye' | 'alibi' | 'buyin' | 'switch' | 'fm'

export const GAME_KEYS: readonly GameKey[] = [
  'quiz', 'emoji', 'street', 'price', 'bar', 'wanted', 'focus',
  'heist', 'safe', 'dye', 'alibi', 'buyin', 'switch', 'fm',
]

export type ChapterDef = { id: string; name: string; games: GameKey[] }

// What one chapter file exports.
export type ChapterIntros = {
  chapter: ChapterDef
  chapterIntro: IntroCard[] // 1 to 3 cards
  gameIntros: Partial<Record<GameKey, IntroCard[]>> // 1 to 3 cards per game
}
