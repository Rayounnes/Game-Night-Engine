// Show-level screens: the gaps between games (mole votes, police raids) and the finale side jobs.
import type { RoomState } from '../../src/types.ts'
import type { ManualCtx, ManualOutcome, ManualScreen } from './types.ts'

type Api = (ctx: ManualCtx, name: string, ...args: unknown[]) => unknown
const call: Api = (ctx, name, ...args) => (ctx.api[name] as (...a: unknown[]) => unknown)(...args)

type Team = 'pink' | 'cyan'
const TEAMS: Team[] = ['pink', 'cyan']

// Each member of the crew votes for someone else of the crew. `plan` returns voter -> target.
function castCrew(ctx: ManualCtx, team: Team, plan: (members: string[], mole: string | null) => Map<string, string>) {
  const members = ctx.state.players.filter((player) => player.team === team).map((player) => player.id)
  if (members.length < 2) return
  const mole = call(ctx, 'moleOf', team) as string | null
  for (const [voter, target] of plan(members, mole)) call(ctx, 'castBallot', voter, target)
}

// In a crew of two the target stays silent: if they accused back it would always be 1 to 1.
const allVote = (members: string[], target: string) =>
  new Map(members.filter((id) => members.length > 2 || id !== target).map((id) => [id, id === target ? members.find((other) => other !== id)! : target] as const))

const caught = (members: string[], mole: string | null) => allVote(members, mole ?? members[0]!)
const escapes = (members: string[], mole: string | null) => allVote(members, members.find((id) => id !== mole)!)
// Odd members vote the first member, even members vote the second: an even split in any crew size.
// With an odd crew the last voter stays out, so the two top counts stay equal.
const tie = (members: string[]) =>
  new Map(members.slice(0, members.length - (members.length % 2)).map((id, index) => [id, index % 2 === 1 ? members[0]! : members[1]!] as const))

// A voter left out (odd crew, or the target of a crew of two) keeps the vote open: the time runs out.
const closeVote = (ctx: ManualCtx) => { if (ctx.state.step?.phase === 'vote') ctx.fire('host:step-close') }

function ballotOutcomes(): ManualOutcome[] {
  const both = (plan: (m: string[], mole: string | null) => Map<string, string>) => (ctx: ManualCtx) => { TEAMS.forEach((team) => castCrew(ctx, team, plan)); closeVote(ctx) }
  return [
    { id: 'mole-caught', short: 'les deux crews démasquent la taupe', label: 'La taupe est démasquée par les deux crews', apply: both(caught) },
    { id: 'mole-escapes', short: 'la taupe s’en sort', label: 'La taupe s’en sort : les deux crews accusent un innocent', apply: both(escapes) },
    { id: 'mole-tie', short: 'égalité des voix', label: 'Égalité des voix dans les deux crews', apply: both(tie) },
    {
      id: 'mole-mixed',
      short: 'Vice démasque, City se trompe',
      label: 'Le crew Vice démasque la taupe, le crew City se trompe',
      apply: (ctx) => { castCrew(ctx, 'pink', caught); castCrew(ctx, 'cyan', escapes); closeVote(ctx) },
    },
    { id: 'mole-nobody', short: 'personne n’a voté', label: 'Personne ne vote : le temps s’écoule', apply: (ctx) => ctx.fire('host:step-close') },
  ]
}

function raidOutcomes(phase: string): ManualOutcome[] {
  const skip: ManualOutcome = { id: 'raid-skip', label: 'Passer la descente : rien ne se passe', apply: (ctx) => ctx.fire('host:step-skip') }
  if (phase === 'due') return [skip]
  if (phase !== 'on') return []
  const touch = (ctx: ManualCtx, ids: string[]) => ids.forEach((id) => call(ctx, 'recordRaidTouch', id))
  return [
    { id: 'raid-in-time', label: 'Tout le monde réagit à temps', apply: (ctx) => { touch(ctx, ctx.playerIds); call(ctx, 'resolveRaid') } },
    { id: 'raid-late', label: 'Deux joueurs réagissent trop tard', apply: (ctx) => { touch(ctx, ctx.playerIds.slice(0, -2)); call(ctx, 'resolveRaid') } },
    { id: 'raid-none', label: 'Personne ne réagit : le temps s’écoule', apply: (ctx) => call(ctx, 'resolveRaid') },
    skip,
  ]
}

export function stepScreen(state: RoomState, next: () => void, applied: string | null = null): ManualScreen {
  const step = state.step!
  const raid = step.kind === 'raid'
  // "Accusation" is a feminine noun, "Vote" a masculine one: the phase words agree with the step.
  const fem = step.kind === 'accusation' ? 'e' : ''
  const moleWord = { due: 'à venir', evidence: 'preuves affichées', vote: `ouvert${fem}`, sealed: `scellé${fem}${applied ? ` · ${applied}` : ''}` } as Record<string, string>
  const label = raid
    ? ({ due: 'Descente de police annoncée', on: 'Descente de police en cours', result: 'Descente de police : résultat' } as Record<string, string>)[step.phase] ?? `Descente de police (${step.phase})`
    : `${step.kind === 'accusation' ? 'Accusation finale' : 'Vote des taupes'} ${moleWord[step.phase] ?? `(${step.phase})`}`
  const outcomes = raid ? raidOutcomes(step.phase) : step.phase === 'vote' ? ballotOutcomes() : []
  return { id: `step:${step.kind}:${step.phase}`, label, when: () => true, next, outcomes }
}

// The side jobs are settled when the finale reaches its "sideJobs" step: set them on the screen before.
export function finaleOutcomes(state: RoomState): ManualOutcome[] {
  const steps = state.finale.steps
  if (steps[steps.indexOf(state.finale.status as never) + 1] !== 'sideJobs') return []
  const set = (team: Team | null, mode: 'done' | 'failed' | 'none') => (ctx: ManualCtx) => call(ctx, 'setSideJobs', team, mode)
  return [
    { id: 'jobs-done', label: 'Petits boulots : tous réussis', apply: set(null, 'done') },
    { id: 'jobs-failed', label: 'Petits boulots : tous ratés', apply: set(null, 'failed') },
    { id: 'jobs-pink', label: 'Seul le crew Vice réussit ses petits boulots', apply: (ctx) => { set('pink', 'done')(ctx); set('cyan', 'failed')(ctx) } },
    { id: 'jobs-cyan', label: 'Seul le crew City réussit ses petits boulots', apply: (ctx) => { set('cyan', 'done')(ctx); set('pink', 'failed')(ctx) } },
    { id: 'jobs-ignored', label: 'Petits boulots ignorés : aucun n’est joué', apply: set(null, 'none') },
  ]
}
