import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('streetScramble', roundSteps({ start: 'host:street-start', live: [['round', 'host:street-reveal', 'Révéler le mot'], ['buzzed', 'host:street-wrong', 'Mauvaise réponse']], reveal: 'reveal', next: ['host:street-next', 'Mot suivant'], scoreboard: 'host:street-scoreboard', finish: 'host:street-finish' }))
