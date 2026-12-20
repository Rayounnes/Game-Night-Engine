// The live speaker of the TV page: one audio context, one master chain, a few loops.
// Every method is safe to call at any time. When audio is missing, locked or broken, the
// methods do nothing and the show carries on.
import type { CueName, LoopName } from './cues'
import { buildChain, DRUMROLL_HIT_S, DYE_TICK_PERIOD_S, renderCue, type Chain } from './synth'

type ContextState = 'unsupported' | 'suspended' | 'running'

type LoopRun = {
  timer: number
  next: number
  startedAt: number
  // Drum roll only: the roll gets louder the longer it runs.
  gain: GainNode | null
}

// The roll starts soft and builds for this long, then stays at full level.
const DRUMROLL_BUILD_S = 6
const SCHEDULE_AHEAD_S = 0.4

export class SoundEngine {
  private ctx: AudioContext | null = null
  private chain: Chain | null = null
  private loops = new Map<LoopName, LoopRun>()
  private volume = 0.7
  private muted = false
  private listeners = new Set<() => void>()

  constructor() {
    try {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Context) return
      this.ctx = new Context()
      this.chain = buildChain(this.ctx, this.effectiveVolume())
      this.ctx.addEventListener('statechange', () => this.notify())
    } catch {
      this.ctx = null
      this.chain = null
    }
  }

  get state(): ContextState {
    if (!this.ctx) return 'unsupported'
    return this.ctx.state === 'running' ? 'running' : 'suspended'
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private notify() {
    for (const listener of this.listeners) listener()
  }

  // Called from a click or key press: browsers only start audio after one.
  unlock() {
    if (!this.ctx || this.ctx.state === 'running') return
    this.ctx.resume().then(() => this.notify(), () => undefined)
  }

  private effectiveVolume() {
    return this.muted ? 0 : this.volume
  }

  setVolume(volume: number, muted: boolean) {
    this.volume = Math.min(1, Math.max(0, volume))
    this.muted = muted
    if (!this.ctx || !this.chain) return
    try {
      this.chain.master.gain.setTargetAtTime(this.effectiveVolume(), this.ctx.currentTime, 0.03)
    } catch {
      // Ignore: a failed volume change must never reach the show.
    }
  }

  // `delay` is in seconds from now; used to stagger two cues of one change.
  play(cue: CueName, delay = 0) {
    if (!this.ctx || !this.chain || this.ctx.state !== 'running' || this.muted) return
    try {
      renderCue(this.ctx, this.chain, cue, this.ctx.currentTime + 0.01 + delay)
    } catch {
      // Ignore: a failed cue is silence, not a crash.
    }
  }

  // Makes the set of running loops match `wanted`.
  setLoops(wanted: LoopName[]) {
    for (const name of [...this.loops.keys()]) {
      if (!wanted.includes(name)) this.stopLoop(name)
    }
    for (const name of wanted) {
      if (!this.loops.has(name)) this.startLoop(name)
    }
  }

  private startLoop(name: LoopName) {
    if (!this.ctx || !this.chain) return
    const ctx = this.ctx
    const chain = this.chain
    const run: LoopRun = { timer: 0, next: ctx.currentTime + 0.02, startedAt: ctx.currentTime, gain: null }
    this.loops.set(name, run)
    const period = name === 'dye-tick' ? DYE_TICK_PERIOD_S : DRUMROLL_HIT_S * 16
    const tick = () => {
      if (ctx.state !== 'running' || this.muted) {
        // Locked or muted: keep the clock moving so there is no burst when sound comes back.
        run.next = Math.max(run.next, ctx.currentTime + 0.02)
        return
      }
      while (run.next < ctx.currentTime + SCHEDULE_AHEAD_S) {
        try {
          if (name === 'drumroll') {
            const swell = Math.min(1, (run.next - run.startedAt) / DRUMROLL_BUILD_S)
            this.playRollSecond(run.next, 0.35 + 0.65 * swell)
          } else {
            renderCue(ctx, chain, 'dye-tick', run.next)
          }
        } catch {
          return
        }
        run.next += period
      }
    }
    run.timer = window.setInterval(tick, 100)
    tick()
  }

  // One second of roll with its own level, so the build-up does not need a new graph per hit.
  private playRollSecond(at: number, level: number) {
    if (!this.ctx || !this.chain) return
    const ctx = this.ctx
    const bus = ctx.createGain()
    bus.gain.value = level
    bus.connect(this.chain.dry)
    const rollChain: Chain = { dry: bus, echo: this.chain.echo, master: this.chain.master }
    renderCue(ctx, rollChain, 'drumroll', at)
  }

  private stopLoop(name: LoopName) {
    const run = this.loops.get(name)
    if (!run) return
    window.clearInterval(run.timer)
    this.loops.delete(name)
  }

  dispose() {
    for (const name of [...this.loops.keys()]) this.stopLoop(name)
    this.listeners.clear()
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => undefined)
    this.ctx = null
    this.chain = null
  }
}

// A quiet background file from the owner's own audio library, looped with fades.
export class Ambience {
  private element: HTMLAudioElement | null = null
  private url: string | null = null
  private level = 0
  private target = 0
  private timer = 0

  // `target` is 0 to 1: the volume to fade to. 0 fades out and pauses.
  update(url: string | null, target: number, allowed: boolean) {
    const wanted = allowed && url ? Math.min(1, Math.max(0, target)) : 0
    if (url !== this.url) {
      this.element?.pause()
      this.element = null
      this.url = url
      this.level = 0
    }
    this.target = wanted
    if (wanted > 0 && url && !this.element) {
      try {
        const element = new Audio(url)
        element.loop = true
        element.volume = 0
        this.element = element
      } catch {
        this.element = null
        return
      }
    }
    if (this.element && wanted > 0 && this.element.paused) {
      this.element.play().catch(() => undefined)
    }
    if (!this.timer) this.timer = window.setInterval(() => this.step(), 50)
  }

  private step() {
    const element = this.element
    if (!element) {
      window.clearInterval(this.timer)
      this.timer = 0
      return
    }
    const stepSize = 0.05 / 1.2 // about a 1.2 second fade
    if (this.level < this.target) this.level = Math.min(this.target, this.level + stepSize)
    else if (this.level > this.target) this.level = Math.max(this.target, this.level - stepSize)
    try {
      element.volume = Math.min(1, Math.max(0, this.level))
    } catch {
      // Ignore.
    }
    if (this.level === 0 && this.target === 0) {
      element.pause()
      window.clearInterval(this.timer)
      this.timer = 0
    }
  }

  dispose() {
    window.clearInterval(this.timer)
    this.timer = 0
    this.element?.pause()
    this.element = null
  }
}
