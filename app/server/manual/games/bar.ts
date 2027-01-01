import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('barOuPasBar', roundSteps({ start: 'host:bar-start', live: [['round', 'host:bar-reveal', 'Révéler le verdict']], reveal: 'reveal', next: ['host:bar-next', 'Phrase suivante'], scoreboard: 'host:bar-scoreboard', finish: 'host:bar-finish' }))
