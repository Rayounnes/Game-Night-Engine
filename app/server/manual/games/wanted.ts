import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('mostWanted', roundSteps({ start: 'host:wanted-start', live: [['round', 'host:wanted-reveal', 'Révéler le suspect']], reveal: 'reveal', next: ['host:wanted-next', 'Suspect suivant'], scoreboard: 'host:wanted-scoreboard', finish: 'host:wanted-finish' }))
