import { useState } from 'react'
import { ChevronRight, Eye, EyeOff, RotateCcw } from 'lucide-react'
import type { Socket } from 'socket.io-client'
import type { RoomState, SegmentId, TestSegmentId } from '../types'
import { SoundControl } from './SoundControl'

type TestAction = {
  disabled?: boolean
  event: string
  label: string
  payload?: unknown
  tone?: 'primary' | 'danger' | 'secondary'
}

type TestControlDockProps = {
  socket: Socket
  state: RoomState
}

export function TestControlDock({ socket, state }: TestControlDockProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [selectedSegment, setSelectedSegment] = useState<TestSegmentId>(
    state.showFlow.finished ? 'finale' : state.showFlow.currentSegment,
  )
  const actions = getTestActions(state)
  const connectedPlayers = state.players.filter((player) => player.connected).length

  function send(action: TestAction) {
    if (action.payload === undefined) socket.emit(action.event)
    else socket.emit(action.event, action.payload)
  }

  function resetShow() {
    if (window.confirm('Recommencer le test depuis le lobby ?')) {
      setSelectedSegment('quiz')
      socket.emit('host:quiz-reset')
    }
  }

  function loadGame() {
    socket.emit('host:test-select-segment', selectedSegment)
  }

  if (collapsed) {
    return (
      <button
        className="test-dock-tab"
        onClick={() => setCollapsed(false)}
        type="button"
      >
        <Eye aria-hidden="true" />
        <span>COMMANDES</span>
      </button>
    )
  }

  return (
    <aside className="test-control-dock">
      <header>
        <div>
          <span>MODE TEST</span>
          <strong>{currentStageLabel(state)}</strong>
        </div>
        <button
          aria-label="Masquer les commandes"
          onClick={() => setCollapsed(true)}
          type="button"
        >
          <EyeOff aria-hidden="true" />
        </button>
      </header>

      <SoundControl compact socket={socket} state={state} />

      {state.moles.detail && state.moles.detail.length > 0 && (
        <p className="test-dock-moles">
          Taupes : {state.moles.detail.map((entry) => `${entry.nickname} (sous couverture chez ${state.settings.teams[entry.hidIn].name})`).join(' · ')}
        </p>
      )}

      <div className="test-step-jumps">
        <button onClick={() => socket.emit('host:test-step', 'vote')} type="button">Vote de suspicion</button>
        <button onClick={() => socket.emit('host:test-step', 'accusation')} type="button">Accusation</button>
        <button onClick={() => socket.emit('host:test-loading')} type="button">Écran de chargement</button>
        <button onClick={() => socket.emit('host:raid-start')} type="button">Descente de police</button>
      </div>

      <div className="test-dock-meta">
        <span>{connectedPlayers} joueur{connectedPlayers === 1 ? '' : 's'} en ligne</span>
        <span>{state.showFlow.currentIndex + 1}/{state.settings.sequence.length}</span>
      </div>

      <div className="test-game-picker">
        <label htmlFor="test-game-select">Jeu à tester</label>
        <select
          id="test-game-select"
          onChange={(event) => setSelectedSegment(event.target.value as TestSegmentId)}
          value={selectedSegment}
        >
          {state.settings.sequence.map((segment) => (
            <option key={segment} value={segment}>{segmentLabel(state, segment)}</option>
          ))}
          <option value="finale">Verdict final</option>
        </select>
        <button onClick={loadGame} type="button">
          Charger ce jeu
          <ChevronRight aria-hidden="true" />
        </button>
      </div>

      <div className="test-dock-actions">
        {actions.length === 0 ? (
          <p>La transition est en cours.</p>
        ) : actions.map((action) => (
          <button
            className={`test-action test-action-${action.tone ?? 'primary'}`}
            disabled={action.disabled}
            key={`${action.event}-${action.label}`}
            onClick={() => send(action)}
            type="button"
          >
            <span>{action.label}</span>
            <ChevronRight aria-hidden="true" />
          </button>
        ))}
      </div>

      <footer>
        <button onClick={resetShow} type="button">
          <RotateCcw aria-hidden="true" />
          Recommencer
        </button>
        <a href="/screen">Quitter le test</a>
      </footer>
    </aside>
  )
}

