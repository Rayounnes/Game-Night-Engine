import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { AVATARS, type AvatarId, type JoinResult } from '../types'
import { useRoom } from '../useRoom'

const PLAYER_ID_KEY = 'vice-city-baby-player-id'

export function PlayerPage() {
  const { socket, state, connected } = useRoom()
  const [nickname, setNickname] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [avatar, setAvatar] = useState<AvatarId>('sunset')
  const [playerId, setPlayerId] = useState(() => localStorage.getItem(PLAYER_ID_KEY) ?? '')
  const [error, setError] = useState('')
  const [joining, setJoining] = useState(false)

  const player = state.players.find((candidate) => candidate.id === playerId)
  const effectiveRoomCode = roomCode || state.roomCode

  function join(event: FormEvent) {
    event.preventDefault()
    setError('')
    setJoining(true)

    socket.emit(
      'player:join',
      { roomCode: effectiveRoomCode, nickname, avatar, playerId: playerId || undefined },
      (result: JoinResult) => {
        setJoining(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        localStorage.setItem(PLAYER_ID_KEY, result.playerId)
        setPlayerId(result.playerId)
      },
    )
  }

  if (player) {
    return (
      <main className="phone-page phone-waiting">
        <MiamiBackdrop />
        <div className="phone-topbar">
          <span className="mini-mark">VICE CITY BABY</span>
          <span className={`connection-dot ${connected ? 'is-live' : ''}`} />
        </div>
        <motion.section
          className="waiting-card glass-panel"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <PlayerAvatar avatar={player.avatar} size="large" />
          <p className="eyebrow">BIENVENUE À VICE CITY</p>
          <h1>{player.nickname}</h1>
          <p className="waiting-message">Regarde le grand écran.<br />Le jeu va bientôt commencer.</p>
          <div className="pulse-line"><span /></div>
        </motion.section>
      </main>
    )
  }

  return (
    <main className="phone-page">
      <MiamiBackdrop />
      <div className="phone-topbar">
        <span className="mini-mark">GAME NIGHT</span>
        <span className={`connection-dot ${connected ? 'is-live' : ''}`} />
      </div>

      <motion.form
        className="join-form glass-panel"
        onSubmit={join}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <p className="eyebrow">1 JANVIER 2027</p>
        <h1>Entre dans<br />la ville.</h1>

        <label>
          <span>TON PRÉNOM</span>
          <input
            autoComplete="nickname"
            maxLength={24}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Ex: Rayan"
            required
            value={nickname}
          />
        </label>

        <fieldset>
          <legend>TON STYLE</legend>
          <div className="avatar-grid">
            {AVATARS.map((option) => (
              <button
                aria-label={option.label}
                aria-pressed={avatar === option.id}
                className={avatar === option.id ? 'selected' : ''}
                key={option.id}
                onClick={() => setAvatar(option.id)}
                type="button"
              >
                <PlayerAvatar avatar={option.id} size="medium" />
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          <span>CODE DE LA SALLE</span>
          <input
            autoCapitalize="characters"
            maxLength={8}
            onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
            placeholder="VICE27"
            required
            value={effectiveRoomCode}
          />
        </label>

        {error && <p className="form-error">{error}</p>}

        <button className="primary-button" disabled={!connected || joining} type="submit">
          {joining ? 'CONNEXION…' : 'REJOINDRE LA PARTIE'}
        </button>
      </motion.form>
    </main>
  )
}
