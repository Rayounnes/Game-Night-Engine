import { AnimatePresence, motion } from 'motion/react'
import { QRCodeSVG } from 'qrcode.react'
import type { CSSProperties } from 'react'
import { EmojiClueIcons } from '../components/EmojiClueIcons'
import { MiamiBackdrop } from '../components/MiamiBackdrop'
import { PlayerAvatar } from '../components/PlayerAvatar'
import { VicePriceIcon } from '../components/VicePriceIcon'
import { formatPrice } from '../formatPrice'
import type { Player, RoomState } from '../types'
import { useCountdown } from '../useCountdown'
import { useRoom } from '../useRoom'

const optionLetters = ['A', 'B', 'C', 'D']

export function ScreenPage() {
  const { state, connected } = useRoom()

  return (
    <main className="screen-page">
      <MiamiBackdrop />
      <ScreenHeader connected={connected} />
      <AnimatePresence mode="wait">
        {state.mostWanted.status === 'transition' ? (
          <MostWantedTransitionScreen key="wanted-transition" state={state} />
        ) : state.mostWanted.status === 'round' || state.mostWanted.status === 'reveal' ? (
          <MostWantedScreen
            key={`wanted-${state.mostWanted.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.mostWanted.status === 'scoreboard' ? (
          <MostWantedScoreboard key="wanted-scoreboard" state={state} />
        ) : state.vicePrice.status === 'transition' ? (
          <VicePriceTransitionScreen key="price-transition" state={state} />
        ) : state.vicePrice.status === 'round' || state.vicePrice.status === 'reveal' ? (
          <VicePriceScreen
            key={`price-${state.vicePrice.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.vicePrice.status === 'scoreboard' ? (
          <VicePriceScoreboard key="price-scoreboard" state={state} />
        ) : state.streetScramble.status === 'transition' ? (
          <StreetTransitionScreen key="street-transition" state={state} />
        ) : state.streetScramble.status === 'round' || state.streetScramble.status === 'reveal' ? (
          <StreetScrambleScreen
            key={`street-${state.streetScramble.round?.id ?? 'round'}`}
            state={state}
          />
        ) : state.streetScramble.status === 'scoreboard' ? (
          <StreetScrambleScoreboard key="street-scoreboard" state={state} />
        ) : state.emojiGang.status === 'transition' ? (
          <CityTransitionScreen key="emoji-transition" state={state} />
        ) : state.emojiGang.status === 'clue' || state.emojiGang.status === 'reveal' ? (
          <EmojiGangScreen key="emoji-clue" state={state} />
        ) : state.emojiGang.status === 'scoreboard' ? (
          <EmojiGangScoreboard key="emoji-scoreboard" state={state} />
        ) : state.quiz.status === 'question' || state.quiz.status === 'reveal' ? (
          <QuizScreen key="quiz" state={state} />
        ) : state.quiz.status === 'leaderboard' ? (
          <LeaderboardScreen key="leaderboard" state={state} />
        ) : state.quiz.status === 'teams' ? (
          <TeamsScreen key="teams" state={state} />
        ) : (
          <LobbyScreen key="lobby" state={state} />
        )}
      </AnimatePresence>
    </main>
  )
}

function ScreenHeader({ connected }: { connected: boolean }) {
  return (
    <header className="screen-header">
      <div className="event-mark">
        <span className="event-kicker">GAME NIGHT</span>
        <strong>VICE CITY BABY</strong>
      </div>
      <span className={`live-pill ${connected ? 'is-live' : ''}`}>
        <i /> {connected ? 'LIVE' : 'CONNEXION'}
      </span>
    </header>
  )
}

function LobbyScreen({ state }: { state: RoomState }) {
  return (
    <motion.div
      className="screen-content lobby-content"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -20 }}
    >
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

      <PlayerDock players={state.players} />
    </motion.div>
  )
}

function QuizScreen({ state }: { state: RoomState }) {
  const quiz = state.quiz
  const isQuestion = quiz.status === 'question'
  const remainingMs = useCountdown(
    quiz.startedAt,
    quiz.durationMs,
    isQuestion,
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = quiz.durationMs ? remainingMs / quiz.durationMs : 0
  const rankedPlayers = quiz.ranking
    .map((playerId) => state.players.find((player) => player.id === playerId))
    .filter((player): player is Player => Boolean(player))

  if (!quiz.question) return null

  return (
    <motion.section
      className="screen-content quiz-screen"
      initial={{ opacity: 0, x: 80 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -80 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">VICE QUIZ</p>
          <strong>QUESTION {quiz.questionIndex + 1}/{quiz.totalQuestions}</strong>
        </div>
        <div
          className={`tv-timer ${quiz.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {quiz.status === 'reveal' ? '✓' : seconds}
        </div>
      </div>

      <h1 className="quiz-question">{quiz.question.prompt}</h1>

      <div className="tv-options">
        {quiz.question.options.map((option, index) => {
          const isCorrect = quiz.status === 'reveal' && quiz.correctIndex === index
          const isWrong = quiz.status === 'reveal' && quiz.correctIndex !== index
          return (
            <motion.article
              className={`tv-option option-${index} ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''}`}
              key={option}
              layout
            >
              <span className="option-letter">{optionLetters[index]}</span>
              <strong>{option}</strong>
              {quiz.status === 'reveal' && (
                <span className="option-votes">{quiz.optionCounts[index]} vote{quiz.optionCounts[index] === 1 ? '' : 's'}</span>
              )}
            </motion.article>
          )
        })}
      </div>

      <div className="answer-meter">
        <span>RÉPONSES</span>
        <div><i style={{ width: `${state.players.length ? (quiz.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{quiz.answerCount}/{state.players.length}</strong>
      </div>

      {quiz.status === 'reveal' && (
        <div className="reveal-ranking" aria-label="Classement après cette question">
          {rankedPlayers.map((player, index) => (
            <div key={player.id}>
              <span>{index + 1}</span>
              <PlayerAvatar avatar={player.avatar} size="small" />
              <strong>{player.nickname}</strong>
              <em>{player.quizScore}</em>
            </div>
          ))}
        </div>
      )}
    </motion.section>
  )
}

function MostWantedTransitionScreen({ state }: { state: RoomState }) {
  const wanted = state.mostWanted
  const remainingMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    wanted.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen most-wanted-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="wanted-scanlines" aria-hidden="true" />
      <p className="eyebrow">PROCHAIN JEU</p>
      <h1>MOST<br />WANTED</h1>
      <div className="transition-topic">IDENTIFIE LA CIBLE</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Huit photos modifiées. Trente secondes. Tape le nom.</p>
    </motion.section>
  )
}

function MostWantedScreen({ state }: { state: RoomState }) {
  const wanted = state.mostWanted
  const isRound = wanted.status === 'round'
  const remainingMs = useCountdown(
    wanted.startedAt,
    wanted.durationMs,
    isRound,
    state.serverNow,
  )
  const progress = wanted.durationMs ? remainingMs / wanted.durationMs : 0
  const correctResults = wanted.results
    .filter((result) => result.points > 0)
    .sort((left, right) => right.points - left.points)
  const viceGain = getTeamGain(state.players, correctResults, 'pink')
  const cityGain = getTeamGain(state.players, correctResults, 'cyan')

  if (!wanted.round) return null

  return (
    <motion.section
      className="screen-content most-wanted-screen"
      initial={{ opacity: 0, x: 80 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -80 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">MOST WANTED</p>
          <strong>SUSPECT {wanted.roundIndex + 1}/{wanted.totalRounds}</strong>
        </div>
        <div
          className={`tv-timer ${wanted.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {wanted.status === 'reveal' ? '✓' : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div className={`wanted-dossier ${wanted.status === 'reveal' ? 'is-revealed' : ''}`}>
        <figure className="wanted-photo wanted-photo-altered">
          <img alt="Portrait modifié à identifier" src={wanted.round.alteredImage} />
          <figcaption>PHOTO MODIFIÉE</figcaption>
        </figure>
        {wanted.status === 'reveal' && wanted.revealedImage && (
          <motion.figure
            className="wanted-photo wanted-photo-original"
            initial={{ opacity: 0, rotateY: 90 }}
            animate={{ opacity: 1, rotateY: 0 }}
          >
            <img alt={wanted.revealedAnswer ?? 'Portrait original'} src={wanted.revealedImage} />
            <figcaption>PHOTO ORIGINALE</figcaption>
          </motion.figure>
        )}
      </div>

      {wanted.status === 'reveal' ? (
        <div className="wanted-reveal-block">
          <span>IDENTITÉ CONFIRMÉE</span>
          <h1>{wanted.revealedAnswer}</h1>
          <div className="emoji-team-gains">
            <div className="gain-vice"><span>VICE</span><strong>+{viceGain}</strong></div>
            <div className="gain-city"><span>CITY</span><strong>+{cityGain}</strong></div>
          </div>
          <CorrectPlayers players={state.players} results={correctResults} />
        </div>
      ) : (
        <div className="emoji-instruction">Tape le nom sur ton téléphone.</div>
      )}

      <div className="answer-meter">
        <span>RÉPONSES</span>
        <div><i style={{ width: `${state.players.length ? (wanted.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{wanted.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar players={state.players} />
    </motion.section>
  )
}

function MostWantedScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">MOST WANTED TERMINÉ</p>
        <h1>Scores des équipes</h1>
        <p>Prochaine étape : {state.mostWanted.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard name="ÉQUIPE VICE" players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard name="ÉQUIPE CITY" players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function VicePriceTransitionScreen({ state }: { state: RoomState }) {
  const price = state.vicePrice
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    price.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen vice-price-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PROCHAIN JEU</p>
      <h1>VICE<br />PRICE</h1>
      <div className="transition-topic">LE PLUS PROCHE GAGNE</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Six produits. Trente secondes. Ne dépasse pas le prix.</p>
    </motion.section>
  )
}

function VicePriceScreen({ state }: { state: RoomState }) {
  const price = state.vicePrice
  const isRound = price.status === 'round'
  const remainingMs = useCountdown(
    price.startedAt,
    price.durationMs,
    isRound,
    state.serverNow,
  )
  const progress = price.durationMs ? remainingMs / price.durationMs : 0
  const submittedResults = price.results.filter((result) => result.submitted)
  const positionedResults = [...submittedResults].sort(
    (left, right) => left.guessCents - right.guessCents,
  )
  const scoringResults = price.results.filter((result) => result.points > 0)
  const viceGain = getTeamGain(state.players, scoringResults, 'pink')
  const cityGain = getTeamGain(state.players, scoringResults, 'cyan')
  const actualPrice = price.revealedPriceCents ?? 1
  const maxScale = actualPrice * 2

  if (!price.round) return null

  return (
    <motion.section
      className="screen-content vice-price-screen"
      initial={{ opacity: 0, x: 80 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -80 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">VICE PRICE</p>
          <strong>PRODUIT {price.roundIndex + 1}/{price.totalRounds}</strong>
        </div>
        <div
          className={`tv-timer ${price.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {price.status === 'reveal' ? '€' : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div className="vice-price-product">
        <VicePriceIcon icon={price.round.icon} />
        <div>
          <h1>{price.round.name}</h1>
          <p>{price.round.detail}</p>
        </div>
        {price.status === 'reveal' && (
          <motion.strong
            className="vice-price-real-price"
            initial={{ opacity: 0, scale: 0.65 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            {formatPrice(price.revealedPriceCents)}
          </motion.strong>
        )}
      </div>

      {price.status === 'reveal' ? (
        <div className="vice-price-reveal">
          <div className="price-line" aria-label="Estimations des joueurs" role="group">
            <div className="price-line-track">
              <span className="price-line-start">0 €</span>
              <i
                className="price-actual-marker"
                style={{
                  '--marker-left': `${((price.revealedPriceCents ?? 0) / maxScale) * 100}%`,
                } as CSSProperties}
              >
                <b>VRAI PRIX</b>
              </i>
              {positionedResults.map((result, index) => {
                const player = state.players.find((candidate) => candidate.id === result.playerId)
                if (!player) return null
                const beyondScale = result.guessCents > maxScale
                return (
                  <span
                    className={`price-player-marker team-${player.team ?? 'none'} ${result.over ? 'is-over' : ''} ${result.rank === 1 ? 'is-winner' : ''} ${beyondScale ? 'is-beyond' : ''}`}
                    key={result.playerId}
                    style={{
                      '--marker-left': `${(Math.min(result.guessCents, maxScale) / maxScale) * 100}%`,
                      '--marker-lane': index,
                    } as CSSProperties}
                  >
                    <b>{player.nickname}</b>
                    <em>{formatPrice(result.guessCents)}</em>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="price-winners">
            {scoringResults
              .sort((left, right) => (left.rank ?? 99) - (right.rank ?? 99))
              .map((result) => {
                const player = state.players.find((candidate) => candidate.id === result.playerId)
                return player ? (
                  <div key={result.playerId}>
                    <PlayerAvatar avatar={player.avatar} size="small" />
                    <span>{result.rank === 1 ? 'MEILLEUR PRIX' : 'DEUXIÈME'}</span>
                    <strong>{player.nickname}</strong>
                    <em>+{result.points}</em>
                  </div>
                ) : null
              })}
          </div>

          <div className="emoji-team-gains">
            <div className="gain-vice"><span>VICE</span><strong>+{viceGain}</strong></div>
            <div className="gain-city"><span>CITY</span><strong>+{cityGain}</strong></div>
          </div>
        </div>
      ) : (
        <div className="emoji-instruction">Entre ton prix sur ton téléphone.</div>
      )}

      <div className="answer-meter">
        <span>ESTIMATIONS</span>
        <div><i style={{ width: `${state.players.length ? (price.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{price.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar players={state.players} />
    </motion.section>
  )
}

function VicePriceScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">VICE PRICE TERMINÉ</p>
        <h1>Scores des équipes</h1>
        <p>Prochaine étape : {state.vicePrice.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard name="ÉQUIPE VICE" players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard name="ÉQUIPE CITY" players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function StreetTransitionScreen({ state }: { state: RoomState }) {
  const street = state.streetScramble
  const remainingMs = useCountdown(
    street.startedAt,
    street.durationMs,
    street.status === 'transition',
    state.serverNow,
  )

  return (
    <motion.section
      className="screen-content city-transition-screen street-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PREMIER JEU EN ÉQUIPE</p>
      <h1>STREET<br />SCRAMBLE</h1>
      <div className="transition-topic">DÉMÊLE LES MOTS</div>
      <div className="transition-countdown">{Math.ceil(remainingMs / 1000)}</div>
      <p>Dix mots. Trente secondes. Tape la réponse.</p>
    </motion.section>
  )
}

function StreetScrambleScreen({ state }: { state: RoomState }) {
  const street = state.streetScramble
  const isRound = street.status === 'round'
  const remainingMs = useCountdown(
    street.startedAt,
    street.durationMs,
    isRound,
    state.serverNow,
  )
  const progress = street.durationMs ? remainingMs / street.durationMs : 0
  const correctResults = street.results.filter((result) => result.points > 0)
  const viceGain = getTeamGain(state.players, correctResults, 'pink')
  const cityGain = getTeamGain(state.players, correctResults, 'cyan')

  if (!street.round) return null

  return (
    <motion.section
      className="screen-content street-scramble-screen"
      initial={{ opacity: 0, x: 70 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -70 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">STREET SCRAMBLE</p>
          <strong>MOT {street.roundIndex + 1}/{street.totalRounds}</strong>
        </div>
        <div
          className={`tv-timer ${street.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {street.status === 'reveal' ? '✓' : Math.ceil(remainingMs / 1000)}
        </div>
      </div>

      <div
        aria-label={`Lettres mélangées : ${street.round.scrambled}`}
        className="scrambled-word"
        role="img"
      >
        {street.round.scrambled.split('').map((letter, index) => (
          <motion.span
            aria-hidden="true"
            initial={{ opacity: 0, y: -24, rotate: -8 }}
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            transition={{ delay: index * 0.05 }}
            key={`${letter}-${index}`}
          >
            {letter}
          </motion.span>
        ))}
      </div>

      {street.status === 'reveal' ? (
        <div className="street-reveal-block">
          <span>LA RÉPONSE</span>
          <h1>{street.revealedAnswer}</h1>
          <div className="emoji-team-gains">
            <div className="gain-vice"><span>VICE</span><strong>+{viceGain}</strong></div>
            <div className="gain-city"><span>CITY</span><strong>+{cityGain}</strong></div>
          </div>
          <CorrectPlayers players={state.players} results={correctResults} />
        </div>
      ) : (
        <div className="emoji-instruction">Tape le mot sur ton téléphone.</div>
      )}

      <div className="answer-meter">
        <span>RÉPONSES</span>
        <div><i style={{ width: `${state.players.length ? (street.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{street.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar players={state.players} />
    </motion.section>
  )
}

function StreetScrambleScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">STREET SCRAMBLE TERMINÉ</p>
        <h1>Scores des équipes</h1>
        <p>Prochaine étape : {state.streetScramble.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard name="ÉQUIPE VICE" players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard name="ÉQUIPE CITY" players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function CityTransitionScreen({ state }: { state: RoomState }) {
  const emojiGang = state.emojiGang
  const remainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    emojiGang.status === 'transition',
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)

  return (
    <motion.section
      className="screen-content city-transition-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
    >
      <div className="drive-lanes" aria-hidden="true"><i /><i /><i /></div>
      <p className="eyebrow">PROCHAINE ÉTAPE</p>
      <h1>EMOJI<br />GANG</h1>
      <div className="transition-topic">{emojiGang.topicLabel}</div>
      <div className="transition-countdown">{seconds}</div>
      <p>{emojiGang.instruction}</p>
    </motion.section>
  )
}

function EmojiGangScreen({ state }: { state: RoomState }) {
  const emojiGang = state.emojiGang
  const isClue = emojiGang.status === 'clue'
  const remainingMs = useCountdown(
    emojiGang.startedAt,
    emojiGang.durationMs,
    isClue,
    state.serverNow,
  )
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = emojiGang.durationMs ? remainingMs / emojiGang.durationMs : 0
  const correctResults = emojiGang.results
    .filter((result) => result.points > 0)
    .sort((left, right) => right.points - left.points)
  const viceGain = correctResults.reduce((total, result) => {
    const player = state.players.find((candidate) => candidate.id === result.playerId)
    return player?.team === 'pink' ? total + result.points : total
  }, 0)
  const cityGain = correctResults.reduce((total, result) => {
    const player = state.players.find((candidate) => candidate.id === result.playerId)
    return player?.team === 'cyan' ? total + result.points : total
  }, 0)

  if (!emojiGang.clue) return null

  return (
    <motion.section
      className="screen-content emoji-gang-screen"
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -60 }}
    >
      <div className="quiz-topline">
        <div>
          <p className="eyebrow">EMOJI GANG · {emojiGang.topicLabel.toUpperCase()}</p>
          <strong>{emojiGang.itemLabel.toUpperCase()} {emojiGang.clueIndex + 1}/{emojiGang.totalClues}</strong>
        </div>
        <div
          className={`tv-timer ${emojiGang.status === 'reveal' ? 'timer-reveal' : ''}`}
          style={{ '--timer-progress': progress } as CSSProperties}
        >
          {emojiGang.status === 'reveal' ? '✓' : seconds}
        </div>
      </div>

      <EmojiClueIcons className="emoji-clue-row" clueIcons={emojiGang.clue.icons} />

      {emojiGang.status === 'reveal' ? (
        <div className="emoji-reveal-block">
          <span>LA RÉPONSE</span>
          <h1>{emojiGang.revealedAnswer}</h1>
          <div className="emoji-team-gains">
            <div className="gain-vice"><span>VICE</span><strong>+{viceGain}</strong></div>
            <div className="gain-city"><span>CITY</span><strong>+{cityGain}</strong></div>
          </div>
          <div className="emoji-winners">
            {correctResults.length === 0 && <p>Aucune bonne réponse.</p>}
            {correctResults.map((result) => {
              const player = state.players.find((candidate) => candidate.id === result.playerId)
              if (!player) return null
              return (
                <div key={result.playerId}>
                  <PlayerAvatar avatar={player.avatar} size="small" />
                  <strong>{player.nickname}</strong>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="emoji-instruction">{emojiGang.tvPrompt}</div>
      )}

      <div className="answer-meter">
        <span>RÉPONSES</span>
        <div><i style={{ width: `${state.players.length ? (emojiGang.answerCount / state.players.length) * 100 : 0}%` }} /></div>
        <strong>{emojiGang.answerCount}/{state.players.length}</strong>
      </div>
      <TeamScoresBar players={state.players} />
    </motion.section>
  )
}

function EmojiGangScoreboard({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')

  return (
    <motion.section
      className="screen-content teams-screen emoji-scoreboard-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">EMOJI GANG TERMINÉ</p>
        <h1>Scores des équipes</h1>
        <p>Prochain jeu : {state.emojiGang.nextGame}.</p>
      </div>
      <div className="teams-grid">
        <TeamCard name="ÉQUIPE VICE" players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard name="ÉQUIPE CITY" players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function CorrectPlayers({
  players,
  results,
}: {
  players: Player[]
  results: Array<{ playerId: string; points: number }>
}) {
  return (
    <div className="emoji-winners">
      {results.length === 0 && <p>Aucune bonne réponse.</p>}
      {results.map((result) => {
        const player = players.find((candidate) => candidate.id === result.playerId)
        if (!player) return null
        return (
          <div key={result.playerId}>
            <PlayerAvatar avatar={player.avatar} size="small" />
            <strong>{player.nickname}</strong>
          </div>
        )
      })}
    </div>
  )
}

function getTeamGain(
  players: Player[],
  results: Array<{ playerId: string; points: number }>,
  team: 'pink' | 'cyan',
): number {
  return results.reduce((total, result) => {
    const player = players.find((candidate) => candidate.id === result.playerId)
    return player?.team === team ? total + result.points : total
  }, 0)
}

function TeamScoresBar({ players }: { players: Player[] }) {
  const viceScore = players
    .filter((player) => player.team === 'pink')
    .reduce((total, player) => total + player.teamScore, 0)
  const cityScore = players
    .filter((player) => player.team === 'cyan')
    .reduce((total, player) => total + player.teamScore, 0)

  return (
    <div className="team-scores-bar">
      <div className="score-vice"><span>VICE</span><strong>{viceScore}</strong></div>
      <div className="score-city"><strong>{cityScore}</strong><span>CITY</span></div>
    </div>
  )
}

function LeaderboardScreen({ state }: { state: RoomState }) {
  const rankedPlayers = state.quiz.ranking
    .map((playerId) => state.players.find((player) => player.id === playerId))
    .filter((player): player is Player => Boolean(player))

  return (
    <motion.section
      className="screen-content leaderboard-screen"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">VICE QUIZ TERMINÉ</p>
        <h1>Classement final</h1>
        <p>Les quatre premiers affronteront les quatre derniers.</p>
      </div>
      <div className="ranking-grid">
        {rankedPlayers.map((player, index) => (
          <motion.article
            className={`ranking-row ${index < 4 ? 'top-half' : 'bottom-half'}`}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.07 }}
            key={player.id}
          >
            <span className="rank-number">{index + 1}</span>
            <PlayerAvatar avatar={player.avatar} size="small" />
            <strong>{player.nickname}</strong>
            <span className="rank-score">{player.quizScore} pts</span>
          </motion.article>
        ))}
      </div>
    </motion.section>
  )
}

function TeamsScreen({ state }: { state: RoomState }) {
  const pink = state.players.filter((player) => player.team === 'pink')
  const cyan = state.players.filter((player) => player.team === 'cyan')
  const afterIntermission = state.emojiGang.playedTopics.length > 0
  const nextSegment =
    state.streetScramble.completed &&
    !state.emojiGang.playedTopics.includes(state.emojiGang.topic)
      ? `Emoji Gang · ${state.emojiGang.topicLabel}`
      : state.emojiGang.nextGame

  return (
    <motion.section
      className="screen-content teams-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="leaderboard-heading">
        <p className="eyebrow">{afterIntermission ? 'PROCHAIN JEU' : 'NOUVELLE PARTIE'}</p>
        <h1>{afterIntermission ? nextSegment : 'Les équipes'}</h1>
        <p>
          {afterIntermission
            ? 'Les scores sont conservés.'
            : 'Les scores repartent maintenant à zéro.'}
        </p>
      </div>
      <div className="teams-grid">
        <TeamCard name="ÉQUIPE VICE" players={pink} team="pink" />
        <div className="versus-mark">VS</div>
        <TeamCard name="ÉQUIPE CITY" players={cyan} team="cyan" />
      </div>
    </motion.section>
  )
}

function TeamCard({ name, players, team }: { name: string; players: Player[]; team: 'pink' | 'cyan' }) {
  const score = players.reduce((total, player) => total + player.teamScore, 0)
  return (
    <article className={`team-card team-${team}`}>
      <span>{name}</span>
      <strong>{score}</strong>
      <div>
        {players.map((player) => (
          <div className="team-player" key={player.id}>
            <PlayerAvatar avatar={player.avatar} size="small" />
            <span>{player.nickname}</span>
          </div>
        ))}
      </div>
    </article>
  )
}

function PlayerDock({ players }: { players: Player[] }) {
  return (
    <section className="player-dock">
      <div className="player-dock-heading">
        <span>JOUEURS</span>
        <strong>{players.length}/8</strong>
      </div>
      <div className="player-list">
        <AnimatePresence mode="popLayout">
          {players.map((player) => (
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
        {Array.from({ length: Math.max(0, 8 - players.length) }).map((_, index) => (
          <div className="player-chip player-chip-empty" key={`empty-${index}`}>
            <span>+</span>
          </div>
        ))}
      </div>
    </section>
  )
}
