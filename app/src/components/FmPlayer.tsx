import { Pause, Play, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import type { ViceFmPlayback } from '../types'

// Where the song should be now, in ms, given a server-time estimate.
export function playbackPositionMs(playback: ViceFmPlayback, serverClock: number) {
  return playback.playing
    ? playback.positionMs + Math.max(0, serverClock - playback.setAt)
    : playback.positionMs
}

export function formatTime(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

// The TV's song: it follows the host's play, pause, seek and volume from the server.
export function FmTvAudio({ src, playback, serverNow }: { src: string; playback: ViceFmPlayback; serverNow: number }) {
  const audioRef = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const clockOffsetMs = serverNow - Date.now()
    const apply = () => {
      audio.volume = playback.volume
      const targetSeconds = playbackPositionMs(playback, Date.now() + clockOffsetMs) / 1000
      const endSeconds = Number.isFinite(audio.duration) ? audio.duration : Infinity
      if (targetSeconds >= endSeconds) {
        audio.pause()
        return
      }
      if (Math.abs(audio.currentTime - targetSeconds) > 0.75) audio.currentTime = targetSeconds
      if (playback.playing) void audio.play().catch(() => undefined)
      else audio.pause()
    }
    if (audio.readyState >= 1) {
      apply()
      return
    }
    audio.addEventListener('loadedmetadata', apply, { once: true })
    return () => audio.removeEventListener('loadedmetadata', apply)
  }, [src, playback, serverNow])

  return <audio className="fm-audio" controls preload="auto" ref={audioRef} src={src} />
}

// The host's music player. The sound comes out of the TV; this only sends orders.
export function FmHostPlayer({ src, playback, serverNow, socket }: {
  src: string
  playback: ViceFmPlayback
  serverNow: number
  socket: Socket
}) {
  const [durationMs, setDurationMs] = useState(0)
  const [dragMs, setDragMs] = useState<number | null>(null)
  const [serverClock, setServerClock] = useState(serverNow)

  useEffect(() => {
    const clockOffsetMs = serverNow - Date.now()
    const update = () => setServerClock(Date.now() + clockOffsetMs)
    const first = window.setTimeout(update, 0)
    const interval = playback.playing ? window.setInterval(update, 250) : undefined
    return () => {
      window.clearTimeout(first)
      if (interval) window.clearInterval(interval)
    }
  }, [serverNow, playback.playing])

  const rawElapsed = playbackPositionMs(playback, serverClock)
  const elapsedMs = durationMs ? Math.min(rawElapsed, durationMs) : rawElapsed
  const shownMs = dragMs ?? elapsedMs
  const ended = durationMs > 0 && rawElapsed >= durationMs

  const commitSeek = () => {
    if (dragMs === null) return
    socket.emit('host:fm-seek', dragMs)
    setDragMs(null)
  }

  const togglePlay = () => {
    if (playback.playing && !ended) {
      socket.emit('host:fm-pause')
      return
    }
    if (ended) socket.emit('host:fm-seek', 0)
    socket.emit('host:fm-play')
  }

  return (
    <div className="fm-player">
      <audio
        muted
        onLoadedMetadata={(event) => setDurationMs(event.currentTarget.duration * 1000)}
        preload="metadata"
        src={src}
      />
      <button
        aria-label={playback.playing && !ended ? 'Pause' : 'Lecture'}
        className="fm-player-toggle"
        onClick={togglePlay}
        type="button"
      >
        {playback.playing && !ended ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </button>
      <div className="fm-player-track">
        <input
          aria-label="Position"
          className="fm-player-seek"
          max={Math.max(durationMs, 1)}
          min={0}
          onBlur={commitSeek}
          onChange={(event) => setDragMs(Number(event.currentTarget.value))}
          onKeyUp={commitSeek}
          onPointerUp={commitSeek}
          step={1000}
          type="range"
          value={Math.min(shownMs, Math.max(durationMs, 1))}
        />
        <span className="fm-player-time">{formatTime(shownMs)} / {durationMs ? formatTime(durationMs) : '--:--'}</span>
      </div>
      <label className="fm-player-volume">
        <Volume2 aria-hidden="true" />
        <input
          aria-label="Volume"
          max={100}
          min={0}
          onChange={(event) => socket.emit('host:fm-volume', Number(event.currentTarget.value) / 100)}
          type="range"
          value={Math.round(playback.volume * 100)}
        />
      </label>
    </div>
  )
}
