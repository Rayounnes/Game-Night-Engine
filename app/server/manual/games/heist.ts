import { advanceOnly } from '../generic.ts'

export default advanceOnly('theHeist', [
  { status: 'idle', event: 'host:heist-start', label: 'Démarrer' },
  { status: 'setup', event: 'host:heist-start-turn', label: 'Lancer la manche' },
  { status: 'turn', event: 'host:heist-end-turn', label: 'Terminer la manche' },
  { status: 'summary', event: 'host:heist-next', label: 'Manche suivante' },
  { status: 'scoreboard', event: 'host:heist-finish', label: 'Continuer vers le jeu suivant' },
])
