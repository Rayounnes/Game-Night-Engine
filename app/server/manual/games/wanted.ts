// Most Wanted: altered photo with buzzers live, first buzz stops the clock, the host rules.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'
import { crewOf, crewPlayer, endScreens, otherCrew } from './emoji.ts'

type Crew = 'pink' | 'cyan'
const g = (s: RoomState) => s.mostWanted
const buzz = (ctx: ManualCtx, crew: Crew) => {
  const id = crewPlayer(ctx, crew, g(ctx.state).lockedPlayerIds)
  if (id) (ctx.api.recordMostWantedBuzz as (id: string) => unknown)(id)
}
const wrongThenOther = (ctx: ManualCtx, thenRight: boolean) => {
  const crew = crewOf(ctx.state, g(ctx.state).buzzedPlayerId)
  ctx.fire('host:wanted-wrong')
  if (crew && g(ctx.state).status === 'round') buzz(ctx, otherCrew(crew))
  if (thenRight && g(ctx.state).status === 'buzzed') ctx.fire('host:wanted-correct')
}

const game: ManualGame = {
  screens: [
    { id: 'wanted:idle', label: 'Most Wanted prêt', when: (s) => g(s).status === 'idle', next: (ctx) => ctx.fire('host:wanted-start') },
    { id: 'wanted:transition', label: 'Écran d’attente avant le premier suspect', when: (s) => g(s).status === 'transition', next: (ctx) => (ctx.api.openMostWantedRound as (i: number) => void)(0) },
    {
      id: 'wanted:round', label: 'Suspect affiché, buzzers ouverts', when: (s) => g(s).status === 'round', next: (ctx) => ctx.fire('host:wanted-reveal'),
      outcomes: [
        { id: 'pink-buzz', label: 'Le crew rose buzze', apply: (ctx) => buzz(ctx, 'pink') },
        { id: 'cyan-buzz', label: 'Le crew cyan buzze', apply: (ctx) => buzz(ctx, 'cyan') },
        { id: 'timeout', label: 'Personne ne trouve, le temps s’écoule', apply: (ctx) => ctx.fire('host:wanted-reveal') },
      ],
    },
    {
      id: 'wanted:buzzed', label: 'Un crew a buzzé, l’hôte tranche', when: (s) => g(s).status === 'buzzed', next: (ctx) => ctx.fire('host:wanted-correct'),
      outcomes: [
        { id: 'right', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:wanted-correct') },
        { id: 'wrong', label: 'Mauvaise réponse, le suspect reprend', apply: (ctx) => ctx.fire('host:wanted-wrong') },
        { id: 'wrong-then-other', label: 'Faux, puis l’autre crew buzze', apply: (ctx) => wrongThenOther(ctx, false) },
        { id: 'wrong-then-other-right', label: 'Faux, puis l’autre crew trouve', apply: (ctx) => wrongThenOther(ctx, true) },
        { id: 'reveal', label: 'Révéler le suspect', apply: (ctx) => ctx.fire('host:wanted-reveal') },
      ],
    },
    ...endScreens({ prefix: 'wanted', game: (s) => ({ status: g(s).status, index: g(s).roundIndex, total: g(s).totalRounds }), next: ['host:wanted-next', 'Suspect suivant'], scoreboard: 'host:wanted-scoreboard', finish: 'host:wanted-finish' }),
  ],
}

export default game
