import { advanceOnly, roundSteps } from '../generic.ts'

export default advanceOnly('vicePrice', roundSteps({ start: 'host:price-start', live: [['round', 'host:price-reveal', 'Révéler le prix']], reveal: 'reveal', next: ['host:price-next', 'Produit suivant'], scoreboard: 'host:price-scoreboard', finish: 'host:price-finish' }))
