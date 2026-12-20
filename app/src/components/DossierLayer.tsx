import { useState } from 'react'
import { Check, Folder, X } from 'lucide-react'
import type { Socket } from 'socket.io-client'
import { crewWord, formatMoney } from '../money'
import type { ArmBlackoutResult, Dossier, MoleJobView, RoomState } from '../types'
import { HoldToReveal } from './HoldToReveal'

/**
 * The private dossier of a player. A small icon on every phone screen opens one card. The card stays
 * closed until the player holds it, so a neighbour cannot read it. A loyal player and a mole use it
 * the same way and the closed card looks the same for both.
 */
const COVER_LINES = {
  burned: 'Ta couverture est grillée.',
  holds: 'Ta couverture tient toujours.',
  'wrongly-accused': 'Ton crew t’accuse, à tort.',
  clear: 'Ton crew a scellé son accusation. Ce n’est pas toi.',
} as const

function MissionBlock({ mission }: { mission: MoleJobView }) {
  return (
    <div className={`dossier-mission ${mission.done ? 'is-done' : ''}`}>
      <span className="dossier-job-title">
        {mission.title}
        <b>{mission.done ? <Check aria-label="Rempli" /> : `${mission.progress}/${mission.goal}`}</b>
      </span>
      <span className="dossier-job-text">{mission.text}</span>
    </div>
  )
}

export function DossierLayer({
  dossier,
  onOpened,
  socket,
  state,
}: {
  dossier: Dossier | null
  onOpened: () => void
  socket: Socket
  state: RoomState
}) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [message, setMessage] = useState('')

  if (!dossier) return null
  const crewName = (crew: 'pink' | 'cyan') => `${crewWord(state)} ${state.settings.teams[crew].name}`

  function arm() {
    setMessage('')
    socket.timeout(3_000).emit('player:blackout-arm', (timeoutError: Error | null, result?: ArmBlackoutResult) => {
      setConfirming(false)
      if (timeoutError || !result) {
        setMessage('Connexion perdue. Réessaie.')
        return
      }
      if (!result.ok) setMessage(result.error)
    })
  }

  return (
    <>
      <button
        aria-label="Mon dossier"
        className="dossier-icon"
        onClick={() => {
          setOpen(true)
          onOpened()
        }}
        type="button"
      >
        <Folder aria-hidden="true" />
      </button>
      {open && (
        <div className="dossier-sheet" role="dialog" aria-label="Mon dossier">
          <section className="dossier-card glass-panel">
            <button
              aria-label="Fermer le dossier"
              className="dossier-close"
              onClick={() => {
                setOpen(false)
                setConfirming(false)
                setMessage('')
              }}
              type="button"
            >
              <X aria-hidden="true" />
            </button>
            <HoldToReveal className="dossier-hold" hint="Maintiens pour lire">
              {dossier.role === 'loyal' ? (
                <div className="dossier-body">
                  <p className="dossier-role">LOYAL</p>
                  <p className="dossier-crew">{crewName(dossier.crew)}</p>
                  <p className="dossier-text">Une taupe se cache dans ton crew. Elle travaille pour l’autre crew.</p>
                  {dossier.cover && <p className="dossier-cover">{COVER_LINES[dossier.cover]}</p>}
                  {dossier.sideJob && (
                    <div className={`dossier-mission dossier-side-job ${dossier.sideJob.done ? 'is-done' : ''}`}>
                      <span className="dossier-job-title">
                        {dossier.sideJob.title}
                        <b>{dossier.sideJob.done ? <Check aria-label="Rempli" /> : `${dossier.sideJob.progress}/${dossier.sideJob.goal}`}</b>
                      </span>
                      <span className="dossier-job-text">{dossier.sideJob.text}</span>
                      {typeof dossier.sideJobPoints === 'number' && (
                        <span className="dossier-pay">Rempli : {formatMoney(dossier.sideJobPoints)} pour {crewName(dossier.crew)}.</span>
                      )}
                    </div>
                  )}
                  {dossier.mission && <MissionBlock mission={dossier.mission} />}
                </div>
              ) : (
                <div className="dossier-body">
                  <p className="dossier-role">TAUPE</p>
                  <p className="dossier-crew">Tu travailles pour {crewName(dossier.realCrew)}</p>
                  {dossier.cover && <p className="dossier-cover">{COVER_LINES[dossier.cover]}</p>}
                  <ul className="dossier-jobs">
                    {dossier.jobs.map((job) => (
                      <li className={job.done ? 'is-done' : ''} key={job.id}>
                        <span className="dossier-job-title">
                          {job.title}
                          <b>{job.done ? <Check aria-label="Rempli" /> : job.locked ? 'Verrouillé' : `${job.progress}/${job.goal}`}</b>
                        </span>
                        <span className="dossier-job-text">{job.text}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="dossier-pay">
                    Chaque contrat rempli : {formatMoney(dossier.contractPoints)} passent chez {crewName(dossier.realCrew)}.
                    {/* The server pays the bonus only to a mole who was dealt three contracts and did them all. */}
                    {dossier.jobs.length >= 3 && ` Les trois : ${formatMoney(dossier.bonusPoints)} de plus.`}
                  </p>
                  {dossier.mission && <MissionBlock mission={dossier.mission} />}
                  <div className="dossier-blackout">
                    {dossier.blackout === 'ready' && !confirming && (
                      <>
                        <button className="dossier-arm" onClick={() => setConfirming(true)} type="button">
                          Blackout · {dossier.blackoutSeconds} s
                        </button>
                        {/* The card hides again on release, so a button needs a second finger. Say so. */}
                        <p className="dossier-howto">Garde un doigt posé, touche avec l’autre.</p>
                      </>
                    )}
                    {dossier.blackout === 'ready' && confirming && (
                      <div className="dossier-confirm">
                        <span>Ton crew perdra {dossier.blackoutSeconds} s sur sa prochaine manche chronométrée.</span>
                        <button className="dossier-arm" onClick={arm} type="button">Armer</button>
                        <button className="dossier-cancel" onClick={() => setConfirming(false)} type="button">Annuler</button>
                      </div>
                    )}
                    {dossier.blackout === 'armed' && <p>Blackout armé. Il frappera la prochaine manche chronométrée.</p>}
                    {dossier.blackout === 'used' && <p>Blackout utilisé.</p>}
                    {dossier.blackout === 'locked' && <p>Blackout verrouillé.</p>}
                    {message && <p className="dossier-error">{message}</p>}
                  </div>
                </div>
              )}
            </HoldToReveal>
          </section>
        </div>
      )}
    </>
  )
}
