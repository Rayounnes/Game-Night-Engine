import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('safeCracker', roundSteps({ start: 'host:safe-start', live: [['round', 'host:safe-reveal', 'Révéler les coffres']], reveal: 'reveal', next: ['host:safe-next', 'Coffre suivant'], scoreboard: 'host:safe-scoreboard', finish: 'host:safe-finish' }))
