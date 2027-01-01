// Shared by the four chapter files. Do not put texts here.
// title card: the name only (a game adds a full-screen picture). story: where the crews are. rule: how to play.
export type IntroCardKind = 'title' | 'story' | 'rule'
export type IntroCard = {
  kind: IntroCardKind
  title: string // at most 24 characters
  line: string // at most 60 characters (story: 90). Empty on a title card.
  icon?: string // rule card: a lucide icon name (see INTRO_ICONS on the TV)
  image?: string // game title card: a picture under the show media, like /most-wanted/x.jpg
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
  chapterIntro: IntroCard[] // exactly 1 title card
  gameIntros: Partial<Record<GameKey, IntroCard[]>> // title, 1-2 story, 1-3 rule (mini: title + at most 1 rule); at most 6
}
