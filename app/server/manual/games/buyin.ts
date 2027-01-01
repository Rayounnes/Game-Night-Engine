import { advanceOnly } from '../generic.ts'

export default advanceOnly('buyIn', [
  { status: 'idle', event: 'host:buyin-start', label: 'Démarrer' },
  { status: 'betting', event: 'host:buyin-close', label: 'Fermer les mises' },
  { status: 'sealed', event: 'host:buyin-continue', label: 'Continuer vers le jeu suivant' },
  { status: 'payout', event: 'host:buyin-dismiss', label: 'Fermer le résultat des mises' },
])
