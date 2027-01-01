import { advanceOnly } from '../generic.ts'

export default advanceOnly('theSwitch', [
  { status: 'idle', event: 'host:switch-start', label: 'Démarrer' },
  { status: 'setup', event: 'host:switch-start-bluff', label: 'Lancer le bluff' },
  { status: 'bluff', event: 'host:switch-end-bluff', label: 'Passer à la décision' },
  { status: 'decision', event: 'host:switch-decide', label: 'Garder', payload: 'keep' },
  { status: 'result', event: 'host:switch-next', label: 'Duel suivant' },
  { status: 'scoreboard', event: 'host:switch-finish', label: 'Continuer vers le jeu suivant' },
])
