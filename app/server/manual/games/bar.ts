// Bar ou pas Bar: every player votes Bar or Pas Bar; the last vote reveals by itself.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'
import { endScreens } from './emoji.ts'

type Choice = 'bar' | 'pas-bar'
const g = (s: RoomState) => s.barOuPasBar
// Verdict is hidden until the reveal, so outcomes pick the choice itself, not right or wrong.
function everyoneVotes(ctx: ManualCtx, pick: (position: number, team: string | null | undefined) => Choice | null) {
  ctx.playerIds.forEach((id, position) => {
    const choice = pick(position, ctx.state.players.find((p) => p.id === id)?.team)
    if (choice) (ctx.api.recordBarVote as (id: string, c: Choice) => unknown)(id, choice)
  })
  if (g(ctx.state).status === 'round') ctx.fire('host:bar-reveal')
}

const game: ManualGame = {
  screens: [
    { id: 'bar:idle', label: 'Bar ou pas Bar prêt', when: (s) => g(s).status === 'idle', next: (ctx) => ctx.fire('host:bar-start') },
    { id: 'bar:transition', label: 'Écran d’attente avant la première phrase', when: (s) => g(s).status === 'transition', next: (ctx) => (ctx.api.openBarOuPasBarRound as (i: number) => void)(0) },
    {
      id: 'bar:round', label: 'Phrase affichée, vote en cours', when: (s) => g(s).status === 'round', next: (ctx) => ctx.fire('host:bar-reveal'),
      outcomes: [
        { id: 'all-bar', label: 'Tout le monde vote Bar', apply: (ctx) => everyoneVotes(ctx, () => 'bar') },
        { id: 'all-pas-bar', label: 'Tout le monde vote Pas Bar', apply: (ctx) => everyoneVotes(ctx, () => 'pas-bar') },
        { id: 'split', label: 'Moitié Bar, moitié Pas Bar', apply: (ctx) => everyoneVotes(ctx, (p) => (p % 2 === 0 ? 'bar' : 'pas-bar')) },
        { id: 'crews', label: 'Rose vote Bar, cyan vote Pas Bar', apply: (ctx) => everyoneVotes(ctx, (_p, t) => (t === 'pink' ? 'bar' : 'pas-bar')) },
        { id: 'some', label: 'Seule la moitié vote (Bar)', apply: (ctx) => everyoneVotes(ctx, (p) => (p < 4 ? 'bar' : null)) },
        { id: 'timeout', label: 'Personne ne vote, le temps s’écoule', apply: (ctx) => ctx.fire('host:bar-reveal') },
      ],
    },
    ...endScreens({ prefix: 'bar', game: (s) => ({ status: g(s).status, index: g(s).roundIndex, total: g(s).totalRounds }), next: ['host:bar-next', 'Phrase suivante'], scoreboard: 'host:bar-scoreboard', finish: 'host:bar-finish' }),
  ],
}

export default game
