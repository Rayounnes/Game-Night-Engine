// MANUAL MODE REGISTRY (used by /test "Mode manuel").
//
// CONTRACT
// - One file per game in ./games/<gameKey>.ts. It default-exports a ManualGame: { screens: ManualScreen[] }.
//   A later worker edits ONLY their own game files. This file lists the 14 game keys once and needs no edit.
// - Game keys: quiz emoji street price bar wanted focus heist safe dye alibi buyin switch fm
//   (the four emoji-* segments share the key "emoji").
// - A screen is { id, label, when(state), next?(ctx), outcomes?[] }. The first screen whose when() is true is
//   the current one. Order them most specific first. The intro cards are handled by the engine, not here.
// - next(ctx) is what "Suivant" does. Outcomes are extra buttons: apply(ctx) sets up that result, e.g. pretend
//   players answer with ctx.api.recordQuizAnswer(id, 2), then ctx.fire('host:quiz-reveal').
// - Screens of games not yet filled use advanceOnly() from ./generic.ts: Suivant works, no outcomes.
// - Example with outcomes: ./games/quiz.ts (Vice Quiz).
// - Back ("Retour") needs nothing from a game: the engine snapshots the room state before every step.
import type { ManualGame } from './types.ts'
import quiz from './games/quiz.ts'
import emoji from './games/emoji.ts'
import street from './games/street.ts'
import price from './games/price.ts'
import bar from './games/bar.ts'
import wanted from './games/wanted.ts'
import focus from './games/focus.ts'
import heist from './games/heist.ts'
import safe from './games/safe.ts'
import dye from './games/dye.ts'
import alibi from './games/alibi.ts'
import buyin from './games/buyin.ts'
import switchGame from './games/switch.ts'
import fm from './games/fm.ts'

export const MANUAL_GAMES: Record<string, ManualGame> = {
  quiz, emoji, street, price, bar, wanted, focus, heist, safe, dye, alibi, buyin, switch: switchGame, fm,
}

export function gameKeyForSegment(segment: string): string {
  return segment.startsWith('emoji-') ? 'emoji' : segment
}
