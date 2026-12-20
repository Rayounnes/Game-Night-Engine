import type { AccusationVerdict, CrewId, StepKind } from '../src/types.ts'
import type { SegmentId } from './showConfig.ts'

// ---------------------------------------------------------------------------------------------
// The moles: pure rules. Nothing here touches the room. The server keeps the registry and decides
// who may see what; this file only deals roles, draws contracts, counts progress and does the bill.
//
// The job engine is generic on purpose: a job has an owner, a text, a goal, a progress and a done
// flag, and is fed by game events through `feedJobs`. A later build gives every loyal player a side
// job through the same engine.
// ---------------------------------------------------------------------------------------------

export type JobKind =
  | 'false-start'
  | 'wrong-track'
  | 'too-expensive'
  | 'false-combo'
  | 'booby-bag'
  | 'bad-bet'
  // A mission: a correct answer in Vice FM (The Getaway).
  | 'getaway-answer'
  // Side jobs: good for the crew, never a sabotage.
  | 'buzzer-right'
  | 'wanted-right'
  | 'price-scored'
  | 'safe-opened'
  | 'dye-passed'
  | 'fm-right'
  | 'crowd-bet-won'
  | 'raid-fastest'

export type SecretJob = {
  id: string
  ownerId: string
  kind: JobKind
  title: string
  text: string
  goal: number
  progress: number
  done: boolean
  // When it was completed, to put evidence in the order it happened.
  doneAt: number | null
  // A caught mole's unfinished contracts stop counting.
  locked: boolean
  // One true sentence about what happened, without a name. Set when the job is done.
  evidence: string | null
  // The sentence that will be stored as evidence on completion.
  evidenceText: string
}

export type BlackoutRecord = {
  state: 'ready' | 'armed' | 'used'
  evidence: string | null
  usedAt?: number
}

export type MoleRecord = {
  playerId: string
  // The crew the mole appears to belong to, and the crew they secretly work for.
  hidIn: CrewId
  realCrew: CrewId
  jobs: SecretJob[]
  blackout: BlackoutRecord
  // Set when the crew accused this mole rightly: contracts and the card stop.
  locked: boolean
}

export const rivalOf = (team: CrewId): CrewId => (team === 'pink' ? 'cyan' : 'pink')

export type GameNames = {
  wanted: string
  price: string
  safe: string
  dye: string
  bar: string
}

type ContractType = {
  kind: JobKind
  title: string
  goal: number
  // The games (segments) where the mole can do it. A type is drawn only if one of them is in the window.
  segments: (segment: SegmentId) => boolean
  // One round moves the job once at most (one target, one price, one vote): its games must play at least
  // `goal` rounds. A buzz can be judged more than once, so the buzzer type does not set it.
  oncePerRound?: boolean
  text: (names: GameNames) => string
  evidence: (names: GameNames) => string
}

// The rounds a game plays tonight. A mini event plays as few as one.
export type RoundsOf = (segment: SegmentId) => number

// A job that one round moves once at most cannot be done when its games play fewer rounds than its goal:
// « Rate trois cibles » in a game of two rounds. Such a type is left out of the draw. Without `roundsOf`
// nothing is left out.
function enoughRounds(
  type: { goal: number; oncePerRound?: boolean; segments: (segment: SegmentId) => boolean },
  games: SegmentId[],
  roundsOf?: RoundsOf,
): boolean {
  if (!type.oncePerRound || !roundsOf) return true
  return games.filter(type.segments).reduce((sum, segment) => sum + roundsOf(segment), 0) >= type.goal
}

const isBuzzerSegment = (segment: SegmentId) =>
  segment.startsWith('emoji-') || segment === 'street' || segment === 'focus'

