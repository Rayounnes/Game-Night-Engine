import { advanceOnly, roundSteps } from '../generic.ts'

// TODO worker: outcomes. Buzz states (clue + buzzer) need their own screens.
export default advanceOnly('emojiGang', [
  ...roundSteps({ start: 'host:emoji-start', live: [['clue', 'host:emoji-reveal', 'Révéler']], reveal: 'reveal', next: ['host:emoji-next', 'Indice suivant'], scoreboard: 'host:emoji-scoreboard', finish: 'host:emoji-finish' }),
])
