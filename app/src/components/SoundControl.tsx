import { Volume2, VolumeX } from 'lucide-react'
import type { Socket } from 'socket.io-client'
import type { RoomState } from '../types'

type SoundControlProps = {
  socket: Socket
  state: RoomState
  // The test dock only needs the mute button.
  compact?: boolean
}

// Live mute and volume of the TV. The sound itself plays on the TV page only.
export function SoundControl({ socket, state, compact = false }: SoundControlProps) {
  const { muted, volume } = state.sound
  return (
    <div className={`sound-control ${compact ? 'sound-control-compact' : ''}`}>
      <button
        aria-label={muted ? 'Réactiver le son de la télé' : 'Couper le son de la télé'}
        aria-pressed={muted}
        className={`sound-control-button ${muted ? 'is-muted' : ''}`}
        onClick={() => socket.emit('host:set-sound-muted', !muted)}
        type="button"
      >
        {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
        <span>{muted ? 'Son coupé' : 'Son'}</span>
      </button>
      {!compact && (
        <input
          aria-label="Volume de la télé"
          max={1}
          min={0}
          onChange={(event) => socket.emit('host:set-sound-volume', Number(event.target.value))}
          step={0.05}
          type="range"
          value={volume}
        />
      )}
      {!compact && <span className="sound-control-value">{Math.round(volume * 100)}%</span>}
    </div>
  )
}
