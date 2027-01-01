// Vice Quiz: the worked example. Read this file before filling another game.
import { quizQuestions } from '../../quizQuestions.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

// Every pretend player answers. pick(position) gives the option index for that player.
function everyoneAnswers(ctx: ManualCtx, pick: (position: number, correct: number, wrong: number) => number) {
  const index = ctx.state.quiz.questionIndex
  const correct = quizQuestions[index].correctIndex
  const wrong = (correct + 1) % 4
  ctx.playerIds.forEach((id, position) => {
    const answer = ctx.api.recordQuizAnswer as (id: string, option: number) => unknown
    answer(id, pick(position, correct, wrong))
  })
  // The last answer reveals by itself; this covers the case where it did not.
  if (ctx.state.quiz.status === 'question') ctx.fire('host:quiz-reveal')
}

const game: ManualGame = {
  screens: [
    {
      id: 'quiz:idle',
      label: 'Quiz prêt',
      when: (s) => s.quiz.status === 'idle',
      next: (ctx) => ctx.fire('host:quiz-start'),
    },
    {
      id: 'quiz:transition',
      label: 'Écran d’attente avant la question',
      when: (s) => s.quiz.status === 'transition',
      next: (ctx) => (ctx.api.openQuizQuestion as (index: number) => void)(ctx.state.quiz.questionIndex),
    },
    {
      id: 'quiz:question',
      label: 'Question en cours',
      when: (s) => s.quiz.status === 'question',
      next: (ctx) => ctx.fire('host:quiz-reveal'),
      outcomes: [
        { id: 'all-right', label: 'Tout le monde a bon', apply: (ctx) => everyoneAnswers(ctx, (_p, correct) => correct) },
        { id: 'all-wrong', label: 'Tout le monde se trompe', apply: (ctx) => everyoneAnswers(ctx, (_p, _c, wrong) => wrong) },
        { id: 'mixed', label: 'Moitié bon, moitié faux', apply: (ctx) => everyoneAnswers(ctx, (p, correct, wrong) => (p % 2 === 0 ? correct : wrong)) },
        // No answer at all: the timer ends, the reveal comes with zero points.
        { id: 'timeout', label: 'Le temps s’écoule', apply: (ctx) => ctx.fire('host:quiz-reveal') },
      ],
    },
    {
      id: 'quiz:reveal',
      label: 'Réponse révélée',
      when: (s) => s.quiz.status === 'reveal',
      next: (ctx) => ctx.fire(ctx.state.quiz.questionIndex === ctx.state.quiz.totalQuestions - 1 ? 'host:quiz-show-leaderboard' : 'host:quiz-next'),
    },
    {
      id: 'quiz:leaderboard',
      label: 'Classement',
      when: (s) => s.quiz.status === 'leaderboard',
      next: (ctx) => ctx.fire('host:quiz-form-teams'),
    },
    {
      id: 'quiz:teams',
      label: 'Crews formés',
      when: (s) => s.quiz.status === 'teams',
      next: (ctx) => ctx.fire('host:leaders-settle'),
    },
  ],
}

export default game
