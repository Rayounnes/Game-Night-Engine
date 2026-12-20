// Every sound of the show, built from oscillators and noise. No audio files.
// Palette: 1980s Miami synth. Saw and square waves through a low-pass filter, a little
// detune, a short echo. Every pitched sound is in A minor pentatonic (A C D E G), so
// cues played close together always agree.
//
// Nothing here knows about the room state or the page. It only needs an audio context,
// which is why the same code runs live and in an OfflineAudioContext for the checks.
import type { CueName, LoopName } from './cues'

// Notes in A minor pentatonic, in Hz.
export const NOTE = {
  A1: 55,
  A2: 110,
  A3: 220,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  G4: 392,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
  E6: 1318.5,
  A6: 1760,
} as const

// One knob per family of sounds, to make "the tick is too loud" a one-number change.
export const LEVELS = {
  tick: 0.4,
  tones: 0.8,
  effects: 0.9,
  jingle: 0.9,
  drumroll: 0.75,
  dyeTick: 0.4,
}

export type Chain = {
  dry: GainNode
  echo: GainNode
  master: GainNode
}

export const DYE_TICK_PERIOD_S = 0.4
export const DRUMROLL_HIT_S = 0.0625

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()

// Same noise every time (fixed seed), so a render is repeatable.
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx)
  if (cached) return cached
  const length = Math.floor(ctx.sampleRate * 2)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 123456789
  for (let index = 0; index < length; index += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[index] = (seed / 0xffffffff) * 2 - 1
  }
  noiseBuffers.set(ctx, buffer)
  return buffer
}

// dry bus + echo send -> mix -> master volume -> compressor -> soft clip -> speakers.
export function buildChain(ctx: BaseAudioContext, volume: number): Chain {
  const mix = ctx.createGain()
  const dry = ctx.createGain()
  const echo = ctx.createGain()
  const delay = ctx.createDelay(0.5)
  delay.delayTime.value = 0.17
  const feedback = ctx.createGain()
  feedback.gain.value = 0.22
  const damp = ctx.createBiquadFilter()
  damp.type = 'lowpass'
  damp.frequency.value = 2200
  const echoReturn = ctx.createGain()
  echoReturn.gain.value = 0.34
  echo.connect(delay)
  delay.connect(damp)
  damp.connect(feedback)
  feedback.connect(delay)
  damp.connect(echoReturn)
  echoReturn.connect(mix)
  dry.connect(mix)

  const master = ctx.createGain()
  master.gain.value = volume
  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -16
  compressor.knee.value = 12
  compressor.ratio.value = 6
  compressor.attack.value = 0.003
  compressor.release.value = 0.12
  const clip = ctx.createWaveShaper()
  const curve = new Float32Array(1024)
  for (let index = 0; index < curve.length; index += 1) {
    const x = (index / (curve.length - 1)) * 2 - 1
    curve[index] = Math.tanh(x * 1.2) * 0.92
  }
  clip.curve = curve
  mix.connect(master)
  master.connect(compressor)
  compressor.connect(clip)
  clip.connect(ctx.destination)
  return { dry, echo, master }
}

type VoiceOptions = {
  type: OscillatorType
  freq: number
  freqEnd?: number
  t: number
  dur: number
  gain: number
  attack?: number
  release?: number
  // Cents. Two oscillators, one up and one down, for a fatter sound.
  detune?: number
  lp?: number
  lpEnd?: number
  echo?: number
}

function envelope(param: AudioParam, t: number, attack: number, dur: number, release: number, gain: number) {
  param.setValueAtTime(0, t)
  param.linearRampToValueAtTime(gain, t + Math.max(0.002, attack))
  param.setValueAtTime(gain, Math.max(t + attack, t + dur))
  param.linearRampToValueAtTime(0, t + dur + release)
}

function route(ctx: BaseAudioContext, chain: Chain, source: AudioNode, echoAmount: number) {
  source.connect(chain.dry)
  if (echoAmount > 0) {
    const send = ctx.createGain()
    send.gain.value = echoAmount
    source.connect(send)
    send.connect(chain.echo)
  }
}

