import { useEffect, useRef, useState } from 'react'
import type { RoomState } from '../types'
import {
  activeLoops,
  activeTimer,
  ambienceWanted,
  cuesForChange,
  secondsLeft,
  timerCues,
  type CueName,
} from './cues'
import { Ambience, SoundEngine } from './engine'
import { isTvPreview } from '../tvPreview'

// Gap between two cues that fall on the same change, so they do not smear into one.
const STAGGER_S = 0.2

// Makes the TV page the speaker of the show. The page only has to call this once and show
// the prompt when `needsUnlock` is true.
export function useSound(state: RoomState, connected: boolean): { needsUnlock: boolean } {
  const engineRef = useRef<SoundEngine | null>(null)
  const ambienceRef = useRef<Ambience | null>(null)
  const previousRef = useRef<RoomState | null>(null)
  const clockRef = useRef({ offsetMs: 0 })
  const stateRef = useRef(state)
  const lastSecondRef = useRef<{ key: string; second: number } | null>(null)
  const [needsUnlock, setNeedsUnlock] = useState(false)
  const [everRunning, setEverRunning] = useState(false)

  useEffect(() => {
    // The host's preview stays silent: no audio context, no ambience, no unlock prompt.
    if (isTvPreview) return
    const engine = new SoundEngine()
    const ambience = new Ambience()
    engineRef.current = engine
    ambienceRef.current = ambience
    const updateAmbience = (current: RoomState) => {
      const settings = current.settings.sound
      const audible = engine.state === 'running' && !current.sound.muted && ambienceWanted(current)
      ambience.update(
        settings.ambienceUrl,
        settings.ambienceVolume * current.sound.volume,
        audible,
      )
    }
    const applyAll = () => {
      const current = stateRef.current
      engine.setVolume(current.sound.volume, current.sound.muted)
      engine.setLoops(activeLoops(current))
      updateAmbience(current)
    }
    const sync = () => {
      const running = engine.state === 'running'
      if (running) setEverRunning(true)
      setNeedsUnlock(engine.state === 'suspended')
      if (running) applyAll()
    }
    const unlock = () => engine.unlock()
    const events = ['pointerdown', 'click', 'keydown', 'touchstart'] as const
    for (const name of events) window.addEventListener(name, unlock)
    const unsubscribe = engine.subscribe(sync)
    sync()
    return () => {
      for (const name of events) window.removeEventListener(name, unlock)
      unsubscribe()
      engine.dispose()
      ambience.dispose()
      engineRef.current = null
      ambienceRef.current = null
    }
  }, [])

  // Lost connection: whatever happened meanwhile must not play as a burst on return.
  useEffect(() => {
    if (!connected) previousRef.current = null
  }, [connected])

  // Every new room state: cues from what changed, loops and volume from what is now.
  useEffect(() => {
    stateRef.current = state
    clockRef.current.offsetMs = state.serverNow - Date.now()
    const engine = engineRef.current
    const ambience = ambienceRef.current
    if (!engine || !ambience) return

    try {
      engine.setVolume(state.sound.volume, state.sound.muted)
      const cues: CueName[] = cuesForChange(previousRef.current, state)
      cues.forEach((cue, index) => engine.play(cue, index * STAGGER_S))
      engine.setLoops(activeLoops(state))

      const settings = state.settings.sound
      ambience.update(
        settings.ambienceUrl,
        settings.ambienceVolume * state.sound.volume,
        engine.state === 'running' && !state.sound.muted && ambienceWanted(state),
      )
      // The song clip is an <audio> element of the page: it follows the same mute and volume.
      for (const element of document.querySelectorAll('audio')) {
        element.muted = state.sound.muted
        element.volume = state.sound.volume
      }
    } catch {
      // Sound never blocks the game.
    }
    previousRef.current = state
  }, [state])

  // Audio elements that appear later (the Vice FM clip) get the same volume as soon as they exist.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const current = stateRef.current
      for (const element of document.querySelectorAll('audio')) {
        if (element.muted !== current.sound.muted) element.muted = current.sound.muted
        if (element.volume !== current.sound.volume) element.volume = current.sound.volume
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // Countdown ticks and the time-out buzzer. Runs on the server clock the countdowns use.
  useEffect(() => {
    const interval = window.setInterval(() => {
      const engine = engineRef.current
      const current = stateRef.current
      if (!engine) return
      const timer = activeTimer(current)
      if (!timer) {
        lastSecondRef.current = null
        return
      }
      const seconds = secondsLeft(timer, Date.now() + clockRef.current.offsetMs)
      const last = lastSecondRef.current?.key === timer.key ? lastSecondRef.current.second : null
      lastSecondRef.current = { key: timer.key, second: seconds }
      try {
        for (const cue of timerCues(seconds, last, current.settings.sound.tickFrom)) engine.play(cue)
      } catch {
        // Ignore.
      }
    }, 100)
    return () => window.clearInterval(interval)
  }, [])

  return { needsUnlock: needsUnlock && !everRunning }
}
