import { useEffect, useState } from 'react'
import type { Socket } from 'socket.io-client'
import type { RoomState } from '../types'
import { segmentLabel } from './TestControlDock'

// Same shape as ManualView in server/manual/engine.ts.
type ManualView = {
  on: boolean
  games: { segment: string; label: string | null }[]
  currentItem: string | null
  currentSegment: string | null
  screen: { id: string; label: string; canNext: boolean; outcomes: { id: string; label: string }[] } | null
  introLabel: string | null
  canBack: boolean
  canNext: boolean
  nextWhy: string | null
  players: { id: string; nickname: string; team: string | null }[]
  roster: number
}

type PhoneLink = { playerId: string; resumeToken: string }

export function ManualPanel({ socket, state }: { socket: Socket; state: RoomState }) {
  const [view, setView] = useState<ManualView | null>(null)
  const [error, setError] = useState('')
  const [phoneId, setPhoneId] = useState('')
  const [showPhone, setShowPhone] = useState(true)
  const [phone, setPhone] = useState<PhoneLink | null>(null)
  const [count, setCount] = useState(10)

  useEffect(() => {
    const onView = (next: ManualView) => setView(next)
    socket.on('manual:view', onView)
    return () => { socket.off('manual:view', onView) }
  }, [socket])

  const players = view?.players ?? []
  const pickedId = players.some((player) => player.id === phoneId) ? phoneId : players[0]?.id ?? ''

  useEffect(() => {
    if (!pickedId) return
    socket.emit('host:manual-phone', pickedId, (result: { ok: boolean } & Partial<PhoneLink>) => {
      setPhone(result.ok && result.playerId && result.resumeToken ? { playerId: result.playerId, resumeToken: result.resumeToken } : null)
    })
  }, [socket, pickedId, view?.roster])

  function start(on: boolean) {
    setError('')
    if (!on) {
      socket.emit('host:manual-reset')
      return
    }
    socket.emit('host:manual-start', Math.min(12, Math.max(4, Math.round(count) || 10)), (result: { ok: boolean; error?: string }) => {
      if (!result.ok) setError(result.error ?? 'Impossible de lancer le mode manuel.')
    })
  }

  const on = view?.on ?? false
  return (
    <section className={on ? 'manual-panel manual-on' : 'manual-panel'} aria-label="Mode manuel">
      <label className="manual-switch">
        <input checked={on} onChange={(event) => start(event.target.checked)} type="checkbox" />
        Mode manuel
      </label>
      <label className="manual-count">
        Joueurs
        <input max={12} min={4} onBlur={() => setCount((value) => Math.min(12, Math.max(4, Math.round(value) || 10)))} onChange={(event) => setCount(Number(event.target.value))} type="number" value={count} />
      </label>
      {on && <p className="manual-why">Le nombre change à la prochaine réinitialisation.</p>}
      {error && <p className="manual-error" role="alert">{error}</p>}
      {on && view && (
        <div className="manual-body">
          <div className="manual-controls">
          <div className="manual-steps">
            <button disabled={!view.canBack} onClick={() => socket.emit('host:manual-back')} type="button">Retour</button>
            <button disabled={!view.canNext} onClick={() => socket.emit('host:manual-next')} title={view.nextWhy ?? undefined} type="button">Suivant</button>
            <button onClick={() => socket.emit('host:manual-restart', Math.min(12, Math.max(4, Math.round(count) || 10)))} type="button">Réinitialiser</button>
          </div>
          <p aria-live="polite" className="manual-screen">{view.introLabel ?? view.screen?.label ?? 'Transition en cours'}</p>
          {view.nextWhy && <p className="manual-why">{view.nextWhy}</p>}
          {!view.introLabel && view.screen && view.screen.outcomes.length > 0 && (
            <div className="manual-outcomes">
              {view.screen.outcomes.map((outcome) => (
                <button key={outcome.id} onClick={() => socket.emit('host:manual-outcome', outcome.id)} type="button">{outcome.label}</button>
              ))}
            </div>
          )}
          <ol className="manual-games">
            {view.games.map(({ segment, label }) => (
              <li key={segment}>
                <button
                  aria-current={view.currentItem === segment}
                  className={label ? 'manual-chapter' : undefined}
                  onClick={() => socket.emit('host:manual-jump', segment)}
                  type="button"
                >
                  {label ?? segmentLabel(state, segment as Parameters<typeof segmentLabel>[1])}
                </button>
              </li>
            ))}
          </ol>
          </div>
          <div className="manual-phone-side">
          <div className="manual-phone-bar">
            <select aria-label="Joueur affiché sur le téléphone" onChange={(event) => setPhoneId(event.target.value)} value={pickedId}>
              {players.map((player) => <option key={player.id} value={player.id}>{player.nickname}</option>)}
            </select>
            <label><input checked={showPhone} onChange={(event) => setShowPhone(event.target.checked)} type="checkbox" /> Téléphone</label>
          </div>
          {showPhone && phone && (
            <div className="manual-phone">
              <iframe
                key={`${phone.playerId}:${phone.resumeToken}:${view?.screen?.id.startsWith('quiz:') ? view.screen.id : ''}`}
                src={`/play?as=${encodeURIComponent(phone.playerId)}&t=${encodeURIComponent(phone.resumeToken)}`}
                title="Aperçu du téléphone"
              />
            </div>
          )}
          </div>
        </div>
      )}
    </section>
  )
}