function voice(ctx: BaseAudioContext, chain: Chain, options: VoiceOptions) {
  const { type, freq, freqEnd, t, dur, gain, attack = 0.005, release = 0.05, detune = 0, lp, lpEnd, echo = 0 } = options
  const out = ctx.createGain()
  envelope(out.gain, t, attack, dur, release, gain)
  let tail: AudioNode = out
  if (lp) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 0.8
    filter.frequency.setValueAtTime(lp, t)
    if (lpEnd) filter.frequency.exponentialRampToValueAtTime(lpEnd, t + dur)
    out.connect(filter)
    tail = filter
  }
  const detunes = detune ? [-detune, detune] : [0]
  for (const cents of detunes) {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.detune.value = cents
    osc.frequency.setValueAtTime(freq, t)
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur)
    const level = ctx.createGain()
    level.gain.value = 1 / detunes.length
    osc.connect(level)
    level.connect(out)
    osc.start(t)
    osc.stop(t + dur + release + 0.03)
  }
  route(ctx, chain, tail, echo)
}

type NoiseOptions = {
  t: number
  dur: number
  gain: number
  filter: BiquadFilterType
  freq: number
  freqEnd?: number
  q?: number
  attack?: number
  release?: number
  echo?: number
}

function noise(ctx: BaseAudioContext, chain: Chain, options: NoiseOptions) {
  const { t, dur, gain, filter, freq, freqEnd, q = 0.7, attack = 0.002, release = 0.04, echo = 0 } = options
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  const biquad = ctx.createBiquadFilter()
  biquad.type = filter
  biquad.Q.value = q
  biquad.frequency.setValueAtTime(freq, t)
  if (freqEnd) biquad.frequency.exponentialRampToValueAtTime(freqEnd, t + dur)
  const out = ctx.createGain()
  envelope(out.gain, t, attack, dur, release, gain)
  source.connect(biquad)
  biquad.connect(out)
  route(ctx, chain, out, echo)
  source.start(t)
  source.stop(t + dur + release + 0.03)
}

// A low drop, used for score losses, stamps and the vault.
function thump(ctx: BaseAudioContext, chain: Chain, t: number, gain: number, from = 95, to = 40, dur = 0.22) {
  voice(ctx, chain, { type: 'sine', freq: from, freqEnd: to, t, dur, gain, attack: 0.003, release: 0.1 })
}

function bell(ctx: BaseAudioContext, chain: Chain, t: number, freq: number, gain: number, echo = 0.25) {
  voice(ctx, chain, { type: 'sine', freq, t, dur: 0.04, gain, attack: 0.002, release: 0.28, echo })
  voice(ctx, chain, { type: 'sine', freq: freq * 2.76, t, dur: 0.02, gain: gain * 0.35, attack: 0.002, release: 0.16 })
}

function pluck(ctx: BaseAudioContext, chain: Chain, t: number, freq: number, gain: number, dur: number, release: number, echo = 0.3) {
  voice(ctx, chain, { type: 'sawtooth', freq, t, dur, gain, attack: 0.006, release, detune: 9, lp: 3600, lpEnd: 1400, echo })
}

function chimeAt(ctx: BaseAudioContext, chain: Chain, t: number) {
  const g = 0.34 * LEVELS.tones
  const steps: Array<[number, number]> = [[NOTE.A4, 0], [NOTE.C5, 0.075], [NOTE.E5, 0.15], [NOTE.A5, 0.225]]
  steps.forEach(([freq, at], index) => {
    const last = index === steps.length - 1
    voice(ctx, chain, {
      type: 'triangle', freq, t: t + at, dur: last ? 0.2 : 0.07, gain: g, attack: 0.004,
      release: last ? 0.3 : 0.06, lp: 5200, echo: last ? 0.35 : 0.15,
    })
  })
}

