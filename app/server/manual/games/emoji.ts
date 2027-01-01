// Emoji Gang: host opens the buzzer, a crew buzzes, the host rules (right, wrong with penalty, retry without penalty).
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame, ManualOutcome, ManualScreen } from '../types.ts'

type Crew = 'pink' | 'cyan'
export const CREW_LABEL: Record<Crew, string> = { pink: 'Le crew rose', cyan: 'Le crew cyan' }

// First pretend player of that crew not in `locked`. Undefined when the whole crew is locked.
export function crewPlayer(ctx: ManualCtx, crew: Crew, locked: string[] = []): string | undefined {
  return ctx.playerIds.find((id) => ctx.state.players.find((p) => p.id === id)?.team === crew && !locked.includes(id))
}
export const otherCrew = (crew: Crew): Crew => (crew === 'pink' ? 'cyan' : 'pink')
export const crewOf = (state: RoomState, playerId: string | null) => state.players.find((p) => p.id === playerId)?.team as Crew | undefined

export const isMini = (state: RoomState) => state.settings.miniSegments.includes(state.showFlow.currentSegment)

// Reveal and scoreboard screens shared by the round games (same rules as generic.ts roundSteps).
export function endScreens(p: { prefix: string; game: (s: RoomState) => { status: string; index: number; total: number }; next: [string, string]; scoreboard: string; finish: string }): ManualScreen[] {
  const last = (s: RoomState) => p.game(s).index === p.game(s).total - 1
  return [
    { id: `${p.prefix}:reveal`, label: 'Réponse révélée', when: (s) => p.game(s).status === 'reveal' && !last(s), next: (ctx) => ctx.fire(p.next[0]) },
    { id: `${p.prefix}:reveal-last-mini`, label: 'Dernière réponse révélée (mini-jeu)', when: (s) => p.game(s).status === 'reveal' && last(s) && isMini(s), next: (ctx) => ctx.fire(p.finish) },
    { id: `${p.prefix}:reveal-last`, label: 'Dernière réponse révélée', when: (s) => p.game(s).status === 'reveal' && last(s), next: (ctx) => ctx.fire(p.scoreboard) },
    { id: `${p.prefix}:scoreboard`, label: 'Classement', when: (s) => p.game(s).status === 'scoreboard', next: (ctx) => ctx.fire(p.finish) },
  ]
}

const buzz = (ctx: ManualCtx, crew: Crew) => {
  const id = crewPlayer(ctx, crew, ctx.state.buzzer.lockedPlayerIds)
  if (id) (ctx.api.recordBuzzer as (id: string) => unknown)(id)
}
const buzzOutcomes = (): ManualOutcome[] => [
  { id: 'pink-buzz', label: 'Le crew rose buzze', apply: (ctx) => buzz(ctx, 'pink') },
  { id: 'cyan-buzz', label: 'Le crew cyan buzze', apply: (ctx) => buzz(ctx, 'cyan') },
  { id: 'timeout', label: 'Personne ne buzze, le temps s’écoule', apply: (ctx) => ctx.fire('host:emoji-reveal') },
]

const topicOf = (s: RoomState) => String(s.showFlow.currentSegment).replace(/^emoji-/, '')
const g = (s: RoomState) => s.emojiGang
const game: ManualGame = {
  screens: [
    { id: 'emoji:idle', label: 'Emoji Gang prêt', when: (s) => g(s).status === 'idle', next: (ctx) => ctx.fire('host:emoji-start', topicOf(ctx.state)) },
    {
      id: 'emoji:transition', label: 'Écran d’attente avant le premier indice', when: (s) => g(s).status === 'transition',
      next: (ctx) => (ctx.api.openEmojiGangClue as (i: number) => void)(0),
    },
    {
      id: 'emoji:clue-closed', label: 'Indice affiché, buzzer fermé', when: (s) => g(s).status === 'clue' && s.buzzer.status === 'idle',
      next: (ctx) => ctx.fire('host:emoji-open-buzzer'),
      outcomes: [
        { id: 'open', label: 'Ouvrir le buzzer', apply: (ctx) => ctx.fire('host:emoji-open-buzzer') },
        { id: 'reveal', label: 'Révéler sans buzz', apply: (ctx) => ctx.fire('host:emoji-reveal') },
      ],
    },
    { id: 'emoji:clue-open', label: 'Buzzer ouvert', when: (s) => g(s).status === 'clue' && s.buzzer.status === 'open', next: (ctx) => ctx.fire('host:emoji-reveal'), outcomes: buzzOutcomes() },
    {
      id: 'emoji:clue-buzzed', label: 'Un crew a buzzé, l’hôte tranche', when: (s) => g(s).status === 'clue' && s.buzzer.status === 'buzzed',
      next: (ctx) => ctx.fire('host:emoji-award'),
      outcomes: [
        { id: 'right', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:emoji-award') },
        { id: 'wrong', label: 'Mauvaise réponse (pénalité)', apply: (ctx) => ctx.fire('host:emoji-deduct') },
        { id: 'retry', label: 'Réponse refusée sans pénalité', apply: (ctx) => ctx.fire('host:emoji-retry') },
        {
          id: 'wrong-then-other', label: 'Faux, puis l’autre crew buzze',
          apply: (ctx) => {
            const crew = crewOf(ctx.state, ctx.state.buzzer.buzzedPlayerId)
            ctx.fire('host:emoji-deduct')
            if (crew && ctx.state.buzzer.status === 'open') buzz(ctx, otherCrew(crew))
          },
        },
        {
          id: 'wrong-then-other-right', label: 'Faux, puis l’autre crew trouve',
          apply: (ctx) => {
            const crew = crewOf(ctx.state, ctx.state.buzzer.buzzedPlayerId)
            ctx.fire('host:emoji-deduct')
            if (crew && ctx.state.buzzer.status === 'open') buzz(ctx, otherCrew(crew))
            if (ctx.state.buzzer.status === 'buzzed') ctx.fire('host:emoji-award')
          },
        },
        { id: 'reveal', label: 'Révéler la réponse', apply: (ctx) => ctx.fire('host:emoji-reveal') },
      ],
    },
    ...endScreens({ prefix: 'emoji', game: (s) => ({ status: g(s).status, index: g(s).clueIndex, total: g(s).totalClues }), next: ['host:emoji-next', 'Indice suivant'], scoreboard: 'host:emoji-scoreboard', finish: 'host:emoji-finish' }),
  ],
}

export default game
