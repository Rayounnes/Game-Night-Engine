import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('viceFm', roundSteps({ start: 'host:fm-start', live: [['round', 'host:fm-reveal', 'Révéler la chanson']], reveal: 'reveal', next: ['host:fm-next', 'Piste suivante'], scoreboard: 'host:fm-scoreboard', finish: 'host:fm-finish' }))