function sirenAt(ctx: BaseAudioContext, chain: Chain, t: number) {
  const g = 0.27 * LEVELS.tones
  const notes = [NOTE.E5, NOTE.A4, NOTE.E5, NOTE.A4]
  notes.forEach((freq, index) => {
    voice(ctx, chain, {
      type: 'square', freq, t: t + index * 0.17, dur: 0.15, gain: g, attack: 0.008,
      release: 0.025, detune: 6, lp: 2300,
    })
  })
}

function stampAt(ctx: BaseAudioContext, chain: Chain, t: number) {
  thump(ctx, chain, t, 0.7 * LEVELS.effects, 110, 45, 0.12)
  noise(ctx, chain, { t, dur: 0.04, gain: 0.4 * LEVELS.effects, filter: 'lowpass', freq: 900, release: 0.05 })
}

function drumHit(ctx: BaseAudioContext, chain: Chain, t: number, accent: number) {
  const g = 0.34 * LEVELS.drumroll * accent
  noise(ctx, chain, { t, dur: 0.012, gain: g, filter: 'bandpass', freq: 1900, q: 0.9, release: 0.038 })
  voice(ctx, chain, { type: 'triangle', freq: 190, freqEnd: 150, t, dur: 0.012, gain: g * 0.5, release: 0.035 })
}

function dyeTickAt(ctx: BaseAudioContext, chain: Chain, t: number) {
  voice(ctx, chain, { type: 'triangle', freq: NOTE.E6, t, dur: 0.012, gain: 0.5 * LEVELS.dyeTick, attack: 0.002, release: 0.045 })
  noise(ctx, chain, { t, dur: 0.006, gain: 0.12 * LEVELS.dyeTick, filter: 'highpass', freq: 4500, release: 0.02 })
}