export const CONTRACT_TYPES: ContractType[] = [
  {
    kind: 'false-start',
    title: 'Faux départ',
    goal: 2,
    segments: isBuzzerSegment,
    text: () => 'Buzze et fais-toi juger faux, deux fois, dans un jeu de buzzer.',
    evidence: () => 'La taupe s’est trompée au buzzer au moins deux fois.',
  },
  {
    kind: 'wrong-track',
    title: 'Mauvaise piste',
    goal: 3,
    segments: (segment) => segment === 'wanted',
    oncePerRound: true,
    text: (names) => `Rate trois cibles dans ${names.wanted}, en te trompant ou en ne répondant pas.`,
    evidence: (names) => `La taupe a raté au moins trois cibles dans ${names.wanted}.`,
  },
  {
    kind: 'too-expensive',
    title: 'Trop cher',
    goal: 2,
    segments: (segment) => segment === 'price',
    oncePerRound: true,
    text: (names) => `Dépasse le vrai prix deux fois dans ${names.price}.`,
    evidence: (names) => `La taupe a dépassé le prix au moins deux fois dans ${names.price}.`,
  },
  {
    kind: 'false-combo',
    title: 'Fausse combinaison',
    goal: 1,
    segments: (segment) => segment === 'safe',
    text: (names) => `Tape un mauvais code dans ${names.safe}.`,
    evidence: () => 'La taupe a tapé au moins un mauvais code.',
  },
  {
    kind: 'booby-bag',
    title: 'Sac piégé',
    goal: 1,
    segments: (segment) => segment === 'dye',
    text: (names) => `Tiens le sac quand il explose dans ${names.dye}.`,
    evidence: () => 'La taupe tenait le sac quand il a explosé.',
  },
  {
    kind: 'bad-bet',
    title: 'Mauvais pari',
    goal: 3,
    segments: (segment) => segment === 'bar',
    oncePerRound: true,
    text: (names) => `Vote faux trois fois dans ${names.bar}.`,
    evidence: (names) => `La taupe s’est trompée au moins trois fois dans ${names.bar}.`,
  },
]

export const CONTRACTS_PER_MOLE = 3

// ---------------------------------------------------------------------------------------------
// Side jobs: one per loyal player (every player when no mole is in play), dealt on the same
// engine. Never a sabotage: each type is completed by something good for the crew.
// ---------------------------------------------------------------------------------------------

export type SideJobNames = GameNames & { fm: string }

type SideJobType = {
  kind: JobKind
  title: string
  goal: number
  // The games (segments) where the type can be done. A type is drawn only if one of them is in the window.
  segments: (segment: SegmentId) => boolean
  // One round moves the job once at most: its games must play at least `goal` rounds. A buzz, a pass of
  // the bag, a bet or a raid can come more than once, or outside the rounds, so those types do not set it.
  oncePerRound?: boolean
  text: (names: SideJobNames) => string
  // Extra gate beyond the game being in the order (crowd bets or raids switched on).
  requires?: (flags: { crowdBetsOn: boolean; raidsOn: boolean }) => boolean
}

export const SIDE_JOB_TYPES: SideJobType[] = [
  {
    kind: 'buzzer-right',
    title: 'Coup double',
    goal: 2,
    segments: isBuzzerSegment,
    // The brief's wording ("sois jugé juste") agrees with nobody in particular: this phrasing avoids the participle.
    text: () => 'Buzze juste, deux fois, dans un jeu de buzzer.',
  },
  {
    kind: 'wanted-right',
    title: 'Œil de lynx',
    goal: 3,
    segments: (segment) => segment === 'wanted',
    oncePerRound: true,
    text: (names) => `Trouve trois cibles dans ${names.wanted}.`,
  },
  {
    kind: 'price-scored',
    title: 'Bon œil',
    goal: 2,
    segments: (segment) => segment === 'price',
    oncePerRound: true,
    text: (names) => `Marque dans deux manches de ${names.price}.`,
  },
  {
    kind: 'safe-opened',
    title: 'Sésame',
    goal: 1,
    segments: (segment) => segment === 'safe',
    text: (names) => `Tape le code qui ouvre un coffre dans ${names.safe}.`,
  },
  {
    kind: 'dye-passed',
    title: 'Passe-passe',
    goal: 3,
    segments: (segment) => segment === 'dye',
    text: (names) => `Passe le sac trois fois dans ${names.dye}.`,
  },
  {
    kind: 'fm-right',
    title: 'Oreille absolue',
    goal: 2,
    segments: (segment) => segment === 'fm',
    oncePerRound: true,
    text: (names) => `Donne deux bonnes réponses dans ${names.fm}.`,
  },
  {
    kind: 'crowd-bet-won',
    title: 'Flambeur',
    goal: 2,
    // A crowd bet needs a duel game (The Switch or The Alibi) in the order.
    segments: (segment) => segment === 'switch' || segment === 'alibi',
    text: () => 'Gagne deux paris du public.',
    requires: (flags) => flags.crowdBetsOn,
  },
  {
    kind: 'raid-fastest',
    title: 'Réflexes',
    goal: 1,
    segments: () => true,
    text: () => 'Sois le plus rapide lors d’une descente de police.',
    requires: (flags) => flags.raidsOn,
  },
]

