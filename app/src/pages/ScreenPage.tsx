import { AnimatePresence, motion } from 'motion/react'
import { QRCodeSVG } from 'qrcode.react'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { useRoom } from '../useRoom'

export function ScreenPage() {
  const { state, connected } = useRoom()

  return (
    <main className="screen-page">
      <MiamiBackdrop />
      <header className="screen-header">
        <div className="event-mark">
          <span className="event-kicker">GAME NIGHT</span>
          <strong>VICE CITY BABY</strong>
        </div>
        <span className={`live-pill ${connected ? 'is-live' : ''}`}>
          <i /> {connected ? 'LIVE' : 'CONNEXION'}
        </span>
      </header>

      <section className="lobby-stage">
        <motion.div
          className="lobby-copy"
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          <p className="eyebrow">1 JANVIER 2027</p>
          <h1>La ville<br />vous attend.</h1>
          <p className="lobby-subtitle">Scanne. Entre ton nom. Choisis ton style.</p>
        </motion.div>

        <motion.div
          className="join-card glass-panel"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, duration: 0.55 }}
        >
          <div className="qr-frame">
            {state.guestUrl ? (
              <QRCodeSVG value={state.guestUrl} size={196} level="M" />
            ) : (
              <div className="qr-placeholder" />
            )}
          </div>
          <div className="room-code-block">
            <span>CODE DE LA SALLE</span>
            <strong>{state.roomCode || '------'}</strong>
          </div>
          <p>{state.roomOpen ? 'Salle ouverte' : 'Salle fermée'}</p>
        </motion.div>
      </section>

      <section className="player-dock">
        <div className="player-dock-heading">
          <span>JOUEURS</span>
          <strong>{state.players.length}/8</strong>
        </div>
        <div className="player-list">
          <AnimatePresence mode="popLayout">
            {state.players.map((player) => (
              <motion.article
                className="player-chip"
                key={player.id}
                layout
                initial={{ opacity: 0, y: 18, scale: 0.9 }}
                animate={{ opacity: player.connected ? 1 : 0.45, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
              >
                <PlayerAvatar avatar={player.avatar} size="small" />
                <span>{player.nickname}</span>
              </motion.article>
            ))}
          </AnimatePresence>
          {Array.from({ length: Math.max(0, 8 - state.players.length) }).map((_, index) => (
            <div className="player-chip player-chip-empty" key={`empty-${index}`}>
              <span>+</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