// Plays one cue starting at time t (seconds of the context clock).
export function renderCue(ctx: BaseAudioContext, chain: Chain, cue: CueName | 'dye-tick' | 'drumroll', t: number): void {
  const tones = LEVELS.tones
  const fx = LEVELS.effects
  switch (cue) {
    case 'pop':
      voice(ctx, chain, { type: 'sine', freq: NOTE.G4, freqEnd: NOTE.G5, t, dur: 0.07, gain: 0.5 * tones, attack: 0.004, release: 0.05 })
      return
    case 'sting': {
      const g = 0.3 * tones
      pluck(ctx, chain, t, NOTE.A3, g, 0.14, 0.12, 0.3)
      pluck(ctx, chain, t + 0.12, NOTE.E4, g, 0.14, 0.12, 0.3)
      pluck(ctx, chain, t + 0.24, NOTE.A4, g, 0.3, 0.3, 0.4)
      pluck(ctx, chain, t + 0.24, NOTE.E5, g * 0.7, 0.3, 0.3, 0.4)
      thump(ctx, chain, t, 0.35 * fx, 120, 50, 0.12)
      return
    }
    case 'go':
      voice(ctx, chain, { type: 'square', freq: NOTE.E5, t, dur: 0.05, gain: 0.22 * tones, attack: 0.004, release: 0.02, lp: 3200 })
      voice(ctx, chain, { type: 'square', freq: NOTE.A5, t: t + 0.07, dur: 0.07, gain: 0.22 * tones, attack: 0.004, release: 0.04, lp: 3200 })
      return
    case 'tick':
      voice(ctx, chain, { type: 'triangle', freq: NOTE.A5, t, dur: 0.014, gain: 0.5 * LEVELS.tick, attack: 0.002, release: 0.04 })
      noise(ctx, chain, { t, dur: 0.006, gain: 0.1 * LEVELS.tick, filter: 'highpass', freq: 3500, release: 0.02 })
      return
    case 'tick-high':
      voice(ctx, chain, { type: 'triangle', freq: NOTE.E6, t, dur: 0.016, gain: 0.55 * LEVELS.tick, attack: 0.002, release: 0.05 })
      noise(ctx, chain, { t, dur: 0.006, gain: 0.12 * LEVELS.tick, filter: 'highpass', freq: 4000, release: 0.02 })
      return
    case 'buzzer':
      voice(ctx, chain, { type: 'square', freq: NOTE.A2, t, dur: 0.4, gain: 0.34 * tones, attack: 0.008, release: 0.07, detune: 14, lp: 760 })
      voice(ctx, chain, { type: 'sawtooth', freq: NOTE.A2 * 0.5, t, dur: 0.4, gain: 0.2 * tones, attack: 0.008, release: 0.07, lp: 400 })
      return
    case 'buzz':
      voice(ctx, chain, { type: 'sawtooth', freq: NOTE.A3, t, dur: 0.24, gain: 0.3 * tones, attack: 0.006, release: 0.05, detune: 10, lp: 1900 })
      voice(ctx, chain, { type: 'square', freq: NOTE.E4, t, dur: 0.24, gain: 0.16 * tones, attack: 0.006, release: 0.05, detune: 12, lp: 1700 })
      noise(ctx, chain, { t, dur: 0.02, gain: 0.12 * fx, filter: 'bandpass', freq: 2200, release: 0.03 })
      return
    case 'chime':
      chimeAt(ctx, chain, t)
      return
    case 'siren':
      sirenAt(ctx, chain, t)
      return
    case 'skip':
      voice(ctx, chain, { type: 'sine', freq: NOTE.A4, freqEnd: NOTE.E4, t, dur: 0.1, gain: 0.3 * tones, attack: 0.004, release: 0.05 })
      return
    case 'reveal': {
      const g = 0.34 * tones
      voice(ctx, chain, { type: 'sawtooth', freq: NOTE.A3, freqEnd: NOTE.A4, t, dur: 0.34, gain: g * 0.7, attack: 0.05, release: 0.04, detune: 10, lp: 500, lpEnd: 4200 })
      for (const freq of [NOTE.A3, NOTE.E4, NOTE.A4, NOTE.C5]) {
        voice(ctx, chain, { type: 'sawtooth', freq, t: t + 0.36, dur: 0.16, gain: g * 0.45, attack: 0.006, release: 0.3, detune: 9, lp: 3000, lpEnd: 1200, echo: 0.35 })
      }
      return
    }
    case 'cash': {
      bell(ctx, chain, t, NOTE.C6, 0.3 * tones)
      bell(ctx, chain, t + 0.085, NOTE.E6, 0.3 * tones)
      noise(ctx, chain, { t, dur: 0.03, gain: 0.07 * fx, filter: 'highpass', freq: 5200, release: 0.04 })
      return
    }
    case 'thud':
      thump(ctx, chain, t, 0.9 * fx, 100, 38, 0.24)
      noise(ctx, chain, { t, dur: 0.07, gain: 0.22 * fx, filter: 'lowpass', freq: 350, release: 0.08 })
      return
    case 'alarm':
      for (const at of [0, 0.13]) {
        voice(ctx, chain, { type: 'square', freq: NOTE.A5, t: t + at, dur: 0.07, gain: 0.22 * tones, attack: 0.004, release: 0.02, lp: 3000 })
      }
      return
    case 'clunk': {
      thump(ctx, chain, t, 0.8 * fx, 130, 55, 0.1)
      noise(ctx, chain, { t, dur: 0.05, gain: 0.35 * fx, filter: 'lowpass', freq: 600, release: 0.06 })
      noise(ctx, chain, { t: t + 0.09, dur: 0.02, gain: 0.12 * fx, filter: 'bandpass', freq: 3200, q: 3, release: 0.05 })
      const g = 0.24 * tones
      for (const freq of [NOTE.A3, NOTE.E4, NOTE.A4, NOTE.C5, NOTE.G5]) {
        voice(ctx, chain, { type: 'sawtooth', freq, t: t + 0.2, dur: 0.22, gain: g * 0.5, attack: 0.01, release: 0.3, detune: 8, lp: 2600, lpEnd: 1200, echo: 0.3 })
      }
      return
    }
    case 'boom':
      noise(ctx, chain, { t, dur: 0.55, gain: 0.9 * fx, filter: 'lowpass', freq: 3000, freqEnd: 90, release: 0.35, attack: 0.004, echo: 0.2 })
      thump(ctx, chain, t, 1.0 * fx, 90, 28, 0.5)
      noise(ctx, chain, { t, dur: 0.05, gain: 0.5 * fx, filter: 'highpass', freq: 1500, release: 0.1 })
      return
    case 'verdict-match':
      stampAt(ctx, chain, t)
      chimeAt(ctx, chain, t + 0.24)
      return
    case 'verdict-mismatch':
      stampAt(ctx, chain, t)
      sirenAt(ctx, chain, t + 0.24)
      return
    case 'vault':
      thump(ctx, chain, t, 1.0 * fx, 70, 32, 0.34)
      noise(ctx, chain, { t, dur: 0.12, gain: 0.28 * fx, filter: 'lowpass', freq: 260, release: 0.12 })
      bell(ctx, chain, t + 0.07, 1850, 0.16 * tones, 0.1)
      return
    case 'swell': {
      const g = 0.24 * tones
      voice(ctx, chain, { type: 'sawtooth', freq: NOTE.A3, t, dur: 1.05, gain: g, attack: 0.95, release: 0.15, detune: 12, lp: 260, lpEnd: 2400, echo: 0.2 })
      voice(ctx, chain, { type: 'sawtooth', freq: NOTE.E4, t, dur: 1.05, gain: g * 0.7, attack: 0.95, release: 0.15, detune: 12, lp: 260, lpEnd: 2400, echo: 0.2 })
      return
    }
    case 'jingle': {
      const g = 0.3 * LEVELS.jingle
      thump(ctx, chain, t, 0.55 * fx, 110, 48, 0.14)
      const run: Array<[number, number]> = [
        [NOTE.A4, 0], [NOTE.C5, 0.11], [NOTE.E5, 0.22], [NOTE.A5, 0.33], [NOTE.C6, 0.44],
      ]
      for (const [freq, at] of run) {
        pluck(ctx, chain, t + at, freq, g * 0.8, 0.09, 0.12, 0.35)
      }
      thump(ctx, chain, t + 0.66, 0.6 * fx, 110, 48, 0.14)
      for (const freq of [NOTE.A3, NOTE.A4, NOTE.E5, NOTE.A5, NOTE.C6]) {
        voice(ctx, chain, { type: 'sawtooth', freq, t: t + 0.66, dur: 0.95, gain: g * 0.34, attack: 0.01, release: 0.7, detune: 10, lp: 3800, lpEnd: 1500, echo: 0.4 })
      }
      for (const [freq, at] of [[NOTE.A6, 0.95], [NOTE.E6, 1.1], [NOTE.A6, 1.25]] as Array<[number, number]>) {
        bell(ctx, chain, t + at, freq, 0.16 * LEVELS.jingle, 0.4)
      }
      return
    }
    case 'tile':
      pluck(ctx, chain, t, NOTE.E5, 0.26 * tones, 0.05, 0.16, 0.3)
      voice(ctx, chain, { type: 'sine', freq: NOTE.A5, t: t + 0.05, dur: 0.03, gain: 0.14 * tones, attack: 0.003, release: 0.14, echo: 0.2 })
      return
    case 'signal': {
      // Static, then the carrier falls away: the signal is cut.
      noise(ctx, chain, { t, dur: 0.3, gain: 0.34 * fx, filter: 'bandpass', freq: 3200, freqEnd: 400, q: 1.1, release: 0.08 })
      voice(ctx, chain, { type: 'square', freq: NOTE.A4, freqEnd: NOTE.A2, t, dur: 0.3, gain: 0.22 * tones, attack: 0.006, release: 0.06, lp: 2400, lpEnd: 500 })
      for (const at of [0.36, 0.5]) {
        voice(ctx, chain, { type: 'square', freq: NOTE.E5, t: t + at, dur: 0.05, gain: 0.18 * tones, attack: 0.004, release: 0.03, lp: 2800 })
      }
      return
    }
    case 'unmask': {
      // A low minor stab, then a bell: the mask is off.
      for (const freq of [NOTE.A2, NOTE.A3, NOTE.C4, NOTE.E4]) {
        voice(ctx, chain, { type: 'sawtooth', freq, t, dur: 0.22, gain: 0.2 * tones, attack: 0.008, release: 0.35, detune: 8, lp: 1800, lpEnd: 600, echo: 0.3 })
      }
      thump(ctx, chain, t, 0.6 * fx, 110, 45, 0.14)
      bell(ctx, chain, t + 0.32, NOTE.A5, 0.3 * tones)
      return
    }
    case 'count': {
      // 16 ticks climbing the pentatonic scale over the count-up, then a bell when the larger total lands.
      const scale = [NOTE.A3, NOTE.C4, NOTE.D4, NOTE.E4, NOTE.G4, NOTE.A4, NOTE.C5, NOTE.D5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6]
      for (let step = 0; step < 16; step += 1) {
        const freq = scale[Math.min(scale.length - 1, Math.floor((step / 15) * (scale.length - 1)))]!
        voice(ctx, chain, { type: 'triangle', freq, t: t + step * 0.23, dur: 0.02, gain: (0.16 + step * 0.008) * LEVELS.tick * 1.6, attack: 0.003, release: 0.07 })
      }
      bell(ctx, chain, t + 3.8, NOTE.E6, 0.3 * tones)
      bell(ctx, chain, t + 3.88, NOTE.A6, 0.22 * tones)
      return
    }
    case 'dye-tick':
      dyeTickAt(ctx, chain, t)
      return
    case 'drumroll':
      // One second of the roll: the loop plays this over and over.
      for (let hit = 0; hit < 16; hit += 1) {
        drumHit(ctx, chain, t + hit * DRUMROLL_HIT_S, hit % 2 === 0 ? 1 : 0.78)
      }
      return
  }
}

