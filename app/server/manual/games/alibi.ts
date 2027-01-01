import { advanceOnly } from '../generic.ts'

export default advanceOnly('alibi', [
  { status: 'idle', event: 'host:test-alibi-start', label: 'Démarrer' },
  { status: 'setup', event: 'host:alibi-start-prep', label: 'Lancer la préparation' },
  { status: 'prep', event: 'host:alibi-end-prep', label: 'Terminer la préparation' },
  { status: 'question', event: 'host:alibi-reveal', label: 'Révéler les réponses' },
  { status: 'compare', event: 'host:alibi-match', label: 'Ça colle' },
  { status: 'verdict', event: 'host:alibi-next', label: 'Suivant' },
  { status: 'summary', event: 'host:alibi-next', label: 'Suivant' },
  { status: 'scoreboard', event: 'host:alibi-finish', label: 'Continuer vers le jeu suivant' },
])