// Types whose game is played tonight, after the quiz, and whose extra gate, if any, is open. Unlike a
// mole's contracts a side job has the whole night: the accusation does not close it.
export function availableSideJobTypes(
  sequence: SegmentId[],
  flags: { crowdBetsOn: boolean; raidsOn: boolean },
  roundsOf?: RoundsOf,
): SideJobType[] {
  const games = sequence.slice(1)
  return SIDE_JOB_TYPES.filter((type) => games.some(type.segments)
    && (!type.requires || type.requires(flags))
    && enoughRounds(type, games, roundsOf))
}

// One side job per owner, picking a type no other player of the same crew already has when another
// is free. `taken` holds the kinds already dealt to the owner's crew.
export function drawSideJob(
  ownerId: string,
  pool: SideJobType[],
  taken: Set<JobKind>,
  names: SideJobNames,
  random: (max: number) => number,
): SecretJob | null {
  const free = pool.filter((type) => !taken.has(type.kind))
  const candidates = free.length > 0 ? free : pool
  if (candidates.length === 0) return null
  const type = candidates[random(candidates.length)]!
  return {
    id: `${ownerId}:side:${type.kind}`,
    ownerId,
    kind: type.kind,
    title: type.title,
    text: type.text(names),
    goal: type.goal,
    progress: 0,
    done: false,
    doneAt: null,
    locked: false,
    evidence: null,
    evidenceText: '',
  }
}

// Types whose game is in the window: after the quiz and before the accusation game.
export function availableContractTypes(sequence: SegmentId[], accusationBefore: SegmentId, roundsOf?: RoundsOf): ContractType[] {
  const end = sequence.indexOf(accusationBefore)
  const window = sequence.slice(1, end >= 0 ? end : sequence.length)
  return CONTRACT_TYPES.filter((type) => window.some(type.segments) && enoughRounds(type, window, roundsOf))
}

export function drawContracts(
  ownerId: string,
  sequence: SegmentId[],
  accusationBefore: SegmentId,
  names: GameNames,
  random: (max: number) => number,
  roundsOf?: RoundsOf,
): SecretJob[] {
  const pool = [...availableContractTypes(sequence, accusationBefore, roundsOf)]
  const jobs: SecretJob[] = []
  while (jobs.length < CONTRACTS_PER_MOLE && pool.length > 0) {
    const [type] = pool.splice(random(pool.length), 1)
    if (!type) break
    jobs.push({
      id: `${ownerId}:${type.kind}`,
      ownerId,
      kind: type.kind,
      title: type.title,
      text: type.text(names),
      goal: type.goal,
      progress: 0,
      done: false,
      doneAt: null,
      locked: false,
      evidence: null,
      evidenceText: type.evidence(names),
    })
  }
  return jobs
}

// Feeds every job of `ownerId` that matches `kind`. A done job stays done. Returns the jobs this
// call completed, so the caller can tell the owner and store the evidence.
export function feedJobs(jobs: SecretJob[], kind: JobKind, ownerId: string, amount = 1): SecretJob[] {
  const completed: SecretJob[] = []
  for (const job of jobs) {
    if (job.ownerId !== ownerId || job.kind !== kind || job.done || job.locked) continue
    job.progress = Math.min(job.goal, job.progress + amount)
    if (job.progress >= job.goal) {
      job.done = true
      job.doneAt = Date.now()
      job.evidence = job.evidenceText
      completed.push(job)
    }
  }
  return completed
}

export type MoleSettlement = {
  playerId: string
  hidIn: CrewId
  realCrew: CrewId
  doneCount: number
  bonus: boolean
  // Points moved from `hidIn` to `realCrew`, bonus included.
  moved: number
}

export function settleMole(record: MoleRecord, contractPoints: number, bonusPoints: number): MoleSettlement {
  const doneCount = record.jobs.filter((job) => job.done).length
  const bonus = record.jobs.length >= CONTRACTS_PER_MOLE && doneCount === record.jobs.length
  return {
    playerId: record.playerId,
    hidIn: record.hidIn,
    realCrew: record.realCrew,
    doneCount,
    bonus,
    moved: doneCount * contractPoints + (bonus ? bonusPoints : 0),
  }
}