export const ALL_RENDERABLE: Array<CueName | LoopName> = [
  'pop', 'sting', 'go', 'tick', 'tick-high', 'buzzer', 'buzz', 'chime', 'siren', 'skip', 'reveal',
  'cash', 'thud', 'alarm', 'clunk', 'boom', 'verdict-match', 'verdict-mismatch', 'vault', 'swell',
  'jingle', 'tile', 'count', 'signal', 'unmask', 'dye-tick', 'drumroll',
]

// Expected length of each cue, in seconds, measured down to near silence. The offline
// check fails when a cue falls outside its range.
export const CUE_LENGTH_RANGE: Record<CueName | LoopName, [number, number]> = {
  pop: [0.05, 0.4],
  sting: [0.4, 1.2],
  go: [0.08, 0.5],
  tick: [0.02, 0.3],
  'tick-high': [0.02, 0.3],
  buzzer: [0.25, 0.8],
  buzz: [0.15, 0.7],
  chime: [0.3, 1.1],
  siren: [0.4, 1.0],
  skip: [0.05, 0.4],
  reveal: [0.4, 1.2],
  cash: [0.2, 1.0],
  thud: [0.15, 0.7],
  alarm: [0.1, 0.6],
  clunk: [0.4, 1.1],
  boom: [0.5, 1.3],
  'verdict-match': [0.5, 1.4],
  'verdict-mismatch': [0.5, 1.4],
  vault: [0.3, 1.2],
  swell: [0.6, 1.6],
  jingle: [1.8, 3.0],
  tile: [0.1, 0.6],
  count: [3.0, 4.6],
  signal: [0.4, 1.0],
  unmask: [0.5, 1.3],
  'dye-tick': [0.01, 0.2],
  drumroll: [0.8, 1.5],
}
