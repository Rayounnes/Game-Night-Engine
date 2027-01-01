// Vice Focus: a blurred picture clears up, a player buzzes, the host judges. A wrong player is locked out.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

const isMini = (s: RoomState) => s.settings.miniSegments.includes(s.showFlow.currentSegment)
const isLast = (s: RoomState) => s.focus.roundIndex === s.focus.totalRounds - 1

// The first pretend player of a crew (pink = even positions, cyan = odd) not locked out on this picture.
function freePlayer(ctx: ManualCtx, crew: 0 | 1) {
  return ctx.playerIds.find((id, position) => position % 2 === crew && !ctx.state.focus.lockedPlayerIds.includes(id))
}
function buzz(ctx: ManualCtx, crew: 0 | 1) {
  const id = freePlayer(ctx, crew)
  if (id) (ctx.api.recordFocusBuzz as (id: string) => unknown)(id)
}

const buzzOutcomes = [
  { id: 'pink-buzz', label: 'Un joueur rose buzze', apply: (ctx: ManualCtx) => buzz(ctx, 0) },
  { id: 'cyan-buzz', label: 'Un joueur cyan buzze', apply: (ctx: ManualCtx) => buzz(ctx, 1) },
  { id: 'nobody', label: 'Personne ne trouve (temps écoulé)', apply: (ctx: ManualCtx) => ctx.fire('host:focus-reveal') },
  {
    id: 'all-wrong',
    label: 'Tout le monde buzze et se trompe',
    apply: (ctx: ManualCtx) => {
      for (const id of ctx.playerIds) {
        if (ctx.state.focus.status !== 'round' || ctx.state.focus.lockedPlayerIds.includes(id)) continue
        ;(ctx.api.recordFocusBuzz as (id: string) => unknown)(id)
        ctx.fire('host:focus-wrong')
      }
    },
  },
]

const game: ManualGame = {
  screens: [
    { id: 'focus:idle', label: 'Vice Focus prêt', when: (s) => s.focus.status === 'idle', next: (ctx) => ctx.fire('host:focus-start') },
    {
      id: 'focus:transition',
      label: 'Écran d’attente avant l’image',
      when: (s) => s.focus.status === 'transition',
      next: (ctx) => (ctx.api.openFocusRound as (index: number) => void)(ctx.state.focus.roundIndex),
    },
    {
      id: 'focus:round',
      label: 'Image floue, buzzers ouverts',
      when: (s) => s.focus.status === 'round',
      next: (ctx) => ctx.fire('host:focus-reveal'),
      outcomes: buzzOutcomes,
    },
    {
      id: 'focus:buzzed',
      label: 'Un joueur a buzzé, l’hôte juge',
      when: (s) => s.focus.status === 'buzzed',
      next: (ctx) => ctx.fire('host:focus-correct'),
      outcomes: [
        { id: 'right', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:focus-correct') },
        { id: 'wrong', label: 'Mauvaise réponse, joueur bloqué', apply: (ctx) => ctx.fire('host:focus-wrong') },
        {
          id: 'wrong-other-buzz',
          label: 'Mauvaise réponse, l’autre crew buzze',
          apply: (ctx) => {
            const buzzed = ctx.playerIds.indexOf(ctx.state.focus.buzzedPlayerId ?? '')
            ctx.fire('host:focus-wrong')
            if (ctx.state.focus.status === 'round') buzz(ctx, buzzed % 2 === 0 ? 1 : 0)
          },
        },
        { id: 'reveal', label: 'L’hôte révèle sans points', apply: (ctx) => ctx.fire('host:focus-reveal') },
      ],
    },
    { id: 'focus:reveal-next', label: 'Réponse révélée', when: (s) => s.focus.status === 'reveal' && !isLast(s), next: (ctx) => ctx.fire('host:focus-next') },
    { id: 'focus:reveal-last-mini', label: 'Dernière image révélée', when: (s) => s.focus.status === 'reveal' && isMini(s), next: (ctx) => ctx.fire('host:focus-finish') },
    { id: 'focus:reveal-last', label: 'Dernière image révélée', when: (s) => s.focus.status === 'reveal', next: (ctx) => ctx.fire('host:focus-scoreboard') },
    { id: 'focus:scoreboard', label: 'Classement Vice Focus', when: (s) => s.focus.status === 'scoreboard', next: (ctx) => ctx.fire('host:focus-finish') },
  ],
}

export default game
