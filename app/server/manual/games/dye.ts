import { advanceOnly } from '../generic.ts'

export default advanceOnly('dyePack', [
  { status: 'idle', event: 'host:dye-start', label: 'Démarrer' },
  { status: 'ready', event: 'host:dye-launch', label: 'Lancer le sac' },
  { status: 'live', event: 'host:dye-explode', label: 'Faire exploser' },
  { status: 'boom', event: 'host:dye-next', label: 'Sac suivant' },
  { status: 'scoreboard', event: 'host:dye-finish', label: 'Continuer vers le jeu suivant' },
])
