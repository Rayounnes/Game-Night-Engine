// Joins the four chapter files into the default `intros` of the show. Texts live in the chapter files.
import { casse } from './casse.ts'
import { fuite } from './fuite.ts'
import { recrutement } from './recrutement.ts'
import { reperage } from './reperage.ts'
import { GAME_KEYS, type ChapterDef, type GameKey, type IntroCard } from './types.ts'

export type IntroSettings = {
  chapters: ChapterDef[]
  chapterIntros: Record<string, IntroCard[]>
  gameIntros: Record<GameKey, IntroCard[]>
}

const files = [recrutement, reperage, casse, fuite]

export function defaultIntros(): IntroSettings {
  const gameIntros = {} as Record<GameKey, IntroCard[]>
  for (const key of GAME_KEYS) {
    gameIntros[key] = structuredClone(files.find((file) => file.gameIntros[key])?.gameIntros[key] ?? [])
  }
  return structuredClone({
    chapters: files.map((file) => file.chapter),
    chapterIntros: Object.fromEntries(files.map((file) => [file.chapter.id, file.chapterIntro])),
    gameIntros,
  })
}
