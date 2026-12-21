import type { SegmentId } from './showConfig.ts'
import { dueStep, type StepRules } from './moles.ts'

// ---------------------------------------------------------------------------------------------
// Police raids: pure rules. Which gaps may get a raid, which of them are drawn, who is caught.
// Nothing here touches the room.
// ---------------------------------------------------------------------------------------------

// The gaps (named by the game that has just finished) where a raid may strike: after a game other than
// the quiz, with another game after it, with no vote or accusation due, and not where the Buy-In pays out.
export function qualifyingGaps(rules: StepRules, molesInPlay: boolean): SegmentId[] {
  const { sequence } = rules
  const buyInAt = sequence.indexOf('buyin')
  const payoutGame = buyInAt >= 0 ? sequence[buyInAt + 1] : undefined
  return sequence.filter((completed, index) => {
    const next = sequence[index + 1]
    if (completed === 'quiz' || !next) return false
    if (dueStep(completed, next, rules, molesInPlay) !== null) return false
    return completed !== payoutGame
  })
}

// Will the night have a raid of its own? The feature on, a number above zero, and a gap that can take
// one. A secret job about raids is dealt only then: the host can still start a raid by hand, but a job
// must not hang on that.
export function raidsPlanned(rules: StepRules, molesInPlay: boolean, raids: { enabled: boolean; count: number }): boolean {
  return raids.enabled && raids.count > 0 && qualifyingGaps(rules, molesInPlay).length > 0
}

// `count` of the qualifying gaps, at random. Fewer when fewer qualify.
export function drawRaidGaps(gaps: SegmentId[], count: number, random: () => number = Math.random): Set<SegmentId> {
  const pool = [...gaps]
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1))
    ;[pool[index], pool[swap]] = [pool[swap]!, pool[index]!]
  }
  return new Set(pool.slice(0, Math.max(0, count)))
}

export type Touch = { id: string; at: number | null }

// The slowest is caught. A player who never touched is slower than any who did; among several who never
// touched, or who touched at the same instant, one is caught at random.
export function pickCaught(touches: Touch[], random: () => number = Math.random): string | null {
  if (touches.length === 0) return null
  const never = touches.filter((touch) => touch.at === null)
  const pool = never.length > 0
    ? never
    : touches.filter((touch) => touch.at === Math.max(...touches.map((entry) => entry.at as number)))
  return pool[Math.floor(random() * pool.length)]!.id
}

// The fastest of those who touched, if anyone did.
export function pickFastest(touches: Touch[]): string | null {
  const touched = touches.filter((touch) => touch.at !== null)
  if (touched.length === 0) return null
  return touched.reduce((best, touch) => (touch.at! < best.at! ? touch : best)).id
}
