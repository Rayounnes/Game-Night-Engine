import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('focus', roundSteps({ start: 'host:focus-start', live: [['round', 'host:focus-reveal', 'Révéler l’image'], ['buzzed', 'host:focus-wrong', 'Mauvaise réponse']], reveal: 'reveal', next: ['host:focus-next', 'Image suivante'], scoreboard: 'host:focus-scoreboard', finish: 'host:focus-finish' }))