// After the last reveal a mini event goes straight to the next game.
function lastRevealAction(mini: Set<string>, key: string, nextGame: string, scoreboard: TestAction): TestAction[] {
  return mini.has(key)
    ? [{ event: `host:${key}-finish`, label: `Continuer vers ${nextGame}` }]
    : [scoreboard]
}

function getTestActions(state: RoomState): TestAction[] {
  const mini = new Set<string>(state.settings.miniSegments.map((segment) => segment.startsWith('emoji-') ? 'emoji' : segment))
  const connectedPlayers = state.players.filter((player) => player.connected).length
  const canStart = connectedPlayers > 0 && state.buzzer.status === 'idle'
  const segment = state.showFlow.currentSegment

  // The Buy-In payout shows on top of whatever game just ended.
  if (state.buyIn.status === 'payout') return [{ event: 'host:buyin-dismiss', label: 'Fermer le résultat des mises' }]
  if (state.showFlow.finished) {
    if (state.finale.status === 'ready') return [{ event: 'host:finale-next', label: 'Révéler le crew gagnant' }]
    return []
  }
  if (segment === 'buyin') {
    const game = state.buyIn
    if (game.status === 'idle') return [{ event: 'host:buyin-start', label: 'Démarrer The Buy-In', disabled: !canStart }]
    if (game.status === 'betting') return [{ event: 'host:buyin-close', label: 'Fermer les mises', tone: 'danger' }]
    if (game.status === 'sealed') return [{ event: 'host:buyin-continue', label: `Continuer vers ${game.target}` }]
    return []
  }

  if (segment === 'quiz') {
    const quiz = state.quiz
    if (quiz.status === 'idle') {
      return [{ event: 'host:quiz-start', label: 'Démarrer le quiz', disabled: !canStart }]
    }
    if (quiz.status === 'question') {
      return [{ event: 'host:quiz-reveal', label: 'Révéler la réponse', tone: 'danger' }]
    }
    if (quiz.status === 'reveal') {
      return quiz.questionIndex === quiz.totalQuestions - 1
        ? [{ event: 'host:quiz-show-leaderboard', label: 'Afficher le classement' }]
        : [{ event: 'host:quiz-next', label: 'Question suivante' }]
    }
    if (quiz.status === 'leaderboard') {
      return [{ event: 'host:quiz-form-teams', label: `Former les ${state.settings.labels.crew}s` }]
    }
    return []
  }

  if (segment.startsWith('emoji-')) {
    const game = state.emojiGang
    if (game.status === 'idle') {
      return [{
        event: 'host:emoji-start',
        label: `Démarrer · ${game.topicLabel}`,
        payload: game.topic,
        disabled: !canStart,
      }]
    }
    if (game.status === 'clue') {
      if (state.buzzer.status === 'buzzed') {
        return [
          { event: 'host:emoji-award', label: 'Bonne réponse' },
          { event: 'host:emoji-deduct', label: 'Retirer de l’argent', tone: 'danger' },
          { event: 'host:emoji-retry', label: 'Rouvrir sans pénalité', tone: 'secondary' },
        ]
      }
      if (state.buzzer.status === 'idle') {
        return [
          { event: 'host:emoji-open-buzzer', label: 'Ouvrir les buzzers' },
          { event: 'host:emoji-reveal', label: 'Révéler', tone: 'danger' },
        ]
      }
      return [{ event: 'host:emoji-reveal', label: 'Révéler', tone: 'danger' }]
    }
    if (game.status === 'reveal') {
      return game.clueIndex === game.totalClues - 1
        ? lastRevealAction(mini, 'emoji', game.nextGame, { event: 'host:emoji-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:emoji-next', label: 'Indice suivant' }]
    }
    if (game.status === 'scoreboard') {
      return [{ event: 'host:emoji-finish', label: `Continuer vers ${game.nextGame}` }]
    }
    return []
  }

  if (segment === 'street') {
    const game = state.streetScramble
    if (game.status === 'idle') return [{ event: 'host:street-start', label: 'Démarrer Street Scramble', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:street-reveal', label: 'Révéler le mot', tone: 'danger' }]
    if (game.status === 'buzzed') {
      return [
        { event: 'host:street-correct', label: 'Bonne réponse' },
        { event: 'host:street-wrong', label: 'Mauvaise réponse', tone: 'danger' },
      ]
    }
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'street', game.nextGame, { event: 'host:street-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:street-next', label: 'Mot suivant' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:street-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'price') {
    const game = state.vicePrice
    if (game.status === 'idle') return [{ event: 'host:price-start', label: 'Démarrer Vice Price', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:price-reveal', label: 'Révéler le prix', tone: 'danger' }]
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'price', game.nextGame, { event: 'host:price-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:price-next', label: 'Produit suivant' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:price-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'bar') {
    const game = state.barOuPasBar
    if (game.status === 'idle') return [{ event: 'host:bar-start', label: 'Démarrer Bar ou pas Bar', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:bar-reveal', label: 'Révéler le verdict', tone: 'danger' }]
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'bar', game.nextGame, { event: 'host:bar-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:bar-next', label: 'Phrase suivante' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:bar-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'wanted') {
    const game = state.mostWanted
    if (game.status === 'idle') return [{ event: 'host:wanted-start', label: 'Démarrer Most Wanted', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:wanted-reveal', label: 'Révéler le suspect', tone: 'danger' }]
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'wanted', game.nextGame, { event: 'host:wanted-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:wanted-next', label: 'Suspect suivant' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:wanted-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'focus') {
    const game = state.focus
    if (game.status === 'idle') return [{ event: 'host:focus-start', label: 'Démarrer Vice Focus', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:focus-reveal', label: 'Révéler l’image', tone: 'danger' }]
    if (game.status === 'buzzed') {
      return [
        { event: 'host:focus-correct', label: 'Bonne réponse' },
        { event: 'host:focus-wrong', label: 'Mauvaise réponse', tone: 'danger' },
      ]
    }
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'focus', game.nextGame, { event: 'host:focus-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:focus-next', label: 'Image suivante' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:focus-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'heist') {
    const game = state.theHeist
    if (game.status === 'idle') return [{ event: 'host:heist-start', label: 'Démarrer The Heist', disabled: !canStart }]
    if (game.status === 'setup') return [{ event: 'host:heist-start-turn', label: 'Lancer la manche' }]
    if (game.status === 'turn') {
      return [
        { event: 'host:heist-clue', label: 'Indice donné', tone: 'secondary' },
        { event: 'host:heist-correct', label: 'Juste' },
        { event: 'host:heist-wrong', label: 'Faux (indice suivant)', tone: 'secondary' },
        { event: 'host:heist-foul', label: 'Faute du guide', tone: 'danger' },
        { event: 'host:heist-end-turn', label: 'Temps écoulé, mot perdu', tone: 'danger' },
      ]
    }
    if (game.status === 'summary') return [{ event: 'host:heist-next', label: 'Manche suivante' }]
    if (game.status === 'scoreboard') return [{ event: 'host:heist-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'safe') {
    const game = state.safeCracker
    if (game.status === 'idle') return [{ event: 'host:safe-start', label: 'Démarrer Safe Cracker', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:safe-reveal', label: 'Révéler les coffres', tone: 'danger' }]
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'safe', game.nextGame, { event: 'host:safe-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:safe-next', label: 'Coffre suivant' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:safe-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'dye') {
    const game = state.dyePack
    if (game.status === 'idle') return [{ event: 'host:dye-start', label: 'Démarrer Dye Pack', disabled: !canStart }]
    if (game.status === 'ready') return [{ event: 'host:dye-launch', label: 'Lancer le sac' }]
    if (game.status === 'live') {
      return [
        { event: 'host:dye-accept', label: 'Réponse validée' },
        { event: 'host:dye-explode', label: 'Faire exploser', tone: 'danger' },
      ]
    }
    if (game.status === 'boom') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'dye', game.nextGame, { event: 'host:dye-next', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:dye-next', label: 'Sac suivant' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:dye-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'alibi') {
    const game = state.alibi
    const crewSizes = (['pink', 'cyan'] as const).map((team) => state.players.filter((player) => player.connected && player.team === team).length)
    if (game.status === 'idle') return [{ event: 'host:test-alibi-start', label: 'Démarrer The Alibi (test)', disabled: !canStart || Math.max(...crewSizes) < 1 }]
    if (game.status === 'setup') return [{ event: 'host:alibi-start-prep', label: 'Lancer la préparation' }]
    if (game.status === 'prep') return [{ event: 'host:alibi-end-prep', label: 'Terminer la préparation', tone: 'danger' }]
    if (game.status === 'question') return [{ event: 'host:alibi-reveal', label: 'Révéler les réponses', tone: 'danger' }]
    if (game.status === 'compare') {
      return [
        { event: 'host:alibi-match', label: 'Ça colle' },
        { event: 'host:alibi-mismatch', label: 'Ça ne colle pas', tone: 'danger' },
      ]
    }
    if (game.status === 'verdict') return [{ event: 'host:alibi-next', label: game.questionIndex + 1 < game.totalQuestions ? 'Question suivante' : 'Bilan du tour' }]
    if (game.status === 'summary') return [{ event: 'host:alibi-next', label: game.turnIndex + 1 < game.totalTurns ? 'Tour suivant' : `Afficher le ${state.settings.labels.ledger}` }]
    if (game.status === 'scoreboard') return [{ event: 'host:alibi-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'switch') {
    const game = state.theSwitch
    const pinkPlayers = state.players.filter((player) => player.connected && player.team === 'pink').length
    const cyanPlayers = state.players.filter((player) => player.connected && player.team === 'cyan').length
    const teamsReady = pinkPlayers > 0 && pinkPlayers === cyanPlayers
    if (game.status === 'idle') return [{ event: 'host:switch-start', label: 'Démarrer The Switch', disabled: !canStart || !teamsReady }]
    if (game.status === 'setup') return [{ event: 'host:switch-start-bluff', label: 'Lancer le bluff' }]
    if (game.status === 'bluff') return [{ event: 'host:switch-end-bluff', label: 'Passer à la décision', tone: 'danger' }]
    if (game.status === 'decision') return [
      { event: 'host:switch-decide', label: 'Tester : garder', payload: 'keep' },
      { event: 'host:switch-decide', label: 'Tester : échanger', payload: 'switch', tone: 'secondary' },
    ]
    if (game.status === 'result') return [{ event: 'host:switch-next', label: game.roundIndex === game.totalRounds - 1 ? `Afficher le ${state.settings.labels.ledger}` : 'Duel suivant' }]
    if (game.status === 'scoreboard') return [{ event: 'host:switch-finish', label: `Continuer vers ${game.nextGame}` }]
    return []
  }

  if (segment === 'fm') {
    const game = state.viceFm
    if (game.status === 'idle') return [{ event: 'host:fm-start', label: 'Démarrer Vice FM', disabled: !canStart }]
    if (game.status === 'round') return [{ event: 'host:fm-reveal', label: 'Révéler la chanson', tone: 'danger' }]
    if (game.status === 'reveal') {
      return game.roundIndex === game.totalRounds - 1
        ? lastRevealAction(mini, 'fm', game.nextGame, { event: 'host:fm-scoreboard', label: `Afficher le ${state.settings.labels.ledger}` })
        : [{ event: 'host:fm-next', label: 'Piste suivante' }]
    }
    if (game.status === 'scoreboard') return [{ event: 'host:fm-finish', label: `Continuer vers ${game.nextGame}` }]
  }

  return []
}

function currentStageLabel(state: RoomState): string {
  if (state.showFlow.finished) return 'Verdict final'
  return segmentLabel(state, state.showFlow.currentSegment)
}

export function segmentLabel(state: RoomState, segment: SegmentId): string {
  switch (segment) {
    case 'quiz': return state.settings.gameNames.quiz
    case 'emoji-films': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.films}`
    case 'street': return state.settings.gameNames.street
    case 'emoji-places': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.places}`
    case 'price': return state.settings.gameNames.price
    case 'bar': return state.settings.gameNames.bar
    case 'emoji-people': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.people}`
    case 'wanted': return state.settings.gameNames.wanted
    case 'focus': return state.settings.gameNames.focus
    case 'emoji-songs': return `${state.settings.gameNames.emoji} · ${state.settings.emojiTopicNames.songs}`
    case 'heist': return state.settings.gameNames.heist
    case 'safe': return state.settings.gameNames.safe
    case 'dye': return state.settings.gameNames.dye
    case 'alibi': return state.settings.gameNames.alibi
    case 'buyin': return state.settings.gameNames.buyin
    case 'switch': return state.settings.gameNames.switch
    case 'fm': return state.settings.gameNames.fm
  }
}
