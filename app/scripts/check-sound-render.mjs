// Renders every sound of the show offline in headless Chrome and checks it. Nobody can listen
// during a build, so this is the stand-in: each cue must not be silent, must not contain NaN,
// must peak under 1.0 (at full volume) and must last as long as the brief says.
// Prints a table: cue, seconds, peak, RMS (dBFS) and loudness (LUFS-style, K-weighted, over at least one second).
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'package.json'))
const WebSocket = require('ws')
const chromePath = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const debugPort = Number(process.env.SOUND_CHECK_CHROME_PORT ?? 9334)

if (!existsSync(chromePath)) {
  console.log(`SKIP: Chrome not found at ${chromePath}. Set CHROME_PATH to run the offline sound check.`)
  process.exit(0)
}

const bundle = await build({
  stdin: {
    contents: "export * from './src/sound/synth.ts'",
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  format: 'iife',
  globalName: 'Synth',
  write: false,
  logLevel: 'silent',
})
const synthSource = bundle.outputFiles[0].text

const profile = mkdtempSync(join(tmpdir(), 'vice-sound-check-'))
const chrome = spawn(chromePath, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--no-first-run',
  `--user-data-dir=${profile}`,
  `--remote-debugging-port=${debugPort}`,
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
let failed = false

async function main() {
  let targets = null
  for (let attempt = 0; attempt < 60 && !targets; attempt += 1) {
    await sleep(250)
    targets = await fetch(`http://127.0.0.1:${debugPort}/json`).then((response) => response.json()).catch(() => null)
  }
  const page = targets?.find((target) => target.type === 'page')
  if (!page) throw new Error('Chrome did not start')

  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolveOpen) => socket.on('open', resolveOpen))
  let nextId = 0
  const pending = new Map()
  socket.on('message', (raw) => {
    const message = JSON.parse(raw)
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message)
      pending.delete(message.id)
    }
  })
  const send = (method, params = {}) => new Promise((resolveSend) => {
    nextId += 1
    pending.set(nextId, resolveSend)
    socket.send(JSON.stringify({ id: nextId, method, params }))
  })

  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (response.result?.exceptionDetails) {
      throw new Error(response.result.exceptionDetails.exception?.description ?? 'page error')
    }
    return response.result?.result?.value
  }

  await evaluate(synthSource)
  const rows = await evaluate(`(async () => {
    const SR = 44100
    const LEAD = 0.05
    const names = Synth.ALL_RENDERABLE
    const rows = []
    for (const name of names) {
      const ctx = new OfflineAudioContext(1, SR * 5, SR)
      const chain = Synth.buildChain(ctx, 1)
      Synth.renderCue(ctx, chain, name, LEAD)
      const buffer = await ctx.startRendering()
      const data = buffer.getChannelData(0)
      let peak = 0, nan = false, first = -1, last = -1
      for (let i = 0; i < data.length; i++) {
        const v = data[i]
        if (Number.isNaN(v) || !Number.isFinite(v)) { nan = true; continue }
        const a = Math.abs(v)
        if (a > peak) peak = a
        if (a > 0.005) { if (first < 0) first = i; last = i }
      }
      let sum = 0
      for (let i = Math.max(0, first); i <= last; i++) sum += data[i] * data[i]
      const count = Math.max(1, last - first + 1)
      const rms = Math.sqrt(sum / count)
      // K-weighting (high shelf, then high pass), then mean square: ITU-R BS.1770 shape, ungated.
      const k = new OfflineAudioContext(1, buffer.length, SR)
      const src = k.createBufferSource(); src.buffer = buffer
      const shelf = k.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4
      const hp = k.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 38; hp.Q.value = 0.5
      src.connect(shelf); shelf.connect(hp); hp.connect(k.destination); src.start()
      const weighted = (await k.startRendering()).getChannelData(0)
      // Loudness over a window of at least one second from the cue start: a 50 ms tick that is as
      // loud as a chime while it lasts still carries far less sound, and that is what the ear judges.
      const from = Math.max(0, Math.round(LEAD * SR))
      const to = Math.min(weighted.length, from + Math.round(Math.max(1, (last - first) / SR) * SR))
      let wsum = 0
      for (let i = from; i < to; i++) wsum += weighted[i] * weighted[i]
      const lufs = -0.691 + 10 * Math.log10(Math.max(1e-12, wsum / (to - from)))
      rows.push({
        name, nan, peak,
        seconds: first < 0 ? 0 : (last - first) / SR + 0.0,
        startsAt: first < 0 ? null : first / SR - LEAD,
        rmsDb: 20 * Math.log10(Math.max(1e-9, rms)),
        lufs,
      })
    }
    return rows
  })()`)

  const ranges = await evaluate('Synth.CUE_LENGTH_RANGE')
  console.log('cue                 seconds   peak   rms dBFS   LUFS-1s(approx)')
  for (const row of rows) {
    const [min, max] = ranges[row.name]
    const problems = []
    if (row.nan) problems.push('NaN in output')
    if (row.peak < 0.02) problems.push('silent')
    if (row.peak >= 1) problems.push('peak is 1.0 or more')
    if (row.seconds < min || row.seconds > max) problems.push(`length outside ${min}-${max}s`)
    if (row.startsAt !== null && row.startsAt > 0.03) problems.push('starts late')
    if (problems.length > 0) failed = true
    console.log(
      `${row.name.padEnd(18)} ${row.seconds.toFixed(2).padStart(7)}  ${row.peak.toFixed(3).padStart(6)}  ${row.rmsDb.toFixed(1).padStart(8)}  ${row.lufs.toFixed(1).padStart(10)}` +
      (problems.length ? `   FAIL: ${problems.join(', ')}` : ''),
    )
  }

  // Loud/soft balance: ticks must sit well under the main cues, and nothing may be a lot louder than the rest.
  const byName = Object.fromEntries(rows.map((row) => [row.name, row]))
  const loudest = Math.max(...rows.map((row) => row.lufs))
  const balance = []
  for (const name of ['tick', 'tick-high', 'dye-tick']) {
    if (byName[name].lufs > byName.chime.lufs - 6) balance.push(`${name} is not at least 6 LU under the chime`)
  }
  if (loudest - byName.chime.lufs > 9) balance.push('one cue is more than 9 LU louder than the chime')
  if (balance.length > 0) {
    failed = true
    console.log(`FAIL balance: ${balance.join('; ')}`)
  }
  socket.close()
}

try {
  await main()
} catch (error) {
  failed = true
  console.log(`FAIL: ${error.message}`)
} finally {
  chrome.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
}

console.log(failed ? 'FAIL: offline sound render' : 'PASS: offline sound render')
process.exit(failed ? 1 : 0)