// For each crew: what the mole hiding in it cost it, and what its own agent (the mole of the rival
// crew, who really works for it) brought back.
export function billFor(settlements: MoleSettlement[]): Record<CrewId, { cost: number; brought: number }> {
  const bill: Record<CrewId, { cost: number; brought: number }> = {
    pink: { cost: 0, brought: 0 },
    cyan: { cost: 0, brought: 0 },
  }
  for (const settlement of settlements) {
    bill[settlement.hidIn].cost += settlement.moved
    bill[settlement.realCrew].brought += settlement.moved
  }
  return bill
}

// ---------------------------------------------------------------------------------------------
// Part 2: when a step is due, who is accused, what it costs. Pure, like settleMole and billFor.
// ---------------------------------------------------------------------------------------------

export type StepRules = {
  sequence: SegmentId[]
  accusationBefore: SegmentId
  voteAfter: SegmentId[]
}

// Which step is due in the gap between `completed` and `next`, if any. Only when moles are in play.
// The accusation wins over a suspicion vote in the same gap. Nothing follows the quiz: there is no evidence yet.
export function dueStep(completed: SegmentId, next: SegmentId | undefined, rules: StepRules, molesInPlay: boolean): StepKind | null {
  if (!molesInPlay || !next || completed === 'quiz') return null
  if (next === rules.accusationBefore) return 'accusation'
  if (rules.voteAfter.includes(completed)) return 'vote'
  return null
}

export type Ballot = { from: string; to: string }

// The accused is the player with strictly the most ballots. A tie for the most, or no ballot, is no arrest.
export function accusedOf(ballots: Ballot[], members: string[]): string | null {
  const counts = new Map<string, number>()
  for (const ballot of ballots) {
    if (!members.includes(ballot.to)) continue
    counts.set(ballot.to, (counts.get(ballot.to) ?? 0) + 1)
  }
  let best: string | null = null
  let bestCount = 0
  let tied = false
  for (const [id, count] of counts) {
    if (count > bestCount) { best = id; bestCount = count; tied = false } else if (count === bestCount) tied = true
  }
  return best && !tied ? best : null
}

// Right if the accused is the crew's mole, wrong if they are loyal, none if nobody is accused or the mole left.
export function verdictFor(accused: string | null, moleId: string | null): AccusationVerdict {
  if (!accused || !moleId) return 'none'
  return accused === moleId ? 'right' : 'wrong'
}

export type CrewLines = Record<CrewId, { contracts: number; accusation: number; mission: number; net: number }>

// Every transfer is between the two crews, so the lines of both crews always add up to zero.
// `verdicts[team]` is the verdict on the crew `team` accusation; `missionDone[team]` says whether the
// mission it gave (Burned Agent after a right one, Prove Yourself after a wrong one) was completed.
export function computeBill(
  settlements: MoleSettlement[],
  verdicts: Record<CrewId, AccusationVerdict>,
  missionDone: Record<CrewId, boolean>,
  accusationPoints: number,
  missionPoints: number,
): CrewLines {
  const lines: CrewLines = {
    pink: { contracts: 0, accusation: 0, mission: 0, net: 0 },
    cyan: { contracts: 0, accusation: 0, mission: 0, net: 0 },
  }
  for (const settlement of settlements) {
    lines[settlement.hidIn].contracts -= settlement.moved
    lines[settlement.realCrew].contracts += settlement.moved
  }
  for (const team of ['pink', 'cyan'] as const) {
    const rival = rivalOf(team)
    const verdict = verdicts[team]
    if (verdict === 'right') {
      lines[team].accusation += accusationPoints
      lines[rival].accusation -= accusationPoints
      if (missionDone[team]) {
        // Burned Agent: part of what the mole's real crew lost comes back to it.
        lines[team].mission -= missionPoints
        lines[rival].mission += missionPoints
      }
    } else if (verdict === 'wrong') {
      lines[team].accusation -= accusationPoints
      lines[rival].accusation += accusationPoints
      if (missionDone[team]) {
        // Prove Yourself: part of what the accusing crew lost comes back to it.
        lines[team].mission += missionPoints
        lines[rival].mission -= missionPoints
      }
    }
  }
  for (const team of ['pink', 'cyan'] as const) {
    lines[team].net = lines[team].contracts + lines[team].accusation + lines[team].mission
  }
  return lines
}
