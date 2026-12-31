import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { io } from 'socket.io-client'
import { crewTotalLabel } from '../src/money.ts'

const cwd = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.REHEARSAL_PORT ?? 5273)
const simulatorPort = Number(process.env.REHEARSAL_SIMULATOR_PORT ?? 5274)
const hostUrl = `http://127.0.0.1:${port}`
const playerUrl = `http://127.0.0.1:${simulatorPort}`
const configDataDirectory = mkdtempSync(join(tmpdir(), 'vice-city-rehearsal-'))
const child = spawn('npm', ['start'], {
  cwd,
  env: {
    ...process.env,
    PORT: String(port),
    SIMULATOR_PORT: String(simulatorPort),
    SHOW_CONFIG_DATA_DIR: configDataDirectory,
    // The rehearsal never touches the dist folder a live server may be serving.
    DIST_DIR: process.env.REHEARSAL_DIST ?? '/tmp/vice-city-rehearsal-dist',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})

let output = ''
child.stdout.on('data', (chunk) => { output += chunk })
child.stderr.on('data', (chunk) => { output += chunk })

const sockets = []
const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))

// One update leaves the server as one message per connection: the host, then the TV, then the
// phones. A check on one view can pass before the same update has reached the others, and the
// lines after a wait compare views. So a wait ends only when every connected view shows the same
// update and the burst of messages is over.
const trackedViews = new Map()
let lastStateAt = 0
const QUIET_MS = 8

function track(socket) {
  socket.on('room:state', (next) => {
    trackedViews.set(socket, next)
    lastStateAt = performance.now()
  })
}

function viewsInStep() {
  let stamp = null
  for (const [socket, view] of trackedViews) {
    if (!socket.connected) continue
    if (stamp === null) stamp = view.updatedAt
    else if (view.updatedAt !== stamp) return false
  }
  return performance.now() - lastStateAt >= QUIET_MS
}

// An update that never reaches a connected screen is a server fault, so this fails rather than waits.
async function settle(label) {
  const end = Date.now() + 2_000
  while (!viewsInStep()) {
    if (Date.now() > end) throw new Error(`Views out of step: ${label}\n${output}`)
    await sleep(2)
  }
}

async function waitFor(check, label, timeout = 8_000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (check()) {
      await settle(label)
      return
    }
    await sleep(20)
  }
  throw new Error(`Timeout: ${label}\n${output}`)
}

async function acknowledge(socket, event, value) {
  return await new Promise((resolveAck, reject) => {
    socket.timeout(2_000).emit(event, value, (error, result) => {
      if (error) reject(error)
      else resolveAck(result)
    })
  })
}

async function acknowledgeOnly(socket, event) {
  return await new Promise((resolveAck, reject) => {
    socket.timeout(2_000).emit(event, (error, result) => {
      if (error) reject(error)
      else resolveAck(result)
    })
  })
}

function passed(label) {
  console.log(`✓ ${label}`)
}

try {
  await waitFor(() => output.includes('Host controls:'), 'server start')
  passed('isolated local server')

  const testPageResponse = await fetch(`${hostUrl}/test`)
  const guestTestPageResponse = await fetch(`${playerUrl}/test`)
  if (!testPageResponse.ok || guestTestPageResponse.status !== 404) {
    throw new Error('Test dashboard access boundaries failed')
  }
  passed('local-only TV test dashboard')

  const host = io(hostUrl, { auth: { role: 'host' } })
  const screen = io(hostUrl, { auth: { role: 'screen' } })
  sockets.push(host, screen)

  let state
  let screenState
  host.on('room:state', (next) => { state = next })
  screen.on('room:state', (next) => { screenState = next })
  track(host)
  track(screen)
  await waitFor(() => state?.roomCode === 'VICE27', 'host state')

  const admin = io(hostUrl, {
    auth: { role: 'admin' },
  })
  sockets.push(admin)
  await waitFor(() => admin.connected, 'admin connect')
  const loadedConfig = await acknowledgeOnly(admin, 'admin:get-config')
  if (!loadedConfig.ok) throw new Error('Admin config load failed')
  const baseQuizQuestionCount = loadedConfig.config.games.quiz.questions.length
  const defaultOrder = ['quiz', 'emoji-films', 'wanted', 'focus', 'price', 'street', 'alibi', 'safe', 'buyin', 'heist', 'dye', 'fm', 'switch']
  if (JSON.stringify(loadedConfig.config.sequence) !== JSON.stringify(defaultOrder) ||
    JSON.stringify(state.settings.sequence) !== JSON.stringify(defaultOrder)) {
    throw new Error(`A fresh config does not have the default order: ${loadedConfig.config.sequence.join(',')}`)
  }
  // Every game is rehearsed, including those that left the default order.
  const fullOrder = ['quiz', 'emoji-films', 'street', 'emoji-places', 'price', 'bar', 'emoji-people', 'wanted', 'focus', 'emoji-songs', 'buyin', 'heist', 'safe', 'dye', 'alibi', 'switch', 'fm']
  const mediaResult = await acknowledgeOnly(admin, 'admin:get-media')
  if (!mediaResult.ok || mediaResult.media.mostWanted.length < 16 || mediaResult.media.viceFm.length < 17) {
    throw new Error('Admin media library failed')
  }
  const uploadedImage = await acknowledge(admin, 'admin:upload-media', {
    kind: 'most-wanted',
    filename: 'rehearsal-image.jpg',
    base64: readFileSync(resolve(cwd, 'public/most-wanted/1-altered.jpg')).toString('base64'),
  })
  if (!uploadedImage.ok || !uploadedImage.media.uploaded.includes(uploadedImage.path)) {
    throw new Error('Admin image import failed')
  }
  const uploadedProductImage = await acknowledge(admin, 'admin:upload-media', {
    kind: 'vice-price',
    filename: 'rehearsal-product.jpg',
    base64: readFileSync(resolve(cwd, 'public/most-wanted/1-original.jpg')).toString('base64'),
  })
  if (!uploadedProductImage.ok ||
    !uploadedProductImage.media.vicePrice.includes(uploadedProductImage.path)) {
    throw new Error('Admin product image import failed')
  }
  const uploadedAudio = await acknowledge(admin, 'admin:upload-media', {
    kind: 'vice-fm',
    filename: 'rehearsal-audio.mp3',
    base64: readFileSync(resolve(cwd, 'public/vice-fm/track-06-clue.mp3')).toString('base64'),
  })
  if (!uploadedAudio.ok || !uploadedAudio.media.uploaded.includes(uploadedAudio.path)) {
    throw new Error('Admin audio import failed')
  }
  const imageResponse = await fetch(`${hostUrl}${uploadedImage.path}`)
  const productImageResponse = await fetch(`${hostUrl}${uploadedProductImage.path}`)
  const audioResponse = await fetch(`${hostUrl}${uploadedAudio.path}`)
  if (!imageResponse.ok || !productImageResponse.ok || !audioResponse.ok) {
    throw new Error('Imported media serving failed')
  }
  const editedConfig = structuredClone(loadedConfig.config)
  // The older blocks play whole shows; a raid is rehearsed in its own blocks.
  editedConfig.raids.enabled = false
  const miniGameKeys = ['emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'safe', 'dye', 'fm']
  // The full flows below are rehearsed as full games; minis are rehearsed at the end.
  for (const key of miniGameKeys) editedConfig.games[key].mini = false
  editedConfig.sequence = [...fullOrder]
  editedConfig.teams.pink.name = 'TEST VICE'
  editedConfig.buzzer.points = 125
  editedConfig.games.quiz.name = 'BRAIN BATTLE'
  editedConfig.games.quiz.durationMs = 21_000
  editedConfig.games.quiz.questions.push({
    id: 'rehearsal-added-question',
    prompt: 'Question ajoutée pendant la répétition ?',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 0,
  })
  editedConfig.games.emoji.name = 'PICTO PARTY'
  editedConfig.games.emoji.scoring.award = 60
  editedConfig.games.emoji.scoring.deduct = 30
  editedConfig.games.emoji.topics.films.clues.push({
    id: 'rehearsal-emoji-clue',
    publicId: 'rehearsal-emoji-public',
    emojis: '🧪 🎉',
    answer: 'Test',
    acceptedAnswers: ['test'],
  })
  editedConfig.games.street.rounds.push({
    id: 'rehearsal-street-round',
    publicId: 'rehearsal-street-public',
    scrambled: 'TSET',
    answer: 'Test',
  })
  editedConfig.games.price.rounds.push({
    id: 'rehearsal-price-round',
    publicId: 'rehearsal-price-public',
    name: 'Produit test',
    detail: 'Produit ajouté pendant la répétition',
    image: uploadedProductImage.path,
    icon: 'coffee',
    priceCents: 1234,
  })
  editedConfig.games.bar.rounds.push({
    id: 'rehearsal-bar-round',
    publicId: 'rehearsal-bar-public',
    line: 'Punchline ajoutée pendant la répétition.',
    verdict: 'bar',
    source: 'Répétition',
  })
  editedConfig.games.wanted.rounds.push({
    id: 'rehearsal-wanted-round',
    publicId: 'rehearsal-wanted-public',
    alteredImage: uploadedImage.path,
    originalImage: mediaResult.media.mostWanted.find((path) => path.includes('-original')),
    answer: 'Test',
    acceptedAnswers: ['test'],
  })
  editedConfig.games.focus.rounds.push({
    id: 'rehearsal-focus-round',
    publicId: 'rehearsal-focus-public',
    image: uploadedImage.path,
    answer: 'Test Focus',
    acceptedAnswers: ['test focus'],
  })
  editedConfig.games.heist.words.push('Mot de répétition')
  editedConfig.games.heist.pointsPerWord = 125
  editedConfig.games.safe.lockoutMs = 3_000
  editedConfig.games.dye.penalty = 300
  editedConfig.games.alibi.matchPoints = 175
  editedConfig.games.buyin.durationMs = 25_000
  editedConfig.games.switch.name = 'LE DERNIER ÉCHANGE'
  editedConfig.games.switch.bluffDurationMs = 23_000
  editedConfig.games.switch.points = 650
  editedConfig.games.fm.rounds.push({
    id: 'rehearsal-fm-round',
    publicId: 'rehearsal-fm-public',
    modeLabel: 'Test',
    prompt: 'Trouve le test.',
    clueText: 'Indice de répétition',
    audioUrl: uploadedAudio.path,
    revealAudioUrl: null,
    title: 'Test',
    artist: 'Répétition',
    acceptedAnswers: ['test'],
    multiplier: 1,
  })
  editedConfig.labels = { dark: 'Comptes noirs', crew: 'Gang', ledger: 'Livre des comptes', fund: 'Caisse', take: 'Butin', topCrew: 'Roi du casse' }
  editedConfig.games.quiz.beat = 'Casting'
  editedConfig.games.safe.beat = ''
  editedConfig.games.emoji.topics.films.beat = 'Indice · Films'
  editedConfig.sound = {
    enabled: false,
    volume: 0.5,
    tickFrom: 6,
    ambienceUrl: uploadedAudio.path,
    ambienceVolume: 0.3,
  }
  const streetIndex = editedConfig.sequence.indexOf('street')
  const priceIndex = editedConfig.sequence.indexOf('price')
  ;[editedConfig.sequence[streetIndex], editedConfig.sequence[priceIndex]] = [
    editedConfig.sequence[priceIndex],
    editedConfig.sequence[streetIndex],
  ]
  const savedConfig = await acknowledge(admin, 'admin:save-config', {
    config: editedConfig,
    expectedRevision: loadedConfig.config.revision,
  })
  if (!savedConfig.ok) throw new Error(`Admin config save failed: ${savedConfig.errors.join(' ')}`)
  if (savedConfig.config.games.heist.words.length !== 41) {
    throw new Error('Admin Heist word creation failed')
  }
  if (savedConfig.config.games.emoji.topics.films.clues.at(-1)?.emojis !== '🧪 🎉') {
    throw new Error('Admin native emoji save failed')
  }
  await waitFor(
    () => state.settings.teams.pink.name === 'TEST VICE' &&
      state.settings.buzzer.points === 125 &&
      state.settings.gameNames.quiz === 'BRAIN BATTLE' &&
      state.settings.gameNames.emoji === 'PICTO PARTY' &&
      state.quiz.durationMs === 21_000 &&
      state.quiz.totalQuestions === baseQuizQuestionCount + 1 &&
      state.emojiGang.totalClues === 3 &&
      state.emojiGang.awardPoints === 60 &&
      state.emojiGang.deductPoints === 30 &&
      state.streetScramble.totalRounds === 11 &&
      state.vicePrice.totalRounds === 7 &&
      state.barOuPasBar.totalRounds === 13 &&
      state.mostWanted.totalRounds === 9 &&
      state.focus.totalRounds === 9 &&
      state.safeCracker.lockoutMs === 3_000 &&
      state.dyePack.penalty === 300 &&
      state.alibi.matchPoints === 175 &&
      state.buyIn.durationMs === 25_000 &&
      state.settings.gameNames.switch === 'LE DERNIER ÉCHANGE' &&
      state.theSwitch.durationMs === 23_000 &&
      // The screens print these two amounts, so they must follow the config.
      state.theHeist.pointsPerWord === 125 &&
      state.theSwitch.bagPoints === 650 &&
      state.viceFm.totalRounds === 11,
    'admin config applied',
  )
  if (state.settings.sequence.indexOf('price') > state.settings.sequence.indexOf('street')) {
    throw new Error('Admin sequence reorder failed')
  }

  // The heist theme: labels and beats reach the public settings and the live state.
  await waitFor(
    () => state.settings.labels.crew === 'Gang' &&
      state.settings.labels.ledger === 'Livre des comptes' &&
      state.settings.labels.fund === 'Caisse' &&
      state.settings.labels.take === 'Butin' &&
      state.settings.labels.dark === 'Comptes noirs' &&
      state.settings.ending.darkLedger === true &&
      state.settings.ending.darkFrom === 'fm' &&
      state.settings.ending.nightInNumbers === true &&
      state.settings.labels.topCrew === 'Roi du casse' &&
      state.settings.beats.quiz === 'Casting' &&
      state.settings.beats.safe === '' &&
      state.settings.beats.heist === 'Vault Breach' &&
      state.settings.emojiTopicBeats.films === 'Indice · Films' &&
      state.settings.emojiTopicBeats.songs === 'Intel Drop · Frequencies',
    'labels and beats applied from the config',
  )
  if (crewTotalLabel(state) !== 'Caisse') throw new Error('The totals label ignored the edited fund word')
  const badLabels = structuredClone(savedConfig.config)
  badLabels.labels.ledger = ''
  const refusedLabels = await acknowledge(admin, 'admin:save-config', {
    config: badLabels,
    expectedRevision: savedConfig.config.revision,
  })
  if (refusedLabels.ok) throw new Error('An empty label was accepted')
  const longBeat = structuredClone(savedConfig.config)
  longBeat.games.fm.beat = 'x'.repeat(41)
  const refusedBeat = await acknowledge(admin, 'admin:save-config', {
    config: longBeat,
    expectedRevision: savedConfig.config.revision,
  })
  if (refusedBeat.ok) throw new Error('A beat longer than 40 characters was accepted')
  // The end of the night: the settings are validated at the server.
  for (const [label, change] of [
    ['an unknown dark start game', (config) => { config.ending.darkFrom = 'nope' }],
    ['the quiz as dark start game', (config) => { config.ending.darkFrom = 'quiz' }],
    ['The Buy-In at or after the dark start', (config) => { config.ending.darkFrom = 'price' }],
    ['an empty dark label', (config) => { config.labels.dark = '' }],
    ['a non boolean night in numbers', (config) => { config.ending.nightInNumbers = 'oui' }],
  ]) {
    const bad = structuredClone(savedConfig.config)
    change(bad)
    const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: savedConfig.config.revision })
    if (refused.ok) throw new Error(`The admin accepted ${label}`)
    if (label.includes('Buy-In') && !refused.errors.some((message) => message.includes('Buy-In') && message.includes('scellés'))) {
      throw new Error('The Buy-In refusal has no French explanation')
    }
  }
  // The moles: the settings reach the public settings and are validated at the server.
  const molesSettings = state.settings.moles
  if (molesSettings.enabled !== true || molesSettings.contractPoints !== 500 || molesSettings.bonusPoints !== 500 ||
    molesSettings.blackoutSeconds !== 5 || molesSettings.accusationBefore !== 'fm') {
    throw new Error(`Moles settings are not the defaults: ${JSON.stringify(molesSettings)}`)
  }
  if (JSON.stringify(molesSettings.voteAfter) !== JSON.stringify(['street', 'focus']) || molesSettings.voteSeconds !== 30 ||
    molesSettings.accusationPoints !== 1000 || molesSettings.missionPoints !== 500 || molesSettings.missionGoal !== 2) {
    throw new Error(`Part 2 settings are not the defaults: ${JSON.stringify(molesSettings)}`)
  }
  for (const [label, change] of [
    ['an unknown accusation game', (config) => { config.moles.accusationBefore = 'nope' }],
    ['the quiz as accusation game', (config) => { config.moles.accusationBefore = 'quiz' }],
    ['an accusation game that is not in the show order', (config) => { config.sequence = config.sequence.filter((segment) => segment !== 'switch'); config.moles.accusationBefore = 'switch' }],
    ['a negative contract amount', (config) => { config.moles.contractPoints = -5 }],
    ['a fractional bonus', (config) => { config.moles.bonusPoints = 12.5 }],
    ['a Blackout of zero seconds', (config) => { config.moles.blackoutSeconds = 0 }],
    ['a non boolean moles switch', (config) => { config.moles.enabled = 'oui' }],
    ['a vote game twice', (config) => { config.moles.voteAfter = ['street', 'street'] }],
    ['the quiz as a vote game', (config) => { config.moles.voteAfter = ['quiz'] }],
    ['an unknown vote game', (config) => { config.moles.voteAfter = ['nope'] }],
    ['a vote game that is not before the accusation game', (config) => { config.moles.voteAfter = ['fm'] }],
    ['a vote game that is not a list', (config) => { config.moles.voteAfter = 'street' }],
    ['a vote of five seconds', (config) => { config.moles.voteSeconds = 5 }],
    ['a vote of two minutes and a second', (config) => { config.moles.voteSeconds = 121 }],
    ['a negative accusation amount', (config) => { config.moles.accusationPoints = -1 }],
    ['a mission worth more than the accusation', (config) => { config.moles.missionPoints = config.moles.accusationPoints + 1 }],
    ['a mission goal of zero', (config) => { config.moles.missionGoal = 0 }],
    ['a mission goal of six', (config) => { config.moles.missionGoal = 6 }],
  ]) {
    const bad = structuredClone(savedConfig.config)
    change(bad)
    const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: savedConfig.config.revision })
    if (refused.ok) throw new Error(`The admin accepted ${label}`)
  }
  passed('end of the night: settings in the public settings, validated')
  passed('heist theme: labels and beats in the public settings, validated')

  // Sound settings: the config sets the live starting values, the host changes them live,
  // and bad values are refused at the server.
  await waitFor(
    () => state.settings.sound.tickFrom === 6 &&
      state.settings.sound.ambienceUrl === uploadedAudio.path &&
      state.settings.sound.ambienceVolume === 0.3 &&
      state.sound.muted === true &&
      state.sound.volume === 0.5,
    'sound settings applied from the config',
  )
  host.emit('host:set-sound-muted', 'oui')
  host.emit('host:set-sound-muted', 1)
  host.emit('host:set-sound-volume', 1.5)
  host.emit('host:set-sound-volume', -0.1)
  host.emit('host:set-sound-volume', '0.3')
  host.emit('host:set-sound-volume', Number.NaN)
  await sleep(150)
  if (state.sound.muted !== true || state.sound.volume !== 0.5) {
    throw new Error('Invalid live sound values were accepted')
  }
  host.emit('host:set-sound-muted', false)
  host.emit('host:set-sound-volume', 0.35)
  await waitFor(() => state.sound.muted === false && state.sound.volume === 0.35, 'live sound change')
  const badSound = structuredClone(savedConfig.config)
  badSound.sound.volume = 2
  const refusedSound = await acknowledge(admin, 'admin:save-config', {
    config: badSound,
    expectedRevision: savedConfig.config.revision,
  })
  if (refusedSound.ok) throw new Error('An out-of-range sound volume was accepted')
  const badAmbience = structuredClone(savedConfig.config)
  badAmbience.sound.ambienceUrl = '/vice-fm/does-not-exist.mp3'
  const refusedAmbience = await acknowledge(admin, 'admin:save-config', {
    config: badAmbience,
    expectedRevision: savedConfig.config.revision,
  })
  if (refusedAmbience.ok) throw new Error('A missing ambience file was accepted')
  passed('sound settings: config defaults, live mute and volume, validation')
  const blockedImageDelete = await acknowledge(
    admin,
    'admin:delete-media',
    uploadedImage.path,
  )
  const blockedProductImageDelete = await acknowledge(
    admin,
    'admin:delete-media',
    uploadedProductImage.path,
  )
  const blockedAudioDelete = await acknowledge(
    admin,
    'admin:delete-media',
    uploadedAudio.path,
  )
  if (blockedImageDelete.ok || blockedProductImageDelete.ok || blockedAudioDelete.ok) {
    throw new Error('Referenced media deletion was not blocked')
  }
  const history = await acknowledgeOnly(admin, 'admin:get-history')
  if (!history.ok || !history.backups.some((backup) => backup.revision === 1)) {
    throw new Error('Admin configuration history failed')
  }
  const originalBackup = history.backups.find((backup) => backup.revision === 1)
  const restoredConfig = await acknowledge(admin, 'admin:restore-config', {
    backupId: originalBackup.id,
    expectedRevision: savedConfig.config.revision,
  })
  if (!restoredConfig.ok) throw new Error('Admin config restore failed')
  await waitFor(
    () => state.settings.teams.pink.name === 'VICE' &&
      state.settings.buzzer.points === 100 &&
      state.settings.gameNames.quiz === 'Vice Quiz' &&
      state.settings.gameNames.emoji === 'Emoji Gang' &&
      state.quiz.durationMs === 20_000 &&
      state.quiz.totalQuestions === baseQuizQuestionCount &&
      state.emojiGang.totalClues === 2 &&
      state.emojiGang.awardPoints === 50 &&
      state.emojiGang.deductPoints === 25 &&
      state.streetScramble.totalRounds === 2 &&
      state.vicePrice.totalRounds === 6 &&
      state.barOuPasBar.totalRounds === 12 &&
      state.mostWanted.totalRounds === 8 &&
      state.focus.totalRounds === 2 &&
      state.safeCracker.lockoutMs === 5_000 &&
      state.dyePack.penalty === 250 &&
      state.alibi.matchPoints === 150 &&
      state.buyIn.durationMs === 30_000 &&
      state.settings.gameNames.switch === 'The Switch' &&
      state.theSwitch.durationMs === 20_000 &&
      state.viceFm.totalRounds === 10,
    'admin config reset applied',
  )
  const deletedImage = await acknowledge(admin, 'admin:delete-media', uploadedImage.path)
  const deletedProductImage = await acknowledge(
    admin,
    'admin:delete-media',
    uploadedProductImage.path,
  )
  const deletedAudio = await acknowledge(admin, 'admin:delete-media', uploadedAudio.path)
  if (!deletedImage.ok || !deletedProductImage.ok || !deletedAudio.ok) {
    throw new Error('Imported media cleanup failed')
  }
  passed('admin save, media, history, order, and restore')

  // Rehearse the full flows: every game plays as a full game, not as a mini event.
  const fullRunConfig = structuredClone(restoredConfig.config)
  fullRunConfig.raids.enabled = false
  for (const key of miniGameKeys) fullRunConfig.games[key].mini = false
  fullRunConfig.sequence = [...fullOrder]
  // Dark from The Switch, so The Switch, Vice FM and the first finale steps are all dark.
  fullRunConfig.ending.darkFrom = 'switch'
  // The long scripted show is deterministic: no mole moves money in it. The moles have their own show at the end.
  fullRunConfig.moles.enabled = false
  // Side jobs have their own show further down too.
  fullRunConfig.sideJobs.enabled = false
  const savedFullRun = await acknowledge(admin, 'admin:save-config', {
    config: fullRunConfig,
    expectedRevision: restoredConfig.config.revision,
  })
  if (!savedFullRun.ok) throw new Error(`Full-run config save failed: ${savedFullRun.errors.join(' ')}`)
  await waitFor(
    () => state.streetScramble.totalRounds === 10 && state.focus.totalRounds === 8 && state.settings.miniSegments.length === 0,
    'full-run config applied',
  )

  const players = []
  const playerIds = []
  const playerSessions = []
  const playerStates = new Map()
  const playerSecrets = new Map()
  const playerSwitchBags = new Map()
  const playerSafeClues = new Map()
  const playerBuyInBets = new Map()

  for (let index = 0; index < 8; index += 1) {
    const socket = io(playerUrl)
    socket.on('room:state', (next) => { playerStates.set(index, next) })
    track(socket)
    socket.on('player:heist-secret', (secret) => { playerSecrets.set(index, secret) })
    socket.on('player:switch-bag', (bag) => { playerSwitchBags.set(index, bag) })
    socket.on('player:safe-clues', (clues) => { playerSafeClues.set(index, clues) })
    socket.on('player:buyin-bet', (amount) => { playerBuyInBets.set(index, amount) })
    sockets.push(socket)
    await waitFor(() => socket.connected, `player ${index + 1} connect`)
    const joined = await acknowledge(socket, 'player:join', {
      roomCode: 'VICE27',
      nickname: `Joueur ${index + 1}`,
      avatar: 'sunset',
    })
    if (!joined.ok) throw new Error(joined.error)
    players.push(socket)
    playerIds.push(joined.playerId)
    playerSessions.push(joined)

    if (index === 0) {
      await waitFor(() => state.players.length === 1, 'single player')
      host.emit('host:quiz-start')
      await waitFor(() => state.quiz.status === 'transition', 'single-player quiz transition')
      await waitFor(() => state.quiz.status === 'question', 'single-player quiz start')
      const answer = await acknowledge(socket, 'player:quiz-answer', 0)
      if (!answer.ok) throw new Error(answer.error)
      await waitFor(() => state.quiz.status === 'reveal', 'single-player auto reveal')
      host.emit('host:quiz-reset')
      await waitFor(
        () => state.quiz.status === 'idle' && state.roomOpen,
        'single-player quiz reset',
      )
      passed('quiz starts and advances with one connected player')
    }
  }
  await waitFor(() => state.players.length === 8, 'eight players')
  passed('eight players joined')

  for (const segment of state.settings.sequence.slice(1)) {
    host.emit('host:test-select-segment', segment)
    await waitFor(
      () => state.showFlow.currentSegment === segment && state.quiz.status === 'teams',
      `test picker ${segment}`,
    )
    if (!state.players.every((player) => player.team)) {
      throw new Error(`Test picker did not prepare teams for ${segment}`)
    }
    if (segment.startsWith('emoji-') && `emoji-${state.emojiGang.topic}` !== segment) {
      throw new Error(`Test picker loaded the wrong Emoji Gang topic for ${segment}`)
    }
  }
  host.emit('host:test-select-segment', 'unknown-game')
  await sleep(50)
  if (state.showFlow.currentSegment !== state.settings.sequence.at(-1) || state.showFlow.finished) {
    throw new Error('Test picker accepted an unknown game')
  }
  host.emit('host:test-select-segment', 'finale')
  await waitFor(
    () => state.showFlow.finished && state.finale.status === 'ready' && state.quiz.status === 'teams',
    'test picker loads the final verdict',
  )
  if (!state.players.every((player) => player.team) || state.finale.winnerTeam !== null) {
    throw new Error('Test picker did not prepare the final verdict')
  }
  host.emit('host:fm-start')
  host.emit('host:quiz-start')
  await sleep(100)
  if (state.viceFm.status !== 'idle' || state.quiz.status !== 'teams') {
    throw new Error('A game started after the show was finished')
  }
  // Loaded from the picker there is no data: no numbers step. Side jobs are off for this deterministic
  // run (their own show is further down). The ledger is dark, so the take comes before the winner.
  if (JSON.stringify(state.finale.steps) !== JSON.stringify(['ready', 'take', 'winner'])) {
    throw new Error(`Picker finale steps: ${state.finale.steps.join(', ')}`)
  }
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'take' && !state.ledger.dark, 'picker finale take')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'winner' && state.finale.winnerTeam === 'tie', 'picker final verdict reveal')
  host.emit('host:finale-next')
  await sleep(50)
  if (state.finale.status !== 'winner') throw new Error('The finale moved past its last step')
  host.emit('host:test-select-segment', 'quiz')
  await waitFor(
    () => state.showFlow.currentSegment === 'quiz' &&
      state.quiz.status === 'idle' &&
      state.players.every((player) => player.team === null),
    'test picker returns to quiz',
  )
  passed('test mode can load every game directly')

  host.emit('host:quiz-start')
  await waitFor(() => state.quiz.status === 'transition', 'quiz opening transition')
  for (let index = 0; index < state.quiz.totalQuestions; index += 1) {
    await waitFor(
      () => state.quiz.status === 'question' && state.quiz.questionIndex === index,
      `quiz ${index + 1}`,
    )
    if (index === 0) {
      const hiddenAnswer = await acknowledge(players[0], 'player:quiz-answer', 0)
      if (!hiddenAnswer.ok || 'correct' in hiddenAnswer) {
        throw new Error('Quiz answer leaked correctness before reveal')
      }
      await waitFor(() => state.quiz.answerCount === 1, 'hidden quiz answer')
      if (state.quiz.status !== 'question' || state.quiz.correctIndex !== null) {
        throw new Error('Quiz revealed before every player answered')
      }
    }
    host.emit('host:quiz-reveal')
    await waitFor(() => state.quiz.status === 'reveal', `quiz reveal ${index + 1}`)
    if (index === state.quiz.totalQuestions - 1) {
      host.emit('host:quiz-show-leaderboard')
    } else {
      host.emit('host:quiz-next')
      await waitFor(
        () => state.quiz.status === 'transition' && state.quiz.questionIndex === index + 1,
        `quiz transition ${index + 2}`,
      )
    }
  }
  await waitFor(() => state.quiz.status === 'leaderboard', 'quiz leaderboard')
  host.emit('host:quiz-form-teams')
  await waitFor(() => state.quiz.status === 'teams', 'teams')
  // With the moles switched off nobody gets a role, and the host console says why.
  if (state.moles.inPlay || !state.moles.reason?.includes('désactivées') || screenState.moles.inPlay || playerStates.get(0).moles.inPlay) {
    throw new Error('Moles were dealt while the feature was off')
  }
  passed('Vice Quiz and team split')

  host.emit('host:buzzer-open')
  await waitFor(() => state.buzzer.status === 'open', 'buzzer open')
  const firstBuzz = await acknowledgeOnly(players[0], 'player:buzzer-buzz')
  if (!firstBuzz.ok) throw new Error('First buzzer press failed')
  await waitFor(
    () => state.buzzer.status === 'buzzed' && state.buzzer.buzzedPlayerId === playerIds[0],
    'first buzzer lock',
  )
  const lateBuzz = await acknowledgeOnly(players[1], 'player:buzzer-buzz')
  if (lateBuzz.ok) throw new Error('Buzzer accepted a late player')
  host.emit('host:buzzer-wrong')
  await waitFor(
    () => state.buzzer.status === 'open' && state.buzzer.lockedPlayerIds.includes(playerIds[0]),
    'wrong buzzer answer reopens',
  )
  const lockedBuzz = await acknowledgeOnly(players[0], 'player:buzzer-buzz')
  if (lockedBuzz.ok) throw new Error('Buzzer accepted a locked player')
  const secondBuzz = await acknowledgeOnly(players[1], 'player:buzzer-buzz')
  if (!secondBuzz.ok) throw new Error('Second buzzer press failed')
  await waitFor(() => state.buzzer.buzzedPlayerId === playerIds[1], 'second buzzer lock')
  const winningPlayer = state.players.find((player) => player.id === playerIds[1])
  const scoreBeforeBuzzer = winningPlayer?.teamScore ?? 0
  host.emit('host:buzzer-correct')
  await waitFor(
    () => state.buzzer.status === 'correct' &&
      state.buzzer.winnerPlayerId === playerIds[1] &&
      state.players.find((player) => player.id === playerIds[1])?.teamScore === scoreBeforeBuzzer + 100 &&
      screenState?.buzzer.winnerPlayerId === playerIds[1],
    'buzzer correct result, scoring, and TV sync',
  )
  host.emit('host:buzzer-close')
  await waitFor(() => state.buzzer.status === 'idle', 'buzzer close')
  passed('host-activated buzzer lock, retry, scoring, and TV sync')

  const crewScore = (team) => state.players
    .filter((player) => player.team === team)
    .reduce((total, player) => total + player.teamScore, 0)
  const crewIndexes = (team) => state.players
    .map((player) => (player.team === team ? playerIds.indexOf(player.id) : -1))
    .filter((index) => index >= 0)

  // While dark, neither the TV nor a phone can add the state up to the real crew totals.
  const sumFor = (view, team) => view.players
    .filter((player) => player.team === team)
    .reduce((total, player) => total + player.teamScore, 0)
  function assertDark(label) {
    const real = { pink: crewScore('pink'), cyan: crewScore('cyan') }
    if (real.pink <= 0 && real.cyan <= 0) throw new Error(`${label}: no money to hide, the check proves nothing`)
    const views = [['TV', screenState], ['phone 1', playerStates.get(0)], ['phone 5', playerStates.get(4)]]
    for (const [name, view] of views) {
      if (!view?.ledger.dark) throw new Error(`${label}: the ledger is not dark for the ${name}`)
      if (sumFor(view, 'pink') === real.pink || sumFor(view, 'cyan') === real.cyan) {
        throw new Error(`${label}: the ${name} state adds up to a real crew total`)
      }
      if (view.finale.numbers.length > 0 && view.finale.status !== 'numbers') throw new Error(`${label}: night tiles reached the ${name} too early`)
    }
    if (!state.ledger.dark || sumFor(state, 'pink') !== real.pink) throw new Error(`${label}: the host lost the real totals`)
  }
  function assertRevealed(label) {
    const real = { pink: crewScore('pink'), cyan: crewScore('cyan') }
    for (const [name, view] of [['TV', screenState], ['phone 1', playerStates.get(0)]]) {
      if (view.ledger.dark || sumFor(view, 'pink') !== real.pink || sumFor(view, 'cyan') !== real.cyan) {
        throw new Error(`${label}: the ${name} does not show the real totals`)
      }
    }
  }

  async function playEmoji(topic) {
    host.emit('host:emoji-start', topic)
    for (let index = 0; index < 2; index += 1) {
      await waitFor(
        () => state.emojiGang.status === 'clue' && state.emojiGang.clueIndex === index,
        `${topic} clue ${index + 1}`,
        10_000,
      )
      if (index === 0) {
        const typedAnswer = await acknowledge(players[0], 'player:emoji-answer', 'test')
        if (typedAnswer.ok) throw new Error('Emoji Gang still accepted typed answers')
      }
      host.emit('host:emoji-open-buzzer')
      await waitFor(
        () => state.buzzer.context === 'emoji' && state.buzzer.status === 'open',
        `${topic} buzzer open ${index + 1}`,
      )
      const firstPlayerIndex = index === 0 ? 0 : 3
      const firstBuzz = await acknowledgeOnly(players[firstPlayerIndex], 'player:buzzer-buzz')
      if (!firstBuzz.ok) throw new Error('Emoji Gang buzzer failed')
      await waitFor(
        () => state.buzzer.status === 'buzzed' &&
          state.buzzer.buzzedPlayerId === playerIds[firstPlayerIndex],
        `${topic} first buzz ${index + 1}`,
      )
      if (index === 0) {
        const retryScore = state.players.find((player) => player.id === playerIds[0])?.teamScore
        host.emit('host:emoji-retry')
        await waitFor(
          () => state.buzzer.status === 'open' &&
            state.buzzer.lockedPlayerIds.includes(playerIds[0]),
          `${topic} no-penalty retry`,
        )
        if (state.players.find((player) => player.id === playerIds[0])?.teamScore !== retryScore) {
          throw new Error('Emoji Gang retry changed the score')
        }
        const deductedBefore = state.players.find((player) => player.id === playerIds[1])?.teamScore ?? 0
        const secondBuzz = await acknowledgeOnly(players[1], 'player:buzzer-buzz')
        if (!secondBuzz.ok) throw new Error('Emoji Gang second buzz failed')
        await waitFor(() => state.buzzer.buzzedPlayerId === playerIds[1], `${topic} second buzz`)
        host.emit('host:emoji-deduct')
        await waitFor(
          () => state.buzzer.status === 'open' &&
            state.players.find((player) => player.id === playerIds[1])?.teamScore === deductedBefore - 25,
          `${topic} deduction and reopen`,
        )
        const winnerBefore = state.players.find((player) => player.id === playerIds[2])?.teamScore ?? 0
        const winningBuzz = await acknowledgeOnly(players[2], 'player:buzzer-buzz')
        if (!winningBuzz.ok) throw new Error('Emoji Gang winning buzz failed')
        await waitFor(() => state.buzzer.buzzedPlayerId === playerIds[2], `${topic} winning buzz`)
        host.emit('host:emoji-award')
        await waitFor(
          () => state.emojiGang.status === 'reveal' &&
            state.buzzer.status === 'idle' &&
            state.players.find((player) => player.id === playerIds[2])?.teamScore === winnerBefore + 50,
          `${topic} award and reveal`,
        )
      } else {
        host.emit('host:emoji-award')
        await waitFor(
          () => state.emojiGang.status === 'reveal' && state.buzzer.status === 'idle',
          `${topic} reveal ${index + 1}`,
        )
      }
      host.emit(index === 1 ? 'host:emoji-scoreboard' : 'host:emoji-next')
    }
    await waitFor(() => state.emojiGang.status === 'scoreboard', `${topic} scoreboard`)
    host.emit('host:emoji-finish')
    await waitFor(() => state.emojiGang.status === 'idle', `${topic} finish`)
  }

  await playEmoji('films')

  const streetExpected = loadedConfig.config.games.street.rounds
  host.emit('host:street-start')
  for (let index = 0; index < 10; index += 1) {
    await waitFor(
      () => state.streetScramble.status === 'round' && state.streetScramble.roundIndex === index,
      `street ${index + 1}`,
      10_000,
    )
    if (state.streetScramble.startedAt === null) throw new Error('Street Scramble clock did not start with the word')
    const word = streetExpected[index].answer
    if (state.streetScramble.expectedAnswer !== word) throw new Error('Street Scramble host cannot see the word')
    for (const visible of [screenState, ...playerStates.values()]) {
      if (visible.streetScramble.expectedAnswer !== null || JSON.stringify(visible.streetScramble).toLowerCase().includes(word.toLowerCase())) {
        throw new Error('Street Scramble word reached the TV or a phone before the reveal')
      }
    }
    if (index === 0) {
      const typed = await acknowledge(players[0], 'player:street-answer', word).then(() => 'answered', () => 'ignored')
      if (typed !== 'ignored') throw new Error('Street Scramble still accepted typed answers')
      const firstBuzz = await acknowledgeOnly(players[0], 'player:street-buzz')
      if (!firstBuzz.ok) throw new Error('Street Scramble first buzz failed')
      await waitFor(() => state.streetScramble.status === 'buzzed' && state.streetScramble.buzzedPlayerId === playerIds[0], 'street first buzz')
      if (state.streetScramble.startedAt !== null) throw new Error('Street Scramble clock kept running after a buzz')
      const lateBuzz = await acknowledgeOnly(players[1], 'player:street-buzz')
      if (lateBuzz.ok) throw new Error('Street Scramble accepted a second buzz')
      host.emit('host:street-wrong')
      await waitFor(() => state.streetScramble.status === 'round' && state.streetScramble.lockedPlayerIds.includes(playerIds[0]), 'street wrong answer lock')
      if (state.streetScramble.startedAt === null || state.streetScramble.durationMs !== state.streetScramble.remainingMs) {
        throw new Error('Street Scramble clock did not resume after a wrong answer')
      }
      const lockedBuzz = await acknowledgeOnly(players[0], 'player:street-buzz')
      if (lockedBuzz.ok) throw new Error('Street Scramble accepted a locked player')
      const secondBuzz = await acknowledgeOnly(players[1], 'player:street-buzz')
      if (!secondBuzz.ok) throw new Error('Street Scramble second buzz failed')
      await waitFor(() => state.streetScramble.status === 'buzzed' && state.streetScramble.buzzedPlayerId === playerIds[1], 'street second buzz')
      const crew = state.players.find((player) => player.id === playerIds[1]).team
      const crewBefore = crewScore(crew)
      host.emit('host:street-correct')
      await waitFor(() => state.streetScramble.status === 'reveal', 'street correct reveal')
      const awarded = state.streetScramble.pointsAwarded
      if (state.streetScramble.correctPlayerId !== playerIds[1] || awarded <= 50 || awarded > 100 || crewScore(crew) !== crewBefore + awarded) {
        throw new Error('Street Scramble scoring or time bonus failed')
      }
      if (screenState.streetScramble.revealedAnswer !== word) throw new Error('Street Scramble reveal did not reach the TV')
    } else if (index === 1) {
      // Everyone gets it wrong: the word reveals by itself.
      for (let playerIndex = 0; playerIndex < players.length; playerIndex += 1) {
        const buzz = await acknowledgeOnly(players[playerIndex], 'player:street-buzz')
        if (!buzz.ok) throw new Error('Street Scramble buzz failed during the lock-out round')
        await waitFor(() => state.streetScramble.status === 'buzzed', `street buzz ${playerIndex + 1}`)
        host.emit('host:street-wrong')
      }
      await waitFor(() => state.streetScramble.status === 'reveal' && state.streetScramble.correctPlayerId === null, 'street everyone locked reveals')
    } else {
      host.emit('host:street-reveal')
    }
    await waitFor(() => state.streetScramble.status === 'reveal', `street reveal ${index + 1}`)
    host.emit(index === 9 ? 'host:street-scoreboard' : 'host:street-next')
  }
  await waitFor(() => state.streetScramble.status === 'scoreboard', 'street scoreboard')
  host.emit('host:street-finish')
  await waitFor(() => state.streetScramble.completed, 'street finish')
  passed('Street Scramble')

  await playEmoji('places')

  host.emit('host:price-start')
  for (let index = 0; index < 6; index += 1) {
    await waitFor(
      () => state.vicePrice.status === 'round' && state.vicePrice.roundIndex === index,
      `price ${index + 1}`,
      10_000,
    )
    await Promise.all(
      players.map((socket) => acknowledge(socket, 'player:price-guess', '1')),
    )
    await waitFor(
      () => state.vicePrice.status === 'reveal',
      `price reveal ${index + 1}`,
    )
    host.emit(index === 5 ? 'host:price-scoreboard' : 'host:price-next')
  }
  await waitFor(() => state.vicePrice.status === 'scoreboard', 'price scoreboard')
  host.emit('host:price-finish')
  await waitFor(() => state.vicePrice.completed, 'price finish')
  passed('Vice Price')

  const barChoices = [
    'bar',
    'pas-bar',
    'pas-bar',
    'bar',
    'bar',
    'pas-bar',
    'bar',
    'pas-bar',
    'bar',
    'pas-bar',
    'pas-bar',
    'bar',
  ]
  host.emit('host:bar-start')
  for (let roundIndex = 0; roundIndex < barChoices.length; roundIndex += 1) {
    await waitFor(
      () => state.barOuPasBar.status === 'round' && state.barOuPasBar.roundIndex === roundIndex,
      `bar ${roundIndex + 1}`,
      10_000,
    )
    if (state.barOuPasBar.revealedVerdict || state.barOuPasBar.revealedSource) {
      throw new Error('Bar ou pas Bar verdict leaked')
    }
    await Promise.all(
      players.map((socket) => acknowledge(socket, 'player:bar-vote', barChoices[roundIndex])),
    )
    await waitFor(() => state.barOuPasBar.status === 'reveal', `bar reveal ${roundIndex + 1}`)
    if (!state.barOuPasBar.results.every((result) => result.points >= 50)) {
      throw new Error('Bar ou pas Bar scoring failed')
    }
    host.emit(roundIndex === barChoices.length - 1 ? 'host:bar-scoreboard' : 'host:bar-next')
  }
  await waitFor(() => state.barOuPasBar.status === 'scoreboard', 'bar scoreboard')
  host.emit('host:bar-finish')
  await waitFor(() => state.barOuPasBar.completed, 'bar finish')
  passed('Bar ou pas Bar')

  await playEmoji('people')

  host.emit('host:wanted-start')
  for (let index = 0; index < 8; index += 1) {
    await waitFor(
      () => state.mostWanted.status === 'round' && state.mostWanted.roundIndex === index,
      `wanted ${index + 1}`,
      10_000,
    )
    await Promise.all(players.map((socket, playerIndex) => acknowledge(
      socket,
      'player:wanted-answer',
      index === 0 && playerIndex === 0 ? 'Beyoncé' : 'x',
    )))
    await waitFor(
      () => state.mostWanted.status === 'reveal',
      `wanted reveal ${index + 1}`,
    )
    if (index === 0) {
      if (!state.mostWanted.results.some((result) => result.points > 0)) {
        throw new Error('Most Wanted scoring failed')
      }
      if (!state.mostWanted.revealedImage?.includes('1-original.jpg')) {
        throw new Error('Most Wanted reveal image failed')
      }
    }
    host.emit(index === 7 ? 'host:wanted-scoreboard' : 'host:wanted-next')
  }
  await waitFor(() => state.mostWanted.status === 'scoreboard', 'wanted scoreboard')
  host.emit('host:wanted-finish')
  await waitFor(
    () => state.mostWanted.completed && state.showFlow.currentSegment === 'focus',
    'wanted finish',
  )
  passed('Most Wanted')

  host.emit('host:focus-start')
  for (let roundIndex = 0; roundIndex < 8; roundIndex += 1) {
    await waitFor(
      () => state.focus.status === 'round' && state.focus.roundIndex === roundIndex,
      `focus ${roundIndex + 1}`,
      10_000,
    )
    if (!state.focus.expectedAnswer || screenState?.focus.expectedAnswer !== null) {
      throw new Error('Vice Focus host answer privacy failed')
    }
    if (roundIndex === 0) {
      const wrongBuzz = await acknowledgeOnly(players[0], 'player:focus-buzz')
      if (!wrongBuzz.ok) throw new Error('Vice Focus first buzz failed')
      await waitFor(() => state.focus.status === 'buzzed', 'focus first buzz')
      host.emit('host:focus-wrong')
      await waitFor(
        () => state.focus.status === 'round' && state.focus.lockedPlayerIds.includes(playerIds[0]),
        'focus wrong answer lock',
      )
      const correctBuzz = await acknowledgeOnly(players[1], 'player:focus-buzz')
      if (!correctBuzz.ok) throw new Error('Vice Focus second buzz failed')
      await waitFor(() => state.focus.status === 'buzzed', 'focus second buzz')
      host.emit('host:focus-correct')
      await waitFor(() => state.focus.status === 'reveal', 'focus correct reveal')
      if (state.focus.correctPlayerId !== playerIds[1] || state.focus.pointsAwarded <= 100) {
        throw new Error('Vice Focus scoring failed')
      }
    } else {
      host.emit('host:focus-reveal')
      await waitFor(() => state.focus.status === 'reveal', `focus reveal ${roundIndex + 1}`)
    }
    host.emit(roundIndex === 7 ? 'host:focus-scoreboard' : 'host:focus-next')
  }
  await waitFor(() => state.focus.status === 'scoreboard', 'focus scoreboard')
  host.emit('host:focus-finish')
  await waitFor(
    () => state.focus.completed && state.emojiGang.topic === 'songs',
    'focus finish',
  )
  passed('Vice Focus buzz, judging, and privacy')

  await playEmoji('songs')

  const scoreBeforeBuyIn = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  host.emit('host:buyin-start')
  await waitFor(() => state.buyIn.status === 'betting', 'buyin betting')
  if (state.buyIn.target !== 'The Heist' || state.buyIn.durationMs !== 30_000) throw new Error('Buy-In target or duration is wrong')
  const bankerIndex = {
    pink: playerIds.indexOf(state.buyIn.bankerIds.pink),
    cyan: playerIds.indexOf(state.buyIn.bankerIds.cyan),
  }
  for (const team of ['pink', 'cyan']) {
    if (state.players.find((player) => player.id === playerIds[bankerIndex[team]])?.team !== team) {
      throw new Error('Buy-In banker is not in their own crew')
    }
    if (state.buyIn.caps[team] !== Math.max(0, Math.min(Math.floor(scoreBeforeBuyIn[team] / 250) * 250, 1_000))) {
      throw new Error('Buy-In cap is wrong')
    }
  }
  const pinkBet = Math.min(state.buyIn.caps.pink, 500)
  const cyanBet = Math.min(state.buyIn.caps.cyan, 250)
  if (pinkBet <= cyanBet) throw new Error('Buy-In test needs distinct bets')
  const teammate = crewIndexes('pink').find((index) => index !== bankerIndex.pink)
  const refusals = [
    await acknowledge(players[teammate], 'player:buyin-bet', pinkBet),
    await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', state.buyIn.caps.cyan + 250),
    await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', 125),
    await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', -250),
    await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', 250.5),
    await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', '250'),
  ]
  if (refusals.some((result) => result.ok)) throw new Error('Buy-In accepted an invalid bet or a non-banker')
  const sealedPink = await acknowledge(players[bankerIndex.pink], 'player:buyin-bet', pinkBet)
  if (!sealedPink.ok) throw new Error('Buy-In banker bet refused')
  await waitFor(() => state.buyIn.sealed.pink && !state.buyIn.sealed.cyan, 'buyin pink sealed')
  const rebet = await acknowledge(players[bankerIndex.pink], 'player:buyin-bet', 0)
  if (rebet.ok) throw new Error('Buy-In bet changed after sealing')
  for (const visible of [state, screenState, ...playerStates.values()]) {
    if (/"bets?"/.test(JSON.stringify(visible.buyIn)) || visible.buyIn.payout !== null) {
      throw new Error('Buy-In bet leaked before the payout')
    }
  }
  await waitFor(() => playerBuyInBets.get(bankerIndex.pink) === pinkBet, 'buyin banker private amount')
  if (players.some((_socket, index) => index !== bankerIndex.pink && typeof playerBuyInBets.get(index) === 'number')) {
    throw new Error('Buy-In amount reached another player')
  }
  const sealedCyan = await acknowledge(players[bankerIndex.cyan], 'player:buyin-bet', cyanBet)
  if (!sealedCyan.ok) throw new Error('Cyan banker bet refused')
  await waitFor(() => state.buyIn.status === 'sealed', 'buyin closes when both sealed')
  const baselineBeforeContinue = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  host.emit('host:buyin-continue')
  await waitFor(() => state.buyIn.status === 'pending' && state.showFlow.currentSegment === 'heist', 'buyin continue')
  // Pink scores 100 extra before The Heist, so pink gains more in the target game.
  host.emit('host:buzzer-open')
  await waitFor(() => state.buzzer.status === 'open', 'buyin buzzer open')
  const pinkBuzz = await acknowledgeOnly(players[crewIndexes('pink')[0]], 'player:buzzer-buzz')
  if (!pinkBuzz.ok) throw new Error('Buzz during pending Buy-In failed')
  await waitFor(() => state.buzzer.status === 'buzzed', 'buyin buzzer buzzed')
  host.emit('host:buzzer-correct')
  await waitFor(() => state.buzzer.status === 'correct', 'buyin buzzer correct')
  host.emit('host:buzzer-close')
  await waitFor(() => state.buzzer.status === 'idle', 'buyin buzzer close')
  passed('The Buy-In betting rules and secrecy')

  host.emit('host:heist-start')
  for (let turnIndex = 0; turnIndex < 4; turnIndex += 1) {
    await waitFor(
      () => state.theHeist.status === 'setup' && state.theHeist.turnIndex === turnIndex,
      `heist setup ${turnIndex + 1}`,
      10_000,
    )
    const clueGiverIndex = playerIds.indexOf(state.theHeist.clueGiverId)
    if (clueGiverIndex < 0) throw new Error('Heist clue giver missing')
    if (crewTotalLabel(state) !== 'Heist Fund') throw new Error(`Totals label before The Heist ends: ${crewTotalLabel(state)}`)
    host.emit('host:heist-start-turn')
    await waitFor(() => state.theHeist.status === 'turn', `heist turn ${turnIndex + 1}`)
    await waitFor(
      () => typeof playerSecrets.get(clueGiverIndex) === 'string',
      `heist secret ${turnIndex + 1}`,
    )

    const publicHeist = playerStates.get((clueGiverIndex + 1) % players.length)?.theHeist
    if (publicHeist?.secretWord !== null) throw new Error('Heist secret leaked publicly')
    if (screenState?.theHeist.secretWord !== null) throw new Error('Heist secret leaked to TV')
    if (typeof state.theHeist.secretWord !== 'string') throw new Error('Host missed Heist secret')

    if (turnIndex === 0) {
      players[clueGiverIndex].disconnect()
      const replacement = io(playerUrl)
      replacement.on('room:state', (next) => { playerStates.set(clueGiverIndex, next) })
      track(replacement)
      replacement.on('player:heist-secret', (secret) => {
        playerSecrets.set(clueGiverIndex, secret)
      })
      replacement.on('player:switch-bag', (bag) => {
        playerSwitchBags.set(clueGiverIndex, bag)
      })
      replacement.on('player:safe-clues', (clues) => {
        playerSafeClues.set(clueGiverIndex, clues)
      })
      sockets.push(replacement)
      await waitFor(() => replacement.connected, 'heist reconnect socket')
      const session = playerSessions[clueGiverIndex]
      const rejoined = await acknowledge(replacement, 'player:join', {
        roomCode: 'VICE27',
        nickname: `Joueur ${clueGiverIndex + 1}`,
        avatar: 'sunset',
        playerId: session.playerId,
        resumeToken: session.resumeToken,
      })
      if (!rejoined.ok || typeof rejoined.currentHeistSecret !== 'string') {
        throw new Error('Heist secret reconnect failed')
      }
      players[clueGiverIndex] = replacement
    }

    for (let wordIndex = 0; wordIndex < 10; wordIndex += 1) {
      host.emit(wordIndex === 8 ? 'host:heist-pass' : 'host:heist-correct')
      if (wordIndex < 9) {
        await waitFor(
          () => state.theHeist.wordIndex === wordIndex + 1,
          `heist word ${turnIndex + 1}.${wordIndex + 2}`,
        )
      }
    }
    await waitFor(
      () => state.theHeist.status === 'summary',
      `heist summary ${turnIndex + 1}`,
    )
    if (state.theHeist.correctCount !== 9 || state.theHeist.passedCount !== 1) {
      throw new Error('Heist scoring failed')
    }
    host.emit('host:heist-next')
  }
  await waitFor(() => state.theHeist.status === 'scoreboard', 'heist scoreboard')
  host.emit('host:heist-finish')
  await waitFor(() => state.theHeist.completed, 'heist completed')
  if (crewTotalLabel(state) !== 'Final Take') throw new Error(`Totals label after The Heist: ${crewTotalLabel(state)}`)
  await waitFor(
    () => state.theHeist.completed && state.showFlow.currentSegment === 'safe',
    'heist finish',
  )
  await waitFor(() => state.buyIn.status === 'payout', 'buyin payout')
  const payout = state.buyIn.payout
  const finalScores = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  if (payout.winner !== 'pink' || payout.pink.delta !== pinkBet || payout.cyan.delta !== -cyanBet ||
    payout.pink.bet !== pinkBet || payout.cyan.bet !== cyanBet ||
    payout.pink.gain - payout.cyan.gain !== 100 ||
    payout.pink.gain !== finalScores.pink - payout.pink.delta - baselineBeforeContinue.pink ||
    payout.cyan.gain !== finalScores.cyan - payout.cyan.delta - baselineBeforeContinue.cyan) {
    throw new Error('Buy-In payout signs or totals are wrong')
  }
  if (screenState.buyIn.payout?.winner !== 'pink') throw new Error('Buy-In payout did not reach the TV')
  host.emit('host:safe-start')
  await sleep(250)
  if (state.safeCracker.status !== 'idle') throw new Error('A game started while the Buy-In payout was showing')
  host.emit('host:buyin-dismiss')
  await waitFor(() => state.buyIn.status === 'idle' && state.buyIn.completed, 'buyin dismiss')
  passed('The Buy-In payout signs, totals, and show lock')

  passed('The Heist secrecy and reconnection')

  passed('all Emoji Gang intermissions')

  const originalSafes = loadedConfig.config.games.safe.rounds
  const publicStates = () => [screenState, ...[...playerStates.values()]]
  const scoreBeforeSafe = { pink: crewScore('pink'), cyan: crewScore('cyan') }

  host.emit('host:safe-start')
  for (let roundIndex = 0; roundIndex < originalSafes.length; roundIndex += 1) {
    const expected = originalSafes[roundIndex]
    await waitFor(
      () => state.safeCracker.status === 'round' && state.safeCracker.roundIndex === roundIndex,
      `safe round ${roundIndex + 1}`,
      12_000,
    )
    await waitFor(
      () => players.every((_socket, index) => Array.isArray(playerSafeClues.get(index))),
      `safe clues dealt ${roundIndex + 1}`,
    )
    if (state.safeCracker.hostCodes?.pink !== expected.pink.code || state.safeCracker.hostCodes?.cyan !== expected.cyan.code) {
      throw new Error('Host console cannot see the safe codes')
    }
    for (const team of ['pink', 'cyan']) {
      const dealt = crewIndexes(team).map((index) => playerSafeClues.get(index))
      if (!dealt.every((clues) => clues.length === 1 && expected[team].clues.includes(clues[0]))) {
        throw new Error(`Safe ${team} player received a clue outside their own safe`)
      }
      if (new Set(dealt.map((clues) => clues[0])).size !== expected[team].clues.length) {
        throw new Error(`Safe ${team} clues were not split across the crew`)
      }
    }
    const everyClue = originalSafes.flatMap((safe) => [...safe.pink.clues, ...safe.cyan.clues])
    for (const publicState of publicStates()) {
      const serialized = JSON.stringify(publicState.safeCracker)
      if (publicState.safeCracker.hostCodes !== null ||
        everyClue.some((clue) => serialized.includes(clue)) ||
        serialized.includes(`"${expected.pink.code}"`) ||
        serialized.includes(`"${expected.cyan.code}"`)) {
        throw new Error('Safe Cracker secret leaked before the reveal')
      }
    }

    const pinkPlayers = crewIndexes('pink')
    const cyanPlayers = crewIndexes('cyan')
    const wrongCode = expected.pink.code === '0000' ? '1111' : '0000'
    const invalid = await acknowledge(players[pinkPlayers[0]], 'player:safe-code', '12')
    const invalidType = await acknowledge(players[pinkPlayers[0]], 'player:safe-code', { code: '1234' })
    if (invalid.ok || invalidType.ok) throw new Error('Safe Cracker accepted a malformed code')

    if (roundIndex === 0) {
      // Pink misses, so the whole pink crew is locked out while cyan opens first.
      const miss = await acknowledge(players[pinkPlayers[0]], 'player:safe-code', wrongCode)
      if (!miss.ok || miss.opened) throw new Error('Wrong safe code was not refused')
      await waitFor(
        () => state.safeCracker.crews.pink.wrongAttempts === 1 && state.safeCracker.crews.pink.lockedAt !== null,
        'safe wrong code recorded',
      )
      const lockedOwn = await acknowledge(players[pinkPlayers[0]], 'player:safe-code', expected.pink.code)
      const lockedMate = await acknowledge(players[pinkPlayers[1]], 'player:safe-code', expected.pink.code)
      if (lockedOwn.ok || lockedMate.ok || state.safeCracker.crews.pink.open) {
        throw new Error('Safe keypad lockout was not enforced for the crew')
      }
      const cyanOpen = await acknowledge(players[cyanPlayers[0]], 'player:safe-code', expected.cyan.code)
      if (!cyanOpen.ok || !cyanOpen.opened) throw new Error('Correct safe code was refused')
      await waitFor(
        () => crewScore('cyan') === scoreBeforeSafe.cyan + 300 && state.safeCracker.crews.cyan.open,
        'safe first place points',
      )
      const secondTry = await acknowledge(players[cyanPlayers[1]], 'player:safe-code', expected.cyan.code)
      if (secondTry.ok) throw new Error('An open safe accepted another code')
      host.emit('host:safe-reveal')
    } else if (roundIndex === 1) {
      const pinkOpen = await acknowledge(players[pinkPlayers[0]], 'player:safe-code', expected.pink.code)
      if (!pinkOpen.ok || !pinkOpen.opened) throw new Error('Pink safe did not open')
      const cyanMiss = await acknowledge(players[cyanPlayers[0]], 'player:safe-code', wrongCode === expected.cyan.code ? '9999' : wrongCode)
      if (!cyanMiss.ok || cyanMiss.opened) throw new Error('Cyan wrong code was not refused')
      await sleep(state.safeCracker.lockoutMs + 150)
      const cyanOpen = await acknowledge(players[cyanPlayers[1]], 'player:safe-code', expected.cyan.code)
      if (!cyanOpen.ok || !cyanOpen.opened) throw new Error('Safe lockout never expired')
      // Both crews opened, so the round reveals by itself.
    } else {
      host.emit('host:safe-reveal')
    }

    await waitFor(() => state.safeCracker.status === 'reveal', `safe reveal ${roundIndex + 1}`)
    const reveal = state.safeCracker.reveal
    for (const team of ['pink', 'cyan']) {
      if (reveal?.[team].code !== expected[team].code ||
        JSON.stringify(reveal[team].clues.map((clue) => clue.text)) !== JSON.stringify(expected[team].clues) ||
        !reveal[team].clues.every((clue) => clue.holders.length >= 1)) {
        throw new Error('Safe Cracker reveal does not list the true clues and their holders')
      }
    }
    if (screenState.safeCracker.reveal?.pink.code !== expected.pink.code) {
      throw new Error('Safe Cracker reveal did not reach the TV')
    }
    if (state.safeCracker.hostCodes !== null) throw new Error('Safe codes stayed visible after the reveal')
    await waitFor(
      () => players.every((_socket, index) => playerSafeClues.get(index) == null),
      `safe clues cleared ${roundIndex + 1}`,
    )
    host.emit(roundIndex === originalSafes.length - 1 ? 'host:safe-scoreboard' : 'host:safe-next')
  }
  await waitFor(() => state.safeCracker.status === 'scoreboard', 'safe scoreboard')
  if (crewScore('pink') !== scoreBeforeSafe.pink + 300 || crewScore('cyan') !== scoreBeforeSafe.cyan + 450) {
    throw new Error('Safe Cracker first and second place scoring failed')
  }
  host.emit('host:safe-finish')
  await waitFor(
    () => state.safeCracker.completed && state.showFlow.currentSegment === 'dye',
    'safe finish',
  )
  passed('Safe Cracker clue secrecy, lockout, scoring, and reveal')

  const dyeThemesExpected = loadedConfig.config.games.dye.themes
  const scoreBeforeDye = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  host.emit('host:dye-start')
  for (let roundIndex = 0; roundIndex < dyeThemesExpected.length; roundIndex += 1) {
    await waitFor(
      () => state.dyePack.status === 'ready' && state.dyePack.roundIndex === roundIndex,
      `dye ready ${roundIndex + 1}`,
      10_000,
    )
    if (state.dyePack.theme !== dyeThemesExpected[roundIndex].theme) throw new Error('Dye Pack theme mismatch')
    if (state.dyePack.holderTeam !== (roundIndex % 2 === 0 ? 'pink' : 'cyan')) {
      throw new Error('Dye Pack starting crew does not alternate')
    }
    host.emit('host:dye-launch')
    await waitFor(() => state.dyePack.status === 'live', `dye live ${roundIndex + 1}`)
    for (const visible of [state, screenState, ...playerStates.values()]) {
      const serialized = JSON.stringify(visible.dyePack)
      if (/fuse|remaining|explodeAt/i.test(serialized) || visible.dyePack.startedAt !== null || visible.dyePack.durationMs !== 4_000) {
        throw new Error('Dye Pack fuse leaked to a client')
      }
    }
    const firstHolder = state.dyePack.holderId
    const firstTeam = state.dyePack.holderTeam
    if (roundIndex === 0) {
      host.emit('host:dye-accept')
      await waitFor(() => state.dyePack.holderId !== firstHolder, 'dye pass 1')
      const secondHolder = state.dyePack.holderId
      if (state.dyePack.holderTeam === firstTeam || state.dyePack.passCount !== 1) {
        throw new Error('Dye Pack did not pass the bag to the rival crew')
      }
      host.emit('host:dye-accept')
      await waitFor(() => state.dyePack.passCount === 2, 'dye pass 2')
      if (state.dyePack.holderTeam !== firstTeam || state.dyePack.holderId === firstHolder || state.dyePack.holderId === secondHolder) {
        throw new Error('Dye Pack did not rotate players')
      }
    }
    const holderTeam = state.dyePack.holderTeam
    const before = crewScore(holderTeam)
    const otherBefore = crewScore(holderTeam === 'pink' ? 'cyan' : 'pink')
    host.emit('host:dye-explode')
    await waitFor(() => state.dyePack.status === 'boom', `dye boom ${roundIndex + 1}`)
    if (state.dyePack.boomTeam !== holderTeam || crewScore(holderTeam) !== before - 250 ||
      crewScore(holderTeam === 'pink' ? 'cyan' : 'pink') !== otherBefore) {
      throw new Error('Dye Pack explosion did not charge the holding crew')
    }
    host.emit('host:dye-next')
  }
  await waitFor(() => state.dyePack.status === 'scoreboard', 'dye scoreboard')
  if (crewScore('pink') + crewScore('cyan') !== scoreBeforeDye.pink + scoreBeforeDye.cyan - 250 * dyeThemesExpected.length) {
    throw new Error('Dye Pack total penalties are wrong')
  }
  host.emit('host:dye-finish')
  await waitFor(() => state.dyePack.completed && state.showFlow.currentSegment === 'alibi', 'dye finish')
  passed('Dye Pack hidden fuse, passing, rotation, and penalty')

  const alibiExpected = loadedConfig.config.games.alibi.scenarios
  const scoreBeforeAlibi = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  const everyAlibiQuestion = alibiExpected.flatMap((scenario) => scenario.questions)
  const alibiSuspectsSeen = []
  host.emit('host:alibi-start')
  for (let turnIndex = 0; turnIndex < 2; turnIndex += 1) {
    await waitFor(
      () => state.alibi.status === 'setup' && state.alibi.turnIndex === turnIndex,
      `alibi setup ${turnIndex + 1}`,
      12_000,
    )
    const expectedTeam = turnIndex === 0 ? 'pink' : 'cyan'
    const suspectIds = [...state.alibi.suspectIds]
    const suspectIndexes = suspectIds.map((id) => playerIds.indexOf(id))
    const bystander = players.findIndex((_socket, index) => !suspectIndexes.includes(index))
    const suspectTeams = suspectIds.map((id) => state.players.find((player) => player.id === id)?.team)
    if (state.alibi.team !== expectedTeam || suspectIds.length !== 2 || !suspectTeams.every((team) => team === expectedTeam)) {
      throw new Error('Alibi did not pick two suspects from the expected crew')
    }
    alibiSuspectsSeen.push(...suspectIds)
    if (state.alibi.scenario !== alibiExpected[turnIndex].prompt) throw new Error('Alibi scenario mismatch')
    host.emit('host:alibi-start-prep')
    await waitFor(() => state.alibi.status === 'prep', `alibi prep ${turnIndex + 1}`)
    for (const visible of [state, screenState, ...playerStates.values()]) {
      if (everyAlibiQuestion.some((question) => JSON.stringify(visible.alibi).includes(question))) {
        throw new Error('Alibi questions leaked before the question phase')
      }
    }
    const earlyAnswer = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', 'Trop tôt')
    if (earlyAnswer.ok) throw new Error('Alibi accepted an answer during prep')
    host.emit('host:alibi-end-prep')
    for (let questionIndex = 0; questionIndex < 3; questionIndex += 1) {
      await waitFor(
        () => state.alibi.status === 'question' && state.alibi.questionIndex === questionIndex,
        `alibi question ${questionIndex + 1}`,
      )
      if (state.alibi.question !== alibiExpected[turnIndex].questions[questionIndex]) throw new Error('Alibi question mismatch')
      if (questionIndex === 0) {
        const outsider = await acknowledge(players[bystander], 'player:alibi-answer', 'Intrus')
        const tooLong = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', 'x'.repeat(61))
        const empty = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', '   ')
        const wrongType = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', { text: 'a' })
        if (outsider.ok || tooLong.ok || empty.ok || wrongType.ok) throw new Error('Alibi accepted an invalid answer')
      }
      const before = crewScore(expectedTeam)
      if (questionIndex < 2) {
        const first = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', 'Pizza')
        if (!first.ok) throw new Error('Alibi suspect answer refused')
        await waitFor(() => state.alibi.answeredIds.length === 1, 'alibi first answer')
        const again = await acknowledge(players[suspectIndexes[0]], 'player:alibi-answer', 'Autre')
        if (again.ok) throw new Error('Alibi allowed a second answer')
        for (const visible of [state, screenState, ...playerStates.values()]) {
          if (JSON.stringify(visible.alibi).includes('Pizza') || visible.alibi.answers !== null) {
            throw new Error('Alibi answer leaked before the comparison')
          }
        }
        const second = await acknowledge(players[suspectIndexes[1]], 'player:alibi-answer', questionIndex === 0 ? 'Pizza' : 'Sushi')
        if (!second.ok) throw new Error('Alibi second suspect answer refused')
      } else {
        host.emit('host:alibi-reveal')
      }
      await waitFor(() => state.alibi.status === 'compare', `alibi compare ${questionIndex + 1}`)
      if (screenState.alibi.answers?.length !== 2) throw new Error('Alibi comparison did not reach the TV')
      if (questionIndex === 2 && !state.alibi.answers.every((answer) => answer.text === null)) {
        throw new Error('Alibi missing answers are not empty')
      }
      host.emit(questionIndex === 0 ? 'host:alibi-match' : 'host:alibi-mismatch')
      await waitFor(() => state.alibi.status === 'verdict', `alibi verdict ${questionIndex + 1}`)
      const gain = crewScore(expectedTeam) - before
      if (gain !== (questionIndex === 0 ? 150 : 0) || state.alibi.matched !== (questionIndex === 0)) {
        throw new Error('Alibi scoring failed')
      }
      host.emit('host:alibi-next')
    }
    await waitFor(() => state.alibi.status === 'summary', `alibi summary ${turnIndex + 1}`)
    if (state.alibi.turnPoints !== 150 || state.alibi.turnResults.length !== 3) throw new Error('Alibi summary is wrong')
    host.emit('host:alibi-next')
  }
  await waitFor(() => state.alibi.status === 'scoreboard', 'alibi scoreboard')
  if (crewScore('pink') !== scoreBeforeAlibi.pink + 150 || crewScore('cyan') !== scoreBeforeAlibi.cyan + 150) {
    throw new Error('Alibi totals are wrong or the second turn did not use the other crew')
  }
  host.emit('host:alibi-finish')
  await waitFor(() => state.alibi.completed && state.showFlow.currentSegment === 'switch', 'alibi finish')
  passed('The Alibi suspects, hidden answers, matching, and turn order')

  const switchParticipants = new Set()
  host.emit('host:switch-start')
  for (let roundIndex = 0; roundIndex < 4; roundIndex += 1) {
    await waitFor(
      () => state.theSwitch.status === 'setup' && state.theSwitch.roundIndex === roundIndex,
      `switch setup ${roundIndex + 1}`,
      10_000,
    )
    const insiderIndex = playerIds.indexOf(state.theSwitch.insiderId)
    const deciderIndex = playerIds.indexOf(state.theSwitch.deciderId)
    if (insiderIndex < 0 || deciderIndex < 0) throw new Error('Switch pair missing')
    switchParticipants.add(state.theSwitch.insiderId)
    switchParticipants.add(state.theSwitch.deciderId)
    await waitFor(
      () => playerSwitchBags.get(insiderIndex) === 'money' || playerSwitchBags.get(insiderIndex) === 'empty',
      `switch secret ${roundIndex + 1}`,
    )
    if (state.theSwitch.insiderBag !== null || screenState?.theSwitch.insiderBag !== null) {
      throw new Error('Switch bag leaked to host or TV')
    }
    await waitFor(
      () => players.every((_socket, playerIndex) =>
        playerIndex === insiderIndex || playerSwitchBags.get(playerIndex) == null),
      `switch private bag ${roundIndex + 1}`,
    )
    host.emit('host:switch-start-bluff')
    await waitFor(() => state.theSwitch.status === 'bluff', `switch bluff ${roundIndex + 1}`)
    host.emit('host:switch-end-bluff')
    await waitFor(() => state.theSwitch.status === 'decision', `switch decision ${roundIndex + 1}`)
    const rejectedChoice = await acknowledge(players[insiderIndex], 'player:switch-choice', 'keep')
    if (rejectedChoice.ok) throw new Error('Switch accepted choice from non-decider')
    const scoresBefore = new Map(state.players.map((player) => [player.id, player.teamScore]))
    const choice = roundIndex % 2 === 0 ? 'keep' : 'switch'
    const acceptedChoice = await acknowledge(players[deciderIndex], 'player:switch-choice', choice)
    if (!acceptedChoice.ok) throw new Error(acceptedChoice.error)
    await waitFor(() => state.theSwitch.status === 'result', `switch result ${roundIndex + 1}`)
    if (!state.theSwitch.moneyHolderId || !state.theSwitch.winnerTeam || state.theSwitch.pointsAwarded !== 500) {
      throw new Error('Switch result or scoring failed')
    }
    const holder = state.players.find((player) => player.id === state.theSwitch.moneyHolderId)
    if (!holder || holder.teamScore !== (scoresBefore.get(holder.id) ?? 0) + 500) {
      throw new Error('Switch points were not awarded')
    }
    await waitFor(() => screenState.theSwitch.status === 'result' && playerStates.get(0)?.theSwitch.status === 'result', 'switch result reached the TV and a phone')
    if (roundIndex === 1) assertDark('The Switch')
    host.emit('host:switch-next')
  }
  await waitFor(() => state.theSwitch.status === 'scoreboard', 'switch scoreboard')
  if (switchParticipants.size !== 8) throw new Error('Switch did not use every player exactly once')
  host.emit('host:switch-finish')
  await waitFor(
    () => state.theSwitch.completed && state.showFlow.currentSegment === 'fm',
    'switch finish',
  )
  passed('The Switch pairing, secrecy, choice, and scoring')

  const fmRoundCount = 10
  host.emit('host:fm-start')
  for (let roundIndex = 0; roundIndex < fmRoundCount; roundIndex += 1) {
    await waitFor(
      () => state.viceFm.status === 'round' && state.viceFm.roundIndex === roundIndex,
      `fm round ${roundIndex + 1}`,
      10_000,
    )
    if ('acceptedAnswers' in state.viceFm.round || 'title' in state.viceFm.round) {
      throw new Error('Vice FM answer leaked')
    }
    if (!state.viceFm.expectedAnswer || screenState.viceFm.expectedAnswer !== null) {
      throw new Error('Vice FM expected answer is not host only')
    }
    if (roundIndex === 0) {
      // A wrong buzz stops the song, locks the player, then the song goes on from the same spot.
      await sleep(300)
      if (!(await acknowledgeOnly(players[0], 'player:fm-buzz')).ok) throw new Error('Vice FM buzz refused')
      await waitFor(() => state.viceFm.status === 'buzzed' && !state.viceFm.playback.playing, 'fm buzz pauses the song')
      const stoppedAt = state.viceFm.playback.positionMs
      if (stoppedAt < 200) throw new Error(`Vice FM paused at ${stoppedAt} ms`)
      host.emit('host:fm-wrong')
      await waitFor(() => state.viceFm.status === 'round' && state.viceFm.playback.playing, 'fm wrong resumes the song')
      if (state.viceFm.playback.positionMs !== stoppedAt || !state.viceFm.lockedPlayerIds.includes(playerIds[0])) {
        throw new Error('Vice FM wrong ruling did not resume in place with the player locked')
      }
      if ((await acknowledgeOnly(players[0], 'player:fm-buzz')).ok) throw new Error('A locked player buzzed again')
    }
    const buzzer = roundIndex === 0 ? 1 : 0
    if (!(await acknowledgeOnly(players[buzzer], 'player:fm-buzz')).ok) throw new Error('Vice FM buzz refused')
    await waitFor(() => state.viceFm.status === 'buzzed', `fm buzz ${roundIndex + 1}`)
    host.emit('host:fm-correct')
    await waitFor(() => state.viceFm.status === 'reveal', `fm reveal ${roundIndex + 1}`)
    if (state.viceFm.correctPlayerId !== playerIds[buzzer] || state.viceFm.pointsAwarded <= 0) {
      throw new Error('Vice FM right ruling did not pay the player')
    }
    if (roundIndex === 9 && state.viceFm.pointsAwarded < 200) {
      throw new Error('Vice FM double-points finale failed')
    }
    if (roundIndex === 4) {
      await waitFor(() => screenState.viceFm.status === 'reveal' && playerStates.get(0)?.viceFm.status === 'reveal', 'fm reveal reached the TV and a phone')
      assertDark('Vice FM')
    }
    host.emit(roundIndex === 9 ? 'host:fm-scoreboard' : 'host:fm-next')
  }
  await waitFor(() => state.viceFm.status === 'scoreboard', 'fm scoreboard')
  host.emit('host:fm-finish')
  await waitFor(() => state.viceFm.status === 'idle' && state.viceFm.completed, 'fm finish')
  if ('winnerTeam' in state.viceFm) throw new Error('Vice FM still carries a winner')
  if (!state.showFlow.finished || state.finale.status !== 'ready' || state.finale.winnerTeam !== null) {
    throw new Error('The finale did not become ready after the last segment')
  }
  if (screenState.finale.status !== 'ready' || screenState.finale.winnerTeam !== null) {
    throw new Error('The ready finale did not reach the TV')
  }
  for (const event of ['host:fm-start', 'host:street-start', 'host:quiz-start', 'host:buyin-start']) host.emit(event)
  await sleep(150)
  if (state.viceFm.status !== 'idle' || state.streetScramble.status !== 'idle' || state.quiz.status !== 'teams' || state.buyIn.status !== 'idle') {
    throw new Error('A game started after the show was finished')
  }
  const lockedConfig = await acknowledge(admin, 'admin:save-config', {
    config: loadedConfig.config,
    expectedRevision: state.settings.revision,
  })
  if (lockedConfig.ok) throw new Error('The admin could edit the show during the finale')
  const expectedWinner = crewScore('pink') === crewScore('cyan')
    ? 'tie'
    : crewScore('pink') > crewScore('cyan') ? 'pink' : 'cyan'
  // The finale of a full show: ready, numbers, take, winner. Everything is dark until the take.
  if (JSON.stringify(state.finale.steps) !== JSON.stringify(['ready', 'numbers', 'take', 'winner'])) {
    throw new Error(`Finale steps: ${state.finale.steps.join(', ')}`)
  }
  if (JSON.stringify(screenState.finale.steps) !== JSON.stringify(state.finale.steps)) throw new Error('The finale steps did not reach the TV')
  if (state.finale.numbers.length < 5) throw new Error(`The host got ${state.finale.numbers.length} night tiles, expected at least five`)
  if (screenState.finale.numbers.length !== 0 || playerStates.get(0).finale.numbers.length !== 0) {
    throw new Error('Night tiles reached the TV or a phone before the numbers step')
  }
  if (JSON.stringify(screenState).includes('fastest-buzz') || JSON.stringify(playerStates.get(0)).includes('fastest-buzz')) {
    throw new Error('Collector data is in a TV or phone state before the numbers step')
  }
  assertDark('finale ready')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'numbers', 'finale numbers')
  await waitFor(() => screenState.finale.numbers.length === state.finale.numbers.length, 'night tiles appear one by one', 20_000)
  if (screenState.finale.numbers.length > 8) throw new Error('More than eight night tiles')
  if (playerStates.get(0).finale.status !== 'numbers') await waitFor(() => playerStates.get(0).finale.status === 'numbers', 'phone on numbers')
  assertDark('finale numbers')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'take' && screenState.finale.status === 'take', 'finale take')
  if (state.finale.takeStartedAt === null) throw new Error('The take did not start')
  await waitFor(() => !screenState.ledger.dark && !playerStates.get(0).ledger.dark, 'the take reveals the totals')
  assertRevealed('finale take')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'winner', 'finale winner')
  if (state.finale.winnerTeam !== expectedWinner || screenState.finale.winnerTeam !== expectedWinner) {
    throw new Error('The finale winner is wrong')
  }
  assertRevealed('finale winner')
  passed('Vice FM finishes without a winner step; the finale reveals the winner')

  // Buy-In on the last game: bets settle before Vice FM computes its winner.
  host.emit('host:quiz-reset')
  await waitFor(
    () => state.showFlow.currentIndex === 0 && state.quiz.status === 'idle' && state.buyIn.status === 'idle',
    'reset for the final Buy-In scenario',
  )
  const shortShow = await acknowledgeOnly(admin, 'admin:get-config')
  const shortConfig = structuredClone(shortShow.config)
  const buyinLast = structuredClone(shortConfig)
  buyinLast.sequence = ['quiz', 'fm', 'buyin']
  const refusedLast = await acknowledge(admin, 'admin:save-config', {
    config: buyinLast,
    expectedRevision: shortShow.config.revision,
  })
  if (refusedLast.ok || !refusedLast.errors.some((message) => message.includes('Buy-In'))) {
    throw new Error('A show ending on The Buy-In was accepted')
  }
  shortConfig.sequence = ['quiz', 'buyin', 'fm']
  shortConfig.games.buyin.step = 50
  shortConfig.games.buyin.maxBet = 100
  const savedShort = await acknowledge(admin, 'admin:save-config', {
    config: shortConfig,
    expectedRevision: shortShow.config.revision,
  })
  if (!savedShort.ok) throw new Error(`Short show save failed: ${savedShort.errors.join(' ')}`)
  await waitFor(() => state.settings.sequence.length === 3, 'short show applied')
  host.emit('host:test-select-segment', 'buyin')
  await waitFor(() => state.showFlow.currentSegment === 'buyin' && state.quiz.status === 'teams', 'short show buyin')
  async function award(team, times) {
    for (let count = 0; count < times; count += 1) {
      host.emit('host:buzzer-open')
      await waitFor(() => state.buzzer.status === 'open', 'final buzzer open')
      const buzz = await acknowledgeOnly(players[crewIndexes(team)[0]], 'player:buzzer-buzz')
      if (!buzz.ok) throw new Error('Final scenario buzz failed')
      await waitFor(() => state.buzzer.status === 'buzzed', 'final buzzer buzzed')
      host.emit('host:buzzer-correct')
      await waitFor(() => state.buzzer.status === 'correct', 'final buzzer correct')
      host.emit('host:buzzer-close')
      await waitFor(() => state.buzzer.status === 'idle', 'final buzzer closed')
    }
  }
  await award('cyan', 2)
  await award('pink', 1)
  host.emit('host:buyin-start')
  await waitFor(() => state.buyIn.status === 'betting' && state.buyIn.target === 'Vice FM', 'final buyin betting')
  if (state.buyIn.caps.pink !== 100 || state.buyIn.caps.cyan !== 100) throw new Error('Final Buy-In caps are wrong')
  const finalPinkBanker = playerIds.indexOf(state.buyIn.bankerIds.pink)
  const finalCyanBanker = playerIds.indexOf(state.buyIn.bankerIds.cyan)
  await acknowledge(players[finalPinkBanker], 'player:buyin-bet', 100)
  await acknowledge(players[finalCyanBanker], 'player:buyin-bet', 50)
  await waitFor(() => state.buyIn.status === 'sealed', 'final buyin sealed')
  host.emit('host:buyin-continue')
  await waitFor(() => state.buyIn.status === 'pending' && state.showFlow.currentSegment === 'fm', 'final buyin pending')
  await award('pink', 1)
  host.emit('host:fm-start')
  await waitFor(() => state.viceFm.status === 'round', 'final fm start', 12_000)
  for (let roundIndex = 0; roundIndex < state.viceFm.totalRounds; roundIndex += 1) {
    await waitFor(() => state.viceFm.status === 'round' && state.viceFm.roundIndex === roundIndex, `final fm round ${roundIndex + 1}`, 12_000)
    host.emit('host:fm-reveal')
    await waitFor(() => state.viceFm.status === 'reveal', `final fm reveal ${roundIndex + 1}`)
    host.emit(roundIndex === state.viceFm.totalRounds - 1 ? 'host:fm-scoreboard' : 'host:fm-next')
  }
  await waitFor(() => state.viceFm.status === 'scoreboard', 'final fm scoreboard')
  if (crewScore('pink') !== 200 || crewScore('cyan') !== 200) throw new Error('Final scenario setup is not a tie before the payout')
  host.emit('host:fm-finish')
  await waitFor(() => state.finale.status === 'ready' && state.buyIn.status === 'payout', 'final fm finish and payout')
  if (crewScore('pink') !== 300 || crewScore('cyan') !== 150 || state.finale.winnerTeam !== null) {
    throw new Error('The Buy-In was not settled before the finale')
  }
  if (state.buyIn.payout.pink.delta !== 100 || state.buyIn.payout.cyan.delta !== -50) throw new Error('Final Buy-In payout is wrong')
  host.emit('host:finale-next')
  await sleep(100)
  if (state.finale.status !== 'ready') throw new Error('The finale moved on while the Buy-In payout was showing')
  host.emit('host:buyin-dismiss')
  await waitFor(() => state.buyIn.status === 'idle', 'final buyin dismiss')
  // The start game of the dark ledger is not in this show: it never goes dark and there is no take.
  if (JSON.stringify(state.finale.steps) !== JSON.stringify(['ready', 'numbers', 'winner']) || state.ledger.dark) {
    throw new Error(`Short show finale: ${state.finale.steps.join(', ')} dark=${state.ledger.dark}`)
  }
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'numbers', 'short show numbers')
  const tileOf = (id) => state.finale.numbers.find((tile) => tile.id === id)
  const nick = (index) => state.players.find((player) => player.id === playerIds[index]).nickname
  const richest = tileOf('richest')
  if (!richest || richest.who !== nick(crewIndexes('cyan')[0]) || richest.kind !== 'money' || richest.value !== 200) {
    throw new Error(`Richest tile: ${JSON.stringify(richest)}`)
  }
  const loss = tileOf('biggest-loss')
  if (!loss || loss.value !== -50 || !loss.who.includes('CITY') || loss.detail !== 'The Buy-In') {
    throw new Error(`Biggest loss tile: ${JSON.stringify(loss)}`)
  }
  const fastest = tileOf('fastest-buzz')
  const buzzers = [nick(crewIndexes('cyan')[0]), nick(crewIndexes('pink')[0])]
  if (!fastest || !buzzers.includes(fastest.who) || fastest.kind !== 'time' || fastest.value <= 0 || fastest.value > 5_000) {
    throw new Error(`Fastest buzz tile: ${JSON.stringify(fastest)}`)
  }
  if (state.finale.numbers.some((tile) => tile.id === 'best-bluff' || tile.id === 'red-hand')) throw new Error('A tile with no data was shown')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'winner' && state.finale.winnerTeam === 'pink', 'final winner after the payout')
  passed('Buy-In on the last game is paid before the finale winner is computed')

  // Mini events: no intro, capped rounds, no scoreboard.
  host.emit('host:quiz-reset')
  await waitFor(() => state.showFlow.currentIndex === 0 && state.quiz.status === 'idle', 'reset for mini events')
  const miniShow = await acknowledgeOnly(admin, 'admin:get-config')
  const miniConfig = structuredClone(miniShow.config)
  miniConfig.sequence = ['quiz', 'price', 'focus', 'emoji-films', 'dye', 'fm']
  miniConfig.games.dye.mini = true
  miniConfig.games.dye.miniRounds = 2
  miniConfig.games.price.mini = true
  miniConfig.games.price.miniRounds = 2
  miniConfig.games.focus.mini = true
  miniConfig.games.focus.miniRounds = 3
  miniConfig.games.emoji.mini = true
  miniConfig.games.emoji.miniRounds = 1
  const savedMini = await acknowledge(admin, 'admin:save-config', {
    config: miniConfig,
    expectedRevision: miniShow.config.revision,
  })
  if (!savedMini.ok) throw new Error(`Mini show save failed: ${savedMini.errors.join(' ')}`)
  await waitFor(
    () => JSON.stringify(state.settings.miniSegments) === JSON.stringify(['price', 'focus', 'emoji-films', 'dye']) &&
      state.vicePrice.totalRounds === 2 && state.focus.totalRounds === 3 && state.emojiGang.totalClues === 1,
    'mini config applied',
  )
  host.emit('host:test-select-segment', 'price')
  await waitFor(() => state.showFlow.currentSegment === 'price' && state.quiz.status === 'teams', 'mini show price')
  host.emit('host:price-start')
  await waitFor(() => state.vicePrice.status !== 'idle', 'mini price start')
  if (state.vicePrice.status !== 'round' || state.vicePrice.roundIndex !== 0) throw new Error('A mini list game showed an intro')
  for (let index = 0; index < 2; index += 1) {
    await waitFor(() => state.vicePrice.status === 'round' && state.vicePrice.roundIndex === index, `mini price ${index + 1}`)
    await Promise.all(players.map((socket) => acknowledge(socket, 'player:price-guess', '1')))
    await waitFor(() => state.vicePrice.status === 'reveal', `mini price reveal ${index + 1}`)
    if (index === 0) host.emit('host:price-next')
  }
  host.emit('host:price-next')
  host.emit('host:price-scoreboard')
  await sleep(150)
  if (state.vicePrice.status !== 'reveal') throw new Error('A mini list game showed a scoreboard')
  host.emit('host:price-finish')
  await waitFor(() => state.vicePrice.completed && state.showFlow.currentSegment === 'focus', 'mini price finish')

  host.emit('host:focus-start')
  await waitFor(() => state.focus.status !== 'idle', 'mini focus start')
  if (state.focus.status !== 'round') throw new Error('A mini buzzer game showed an intro')
  for (let index = 0; index < 3; index += 1) {
    await waitFor(() => state.focus.status === 'round' && state.focus.roundIndex === index, `mini focus ${index + 1}`)
    host.emit('host:focus-reveal')
    await waitFor(() => state.focus.status === 'reveal', `mini focus reveal ${index + 1}`)
    if (index < 2) host.emit('host:focus-next')
  }
  host.emit('host:focus-next')
  host.emit('host:focus-scoreboard')
  await sleep(150)
  if (state.focus.status !== 'reveal') throw new Error('A mini buzzer game showed a scoreboard')
  host.emit('host:focus-finish')
  await waitFor(() => state.focus.completed && state.showFlow.currentSegment === 'emoji-films', 'mini focus finish')

  host.emit('host:emoji-start', 'films')
  await waitFor(() => state.emojiGang.status !== 'idle', 'mini emoji start')
  if (state.emojiGang.status !== 'clue' || state.emojiGang.totalClues !== 1) throw new Error('A mini Emoji Gang showed an intro or too many clues')
  host.emit('host:emoji-reveal')
  await waitFor(() => state.emojiGang.status === 'reveal', 'mini emoji reveal')
  host.emit('host:emoji-finish')
  await waitFor(() => state.showFlow.currentSegment === 'dye' && state.emojiGang.status === 'idle', 'mini emoji finish')

  host.emit('host:dye-start')
  await waitFor(() => state.dyePack.status !== 'idle', 'mini dye start')
  if (state.dyePack.status !== 'ready' || state.dyePack.totalRounds !== 2) throw new Error('A mini Dye Pack showed an intro or too many bags')
  for (let index = 0; index < 2; index += 1) {
    await waitFor(() => state.dyePack.status === 'ready' && state.dyePack.roundIndex === index, `mini dye ${index + 1}`)
    host.emit('host:dye-launch')
    await waitFor(() => state.dyePack.status === 'live', `mini dye live ${index + 1}`)
    host.emit('host:dye-explode')
    await waitFor(() => state.dyePack.status === 'boom', `mini dye boom ${index + 1}`)
    if (index === 0) host.emit('host:dye-next')
  }
  host.emit('host:dye-next')
  await sleep(150)
  if (state.dyePack.status !== 'boom') throw new Error('A mini Dye Pack showed a scoreboard')
  host.emit('host:dye-finish')
  await waitFor(() => state.dyePack.completed && state.showFlow.currentSegment === 'fm', 'mini dye finish')
  passed('Mini events: no intro, capped rounds, no scoreboard')

  // The finale is a list of steps that follows the settings.
  for (const [label, ending, expectedSteps, expectDark] of [
    ['dark ledger off', { darkLedger: false, darkFrom: 'fm', nightInNumbers: true }, ['ready', 'winner'], false],
    ['night in numbers off', { darkLedger: true, darkFrom: 'fm', nightInNumbers: false }, ['ready', 'take', 'winner'], true],
    ['both off', { darkLedger: false, darkFrom: 'fm', nightInNumbers: false }, ['ready', 'winner'], false],
  ]) {
    host.emit('host:quiz-reset')
    await waitFor(() => state.showFlow.currentIndex === 0 && state.quiz.status === 'idle', `reset for finale variant: ${label}`)
    const current = await acknowledgeOnly(admin, 'admin:get-config')
    const variant = structuredClone(current.config)
    variant.ending = ending
    const savedVariant = await acknowledge(admin, 'admin:save-config', { config: variant, expectedRevision: current.config.revision })
    if (!savedVariant.ok) throw new Error(`Finale variant save failed (${label}): ${savedVariant.errors.join(' ')}`)
    await waitFor(() => state.settings.ending.darkLedger === ending.darkLedger && state.settings.ending.nightInNumbers === ending.nightInNumbers, `finale variant applied: ${label}`)
    host.emit('host:test-select-segment', 'finale')
    await waitFor(() => state.finale.status === 'ready' && state.showFlow.finished, `finale variant loaded: ${label}`)
    if (JSON.stringify(state.finale.steps) !== JSON.stringify(expectedSteps)) {
      throw new Error(`Finale steps with ${label}: ${state.finale.steps.join(', ')}`)
    }
    if (state.ledger.dark !== expectDark || screenState.ledger.dark !== expectDark) throw new Error(`Dark flag with ${label}`)
    for (let index = 1; index < expectedSteps.length; index += 1) {
      host.emit('host:finale-next')
      await waitFor(() => state.finale.status === expectedSteps[index], `finale step ${expectedSteps[index]} with ${label}`)
    }
    if (state.finale.winnerTeam !== 'tie') throw new Error(`Finale winner with ${label}`)
  }
  passed('finale steps follow the settings: dark ledger off, night in numbers off, both off')

  // ===============================================================================================
  // The moles. Roles, dossiers, contracts, Blackout, reveal and bill.
  // ===============================================================================================
  const MOLE_TITLES = ['Faux départ', 'Mauvaise piste', 'Trop cher', 'Fausse combinaison', 'Sac piégé', 'Mauvais pari']
  // A side job's title and text reach its own owner and the host role only, until the finale. Not a
  // random draw (the deal is server-side, not drawn into any view), so these are always safe to check.
  const SIDE_JOB_TITLES = ['Coup double', 'Œil de lynx', 'Bon œil', 'Sésame', 'Passe-passe', 'Oreille absolue', 'Flambeur', 'Réflexes']
  // Words only a mole's own phone and the host role may carry before the reveal.
  const PRIVATE_STRINGS = [...MOLE_TITLES, ...SIDE_JOB_TITLES, 'TAUPE', 'La taupe', '"realCrew"', '"hidIn"', 'Le signal du crew']
  const dossiers = new Map()
  const dossierLog = players.map(() => [])
  players.forEach((socket, index) => socket.on('player:dossier', (payload) => {
    dossiers.set(index, payload)
    dossierLog[index].push(payload)
  }))
  const moleEntries = () => state.moles.detail ?? []
  const indexOfPlayer = (id) => playerIds.indexOf(id)
  const teamOfIndex = (index) => state.players.find((player) => player.id === playerIds[index])?.team
  const moleIndexes = () => moleEntries().map((entry) => indexOfPlayer(entry.playerId))
  const loyalIndexes = () => players.map((_socket, index) => index).filter((index) => !moleIndexes().includes(index))
  const entryOf = (hidIn) => moleEntries().find((entry) => entry.hidIn === hidIn)
  const jobOf = (entry, title) => entry.jobs.find((job) => job.title === title)
  const crewMembers = (team) => players.map((_socket, index) => index).filter((index) => teamOfIndex(index) === team)

  // Before the reveal nothing about a mole reaches the TV or a loyal phone.
  function assertMolesHidden(label, { revealed = false } = {}) {
    const moleIds = moleEntries().map((entry) => entry.playerId)
    const views = [['TV', screenState], ...loyalIndexes().map((index) => [`phone ${index + 1}`, playerStates.get(index)])]
    for (const [name, view] of views) {
      if (!view) continue
      if (view.moles.detail !== null) throw new Error(`${label}: the ${name} got the mole detail`)
      if (revealed) continue
      if (view.step && view.step.phase === 'due' && view.step.evidence !== null) throw new Error(`${label}: evidence reached the ${name} before the step showed it`)
      // The joke tips are public and speak of a mole in general: they are not a secret. That goes for the list
      // in the settings and for the tip of the gap, which is drawn at random and may start like an evidence line.
      // The night tiles stay in the scan: no secret title may be a word a tile already uses.
      const serialized = JSON.stringify({
        ...view,
        loading: null,
        settings: { ...view.settings, loading: null },
        step: view.step ? { ...view.step, evidence: null } : null,
      })
      for (const text of PRIVATE_STRINGS) {
        if (serialized.includes(text)) throw new Error(`${label}: "${text}" reached the ${name}`)
      }
      const moleFields = JSON.stringify([view.moles, view.blackout, view.finale.moleReveals, view.finale.bill])
      for (const id of moleIds) {
        if (moleFields.includes(id)) throw new Error(`${label}: a mole id reached the ${name}`)
      }
    }
    // A loyal phone only ever gets a loyal dossier: a role, a crew, and (once dealt) its own side job.
    const LOYAL_DOSSIER_SHAPES = [
      'crew,role',
      'cover,crew,mission,missionPoints,role',
      'crew,role,sideJob,sideJobPoints',
      'cover,crew,mission,missionPoints,role,sideJob,sideJobPoints',
    ]
    for (const index of loyalIndexes()) {
      for (const payload of dossierLog[index]) {
        const keys = Object.keys(payload ?? {}).sort().join()
        // After the accusation is sealed every dossier carries a cover line and a mission slot.
        if (payload !== null && (payload.role !== 'loyal' || !LOYAL_DOSSIER_SHAPES.includes(keys))) {
          throw new Error(`${label}: phone ${index + 1} got a private message that is not a loyal dossier: ${JSON.stringify(payload)}`)
        }
      }
    }
  }

  async function resetToLobby(label) {
    host.emit('host:quiz-reset')
    await waitFor(() => state.showFlow.currentIndex === 0 && state.quiz.status === 'idle', `reset: ${label}`)
  }

  async function saveMoleConfig(label, edit) {
    await resetToLobby(label)
    const current = await acknowledgeOnly(admin, 'admin:get-config')
    const next = structuredClone(current.config)
    // A raid strikes in gaps drawn at random and holds the next game back for a few seconds. A block that
    // wants raids switches them on itself; no block gets them from the show another block saved.
    next.raids = { ...next.raids, enabled: false }
    // A side job adds a finale step and a dossier line a block may not expect. Same rule: a block
    // that wants side jobs switches them on itself.
    next.sideJobs = { ...next.sideJobs, enabled: false }
    edit(next)
    const saved = await acknowledge(admin, 'admin:save-config', { config: next, expectedRevision: current.config.revision })
    if (!saved.ok) throw new Error(`Moles config save failed (${label}): ${saved.errors.join(' ')}`)
    await waitFor(() => state.settings.revision === saved.config.revision, `moles config applied: ${label}`)
    return saved.config
  }

  // Deals the roles again (the test picker) until `wanted(entries)` holds.
  async function dealUntil(segment, wanted, label) {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const before = state.updatedAt
      dossiers.clear()
      dossierLog.forEach((log) => { log.length = 0 })
      host.emit('host:test-select-segment', segment)
      await waitFor(() => state.updatedAt !== before && state.showFlow.currentSegment === segment && state.quiz.status === 'teams', `picker ${segment}: ${label}`)
      if (state.moles.inPlay && wanted(moleEntries())) {
        await waitFor(
          () => players.every((_socket, index) => dossiers.get(index)?.crew === teamOfIndex(index)),
          `dossiers after the deal: ${label}`,
        )
        return
      }
    }
    throw new Error(`Could not deal the roles asked for: ${label}`)
  }

  // ---- Drivers of the games a contract is played in. `bad` lists who does the wrong thing. ----
  async function freeBuzzerWrong(index, times) {
    for (let count = 0; count < times; count += 1) {
      host.emit('host:buzzer-open')
      await waitFor(() => state.buzzer.status === 'open', 'moles buzzer open')
      const buzz = await acknowledgeOnly(players[index], 'player:buzzer-buzz')
      if (!buzz.ok) throw new Error('Mole buzzer press failed')
      await waitFor(() => state.buzzer.status === 'buzzed', 'moles buzzer buzzed')
      host.emit('host:buzzer-wrong')
      await waitFor(() => state.buzzer.status === 'open' && state.buzzer.lockedPlayerIds.includes(playerIds[index]), 'moles buzzer wrong')
      host.emit('host:buzzer-close')
      await waitFor(() => state.buzzer.status === 'idle', 'moles buzzer close')
    }
  }

  const roundGames = {
    wanted: {
      start: 'host:wanted-start',
      next: 'host:wanted-next',
      status: () => state.mostWanted.status,
      index: () => state.mostWanted.roundIndex,
      answer: (config, socket, bad) => {
        const round = config.games.wanted.rounds.find((candidate) => candidate.publicId === state.mostWanted.round.id)
        return acknowledge(socket, 'player:wanted-answer', bad ? 'zzz' : round.answer)
      },
    },
    price: {
      start: 'host:price-start',
      next: 'host:price-next',
      status: () => state.vicePrice.status,
      index: () => state.vicePrice.roundIndex,
      answer: (_config, socket, bad) => acknowledge(socket, 'player:price-guess', bad ? '99999' : '1'),
    },
    bar: {
      start: 'host:bar-start',
      next: 'host:bar-next',
      status: () => state.barOuPasBar.status,
      index: () => state.barOuPasBar.roundIndex,
      answer: (config, socket, bad) => {
        const round = config.games.bar.rounds.find((candidate) => candidate.publicId === state.barOuPasBar.round.id)
        const wrong = round.verdict === 'bar' ? 'pas-bar' : 'bar'
        return acknowledge(socket, 'player:bar-vote', bad ? wrong : round.verdict)
      },
    },
  }

  // Plays `count` rounds of a round game. `session` remembers where the game stands.
  async function playRounds(config, game, session, count, badIndexes) {
    const driver = roundGames[game]
    for (let counted = 0; counted < count; counted += 1) {
      if (!session.started) {
        host.emit(driver.start)
        session.started = true
      } else {
        host.emit(driver.next)
        session.round += 1
      }
      await waitFor(() => driver.status() === 'round' && driver.index() === session.round, `${game} round ${session.round + 1}`)
      await Promise.all(players.map((socket, index) => driver.answer(config, socket, badIndexes.includes(index))))
      await waitFor(() => driver.status() === 'reveal', `${game} reveal ${session.round + 1}`)
    }
  }

  async function safeWrongCode(index) {
    const team = teamOfIndex(index)
    const code = state.safeCracker.hostCodes[team]
    const wrong = code === '0000' ? '1111' : '0000'
    const result = await acknowledge(players[index], 'player:safe-code', wrong)
    if (!result.ok || result.opened) throw new Error('A wrong safe code was not refused')
  }

  // Passes the bag until `wantedIndex` holds it (or, with null, until a loyal player does), then it explodes.
  async function dyeExplodeOn(wantedIndex, label) {
    host.emit('host:dye-launch')
    await waitFor(() => state.dyePack.status === 'live', `${label}: dye live`)
    for (let pass = 0; pass < 14; pass += 1) {
      const holder = indexOfPlayer(state.dyePack.holderId)
      const good = wantedIndex === null ? !moleIndexes().includes(holder) : holder === wantedIndex
      if (good) break
      const before = state.dyePack.passCount
      host.emit('host:dye-accept')
      await waitFor(() => state.dyePack.passCount === before + 1, `${label}: dye pass`)
    }
    host.emit('host:dye-explode')
    await waitFor(() => state.dyePack.status === 'boom', `${label}: dye boom`)
  }

  // ---- The show: one mole per crew, secrets, contracts, Blackout, then the finale. ----
  const moleShowConfig = await saveMoleConfig('the moles show', (config) => {
    config.sequence = ['quiz', 'focus', 'wanted', 'price', 'bar', 'safe', 'dye', 'fm']
    for (const key of miniGameKeys) config.games[key].mini = false
    for (const [key, rounds] of [['focus', 2], ['wanted', 3], ['price', 2], ['bar', 3], ['safe', 1], ['dye', 2], ['fm', 1]]) {
      config.games[key].mini = true
      config.games[key].miniRounds = rounds
    }
    config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
    // A short round with a long Blackout: the cut is capped at half of the round.
    config.games.wanted.durationMs = 6_000
    config.moles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 10, accusationBefore: 'fm', voteAfter: [], voteSeconds: 30, accusationPoints: 1000, missionPoints: 500, missionGoal: 2 }
    config.ending = { darkLedger: true, darkFrom: 'fm', nightInNumbers: true }
  })
  dossiers.clear()
  dossierLog.forEach((log) => { log.length = 0 })

  host.emit('host:quiz-start')
  await waitFor(() => state.quiz.status === 'question', 'moles show quiz question', 12_000)
  host.emit('host:quiz-reveal')
  await waitFor(() => state.quiz.status === 'reveal', 'moles show quiz reveal')
  host.emit('host:quiz-show-leaderboard')
  await waitFor(() => state.quiz.status === 'leaderboard', 'moles show leaderboard')
  if (state.moles.inPlay || moleEntries().length > 0) throw new Error('Moles existed before the crews were formed')
  host.emit('host:quiz-form-teams')
  await waitFor(() => state.quiz.status === 'teams' && state.moles.inPlay, 'moles dealt with the crews')
  await waitFor(() => players.every((_socket, index) => dossiers.get(index)), 'dossiers dealt with the crews')

  // One mole per crew; the mole really belongs to the other crew.
  const dealt = moleEntries()
  if (dealt.length !== 2 || new Set(dealt.map((entry) => entry.hidIn)).size !== 2) throw new Error('Moles are not one per crew')
  for (const entry of dealt) {
    const player = state.players.find((candidate) => candidate.id === entry.playerId)
    if (player.team !== entry.hidIn || entry.realCrew === entry.hidIn) throw new Error('A mole does not hide in a crew that is not their own')
    if (entry.jobs.length !== 3 || new Set(entry.jobs.map((job) => job.title)).size !== 3 || entry.blackout !== 'ready') {
      throw new Error(`A mole has the wrong contracts: ${JSON.stringify(entry.jobs.map((job) => job.title))}`)
    }
    const dossier = dossiers.get(indexOfPlayer(entry.playerId))
    if (dossier.role !== 'mole' || dossier.realCrew !== entry.realCrew || dossier.crew !== entry.hidIn || dossier.jobs.length !== 3 || dossier.blackout !== 'ready') {
      throw new Error('A mole phone did not get its dossier')
    }
  }
  for (const index of loyalIndexes()) {
    const dossier = dossiers.get(index)
    if (dossier.role !== 'loyal' || dossier.crew !== teamOfIndex(index)) throw new Error('A loyal phone did not get a loyal dossier')
  }
  if (loyalIndexes().length !== 6) throw new Error('There should be six loyal players')
  assertMolesHidden('crews formed')
  if (!screenState.moles.inPlay || !playerStates.get(0).moles.inPlay) throw new Error('The TV and the phones were not told that moles are in play')

  // A phone that reconnects gets its dossier again.
  const reconnectIndex = indexOfPlayer(dealt[0].playerId)
  const reconnected = io(playerUrl)
  sockets.push(reconnected)
  let reconnectedEvent = null
  reconnected.on('player:dossier', (payload) => { reconnectedEvent = payload })
  await waitFor(() => reconnected.connected, 'mole reconnect connect')
  const rejoined = await acknowledge(reconnected, 'player:join', {
    roomCode: 'VICE27',
    nickname: `Joueur ${reconnectIndex + 1}`,
    avatar: 'sunset',
    playerId: playerIds[reconnectIndex],
    resumeToken: playerSessions[reconnectIndex].resumeToken,
  })
  if (!rejoined.ok || rejoined.currentDossier?.role !== 'mole' || rejoined.currentDossier.jobs.length !== 3) {
    throw new Error('A reconnecting mole did not get its dossier back')
  }
  await waitFor(() => reconnectedEvent?.role === 'mole', 'dossier event after reconnection')
  reconnected.disconnect()
  passed('moles: one per crew, private dossiers, dossier again after a reconnection')

  // Blackout rules, before any round: a loyal player cannot arm it, the mole can, once.
  const pinkMole = entryOf('pink')
  const cyanMole = entryOf('cyan')
  const pinkMoleIndex = indexOfPlayer(pinkMole.playerId)
  const cyanMoleIndex = indexOfPlayer(cyanMole.playerId)
  const loyalArm = await acknowledgeOnly(players[loyalIndexes()[0]], 'player:blackout-arm')
  if (loyalArm.ok || /taupe|loyal|mole/i.test(loyalArm.error)) throw new Error('A loyal player armed a Blackout, or the refusal said something about roles')
  const beforeArm = JSON.stringify([screenState.blackout, screenState.moles])
  const armed = await acknowledgeOnly(players[pinkMoleIndex], 'player:blackout-arm')
  if (!armed.ok) throw new Error(`The mole could not arm the Blackout: ${armed.error}`)
  await waitFor(() => entryOf('pink').blackout === 'armed' && dossiers.get(pinkMoleIndex).blackout === 'armed', 'Blackout armed')
  const armedAgain = await acknowledgeOnly(players[pinkMoleIndex], 'player:blackout-arm')
  if (armedAgain.ok) throw new Error('A card was armed twice')
  if (JSON.stringify([screenState.blackout, screenState.moles]) !== beforeArm) throw new Error('Arming the card changed what the TV receives')
  assertMolesHidden('card armed')

  // A mole performs a contract only when it is drawn for them. The cyan mole leaves their last
  // contract undone, so one mole completes three contracts and the other two.
  const skipped = cyanMole.jobs[2].title
  const doing = (title) => moleEntries()
    .filter((entry) => jobOf(entry, title) && !(entry.hidIn === 'cyan' && title === skipped))
    .map((entry) => indexOfPlayer(entry.playerId))

  // Vice Focus (a buzzer game): the card waits, the buzzer contract advances.
  host.emit('host:focus-start')
  for (let round = 0; round < 2; round += 1) {
    await waitFor(() => state.focus.status === 'round' && state.focus.roundIndex === round, `moles show focus ${round + 1}`)
    if (state.blackout !== null) throw new Error('A Blackout hit a buzzer game')
    for (const index of doing('Faux départ')) {
      const buzz = await acknowledgeOnly(players[index], 'player:focus-buzz')
      if (!buzz.ok) throw new Error('Mole focus buzz failed')
      await waitFor(() => state.focus.status === 'buzzed', 'mole focus buzzed')
      host.emit('host:focus-wrong')
      await waitFor(() => state.focus.status === 'round' && state.focus.lockedPlayerIds.includes(playerIds[index]), 'mole focus wrong')
    }
    host.emit('host:focus-reveal')
    await waitFor(() => state.focus.status === 'reveal', `moles show focus reveal ${round + 1}`)
    if (round === 0) host.emit('host:focus-next')
  }
  if (entryOf('pink').blackout !== 'armed') throw new Error('The card did not wait through a buzzer game')
  assertMolesHidden('after the buzzer game')
  host.emit('host:focus-finish')
  await waitFor(() => state.focus.completed && state.showFlow.currentSegment === 'wanted', 'moles show focus finish')

  // Most Wanted: the armed card hits round 1 for the pink crew only. Round 6 s, card 10 s: capped at 3 s.
  host.emit('host:wanted-start')
  await waitFor(() => state.mostWanted.status === 'round' && state.mostWanted.roundIndex === 0, 'moles show wanted 1')
  const expectedHit = { team: 'pink', seconds: 3, segment: 'wanted', roundIndex: 0 }
  if (JSON.stringify(state.blackout) !== JSON.stringify(expectedHit) || JSON.stringify(screenState.blackout) !== JSON.stringify(expectedHit)) {
    throw new Error(`The Blackout hit is wrong: ${JSON.stringify(state.blackout)} / ${JSON.stringify(screenState.blackout)}`)
  }
  if (JSON.stringify(screenState.blackout).includes(pinkMole.playerId) || state.mostWanted.durationMs !== 6_000) {
    throw new Error('The hit named a player or changed the shared clock')
  }
  await waitFor(() => entryOf('pink').blackout === 'used' && dossiers.get(pinkMoleIndex).blackout === 'used', 'card used')
  const secondUse = await acknowledgeOnly(players[pinkMoleIndex], 'player:blackout-arm')
  if (secondUse.ok) throw new Error('A used card was armed again')
  if (!entryOf('pink').blackoutEvidence?.includes(state.settings.gameNames.wanted)) throw new Error('The Blackout stored no evidence naming the game')
  assertMolesHidden('Blackout hit')
  const wantedRound = () => moleShowConfig.games.wanted.rounds.find((round) => round.publicId === state.mostWanted.round.id)
  const pinkLoyal = crewMembers('pink').filter((index) => index !== pinkMoleIndex)
  const cyanLoyal = crewMembers('cyan').filter((index) => index !== cyanMoleIndex)
  // A mole who is not drawn for this contract answers right; the others stay silent in round 1.
  for (const index of moleIndexes().filter((candidate) => !doing('Mauvaise piste').includes(candidate) && candidate === pinkMoleIndex)) {
    const early = await acknowledge(players[index], 'player:wanted-answer', wantedRound().answer)
    if (!early.ok) throw new Error('The hit crew could not answer before its shorter deadline')
  }
  const earlyPink = await acknowledge(players[pinkLoyal[0]], 'player:wanted-answer', wantedRound().answer)
  if (!earlyPink.ok) throw new Error('The hit crew could not answer before its shorter deadline')
  if (!doing('Mauvaise piste').includes(cyanMoleIndex)) {
    const cyanMoleAnswer = await acknowledge(players[cyanMoleIndex], 'player:wanted-answer', wantedRound().answer)
    if (!cyanMoleAnswer.ok) throw new Error('The cyan mole could not answer')
  }
  await sleep(3_300)
  const latePink = await acknowledge(players[pinkLoyal[1]], 'player:wanted-answer', wantedRound().answer)
  if (latePink.ok) throw new Error('The hit crew answered after its shorter deadline')
  const lateCyan = await acknowledge(players[cyanLoyal[0]], 'player:wanted-answer', wantedRound().answer)
  if (!lateCyan.ok) throw new Error('The other crew lost seconds it should not have lost')
  await waitFor(() => state.mostWanted.status === 'reveal', 'moles show wanted reveal 1', 8_000)
  const lateResults = state.mostWanted.results
  if ((lateResults.find((result) => result.playerId === playerIds[pinkLoyal[1]])?.points ?? 0) !== 0 ||
    (lateResults.find((result) => result.playerId === playerIds[cyanLoyal[0]])?.points ?? 0) <= 0) {
    throw new Error('The shorter deadline changed the wrong scores')
  }
  // Rounds 2 and 3: everybody answers; the moles drawn for this contract answer wrong.
  const wantedSession = { started: true, round: 0 }
  await playRounds(moleShowConfig, 'wanted', wantedSession, 2, doing('Mauvaise piste'))
  assertMolesHidden('after Most Wanted')
  host.emit('host:wanted-finish')
  await waitFor(() => state.mostWanted.completed && state.showFlow.currentSegment === 'price', 'moles show wanted finish')

  const priceSession = { started: false, round: 0 }
  await playRounds(moleShowConfig, 'price', priceSession, 2, doing('Trop cher'))
  host.emit('host:price-finish')
  await waitFor(() => state.vicePrice.completed && state.showFlow.currentSegment === 'bar', 'moles show price finish')

  const barSession = { started: false, round: 0 }
  await playRounds(moleShowConfig, 'bar', barSession, 3, doing('Mauvais pari'))
  host.emit('host:bar-finish')
  await waitFor(() => state.barOuPasBar.completed && state.showFlow.currentSegment === 'safe', 'moles show bar finish')

  host.emit('host:safe-start')
  await waitFor(() => state.safeCracker.status === 'round', 'moles show safe round', 12_000)
  for (const index of doing('Fausse combinaison')) await safeWrongCode(index)
  host.emit('host:safe-reveal')
  await waitFor(() => state.safeCracker.status === 'reveal', 'moles show safe reveal')
  host.emit('host:safe-finish')
  await waitFor(() => state.safeCracker.completed && state.showFlow.currentSegment === 'dye', 'moles show safe finish')

  host.emit('host:dye-start')
  const bagTargets = doing('Sac piégé')
  for (let round = 0; round < 2; round += 1) {
    await waitFor(() => state.dyePack.status === 'ready' && state.dyePack.roundIndex === round, `moles show dye ready ${round + 1}`)
    await dyeExplodeOn(bagTargets[round] ?? null, `moles show dye ${round + 1}`)
    if (round === 0) host.emit('host:dye-next')
  }
  host.emit('host:dye-finish')
  await waitFor(() => state.dyePack.completed && state.showFlow.currentSegment === 'fm', 'moles show dye finish')
  assertMolesHidden('before Vice FM')
  // The accusation is due in this gap: nothing can start until it is run or skipped. This show skips it.
  await waitFor(() => state.step?.kind === 'accusation' && state.step.phase === 'due', 'accusation due before Vice FM')
  host.emit('host:fm-start')
  await sleep(100)
  if (state.viceFm.status !== 'idle') throw new Error('A game started while a step was due')
  host.emit('host:step-skip')
  await waitFor(() => state.step === null, 'accusation skipped')

  // Every contract the script performed is done, and only those: the same actions by loyal players completed nothing.
  const doneCount = (entry) => entry.jobs.filter((job) => job.done).length
  const pinkDone = doneCount(entryOf('pink'))
  const cyanDone = doneCount(entryOf('cyan'))
  if (pinkDone !== 3 || cyanDone !== 2) {
    throw new Error(`Contracts done: pink ${pinkDone}, cyan ${cyanDone}. ${JSON.stringify(moleEntries().map((entry) => entry.jobs))}`)
  }
  for (const entry of moleEntries()) {
    const dossier = dossiers.get(indexOfPlayer(entry.playerId))
    if (JSON.stringify(dossier.jobs.map((job) => [job.title, job.progress, job.done])) !== JSON.stringify(entry.jobs.map((job) => [job.title, job.progress, job.done]))) {
      throw new Error('A mole dossier does not match what the server counted')
    }
    for (const job of entry.jobs.filter((candidate) => candidate.done)) {
      if (!job.evidence || /Joueur \d/.test(job.evidence)) throw new Error('A completed contract stored no evidence, or evidence naming a player')
    }
  }
  passed('moles: Blackout rules and hit, contracts counted, nothing leaked during the show')

  host.emit('host:fm-start')
  await waitFor(() => state.viceFm.status === 'round', 'moles show fm round', 12_000)
  host.emit('host:fm-reveal')
  await waitFor(() => state.viceFm.status === 'reveal', 'moles show fm reveal')
  host.emit('host:fm-finish')
  await waitFor(() => state.showFlow.finished && state.finale.status === 'ready', 'moles show finale ready')

  // The finale: the reveals sit between the numbers and the take.
  const finaleSteps = ['ready', 'numbers', 'accusePink', 'molePink', 'accuseCyan', 'moleCyan', 'bill', 'take', 'winner']
  if (JSON.stringify(state.finale.steps) !== JSON.stringify(finaleSteps) || JSON.stringify(screenState.finale.steps) !== JSON.stringify(finaleSteps)) {
    throw new Error(`Finale steps with moles: ${state.finale.steps.join(', ')}`)
  }
  const molesBefore = moleEntries().map((entry) => ({ ...entry }))
  const movedBy = (entry) => doneCount(entry) * 500 + (doneCount(entry) === 3 ? 500 : 0)
  const pinkHidMoved = movedBy(molesBefore.find((entry) => entry.hidIn === 'pink'))
  const cyanHidMoved = movedBy(molesBefore.find((entry) => entry.hidIn === 'cyan'))
  if (pinkHidMoved !== 2_000 || cyanHidMoved !== 1_000) throw new Error('The amounts to move are not three contracts plus the bonus, and two contracts')
  assertMolesHidden('finale ready')
  const totalsBefore = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'numbers', 'moles finale numbers')
  await waitFor(() => screenState.finale.numbers.length === state.finale.numbers.length, 'moles finale tiles', 20_000)
  assertMolesHidden('finale numbers')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'accusePink' && screenState.finale.accusations.length === 1, 'accusation beat pink')
  if (screenState.finale.accusations[0].accused !== null || screenState.finale.moleReveals.length !== 0) throw new Error('A skipped accusation named somebody, or the truth came with the first beat')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'molePink' && screenState.finale.status === 'molePink', 'mole reveal pink')
  const revealedPink = screenState.finale.moleReveals
  if (revealedPink.length !== 1 || revealedPink[0].playerId !== entryOf('pink').playerId || revealedPink[0].hidIn !== 'pink' ||
    revealedPink[0].realCrew !== 'cyan' || revealedPink[0].moved !== pinkHidMoved || !revealedPink[0].blackoutUsed ||
    revealedPink[0].contracts.filter((contract) => contract.done).length !== 3) {
    throw new Error(`The first mole reveal is wrong: ${JSON.stringify(revealedPink)}`)
  }
  if (screenState.finale.bill !== null || crewScore('pink') !== totalsBefore.pink || crewScore('cyan') !== totalsBefore.cyan) {
    throw new Error('Money moved before the bill')
  }
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'accuseCyan' && screenState.finale.accusations.length === 2, 'accusation beat cyan')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'moleCyan' && screenState.finale.moleReveals.length === 2, 'mole reveal cyan')
  const revealedCyan = screenState.finale.moleReveals[1]
  if (revealedCyan.hidIn !== 'cyan' || revealedCyan.realCrew !== 'pink' || revealedCyan.moved !== cyanHidMoved || revealedCyan.blackoutUsed ||
    revealedCyan.contracts.filter((contract) => contract.done).length !== 2) {
    throw new Error(`The second mole reveal is wrong: ${JSON.stringify(revealedCyan)}`)
  }
  if (crewScore('pink') !== totalsBefore.pink || crewScore('cyan') !== totalsBefore.cyan) throw new Error('Money moved before the bill')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'bill' && screenState.finale.bill !== null, 'mole bill')
  const expectedBill = {
    pink: { contracts: cyanHidMoved - pinkHidMoved, accusation: 0, mission: 0, net: cyanHidMoved - pinkHidMoved },
    cyan: { contracts: pinkHidMoved - cyanHidMoved, accusation: 0, mission: 0, net: pinkHidMoved - cyanHidMoved },
  }
  if (JSON.stringify(screenState.finale.bill) !== JSON.stringify(expectedBill) || JSON.stringify(state.finale.bill) !== JSON.stringify(expectedBill)) {
    throw new Error(`The bill is wrong: ${JSON.stringify(screenState.finale.bill)}`)
  }
  // Totals after the bill equal totals before, plus and minus what moved.
  if (crewScore('pink') !== totalsBefore.pink - pinkHidMoved + cyanHidMoved || crewScore('cyan') !== totalsBefore.cyan - cyanHidMoved + pinkHidMoved) {
    throw new Error('The totals after the bill are not the totals before, plus and minus what moved')
  }
  if (!screenState.ledger.dark) throw new Error('The ledger opened before the take')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'take' && !state.ledger.dark, 'moles finale take')
  assertRevealed('moles finale take')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'winner', 'moles finale winner')
  const molesWinner = crewScore('pink') === crewScore('cyan') ? 'tie' : crewScore('pink') > crewScore('cyan') ? 'pink' : 'cyan'
  if (state.finale.winnerTeam !== molesWinner || screenState.finale.winnerTeam !== molesWinner) throw new Error('The winner was not computed after the bill')
  // From the reveal on a mole counts with their real crew: the TV state lists them there.
  for (const reveal of screenState.finale.moleReveals) {
    if (reveal.realCrew === reveal.hidIn) throw new Error('A revealed mole is still listed with the crew they hid in')
  }
  passed('moles: reveals between the numbers and the take, the bill moves the money, the winner comes after')

  // ---- Every contract, one by one: the same action by a loyal player completes nothing. ----
  const moleCheckConfig = await saveMoleConfig('contract and Blackout checks', (config) => {
    config.sequence = ['quiz', 'focus', 'wanted', 'price', 'bar', 'safe', 'dye', 'heist', 'fm']
    for (const key of miniGameKeys) config.games[key].mini = false
    for (const [key, rounds] of [['focus', 2], ['wanted', 6], ['price', 4], ['bar', 6], ['safe', 2], ['dye', 2], ['fm', 1]]) {
      config.games[key].mini = true
      config.games[key].miniRounds = rounds
    }
    // Short rounds, so a Blackout (4 s, capped at half the round) is easy to watch.
    for (const key of ['wanted', 'price', 'bar', 'fm']) config.games[key].durationMs = 4_000
    config.games.safe.durationMs = 10_000
    config.games.heist.transitionMs = 0
    config.moles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 4, accusationBefore: 'fm', voteAfter: [], voteSeconds: 30, accusationPoints: 1000, missionPoints: 500, missionGoal: 2 }
  })

  async function contractCase(title, segment, drive) {
    await dealUntil(segment, (entries) => entries.some((entry) => jobOf(entry, title)), title)
    const target = moleEntries().find((entry) => jobOf(entry, title))
    const moleIndex = indexOfPlayer(target.playerId)
    // A loyal player from the other crew, so a keypad lockout in one crew never touches the mole's.
    const loyal = loyalIndexes().find((index) => teamOfIndex(index) !== target.hidIn)
    async function check(progress, done, label) {
      await waitFor(() => {
        const job = jobOf(entryOf(target.hidIn), title)
        return job.progress === progress && job.done === done
      }, `${title}: ${label}`)
      const dossierJob = dossiers.get(moleIndex).jobs.find((job) => job.title === title)
      await waitFor(() => dossiers.get(moleIndex).jobs.find((job) => job.title === title).progress === progress, `${title}: dossier ${label}`)
      if (dossierJob === undefined) throw new Error(`${title}: the dossier lost the contract`)
      // Nothing else moved: every other contract of every mole is untouched.
      for (const entry of moleEntries()) {
        for (const job of entry.jobs) {
          if (entry.hidIn === target.hidIn && job.title === title) continue
          if (job.progress !== 0 || job.done) throw new Error(`${title} (${label}): another contract moved: ${entry.hidIn} ${job.title}`)
        }
      }
      assertMolesHidden(`${title}: ${label}`)
    }
    await drive({ moleIndex, loyal, check, target })
  }

  await contractCase('Faux départ', 'focus', async ({ moleIndex, loyal, check }) => {
    await freeBuzzerWrong(loyal, 2)
    await check(0, false, 'a loyal player judged wrong twice')
    await freeBuzzerWrong(moleIndex, 1)
    await check(1, false, 'the mole judged wrong once')
    await freeBuzzerWrong(moleIndex, 1)
    await check(2, true, 'the mole judged wrong twice')
  })
  await contractCase('Mauvaise piste', 'wanted', async ({ moleIndex, loyal, check }) => {
    const session = { started: false, round: 0 }
    await playRounds(moleCheckConfig, 'wanted', session, 3, [loyal])
    await check(0, false, 'a loyal player missed three targets')
    await playRounds(moleCheckConfig, 'wanted', session, 2, [moleIndex])
    await check(2, false, 'the mole missed two targets')
    await playRounds(moleCheckConfig, 'wanted', session, 1, [moleIndex])
    await check(3, true, 'the mole missed three targets')
  })
  await contractCase('Trop cher', 'price', async ({ moleIndex, loyal, check }) => {
    const session = { started: false, round: 0 }
    await playRounds(moleCheckConfig, 'price', session, 2, [loyal])
    await check(0, false, 'a loyal player went over the price twice')
    await playRounds(moleCheckConfig, 'price', session, 1, [moleIndex])
    await check(1, false, 'the mole went over once')
    await playRounds(moleCheckConfig, 'price', session, 1, [moleIndex])
    await check(2, true, 'the mole went over twice')
  })
  await contractCase('Mauvais pari', 'bar', async ({ moleIndex, loyal, check }) => {
    const session = { started: false, round: 0 }
    await playRounds(moleCheckConfig, 'bar', session, 3, [loyal])
    await check(0, false, 'a loyal player voted wrong three times')
    await playRounds(moleCheckConfig, 'bar', session, 3, [moleIndex])
    await check(3, true, 'the mole voted wrong three times')
  })
  await contractCase('Fausse combinaison', 'safe', async ({ moleIndex, loyal, check }) => {
    host.emit('host:safe-start')
    await waitFor(() => state.safeCracker.status === 'round', 'contract safe round', 12_000)
    await safeWrongCode(loyal)
    await check(0, false, 'a loyal player typed a wrong code')
    await safeWrongCode(moleIndex)
    await check(1, true, 'the mole typed a wrong code')
  })
  await contractCase('Sac piégé', 'dye', async ({ moleIndex, loyal, check }) => {
    host.emit('host:dye-start')
    await waitFor(() => state.dyePack.status === 'ready' && state.dyePack.roundIndex === 0, 'contract dye ready 1')
    await dyeExplodeOn(loyal, 'a loyal player holds the bag')
    await check(0, false, 'a loyal player held the bag at the explosion')
    host.emit('host:dye-next')
    await waitFor(() => state.dyePack.status === 'ready' && state.dyePack.roundIndex === 1, 'contract dye ready 2')
    await dyeExplodeOn(moleIndex, 'the mole holds the bag')
    await check(1, true, 'the mole held the bag at the explosion')
  })
  passed('moles: all six contract types count for the mole and not for a loyal player')

  // ---- The Blackout in every game that supports it, with the shorter deadline enforced. ----
  const lateAnswers = {
    wanted: (index) => acknowledge(players[index], 'player:wanted-answer', moleCheckConfig.games.wanted.rounds.find((round) => round.publicId === state.mostWanted.round.id).answer),
    price: (index) => acknowledge(players[index], 'player:price-guess', '1'),
    bar: (index) => acknowledge(players[index], 'player:bar-vote', 'bar'),
    fm: (index) => acknowledgeOnly(players[index], 'player:fm-buzz'),
    safe: (index) => acknowledge(players[index], 'player:safe-code', state.safeCracker.hostCodes[teamOfIndex(index)]),
  }
  // [game, status, clock, seconds lost, wait before the late answers]. The safe cannot be shorter than 10 s.
  for (const [segment, status, durationOf, lostSeconds, waitMs] of [
    ['wanted', () => state.mostWanted.status, () => state.mostWanted.durationMs, 2, 2_300],
    ['price', () => state.vicePrice.status, () => state.vicePrice.durationMs, 2, 2_300],
    ['bar', () => state.barOuPasBar.status, () => state.barOuPasBar.durationMs, 2, 2_300],
    ['safe', () => state.safeCracker.status, () => state.safeCracker.durationMs, 4, 6_300],
    ['fm', () => state.viceFm.status, () => state.viceFm.durationMs, 2, 2_300],
  ]) {
    await dealUntil(segment, () => true, `Blackout in ${segment}`)
    const hitEntry = moleEntries()[0]
    const hitMoleIndex = indexOfPlayer(hitEntry.playerId)
    const armedResult = await acknowledgeOnly(players[hitMoleIndex], 'player:blackout-arm')
    if (!armedResult.ok) throw new Error(`Blackout could not be armed before ${segment}`)
    host.emit(`host:${segment}-start`)
    await waitFor(() => status() === 'round', `Blackout ${segment} round`, 12_000)
    const expected = { team: hitEntry.hidIn, seconds: lostSeconds, segment, roundIndex: 0 }
    if (JSON.stringify(state.blackout) !== JSON.stringify(expected) || JSON.stringify(screenState.blackout) !== JSON.stringify(expected)) {
      throw new Error(`Blackout in ${segment}: ${JSON.stringify(state.blackout)} / ${JSON.stringify(screenState.blackout)}`)
    }
    if (durationOf() !== (segment === 'safe' ? 10_000 : 4_000)) throw new Error(`Blackout in ${segment} changed the shared clock`)
    const hitLoyal = crewMembers(hitEntry.hidIn).find((index) => !moleIndexes().includes(index))
    const otherLoyal = crewMembers(hitEntry.hidIn === 'pink' ? 'cyan' : 'pink').find((index) => !moleIndexes().includes(index))
    await sleep(waitMs)
    const late = await lateAnswers[segment](hitLoyal)
    if (late.ok) throw new Error(`The hit crew answered after its shorter deadline in ${segment}`)
    const other = await lateAnswers[segment](otherLoyal)
    if (!other.ok) throw new Error(`The other crew was refused in ${segment}`)
    assertMolesHidden(`Blackout in ${segment}`)
  }

  // The Heist: only on the turn of the crew whose card is armed.
  await dealUntil('heist', () => true, 'Blackout in the heist')
  const heistMole = entryOf('cyan')
  const heistArm = await acknowledgeOnly(players[indexOfPlayer(heistMole.playerId)], 'player:blackout-arm')
  if (!heistArm.ok) throw new Error('Blackout could not be armed before the heist')
  const heistFull = moleCheckConfig.games.heist.durationMs
  host.emit('host:heist-start')
  await waitFor(() => state.theHeist.status === 'setup' && state.theHeist.turnIndex === 0, 'heist turn 1 setup', 12_000)
  if (state.theHeist.currentTeam !== 'pink') throw new Error('The first heist turn should be the pink crew')
  host.emit('host:heist-start-turn')
  await waitFor(() => state.theHeist.status === 'turn', 'heist turn 1')
  if (state.blackout !== null || state.theHeist.durationMs !== heistFull) throw new Error('The Blackout hit the wrong heist turn')
  host.emit('host:heist-end-turn')
  await waitFor(() => state.theHeist.status === 'summary', 'heist summary 1')
  host.emit('host:heist-next')
  await waitFor(() => state.theHeist.status === 'setup' && state.theHeist.turnIndex === 1, 'heist turn 2 setup')
  host.emit('host:heist-start-turn')
  await waitFor(() => state.theHeist.status === 'turn', 'heist turn 2')
  const heistHit = { team: 'cyan', seconds: 4, segment: 'heist', roundIndex: 1 }
  if (JSON.stringify(state.blackout) !== JSON.stringify(heistHit) || JSON.stringify(screenState.blackout) !== JSON.stringify(heistHit) ||
    state.theHeist.durationMs !== heistFull - 4_000) {
    throw new Error(`The heist Blackout is wrong: ${JSON.stringify(state.blackout)} ${state.theHeist.durationMs}`)
  }
  host.emit('host:heist-end-turn')
  await waitFor(() => state.theHeist.status === 'summary', 'heist summary 2')
  assertMolesHidden('Blackout in the heist')
  passed('moles: Blackout in every supported game, the shorter deadline refuses one crew only, the heist hit follows the turn')



  // ===============================================================================================
  // Part 2: suspicion votes, the final accusation, cover, lock, missions, the verdict.
  // ===============================================================================================
  const STEP_KEYS = 'durationMs,evidence,kind,phase,startedAt,voted'
  const publicViews = () => [['TV', screenState], ...loyalIndexes().map((index) => [`phone ${index + 1}`, playerStates.get(index)])]
  // A vote shows counts only: no ballot, no accused, no verdict, no cover, no lock, no mission, in any public state.
  function assertStepPublic(label) {
    for (const [name, view] of publicViews()) {
      if (!view) continue
      if (view.step && Object.keys(view.step).sort().join() !== STEP_KEYS) throw new Error(`${label}: the ${name} got an unexpected step field: ${Object.keys(view.step)}`)
      const serialized = JSON.stringify(view)
      for (const word of ['"ballots"', '"accused"', '"verdict"', '"cover"', '"mission"', 'wrongly-accused', 'Ta couverture']) {
        if (view.finale.accusations.length === 0 && serialized.includes(word)) throw new Error(`${label}: ${word} reached the ${name}`)
      }
    }
    assertMolesHidden(label)
  }
  const ballot = (from, to) => acknowledge(players[from], 'player:ballot-cast', playerIds[to])

  async function reconnectAs(index) {
    const socket = io(playerUrl)
    sockets.push(socket)
    await waitFor(() => socket.connected, 'ballot reconnect connect')
    const joined = await acknowledge(socket, 'player:join', {
      roomCode: 'VICE27',
      nickname: `Joueur ${index + 1}`,
      avatar: 'sunset',
      playerId: playerIds[index],
      resumeToken: playerSessions[index].resumeToken,
    })
    if (!joined.ok) throw new Error(`Reconnection failed: ${joined.error}`)
    socket.disconnect()
    return joined
  }

  const partTwoConfig = await saveMoleConfig('part 2', (config) => {
    config.sequence = ['quiz', 'street', 'focus', 'wanted', 'fm']
    for (const key of miniGameKeys) config.games[key].mini = false
    // Three rounds of Most Wanted: the contract that asks for three missed targets is dealt only when the
    // game plays that many, and the jumps below need both contracts of this order.
    for (const [key, rounds] of [['street', 1], ['focus', 1], ['wanted', 3], ['fm', 3]]) {
      config.games[key].mini = true
      config.games[key].miniRounds = rounds
    }
    config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
    config.moles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 4, accusationBefore: 'fm', voteAfter: ['street', 'focus'], voteSeconds: 10, accusationPoints: 1000, missionPoints: 500, missionGoal: 2 }
    config.ending = { darkLedger: true, darkFrom: 'fm', nightInNumbers: true }
  })

  // ---- Test jumps and the quick outcomes: tie, nobody voted, clock, host close, skip, lock, cards. ----
  async function jumpUntil(kind, wanted, label) {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const before = state.updatedAt
      dossiers.clear()
      dossierLog.forEach((log) => { log.length = 0 })
      host.emit('host:test-step', kind)
      await waitFor(() => state.updatedAt !== before && state.step?.kind === kind && state.step.phase === 'evidence', `test jump ${kind}: ${label}`)
      if (wanted(moleEntries())) {
        await waitFor(() => players.every((_socket, index) => dossiers.get(index)?.crew === teamOfIndex(index)), `dossiers after the jump: ${label}`)
        return
      }
    }
    throw new Error(`Could not deal what the jump needs: ${label}`)
  }

  // Jump 1: a vote with evidence on the TV; refusals; reconnection; the clock closes it.
  await jumpUntil('vote', () => true, 'vote')
  if (screenState.step.phase !== 'evidence' || screenState.step.evidence.pink.length !== 1 || screenState.step.evidence.cyan.length !== 1) {
    throw new Error(`The test jump did not show one line of evidence per crew: ${JSON.stringify(screenState.step)}`)
  }
  assertStepPublic('vote evidence')
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote' && screenState.step.phase === 'vote', 'vote opened')
  const pinkCrew = crewMembers('pink')
  const cyanCrew = crewMembers('cyan')
  const [voterA, voterB] = pinkCrew.filter((index) => !moleIndexes().includes(index))
  const refusedSelf = await ballot(voterA, voterA)
  const refusedOtherCrew = await ballot(voterA, cyanCrew[0])
  const refusedUnknown = await acknowledge(players[voterA], 'player:ballot-cast', 'nobody')
  const refusedType = await acknowledge(players[voterA], 'player:ballot-cast', { id: playerIds[voterB] })
  const refusedNumber = await acknowledge(players[voterA], 'player:ballot-cast', 12)
  if ([refusedSelf, refusedOtherCrew, refusedUnknown, refusedType, refusedNumber].some((result) => result.ok)) throw new Error('A bad ballot was accepted')
  if ([refusedSelf, refusedOtherCrew, refusedUnknown, refusedType, refusedNumber].some((result) => /taupe|mole|loyal/i.test(result.error))) throw new Error('A ballot refusal said something about roles')
  // A reconnecting player gets their ballot back, then their sealed state.
  const openAgain = await reconnectAs(voterA)
  if (openAgain.currentBallot?.sealed !== false || openAgain.currentBallot.kind !== 'vote') throw new Error('A reconnecting voter did not get their open ballot')
  const cast = await ballot(voterA, voterB)
  if (!cast.ok) throw new Error(`A valid ballot was refused: ${cast.error}`)
  const second = await ballot(voterA, voterB)
  if (second.ok) throw new Error('A second ballot was accepted')
  const sealedAgain = await reconnectAs(voterA)
  if (sealedAgain.currentBallot?.sealed !== true) throw new Error('A reconnecting voter did not get their sealed state')
  await waitFor(() => screenState.step.voted.pink.count === 1 && screenState.step.voted.cyan.count === 0, 'the TV shows counts')
  assertStepPublic('vote open')
  // The clock closes the vote (10 s), with only one ballot in.
  await waitFor(() => state.step.phase === 'sealed', 'the clock closed the vote', 14_000)
  const late = await ballot(voterB, voterA)
  if (late.ok) throw new Error('A ballot was accepted after the vote sealed')
  if (state.moles.report.rounds.length !== 1 || state.moles.report.rounds[0].ballots.length !== 1) throw new Error('The host report lost the ballot')
  assertStepPublic('vote sealed')
  host.emit('host:step-continue')
  await waitFor(() => state.step === null, 'vote continued')

  // Jump 2: a vote the host skips records nothing.
  await jumpUntil('vote', () => true, 'skip')
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote', 'skip vote opened')
  const skipVoters = crewMembers('pink').filter((index) => !moleIndexes().includes(index))
  const skipBallot = await ballot(skipVoters[0], skipVoters[1])
  if (!skipBallot.ok) throw new Error('A valid ballot before a skip was refused')
  host.emit('host:step-skip')
  await waitFor(() => state.step === null, 'vote skipped')
  if (state.moles.report.rounds.length !== 0) throw new Error('A skipped vote recorded its ballots')

  // Jump 3: the accusation. Pink accuses its mole (right); cyan has a tie (no arrest); the host closes the vote.
  await jumpUntil('accusation', (entries) => entries.every((entry) => entry.jobs[1]?.title === 'Faux départ'), 'accusation with the buzzer contract left')
  const jumpPinkMole = entryOf('pink')
  const jumpCyanMole = entryOf('cyan')
  const jumpPinkIndex = indexOfPlayer(jumpPinkMole.playerId)
  const jumpCyanIndex = indexOfPlayer(jumpCyanMole.playerId)
  // Both cards armed before the accusation; the caught mole's never fires afterwards.
  for (const index of [jumpPinkIndex, jumpCyanIndex]) {
    const armedCard = await acknowledgeOnly(players[index], 'player:blackout-arm')
    if (!armedCard.ok) throw new Error(`Could not arm a card before the accusation: ${armedCard.error}`)
  }
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote', 'accusation vote opened')
  const pinkLoyalNow = crewMembers('pink').filter((index) => index !== jumpPinkIndex)
  const cyanLoyalNow = crewMembers('cyan').filter((index) => index !== jumpCyanIndex)
  for (const index of pinkLoyalNow) await ballot(index, jumpPinkIndex)
  // Cyan: a tie for the most ballots.
  await ballot(cyanLoyalNow[0], cyanLoyalNow[1])
  await ballot(cyanLoyalNow[1], cyanLoyalNow[0])
  assertStepPublic('accusation open')
  // Not everybody has voted: the host closes it.
  await sleep(100)
  if (state.step.phase !== 'vote') throw new Error('The vote closed before everybody voted')
  host.emit('host:step-close')
  await waitFor(() => state.step.phase === 'sealed', 'host closed the accusation')
  await waitFor(() => players.every((_socket, index) => dossiers.get(index)?.cover), 'covers dealt')
  const covers = players.map((_socket, index) => dossiers.get(index).cover)
  if (covers[jumpPinkIndex] !== 'burned' || covers[jumpCyanIndex] !== 'holds') throw new Error(`The mole cover lines are wrong: ${covers}`)
  for (const index of loyalIndexes()) if (covers[index] !== 'clear') throw new Error(`A loyal player got ${covers[index]} after a right accusation and a tie`)
  if (!dossiers.get(jumpPinkIndex).locked || dossiers.get(jumpPinkIndex).blackout !== 'locked' || dossiers.get(jumpCyanIndex).locked) throw new Error('The lock is wrong')
  if (state.moles.report.accusations.pink.verdict !== 'right' || state.moles.report.accusations.cyan.verdict !== 'none') throw new Error('The verdicts are wrong')
  assertStepPublic('accusation sealed')
  if (!screenState.step || screenState.step.kind !== 'accusation') throw new Error('The TV lost the accusation step')
  host.emit('host:step-continue')
  await waitFor(() => state.step === null, 'accusation continued')
  // The lock: the caught mole's unfinished contract stops counting; the uncaught mole's still counts.
  await freeBuzzerWrong(jumpPinkIndex, 2)
  await freeBuzzerWrong(jumpCyanIndex, 2)
  await waitFor(() => jobOf(entryOf('cyan'), 'Faux départ').done, 'the uncaught mole still completes contracts')
  if (jobOf(entryOf('pink'), 'Faux départ').done || jobOf(entryOf('pink'), 'Faux départ').progress !== 0) throw new Error('A caught mole kept completing contracts')
  // The cards: the caught mole's never fires, the uncaught mole's does in Vice FM.
  host.emit('host:fm-start')
  await waitFor(() => state.viceFm.status === 'round', 'fm after the accusation', 12_000)
  if (!state.blackout || state.blackout.team !== 'cyan' || state.blackout.segment !== 'fm') throw new Error(`The wrong card fired: ${JSON.stringify(state.blackout)}`)
  if (entryOf('pink').blackout !== 'locked') throw new Error('The caught mole card is not locked')
  // The mission of the caught mole: one answer short does nothing, the second completes it.
  const fmRound = () => partTwoConfig.games.fm.rounds.find((round) => round.publicId === state.viceFm.round.id)
  await acknowledge(players[jumpPinkIndex], 'player:fm-answer', fmRound().title)
  const otherLoyal = loyalIndexes()[0]
  await acknowledge(players[otherLoyal], 'player:fm-answer', fmRound().title)
  host.emit('host:fm-reveal')
  await waitFor(() => state.viceFm.status === 'reveal', 'fm reveal 1')
  const mission = () => entryOf('pink').mission
  if (!mission() || mission().progress !== 1 || mission().done) throw new Error(`One answer short must not complete the mission: ${JSON.stringify(mission())}`)
  if (state.moles.report.missions.some((entry) => entry.owner === state.players.find((player) => player.id === playerIds[otherLoyal]).nickname)) throw new Error('Another player got a mission')
  host.emit('host:fm-next')
  await waitFor(() => state.viceFm.status === 'round' && state.viceFm.roundIndex === 1, 'fm round 2')
  await acknowledge(players[jumpPinkIndex], 'player:fm-answer', fmRound().title)
  host.emit('host:fm-reveal')
  await waitFor(() => state.viceFm.status === 'reveal' && mission().done, 'the mission completed at its goal')
  if (dossiers.get(jumpPinkIndex).mission?.done !== true) throw new Error('The mission did not reach the mole dossier')
  passed('moles part 2: test jumps, ballots, closing by clock, host and skip, covers, lock, cards, mission')

  // ---- A whole show: votes, evidence, accusation right and wrong, missions, the finale and the bill. ----
  dossiers.clear()
  dossierLog.forEach((log) => { log.length = 0 })
  await resetToLobby('part 2 show')
  host.emit('host:quiz-start')
  await waitFor(() => state.quiz.status === 'question', 'part 2 quiz', 12_000)
  host.emit('host:quiz-reveal')
  await waitFor(() => state.quiz.status === 'reveal', 'part 2 quiz reveal')
  host.emit('host:quiz-show-leaderboard')
  await waitFor(() => state.quiz.status === 'leaderboard', 'part 2 leaderboard')
  host.emit('host:quiz-form-teams')
  await waitFor(() => state.quiz.status === 'teams' && state.moles.inPlay, 'part 2 teams')
  if (state.step !== null) throw new Error('A step was due right after the quiz')
  await waitFor(() => players.every((_socket, index) => dossiers.get(index)), 'part 2 dossiers')
  const showPink = entryOf('pink')
  const showCyan = entryOf('cyan')
  const showPinkIndex = indexOfPlayer(showPink.playerId)
  const showCyanIndex = indexOfPlayer(showCyan.playerId)
  const showPinkLoyal = crewMembers('pink').filter((index) => index !== showPinkIndex)
  const showCyanLoyal = crewMembers('cyan').filter((index) => index !== showCyanIndex)

  // After Street Scramble a vote is due; nothing can start until it is done.
  host.emit('host:street-start')
  await waitFor(() => state.streetScramble.status === 'round', 'part 2 street round', 12_000)
  host.emit('host:street-reveal')
  await waitFor(() => state.streetScramble.status === 'reveal', 'part 2 street reveal')
  host.emit('host:street-finish')
  await waitFor(() => state.step?.kind === 'vote' && state.step.phase === 'due', 'a vote is due after Street Scramble')
  host.emit('host:focus-start')
  await sleep(100)
  if (state.focus.status !== 'idle') throw new Error('A game started while a vote was due')
  if (screenState.step.evidence !== null) throw new Error('Evidence reached the TV before the step showed it')
  assertStepPublic('vote due')
  host.emit('host:step-start')
  await waitFor(() => state.step.phase === 'evidence', 'vote evidence')
  if (JSON.stringify(screenState.step.evidence) !== JSON.stringify({ pink: [], cyan: [] })) throw new Error('A vote with no sabotage should show no evidence')
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote', 'part 2 vote 1 open')
  // Everybody votes: the loyal members name their crew's mole; the moles name a crewmate. It closes by itself.
  for (const index of showPinkLoyal) await ballot(index, showPinkIndex)
  for (const index of showCyanLoyal) await ballot(index, showCyanIndex)
  await ballot(showPinkIndex, showPinkLoyal[0])
  await waitFor(() => state.step.phase === 'vote', 'still open with one player left')
  await ballot(showCyanIndex, showCyanLoyal[0])
  await waitFor(() => state.step.phase === 'sealed', 'the vote closed when everybody had voted')
  assertStepPublic('vote 1 sealed')
  host.emit('host:step-continue')
  await waitFor(() => state.step === null, 'vote 1 continued')

  // Sabotage before the second vote: the pink mole is judged wrong twice, so the evidence appears.
  await freeBuzzerWrong(showPinkIndex, 2)
  host.emit('host:focus-start')
  await waitFor(() => state.focus.status === 'round', 'part 2 focus round', 12_000)
  host.emit('host:focus-reveal')
  await waitFor(() => state.focus.status === 'reveal', 'part 2 focus reveal')
  host.emit('host:focus-finish')
  await waitFor(() => state.step?.kind === 'vote' && state.step.phase === 'due', 'a vote is due after Vice Focus')
  assertStepPublic('vote 2 due')
  host.emit('host:step-start')
  await waitFor(() => state.step.phase === 'evidence' && screenState.step.evidence !== null, 'vote 2 evidence')
  if (screenState.step.evidence.pink.length !== 1 || !screenState.step.evidence.pink[0].includes('buzzer') || screenState.step.evidence.cyan.length !== 0) {
    throw new Error(`The evidence is wrong: ${JSON.stringify(screenState.step.evidence)}`)
  }
  host.emit('host:step-skip')
  await waitFor(() => state.step === null, 'vote 2 skipped')
  if (state.moles.report.rounds.length !== 1) throw new Error('A skipped vote left a record')

  host.emit('host:wanted-start')
  for (let round = 0; round < 3; round += 1) {
    await waitFor(() => state.mostWanted.status === 'round' && state.mostWanted.roundIndex === round, `part 2 wanted ${round + 1}`)
    host.emit('host:wanted-reveal')
    await waitFor(() => state.mostWanted.status === 'reveal', `part 2 wanted reveal ${round + 1}`)
    if (round < 2) host.emit('host:wanted-next')
  }
  host.emit('host:wanted-finish')
  await waitFor(() => state.step?.kind === 'accusation' && state.step.phase === 'due', 'the accusation is due before Vice FM')
  host.emit('host:fm-start')
  await sleep(100)
  if (state.viceFm.status !== 'idle') throw new Error('Vice FM started while the accusation was due')

  // The accusation: pink names its mole (right); cyan names a loyal player (wrong).
  host.emit('host:step-start')
  await waitFor(() => state.step.phase === 'evidence', 'accusation evidence')
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote', 'accusation open')
  const wronglyAccused = showCyanLoyal[2]
  for (const index of showPinkLoyal) await ballot(index, showPinkIndex)
  await ballot(showPinkIndex, showPinkLoyal[0])
  await ballot(showCyanLoyal[0], wronglyAccused)
  await ballot(showCyanLoyal[1], wronglyAccused)
  await ballot(wronglyAccused, showCyanLoyal[0])
  assertStepPublic('accusation 2 open')
  const covered = []
  const stamp = performance.now()
  players.forEach((socket, index) => socket.once('player:dossier', (payload) => { if (payload?.cover) covered[index] = performance.now() - stamp }))
  await ballot(showCyanIndex, wronglyAccused)
  await waitFor(() => state.step.phase === 'sealed' && players.every((_socket, index) => dossiers.get(index)?.cover), 'accusation sealed with every cover line')
  const coverTimes = covered.filter((value) => value !== undefined)
  if (coverTimes.length !== 8 || Math.max(...coverTimes) - Math.min(...coverTimes) > 80) throw new Error(`The dossier lines did not go out in one turn: ${coverTimes}`)
  const showCovers = players.map((_socket, index) => dossiers.get(index).cover)
  if (showCovers[showPinkIndex] !== 'burned' || showCovers[showCyanIndex] !== 'holds' || showCovers[wronglyAccused] !== 'wrongly-accused') throw new Error(`Covers: ${showCovers}`)
  for (const index of [...showPinkLoyal, showCyanLoyal[0], showCyanLoyal[1]]) if (showCovers[index] !== 'clear') throw new Error('A loyal player not accused got the wrong line')
  if (dossiers.get(wronglyAccused).mission?.title !== 'Prouve-toi' || dossiers.get(showPinkIndex).mission?.title !== 'Agent grillé') throw new Error('The missions were not given')
  if (dossiers.get(showCyanIndex).mission || dossiers.get(showPinkLoyal[0]).mission) throw new Error('A mission was given to the wrong player')
  assertStepPublic('accusation 2 sealed')
  host.emit('host:step-continue')
  await waitFor(() => state.step === null, 'accusation 2 continued')

  // Vice FM: the caught mole is right twice (mission done), the wrongly accused once (one short).
  host.emit('host:fm-start')
  await waitFor(() => state.viceFm.status === 'round', 'part 2 fm', 12_000)
  const showFmRound = () => partTwoConfig.games.fm.rounds.find((round) => round.publicId === state.viceFm.round.id)
  for (let round = 0; round < 3; round += 1) {
    await waitFor(() => state.viceFm.status === 'round' && state.viceFm.roundIndex === round, `part 2 fm round ${round + 1}`)
    if (!showFmRound()) throw new Error('part 2 fm round missing')
    const buzzer = round < 2 ? showPinkIndex : wronglyAccused
    if (!(await acknowledgeOnly(players[buzzer], 'player:fm-buzz')).ok) throw new Error('part 2 fm buzz refused')
    await waitFor(() => state.viceFm.status === 'buzzed', `part 2 fm buzz ${round + 1}`)
    host.emit('host:fm-correct')
    await waitFor(() => state.viceFm.status === 'reveal', `part 2 fm reveal ${round + 1}`)
    if (round < 2) host.emit('host:fm-next')
  }
  host.emit('host:fm-finish')
  await waitFor(() => state.showFlow.finished && state.finale.status === 'ready', 'part 2 finale ready')
  if (!entryOf('pink').mission.done || entryOf('cyan').mission) throw new Error('Mission state is wrong at the end')
  const proveMission = state.moles.report.missions.find((entry) => entry.owner === state.players.find((player) => player.id === playerIds[wronglyAccused]).nickname)
  if (!proveMission || proveMission.done || proveMission.progress !== 1) throw new Error('The wrongly accused player should be one answer short')

  // The finale: two beats per crew, the titles, the bill. Every number is exact.
  const beforeFinale = { pink: crewScore('pink'), cyan: crewScore('cyan') }
  const names = Object.fromEntries(state.players.map((player) => [player.id, player.nickname]))
  while (state.finale.status !== 'accusePink') {
    host.emit('host:finale-next')
    const wanted = state.finale.steps[state.finale.steps.indexOf(state.finale.status) + 1]
    await waitFor(() => state.finale.status === wanted, `part 2 finale step ${wanted}`, 20_000)
  }
  assertStepPublic('finale beat one')
  if (screenState.finale.accusations[0].accused.playerId !== playerIds[showPinkIndex] || screenState.finale.moleReveals.length !== 0) throw new Error('Beat one is wrong')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'molePink', 'beat two pink')
  const pinkReveal = screenState.finale.moleReveals[0]
  if (pinkReveal.verdict !== 'right' || pinkReveal.title !== 'burned' || JSON.stringify(pinkReveal.votes) !== '[4]' && JSON.stringify(pinkReveal.votes) !== '[3]' || !pinkReveal.mission?.done) {
    throw new Error(`Pink beat two is wrong: ${JSON.stringify(pinkReveal)}`)
  }
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'accuseCyan' && screenState.finale.accusations.length === 2, 'beat one cyan')
  if (screenState.finale.accusations[1].accused.playerId !== playerIds[wronglyAccused]) throw new Error('Cyan beat one is wrong')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'moleCyan', 'beat two cyan')
  const cyanReveal = screenState.finale.moleReveals[1]
  if (cyanReveal.verdict !== 'wrong' || cyanReveal.title !== 'ghost' || cyanReveal.mission !== null) throw new Error(`Cyan beat two is wrong: ${JSON.stringify(cyanReveal)}`)
  if (crewScore('pink') !== beforeFinale.pink || crewScore('cyan') !== beforeFinale.cyan) throw new Error('Money moved before the bill')
  host.emit('host:finale-next')
  await waitFor(() => state.finale.status === 'bill', 'part 2 bill')
  // Contracts: the pink mole finished the buzzer contract (500 from pink to cyan). Accusations: pink right (+1000)
  // and cyan wrong (-1000 for cyan, +1000 for pink). Missions: the Burned Agent was done (500 back to cyan).
  const contractsMoved = doneMoved(state.moles.detail)
  const expected = {
    pink: { contracts: -contractsMoved.pink + contractsMoved.cyan, accusation: 2000, mission: -500 },
    cyan: { contracts: contractsMoved.pink - contractsMoved.cyan, accusation: -2000, mission: 500 },
  }
  for (const team of ['pink', 'cyan']) expected[team].net = expected[team].contracts + expected[team].accusation + expected[team].mission
  if (JSON.stringify(screenState.finale.bill) !== JSON.stringify(expected)) throw new Error(`The bill is wrong: ${JSON.stringify(screenState.finale.bill)} vs ${JSON.stringify(expected)}`)
  if (crewScore('pink') !== beforeFinale.pink + expected.pink.net || crewScore('cyan') !== beforeFinale.cyan + expected.cyan.net) throw new Error('The totals after the bill are wrong')
  if (crewScore('pink') + crewScore('cyan') !== beforeFinale.pink + beforeFinale.cyan) throw new Error('The sum of both crews changed')
  void names
  passed('moles part 2: votes and evidence, accusation right and wrong, covers, missions, the two beats, the bill')

  function doneMoved(entries) {
    const moved = { pink: 0, cyan: 0 }
    for (const entry of entries) moved[entry.hidIn] = entry.jobs.filter((job) => job.done).length * 500 + (entry.jobs.length >= 3 && entry.jobs.every((job) => job.done) ? 500 : 0)
    return moved
  }

  // ---- The Buy-In payout and a step in the same gap: the payout shows first. Vice FM is not played
  // after the accusation in this show, so nobody gets a mission. ----
  await saveMoleConfig('payout then step', (config) => {
    config.sequence = ['quiz', 'buyin', 'wanted', 'switch']
    for (const key of miniGameKeys) config.games[key].mini = false
    config.games.wanted.mini = true
    config.games.wanted.miniRounds = 1
    config.moles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 4, accusationBefore: 'switch', voteAfter: ['wanted'], voteSeconds: 10, accusationPoints: 1000, missionPoints: 500, missionGoal: 2 }
  })
  await dealUntil('buyin', () => true, 'payout then step')
  // Most Wanted plays one round in this show, and both of its secret jobs ask for three targets. The
  // server deals fewer jobs rather than one that cannot be finished.
  if (moleEntries().some((entry) => entry.jobs.length !== 0)) {
    throw new Error(`A contract that cannot be finished was dealt: ${JSON.stringify(moleEntries().map((entry) => entry.jobs.map((job) => job.title)))}`)
  }
  if ((state.sideJobs.detail ?? []).some((entry) => entry.job.title === 'Œil de lynx')) {
    throw new Error('A side job that cannot be finished was dealt: three targets in a game of one round')
  }
  host.emit('host:buyin-start')
  await waitFor(() => state.buyIn.status === 'betting', 'payout show betting')
  for (const team of ['pink', 'cyan']) {
    const bet = await acknowledge(players[playerIds.indexOf(state.buyIn.bankerIds[team])], 'player:buyin-bet', 0)
    if (!bet.ok) throw new Error(`A bet of nothing was refused: ${bet.error}`)
  }
  await waitFor(() => state.buyIn.status === 'sealed', 'payout show sealed')
  host.emit('host:buyin-continue')
  await waitFor(() => state.buyIn.status === 'pending' && state.showFlow.currentSegment === 'wanted', 'payout show pending')
  host.emit('host:wanted-start')
  await waitFor(() => state.mostWanted.status === 'round', 'payout show wanted', 12_000)
  host.emit('host:wanted-reveal')
  await waitFor(() => state.mostWanted.status === 'reveal', 'payout show wanted reveal')
  host.emit('host:wanted-finish')
  // Most Wanted is a vote game and the game before the accusation game: only the accusation is due.
  await waitFor(
    () => state.buyIn.status === 'payout' && state.step?.kind === 'accusation' && state.step.phase === 'due',
    'the payout and the accusation in the same gap',
  )
  host.emit('host:step-start')
  await sleep(100)
  if (state.step.phase !== 'due' || screenState.step.evidence !== null) throw new Error('A step started before the Buy-In payout was closed')
  host.emit('host:buyin-dismiss')
  await waitFor(() => state.buyIn.status === 'idle' && state.step?.phase === 'due', 'the payout closed, the step still due')
  host.emit('host:step-start')
  await waitFor(() => state.step.phase === 'evidence', 'the step starts after the payout')
  host.emit('host:step-open-vote')
  await waitFor(() => state.step.phase === 'vote', 'payout show accusation open')
  const payoutMole = indexOfPlayer(entryOf('pink').playerId)
  for (const index of crewMembers('pink').filter((candidate) => candidate !== payoutMole)) await ballot(index, payoutMole)
  host.emit('host:step-close')
  await waitFor(() => state.step.phase === 'sealed' && dossiers.get(payoutMole)?.cover === 'burned', 'payout show accusation sealed')
  // The caught mole is locked. Vice FM does not follow, so there is no mission to give.
  if (dossiers.get(payoutMole).mission !== null || !dossiers.get(payoutMole).locked || state.moles.report.missions.length !== 0) {
    throw new Error('A mission was given although Vice FM is not played after the accusation')
  }
  host.emit('host:step-continue')
  await waitFor(() => state.step === null, 'payout show accusation done')
  passed('moles part 2: the Buy-In payout comes before a step; no mission when Vice FM does not follow the accusation')

  // ===============================================================================================
  // Crowd bets on the duels (The Switch, The Alibi). Every block saves the show it needs.
  // ===============================================================================================
  const crowdCards = new Map()
  const crowdLog = players.map(() => [])
  players.forEach((socket, index) => socket.on('player:crowd-bet', (payload) => {
    crowdCards.set(index, payload)
    crowdLog[index].push(payload)
  }))
  const STAKE = 100
  const BET_KEYS = 'durationMs,kind,of,phase,placed,result,stake,startedAt'
  const clearCrowdLog = () => crowdLog.forEach((log) => { log.length = 0 })
  const placeBet = (index, choice) => acknowledge(players[index], 'player:crowd-bet', choice)
  const realScores = () => new Map(state.players.map((player) => [player.id, player.teamScore]))

  async function crowdConfig(label, edit) {
    return await saveMoleConfig(label, (config) => {
      for (const key of miniGameKeys) config.games[key].mini = false
      config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
      config.moles = { ...config.moles, enabled: false }
      config.ending = { darkLedger: false, darkFrom: 'fm', nightInNumbers: false }
      config.crowdBets = { enabled: true, stakePoints: STAKE }
      config.games.switch.transitionMs = 0
      config.games.alibi.transitionMs = 0
      edit(config)
    })
  }

  async function pickGame(segment, label) {
    const before = state.updatedAt
    host.emit('host:test-select-segment', segment)
    await waitFor(() => state.updatedAt !== before && state.showFlow.currentSegment === segment && state.quiz.status === 'teams', `picker ${segment}: ${label}`)
  }

  const everyone = () => [...Array(players.length).keys()]
  const noCards = (label) => {
    if (everyone().some((index) => crowdCards.get(index))) throw new Error(`${label}: a phone still has a bet card`)
  }

  // Counts only, on every public view and on the host console: no pick, no result.
  function assertBetsHidden(label, placedCount) {
    for (const [name, view] of [['TV', screenState], ['host', state], ...everyone().map((index) => [`phone ${index + 1}`, playerStates.get(index)])]) {
      if (Object.keys(view.crowdBet).sort().join() !== BET_KEYS) throw new Error(`${label}: unexpected bet fields on the ${name}: ${Object.keys(view.crowdBet)}`)
      if (view.crowdBet.result !== null || JSON.stringify(view).includes('"picks"')) throw new Error(`${label}: a pick reached the ${name} before the result`)
      if (view.crowdBet.placed !== placedCount) throw new Error(`${label}: the ${name} counts ${view.crowdBet.placed} bets, expected ${placedCount}`)
    }
  }

  // A phone only ever gets its own pick.
  function assertOwnPicksOnly(label, placed) {
    for (const index of everyone()) {
      for (const card of crowdLog[index]) {
        if (card && card.picked !== null && card.picked !== placed.get(index)) throw new Error(`${label}: phone ${index + 1} got a pick that is not its own: ${JSON.stringify(card)}`)
      }
    }
  }

  // What the bets should have moved: +stake for a right one, -stake for a wrong one.
  function betEffects(bets, truth) {
    const byPlayer = new Map()
    const byCrew = { pink: 0, cyan: 0 }
    for (const [index, choice] of bets) {
      const change = choice === truth ? STAKE : -STAKE
      byPlayer.set(playerIds[index], change)
      byCrew[teamOfIndex(index)] += change
    }
    return { byPlayer, byCrew }
  }

  function assertPaid(label, before, extra, bets, truth) {
    const effects = betEffects(bets, truth)
    for (const player of state.players) {
      const expected = (before.get(player.id) ?? 0) + (extra.get(player.id) ?? 0) + (effects.byPlayer.get(player.id) ?? 0)
      if (player.teamScore !== expected) throw new Error(`${label}: ${player.nickname} has ${player.teamScore}, expected ${expected}`)
    }
    for (const view of [state, screenState]) {
      const result = view.crowdBet.result
      if (!result || result.truth !== truth || result.picks.length !== bets.length) throw new Error(`${label}: wrong bet result ${JSON.stringify(result)}`)
      if (result.delta.pink !== effects.byCrew.pink || result.delta.cyan !== effects.byCrew.cyan) throw new Error(`${label}: wrong crew amounts ${JSON.stringify(result.delta)}`)
      for (const [index, choice] of bets) {
        if (!result.picks.some((pick) => pick.playerId === playerIds[index] && pick.choice === choice)) throw new Error(`${label}: pick of phone ${index + 1} missing`)
      }
    }
  }

  {
  // ---- The Switch, with the ledger dark. Money first (a match in The Alibi), so a hidden total is not zero. ----
  await crowdConfig('crowd switch', (config) => {
    config.sequence = ['quiz', 'alibi', 'switch']
    config.ending = { darkLedger: true, darkFrom: 'switch', nightInNumbers: false }
    config.games.alibi.turns = 2
    config.games.alibi.questionsPerTurn = 1
  })
  await pickGame('alibi', 'crowd switch')
  host.emit('host:alibi-start')
  for (let turn = 0; turn < 2; turn += 1) {
    await waitFor(() => state.alibi.status === 'setup' && state.alibi.turnIndex === turn, `crowd switch alibi setup ${turn + 1}`, 12_000)
    host.emit('host:alibi-start-prep')
    await waitFor(() => state.alibi.status === 'prep', 'crowd switch alibi prep')
    host.emit('host:alibi-end-prep')
    await waitFor(() => state.alibi.status === 'question', 'crowd switch alibi question')
    host.emit('host:alibi-reveal')
    await waitFor(() => state.alibi.status === 'compare', 'crowd switch alibi compare')
    host.emit('host:alibi-match')
    await waitFor(() => state.alibi.status === 'verdict', 'crowd switch alibi verdict')
    host.emit('host:alibi-next')
    await waitFor(() => state.alibi.status === 'summary', 'crowd switch alibi summary')
    if (state.crowdBet.phase === 'result' && state.crowdBet.result) throw new Error('A bet result appeared although nobody bet')
    host.emit('host:alibi-next')
  }
  await waitFor(() => state.alibi.status === 'scoreboard', 'crowd switch alibi scoreboard')
  host.emit('host:alibi-finish')
  await waitFor(() => state.showFlow.currentSegment === 'switch' && state.ledger.dark, 'crowd switch: the ledger is dark')
  host.emit('host:switch-start')
  await waitFor(() => state.theSwitch.status === 'setup' && state.theSwitch.roundIndex === 0, 'crowd switch setup', 10_000)
  clearCrowdLog()
  const duelIdx = [indexOfPlayer(state.theSwitch.insiderId), indexOfPlayer(state.theSwitch.deciderId)]
  const watchers = everyone().filter((index) => !duelIdx.includes(index))
  if (watchers.length !== 6) throw new Error('The Switch left an unexpected number of watchers')
  // Before the window.
  const tooEarly = await placeBet(watchers[0], 'insider')
  if (tooEarly.ok || state.crowdBet.phase !== 'idle') throw new Error('A bet was accepted before the bluff')
  host.emit('host:switch-start-bluff')
  await waitFor(() => state.crowdBet.phase === 'open' && screenState.crowdBet.phase === 'open' && playerStates.get(watchers[0])?.crowdBet.phase === 'open', 'crowd switch bets open with the bluff')
  if (state.crowdBet.kind !== 'switch' || state.crowdBet.of !== 6 || state.crowdBet.placed !== 0 || state.crowdBet.stake !== STAKE) {
    throw new Error(`Unexpected open bet: ${JSON.stringify(state.crowdBet)}`)
  }
  if (state.crowdBet.startedAt !== state.theSwitch.startedAt || state.crowdBet.durationMs !== state.theSwitch.durationMs) throw new Error('The bet window does not follow the bluff clock')
  await waitFor(() => watchers.every((index) => crowdCards.get(index)?.kind === 'switch' && crowdCards.get(index).picked === null) && duelIdx.every((index) => !crowdCards.get(index)), 'cards for the watchers only')
  // Refusals.
  const betRefusals = [
    ['a duel player', await placeBet(duelIdx[0], 'insider')],
    ['the other duel player', await placeBet(duelIdx[1], 'decider')],
    ['a choice of the other game', await placeBet(watchers[0], 'holds')],
    ['a word of the game', await placeBet(watchers[0], 'keep')],
    ['an empty choice', await placeBet(watchers[0], '')],
    ['a number', await placeBet(watchers[0], 1)],
    ['an object', await placeBet(watchers[0], { choice: 'insider' })],
    ['null', await placeBet(watchers[0], null)],
    ['a list', await placeBet(watchers[0], ['insider'])],
  ]
  for (const [what, result] of betRefusals) {
    if (result.ok) throw new Error(`A bet from ${what} was accepted`)
    if (typeof result.error !== 'string' || result.error.length === 0 || /sac|argent|initié|insider|decider|money|empty/i.test(result.error)) throw new Error(`The refusal for ${what} says too much or nothing: ${result.error}`)
  }
  players[watchers[0]].emit('player:crowd-bet', 'insider')
  await sleep(100)
  if (state.crowdBet.placed !== 0 || state.crowdBet.of !== 6) throw new Error('A refused bet changed the counts')
  // Five bets: three on the insider, two on the decider. The sixth watcher does not bet.
  const placed = new Map()
  const plan = [[watchers[0], 'insider'], [watchers[1], 'insider'], [watchers[2], 'decider'], [watchers[3], 'insider'], [watchers[4], 'decider']]
  for (const [index, choice] of plan) {
    const result = await placeBet(index, choice)
    if (!result.ok || result.choice !== choice) throw new Error(`A valid bet was refused: ${result.error}`)
    placed.set(index, choice)
    await waitFor(() => crowdCards.get(index)?.picked === choice && state.crowdBet.placed === placed.size && screenState.crowdBet.placed === placed.size, `bet ${placed.size} counted`)
  }
  const secondBet = await placeBet(watchers[0], 'decider')
  const sameBet = await placeBet(watchers[0], 'insider')
  if (secondBet.ok || sameBet.ok) throw new Error('A second bet was accepted')
  assertBetsHidden('switch bets open', 5)
  assertOwnPicksOnly('switch bets open', placed)
  // Reconnection: the card of a player who has not bet, the pick of one who has, nothing for a duel player.
  const backIdle = await reconnectAs(watchers[5])
  if (backIdle.currentCrowdBet?.kind !== 'switch' || backIdle.currentCrowdBet.picked !== null) throw new Error('A reconnecting watcher did not get the open card')
  const backBet = await reconnectAs(watchers[0])
  if (backBet.currentCrowdBet?.picked !== 'insider') throw new Error('A reconnecting bettor did not get their pick back')
  const backDuel = await reconnectAs(duelIdx[0])
  if (backDuel.currentCrowdBet !== null) throw new Error('A duel player got a bet card on reconnection')
  if (JSON.stringify(backIdle.state).includes('"picks"') || backIdle.state.crowdBet.result !== null) throw new Error('The join state carried a pick')
  // Dark ledger with bets placed: nothing adds up to a crew total.
  assertDark('The Switch with bets open')
  // The window closes with the bluff.
  host.emit('host:switch-end-bluff')
  await waitFor(() => state.theSwitch.status === 'decision' && state.crowdBet.phase === 'closed' && screenState.crowdBet.phase === 'closed', 'crowd switch bets closed with the decision')
  const tooLate = await placeBet(watchers[5], 'decider')
  if (tooLate.ok) throw new Error('A bet was accepted after the decision opened')
  await waitFor(() => everyone().every((index) => !crowdCards.get(index)), 'cards withdrawn when the window closed')
  assertBetsHidden('switch bets closed', 5)
  const switchBefore = realScores()
  host.emit('host:switch-decide', 'keep')
  await waitFor(() => state.theSwitch.status === 'result' && screenState.crowdBet.phase === 'result', 'crowd switch result')
  const switchTruth = state.theSwitch.moneyHolderId === state.theSwitch.insiderId ? 'insider' : 'decider'
  assertPaid('switch result', switchBefore, new Map([[state.theSwitch.moneyHolderId, 500]]), [...placed], switchTruth)
  assertDark('The Switch with bets paid')
  for (const view of [screenState, playerStates.get(watchers[0]), playerStates.get(duelIdx[0])]) {
    if (view.crowdBet.phase !== 'result' || view.crowdBet.result.picks.length !== 5) throw new Error('The result of the bets did not reach every public view')
  }
  noCards('switch result')
  // Duel two: nobody bets. Nothing moves but the money in the bag, and the bets show nothing.
  host.emit('host:switch-next')
  await waitFor(() => state.theSwitch.status === 'setup' && state.theSwitch.roundIndex === 1 && state.crowdBet.phase === 'idle' && state.crowdBet.result === null, 'crowd switch second duel')
  host.emit('host:switch-start-bluff')
  await waitFor(() => state.crowdBet.phase === 'open', 'crowd switch second bets open')
  host.emit('host:switch-end-bluff')
  await waitFor(() => state.theSwitch.status === 'decision', 'crowd switch second decision')
  const noBetBefore = realScores()
  host.emit('host:switch-decide', 'switch')
  await waitFor(() => state.theSwitch.status === 'result', 'crowd switch second result')
  for (const player of state.players) {
    const expected = (noBetBefore.get(player.id) ?? 0) + (player.id === state.theSwitch.moneyHolderId ? 500 : 0)
    if (player.teamScore !== expected) throw new Error('A duel without bets changed a score by something else than the bag')
  }
  if (state.crowdBet.result !== null || screenState.crowdBet.result !== null || state.crowdBet.phase === 'result') throw new Error('An empty bet produced a result')
  passed('crowd bets: The Switch opens with the bluff and closes with the decision; exact totals right and wrong; no bet changes nothing')
  passed('crowd bets: refusals (duel players, no crew, second bet, bad choice, bad payload, before and after the window) say why and nothing else')
  passed('crowd bets: reconnection brings back the card, the pick, or nothing for a duel player')
  passed('crowd bets: before the result only counts leave the server, and a phone only gets its own pick')
  passed('crowd bets: the dark ledger still shows no total with bets placed and paid')

  // ---- The Alibi: holds with more than half of the questions matched, falls otherwise. ----
  await crowdConfig('crowd alibi', (config) => {
    config.sequence = ['quiz', 'alibi']
    config.games.alibi.turns = 2
    config.games.alibi.questionsPerTurn = 2
  })
  await pickGame('alibi', 'crowd alibi')
  host.emit('host:alibi-start')
  const alibiTurns = [
    { judges: ['match', 'match'], truth: 'holds', bets: [['falls'], ['holds'], ['holds'], ['falls']] },
    { judges: ['match', 'mismatch'], truth: 'falls', bets: [['holds'], ['falls'], ['falls']] },
  ]
  for (const [turnIndex, turn] of alibiTurns.entries()) {
    await waitFor(() => state.alibi.status === 'setup' && state.alibi.turnIndex === turnIndex, `crowd alibi setup ${turnIndex + 1}`, 12_000)
    if (state.crowdBet.phase !== 'idle' || state.crowdBet.result !== null) throw new Error('The previous turn left a bet behind')
    clearCrowdLog()
    const suspects = state.alibi.suspectIds.map(indexOfPlayer)
    // The suspects' own crew mates come first: they bet against their own crew.
    const crowd = everyone().filter((index) => !suspects.includes(index)).sort((left, right) => Number(teamOfIndex(right) === state.alibi.team) - Number(teamOfIndex(left) === state.alibi.team))
    const early = await placeBet(crowd[0], 'holds')
    if (early.ok) throw new Error('An alibi bet was accepted before the preparation')
    host.emit('host:alibi-start-prep')
    await waitFor(() => state.alibi.status === 'prep' && state.crowdBet.phase === 'open' && screenState.crowdBet.phase === 'open', `crowd alibi bets open ${turnIndex + 1}`)
    if (state.crowdBet.kind !== 'alibi' || state.crowdBet.of !== 6 || state.crowdBet.startedAt !== state.alibi.startedAt || state.crowdBet.durationMs !== state.alibi.durationMs) throw new Error(`Unexpected alibi bet window: ${JSON.stringify(state.crowdBet)}`)
    await waitFor(() => crowd.every((index) => crowdCards.get(index)?.kind === 'alibi' && crowdCards.get(index).picked === null) && suspects.every((index) => !crowdCards.get(index)), `alibi cards ${turnIndex + 1}`)
    for (const [what, result] of [
      ['a suspect', await placeBet(suspects[0], 'holds')],
      ['the other suspect', await placeBet(suspects[1], 'falls')],
      ['a choice of The Switch', await placeBet(crowd[0], 'insider')],
      ['a number', await placeBet(crowd[0], 0)],
      ['an object', await placeBet(crowd[0], { choice: 'holds' })],
    ]) {
      if (result.ok) throw new Error(`An alibi bet from ${what} was accepted`)
    }
    const alibiPlaced = new Map()
    for (const [offset, [choice]] of turn.bets.entries()) {
      // A player of the suspects' own crew may bet against it.
      const result = await placeBet(crowd[offset], choice)
      if (!result.ok) throw new Error(`A valid alibi bet was refused: ${result.error}`)
      alibiPlaced.set(crowd[offset], choice)
    }
    await waitFor(() => state.crowdBet.placed === alibiPlaced.size && screenState.crowdBet.placed === alibiPlaced.size, `alibi bets counted ${turnIndex + 1}`)
    if (!crowd.some((index) => alibiPlaced.has(index) && teamOfIndex(index) === state.alibi.team)) throw new Error('No crew mate of the suspects bet in this check')
    assertBetsHidden('alibi bets open', alibiPlaced.size)
    assertOwnPicksOnly('alibi bets open', alibiPlaced)
    host.emit('host:alibi-end-prep')
    await waitFor(() => state.alibi.status === 'question' && state.crowdBet.phase === 'closed', `alibi bets closed with the first question ${turnIndex + 1}`)
    const lateBet = await placeBet(crowd[5], 'holds')
    if (lateBet.ok) throw new Error('An alibi bet was accepted once the first question opened')
    await waitFor(() => everyone().every((index) => !crowdCards.get(index)), 'alibi cards withdrawn')
    const turnBefore = realScores()
    const matchPaid = new Map()
    for (const [questionIndex, judge] of turn.judges.entries()) {
      if (questionIndex > 0) {
        host.emit('host:alibi-next')
        await waitFor(() => state.alibi.status === 'question' && state.alibi.questionIndex === questionIndex, `alibi question ${questionIndex + 1}`)
      }
      host.emit('host:alibi-reveal')
      await waitFor(() => state.alibi.status === 'compare', 'alibi compare')
      host.emit(judge === 'match' ? 'host:alibi-match' : 'host:alibi-mismatch')
      await waitFor(() => state.alibi.status === 'verdict', 'alibi verdict')
      if (judge === 'match') matchPaid.set(state.alibi.suspectIds[0], (matchPaid.get(state.alibi.suspectIds[0]) ?? 0) + 150)
      if (state.crowdBet.phase === 'result') throw new Error('The bets were paid before the summary')
    }
    for (const player of state.players) {
      if (player.teamScore !== (turnBefore.get(player.id) ?? 0) + (matchPaid.get(player.id) ?? 0)) throw new Error('A bet moved money before the turn summary')
    }
    host.emit('host:alibi-next')
    await waitFor(() => state.alibi.status === 'summary' && screenState.crowdBet.phase === 'result', `alibi summary ${turnIndex + 1}`)
    assertPaid(`alibi turn ${turnIndex + 1}`, turnBefore, matchPaid, [...alibiPlaced], turn.truth)
    if (everyone().some((index) => crowdCards.get(index))) throw new Error('A bet card is still on a phone at the summary')
    if (turnIndex === 0) host.emit('host:alibi-next')
  }
  passed('crowd bets: The Alibi opens with the preparation, closes with the first question, pays at the summary (holds above half, falls at half), exact totals')

  // ---- Feature off: nothing opens, the event is refused, the scores are those of the plain games. ----
  await crowdConfig('crowd off', (config) => {
    config.sequence = ['quiz', 'switch', 'alibi']
    config.crowdBets = { enabled: false, stakePoints: STAKE }
    config.games.alibi.turns = 1
    config.games.alibi.questionsPerTurn = 1
  })
  await pickGame('switch', 'crowd off')
  host.emit('host:switch-start')
  await waitFor(() => state.theSwitch.status === 'setup', 'crowd off switch setup', 10_000)
  const offDuel = [indexOfPlayer(state.theSwitch.insiderId), indexOfPlayer(state.theSwitch.deciderId)]
  const offWatchers = everyone().filter((index) => !offDuel.includes(index))
  host.emit('host:switch-start-bluff')
  await waitFor(() => state.theSwitch.status === 'bluff', 'crowd off switch bluff')
  await sleep(100)
  if (state.crowdBet.phase !== 'idle' || screenState.crowdBet.phase !== 'idle' || everyone().some((index) => crowdCards.get(index))) throw new Error('A bet opened although crowd bets are off')
  if ((await placeBet(offWatchers[0], 'insider')).ok) throw new Error('A bet was accepted although crowd bets are off')
  host.emit('host:switch-end-bluff')
  await waitFor(() => state.theSwitch.status === 'decision', 'crowd off switch decision')
  const offBefore = realScores()
  host.emit('host:switch-decide', 'keep')
  await waitFor(() => state.theSwitch.status === 'result', 'crowd off switch result')
  for (const player of state.players) {
    if (player.teamScore !== (offBefore.get(player.id) ?? 0) + (player.id === state.theSwitch.moneyHolderId ? 500 : 0)) throw new Error('A score changed with crowd bets off (The Switch)')
  }
  if (state.crowdBet.phase !== 'idle' || state.crowdBet.result !== null) throw new Error('The bets left a trace with the feature off (The Switch)')
  await pickGame('alibi', 'crowd off alibi')
  host.emit('host:alibi-start')
  await waitFor(() => state.alibi.status === 'setup', 'crowd off alibi setup', 12_000)
  host.emit('host:alibi-start-prep')
  await waitFor(() => state.alibi.status === 'prep', 'crowd off alibi prep')
  await sleep(100)
  if (state.crowdBet.phase !== 'idle' || everyone().some((index) => crowdCards.get(index))) throw new Error('An alibi bet opened although crowd bets are off')
  host.emit('host:alibi-end-prep')
  await waitFor(() => state.alibi.status === 'question', 'crowd off alibi question')
  const offAlibiBefore = realScores()
  host.emit('host:alibi-reveal')
  await waitFor(() => state.alibi.status === 'compare', 'crowd off alibi compare')
  host.emit('host:alibi-match')
  await waitFor(() => state.alibi.status === 'verdict', 'crowd off alibi verdict')
  host.emit('host:alibi-next')
  await waitFor(() => state.alibi.status === 'summary', 'crowd off alibi summary')
  for (const player of state.players) {
    if (player.teamScore !== (offAlibiBefore.get(player.id) ?? 0) + (player.id === state.alibi.suspectIds[0] ? 150 : 0)) throw new Error('A score changed with crowd bets off (The Alibi)')
  }
  if (state.crowdBet.phase !== 'idle' || state.crowdBet.result !== null) throw new Error('The bets left a trace with the feature off (The Alibi)')
  passed('crowd bets: feature off, no bet opens, the event is refused, scores are those of the plain games')

  // ---- Settings: validation, and what reaches the TV and the phones. ----
  await resetToLobby('crowd settings')
  const betSettings = await acknowledgeOnly(admin, 'admin:get-config')
  for (const [what, crowdBets] of [
    ['a stake above 1000', { enabled: true, stakePoints: 1001 }],
    ['a negative stake', { enabled: true, stakePoints: -1 }],
    ['a fractional stake', { enabled: true, stakePoints: 2.5 }],
    ['a stake that is text', { enabled: true, stakePoints: '50' }],
    ['a flag that is text', { enabled: 'yes', stakePoints: 50 }],
  ]) {
    const bad = structuredClone(betSettings.config)
    bad.crowdBets = crowdBets
    const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: betSettings.config.revision })
    if (refused.ok || !refused.errors.some((error) => error.includes('crowdBets'))) throw new Error(`The settings accepted ${what}: ${JSON.stringify(refused).slice(0, 300)}`)
  }
  const goodBets = structuredClone(betSettings.config)
  goodBets.crowdBets = { enabled: true, stakePoints: 1000 }
  const savedBets = await acknowledge(admin, 'admin:save-config', { config: goodBets, expectedRevision: betSettings.config.revision })
  if (!savedBets.ok) throw new Error(`A valid bet setting was refused: ${savedBets.errors?.join(' ')}`)
  await waitFor(() => state.settings.crowdBets.stakePoints === 1000 && screenState.settings.crowdBets.stakePoints === 1000 && playerStates.get(0).settings.crowdBets.enabled === true, 'bet settings reached every view')
  passed('crowd bets: settings are validated and reach the host, the TV and the phones')

  }

  // ===============================================================================================
  // Loading screens between two games. Every block saves the show it needs.
  // ===============================================================================================
  {
    const loadingShow = (label, loading, extra = () => {}) => saveMoleConfig(label, (config) => {
      config.sequence = ['quiz', 'street', 'focus', 'wanted', 'price']
      for (const key of miniGameKeys) { config.games[key].mini = false }
      for (const key of ['street', 'focus', 'wanted', 'price']) { config.games[key].mini = true; config.games[key].miniRounds = 1 }
      config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
      config.moles = { ...config.moles, enabled: false }
      config.ending = { darkLedger: false, darkFrom: 'fm', nightInNumbers: false }
      config.loading = loading
      extra(config)
    })
    async function quizToTeams(label) {
      host.emit('host:quiz-start')
      await waitFor(() => state.quiz.status === 'question', `${label} quiz`, 12_000)
      host.emit('host:quiz-reveal')
      await waitFor(() => state.quiz.status === 'reveal', `${label} quiz reveal`)
      host.emit('host:quiz-show-leaderboard')
      await waitFor(() => state.quiz.status === 'leaderboard', `${label} leaderboard`)
      host.emit('host:quiz-form-teams')
      await waitFor(() => state.quiz.status === 'teams', `${label} teams`)
    }
    // Plays one mini game of the show to its end: the gap after it begins.
    async function finishMini(segment) {
      const [name, round, reveal] = { street: ['street', 'round', 'reveal'], focus: ['focus', 'round', 'reveal'], wanted: ['wanted', 'round', 'reveal'], price: ['price', 'round', 'reveal'] }[segment]
      const game = { street: () => state.streetScramble, focus: () => state.focus, wanted: () => state.mostWanted, price: () => state.vicePrice }[segment]
      host.emit(`host:${name}-start`)
      await waitFor(() => game().status === round, `${segment} round`, 12_000)
      host.emit(`host:${name}-reveal`)
      await waitFor(() => game().status === reveal, `${segment} reveal`)
      host.emit(`host:${name}-finish`)
      await waitFor(() => game().completed || state.showFlow.currentSegment !== segment, `${segment} finished`)
    }
    const nicknames = () => state.players.filter((player) => player.connected && player.team).map((player) => player.nickname)
    const allViews = () => [['host', state], ['TV', screenState], ...players.map((_socket, index) => [`phone ${index + 1}`, playerStates.get(index)])]
    function assertSameTip(label) {
      for (const [name, view] of allViews()) {
        if (view.loading.active !== state.loading.active || view.loading.tip !== state.loading.tip) throw new Error(`${label}: the ${name} has another loading state: ${JSON.stringify(view.loading)}`)
      }
    }

    // A tip with a name, at each gap but the one after the quiz; the same on every screen.
    await loadingShow('loading tips', { enabled: true, tips: ['Chargement des excuses de {joueur}…', 'Une phrase sans nom.'] })
    await quizToTeams('loading tips')
    if (state.loading.active || state.loading.tip !== null) throw new Error('The gap after the quiz got a loading screen')
    assertSameTip('after the quiz')
    const seen = []
    for (const segment of ['street', 'focus', 'wanted']) {
      await finishMini(segment)
      if (!state.loading.active || typeof state.loading.tip !== 'string') throw new Error(`No tip after ${segment}`)
      assertSameTip(`after ${segment}`)
      const tip = state.loading.tip
      await sleep(150)
      if (state.loading.tip !== tip) throw new Error('The tip changed during the gap')
      if (tip.includes('{joueur}')) throw new Error('The placeholder was not replaced')
      // « de Léa » or « d’Ali »: the e goes before a name that starts with a vowel sound.
      const excuses = /^Chargement des excuses (?:de |d’)(.+)…$/.exec(tip)
      if (excuses && !nicknames().includes(excuses[1])) throw new Error(`The name in the tip is not a connected player with a crew: ${tip}`)
      seen.push(tip)
    }
    if (new Set(seen.slice(0, 2)).size !== 2) throw new Error(`A tip came back before the list was used: ${seen}`)
    // Tests repeat the screen: every window of three picks over a list of three has each tip once.
    await loadingShow('loading cycle', { enabled: true, tips: ['Un.', 'Deux.', 'Trois.'] })
    host.emit('host:test-select-segment', 'street')
    await waitFor(() => state.showFlow.currentSegment === 'street' && state.quiz.status === 'teams', 'loading cycle picker')
    if (state.loading.active) throw new Error('The test picker left a loading screen')
    const picks = []
    for (let index = 0; index < 6; index += 1) {
      const before = state.updatedAt
      host.emit('host:test-loading')
      await waitFor(() => state.updatedAt !== before && state.loading.active, `test loading ${index + 1}`)
      picks.push(state.loading.tip)
    }
    if (new Set(picks.slice(0, 3)).size !== 3 || new Set(picks.slice(3)).size !== 3) throw new Error(`A tip repeated before the list was used: ${picks}`)
    passed('loading screens: one tip per gap after a game, none after the quiz, the same on the host, the TV and the phones, named after a connected crew player, no repeat before the list is used')

    // Off, and an empty list.
    await loadingShow('loading off', { enabled: false, tips: ['Jamais.'] })
    await quizToTeams('loading off')
    await finishMini('street')
    if (state.loading.active || state.loading.tip !== null) throw new Error('A loading screen appeared with the feature off')
    await loadingShow('loading empty', { enabled: true, tips: [] })
    await quizToTeams('loading empty')
    await finishMini('street')
    if (!state.loading.active || state.loading.tip !== null) throw new Error('An empty list should show the screen with no tip')
    assertSameTip('empty list')
    passed('loading screens: feature off gives no screen, an empty list gives a screen without a tip')

    // Settings.
    await resetToLobby('loading settings')
    const loadingSettings = await acknowledgeOnly(admin, 'admin:get-config')
    for (const [what, loading] of [
      ['61 tips', { enabled: true, tips: Array.from({ length: 61 }, (_x, index) => `Phrase ${index}`) }],
      ['an empty tip', { enabled: true, tips: ['ok', ''] }],
      ['a tip of 161 characters', { enabled: true, tips: ['x'.repeat(161)] }],
      ['a tip that is not text', { enabled: true, tips: [12] }],
      ['tips that are not a list', { enabled: true, tips: 'une phrase' }],
      ['a flag that is text', { enabled: 'oui', tips: [] }],
    ]) {
      const bad = structuredClone(loadingSettings.config)
      bad.loading = loading
      const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: loadingSettings.config.revision })
      if (refused.ok || !refused.errors.some((error) => error.includes('loading'))) throw new Error(`The settings accepted ${what}`)
    }
    const goodLoading = structuredClone(loadingSettings.config)
    goodLoading.loading = { enabled: true, tips: ['x'.repeat(160), 'Salut {joueur}'] }
    const savedLoading = await acknowledge(admin, 'admin:save-config', { config: goodLoading, expectedRevision: loadingSettings.config.revision })
    if (!savedLoading.ok) throw new Error(`A valid loading setting was refused: ${savedLoading.errors?.join(' ')}`)
    await waitFor(() => state.settings.loading.tips.length === 2 && screenState.settings.loading.tips.length === 2 && playerStates.get(0).settings.loading.enabled === true, 'loading settings reached every view')
    passed('loading screens: settings are validated and reach the host, the TV and the phones')

    // ===============================================================================================
    // Police raids. Every block saves the show it needs.
    // ===============================================================================================
    const raidCards = new Map()
    players.forEach((socket, index) => socket.on('player:raid', (payload) => { raidCards.set(index, payload) }))
    const raidTap = (index) => acknowledgeOnly(players[index], 'player:raid-tap')
    const raidShow = (label, raids, extra = () => {}) => saveMoleConfig(label, (config) => {
      config.sequence = ['quiz', 'street', 'focus', 'wanted', 'price']
      for (const key of miniGameKeys) { config.games[key].mini = false }
      for (const key of ['street', 'focus', 'wanted', 'price']) { config.games[key].mini = true; config.games[key].miniRounds = 1 }
      config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
      config.moles = { ...config.moles, enabled: false }
      config.ending = { darkLedger: false, darkFrom: 'fm', nightInNumbers: false }
      config.loading = { enabled: true, tips: ['Chargement des excuses de {joueur}…'] }
      config.raids = { enabled: true, count: 10, finePoints: 100, tapSeconds: 3, ...raids }
      extra(config)
    })
    const gameStates = () => [state.streetScramble, state.focus, state.mostWanted, state.vicePrice]
    const scoresNow = () => new Map(state.players.map((player) => [player.id, player.teamScore]))
    function assertScoresUnchanged(label, before) {
      for (const player of state.players) {
        if (player.teamScore !== before.get(player.id)) throw new Error(`${label}: ${player.nickname} changed from ${before.get(player.id)} to ${player.teamScore}`)
      }
    }
    // Nothing the TV or a phone receives tells that a raid is due.
    function assertRaidHidden(label) {
      for (const [name, view] of [['TV', screenState], ...players.map((_socket, index) => [`phone ${index + 1}`, playerStates.get(index)])]) {
        if (view.step !== null) throw new Error(`${label}: the ${name} got a step while a raid was due: ${JSON.stringify(view.step)}`)
        if (JSON.stringify(view).includes('"kind":"raid"')) throw new Error(`${label}: the ${name} state mentions a raid`)
      }
      if (everyIndex().some((index) => raidCards.get(index))) throw new Error(`${label}: a phone got a raid card while it was due`)
    }
    const everyIndex = () => [...Array(players.length).keys()]
    const raidDue = () => state.step?.kind === 'raid' && state.step.phase === 'due'

    // Runs the raid that has just become due. `mode`: 'all' (everybody touches, in order), 'partial' (the first
    // five touch, the clock ends it), 'cancel-due', 'cancel-on'.
    async function playRaid(label, mode) {
      const before = scoresNow()
      assertRaidHidden(`${label} (due)`)
      // Nothing can start while it is due, and a touch is refused before it is on.
      const nextStart = { focus: 'host:focus-start', wanted: 'host:wanted-start', price: 'host:price-start' }[state.showFlow.currentSegment]
      if (nextStart) {
        host.emit(nextStart)
        await sleep(150)
        if (gameStates().some((game) => game.status !== 'idle')) throw new Error(`${label}: a game started while a raid was due`)
      }
      const early = await raidTap(0)
      if (early.ok) throw new Error(`${label}: a touch was accepted before the raid was on`)
      if (/descente|police|raid/i.test(early.error)) throw new Error(`${label}: the refusal tells a raid exists: ${early.error}`)
      if (mode === 'cancel-due') {
        host.emit('host:step-skip')
        await waitFor(() => state.step === null, `${label}: cancelled while due`)
        await sleep(5_500)
        if (state.step !== null) throw new Error(`${label}: a cancelled raid started anyway`)
        assertScoresUnchanged(`${label} cancelled`, before)
        return
      }
      await waitFor(() => state.step?.kind === 'raid' && state.step.phase === 'on' && screenState.step?.phase === 'on', `${label}: it started by itself`, 9_000)
      await waitFor(() => players.every((_socket, index) => playerStates.get(index).step?.phase === 'on' && raidCards.get(index)?.touched === false), `${label}: every phone has the button`)
      if (state.step.durationMs !== 3_000) throw new Error(`${label}: the clock is not the setting`)
      if (mode === 'cancel-on') {
        host.emit('host:step-skip')
        await waitFor(() => state.step === null && screenState.step === null, `${label}: cancelled while on`)
        await sleep(300)
        if (everyIndex().some((index) => raidCards.get(index))) throw new Error(`${label}: a phone kept the button after the cancel`)
        assertScoresUnchanged(`${label} cancelled`, before)
        return
      }
      const touchers = mode === 'all' ? everyIndex() : [0, 1, 2, 3, 4]
      for (const index of touchers) {
        const result = await raidTap(index)
        if (!result.ok) throw new Error(`${label}: a touch was refused: ${result.error}`)
        await sleep(15)
        if (mode === 'all' && index === 0) {
          const again = await raidTap(0)
          if (again.ok) throw new Error(`${label}: a second touch was accepted`)
          await waitFor(() => raidCards.get(0)?.touched === true && screenState.step.voted.pink.count + screenState.step.voted.cyan.count === 1, `${label}: first touch counted`)
        }
      }
      await waitFor(() => state.step?.phase === 'result' && screenState.step?.phase === 'result', `${label}: the result`, 8_000)
      const raid = state.step.raid
      const never = everyIndex().filter((index) => !touchers.includes(index)).map((index) => playerIds[index])
      if (mode === 'all') {
        if (raid.caughtId !== playerIds[7] || !raid.touched || raid.fastestId !== playerIds[0]) throw new Error(`${label}: wrong player caught: ${JSON.stringify(raid)}`)
      } else if (!never.includes(raid.caughtId) || raid.touched || raid.fastestId !== playerIds[0]) {
        throw new Error(`${label}: a player who never touched should be caught first: ${JSON.stringify(raid)}`)
      }
      if (raid.fine !== 100) throw new Error(`${label}: wrong fine`)
      // One fine, exactly, on the caught player.
      for (const player of state.players) {
        const expected = before.get(player.id) - (player.id === raid.caughtId ? 100 : 0)
        if (player.teamScore !== expected) throw new Error(`${label}: ${player.nickname} has ${player.teamScore}, expected ${expected}`)
      }
      for (const view of [screenState, playerStates.get(3)]) {
        if (JSON.stringify(view.step.raid) !== JSON.stringify(raid)) throw new Error(`${label}: the result differs on a public view`)
      }
      const after = await raidTap(2)
      if (after.ok) throw new Error(`${label}: a touch was accepted after the raid`)
      await waitFor(() => everyIndex().every((index) => !raidCards.get(index)), `${label}: the buttons went away`)
      // The result ends by itself.
      await waitFor(() => state.step === null && screenState.step === null, `${label}: the result ended by itself`, 9_000)
      if (!state.loading.active) throw new Error(`${label}: the loading screen did not come back`)
      return raid
    }

    // ---- A show with raids everywhere, the ledger dark from the third game. ----
    await raidShow('raids main', { count: 10 }, (config) => {
      config.ending = { darkLedger: true, darkFrom: 'wanted', nightInNumbers: false }
    })
    await quizToTeams('raids main')
    if (state.step !== null) throw new Error('A raid struck after the quiz')
    await award('pink', 4)
    await award('cyan', 4)
    assertRaidHidden('after the quiz')
    let raidsPlayed = 0
    for (const [segment, mode] of [['street', 'all'], ['focus', 'partial'], ['wanted', 'cancel-due']]) {
      host.emit(`host:${segment === 'wanted' ? 'wanted' : segment}-start`)
      await waitFor(() => (segment === 'street' ? state.streetScramble : segment === 'focus' ? state.focus : state.mostWanted).status === 'round', `${segment} round`, 12_000)
      host.emit(`host:${segment}-reveal`)
      await waitFor(() => (segment === 'street' ? state.streetScramble : segment === 'focus' ? state.focus : state.mostWanted).status === 'reveal', `${segment} reveal`)
      host.emit(`host:${segment}-finish`)
      await waitFor(() => raidDue(), `a raid is due after ${segment}`)
      await playRaid(`raid after ${segment}`, mode)
      raidsPlayed += 1
      if (state.ledger.dark) assertDark(`dark ledger after the raid that follows ${segment}`)
    }
    if (raidsPlayed !== 3) throw new Error('Not every qualifying gap got a raid')
    passed('raids: the draw takes every qualifying gap when count is higher; none after the quiz; nothing public while it is due; it starts by itself and blocks the games')
    passed('raids: touches refused before and after and twice; the slowest pays one exact fine; a player who never touched is caught first; the result ends by itself')
    passed('raids: the host can cancel while due (and it never starts later) and nobody pays; the dark ledger still shows no total after a fine')

    // ---- count 1: exactly one of the three qualifying gaps; cancelled while on. ----
    await raidShow('raids count one', { count: 1 })
    await quizToTeams('raids count one')
    let struck = 0
    for (const segment of ['street', 'focus', 'wanted']) {
      await finishMini(segment)
      if (raidDue()) { await playRaid(`count one after ${segment}`, 'cancel-on'); struck += 1 }
      else if (state.step !== null) throw new Error('Another kind of step appeared')
    }
    if (struck !== 1) throw new Error(`count 1 gave ${struck} raids`)
    passed('raids: count is respected, and a raid cancelled while on costs nobody anything')

    // ---- Votes and the accusation take their gaps; the test picker draws none. ----
    await raidShow('raids and moles', { count: 10 }, (config) => {
      config.moles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 4, accusationBefore: 'price', voteAfter: ['street', 'focus'], voteSeconds: 10, accusationPoints: 1000, missionPoints: 500, missionGoal: 2 }
    })
    await quizToTeams('raids and moles')
    for (const [segment, kind] of [['street', 'vote'], ['focus', 'vote'], ['wanted', 'accusation']]) {
      const game = { street: () => state.streetScramble, focus: () => state.focus, wanted: () => state.mostWanted }[segment]
      host.emit(`host:${segment}-start`)
      await waitFor(() => game().status === 'round', `${segment} round`, 12_000)
      host.emit(`host:${segment}-reveal`)
      await waitFor(() => game().status === 'reveal', `${segment} reveal`)
      host.emit(`host:${segment}-finish`)
      await waitFor(() => state.step?.kind === kind && state.step.phase === 'due', `a ${kind} is due after ${segment}`)
      host.emit('host:step-skip')
      await waitFor(() => state.step === null, `${kind} skipped`)
      await sleep(200)
      if (state.step !== null) throw new Error(`A raid struck in a gap where a ${kind} was due`)
    }
    await raidShow('raids picker', { count: 10 })
    host.emit('host:test-select-segment', 'street')
    await waitFor(() => state.showFlow.currentSegment === 'street' && state.quiz.status === 'teams', 'raids picker')
    for (const segment of ['street', 'focus', 'wanted']) {
      await finishMini(segment)
      await sleep(1_000)
      if (state.step !== null) throw new Error('The test picker drew a raid')
    }
    passed('raids: not in a gap with a vote or the accusation; the test picker draws none')

    // ---- The host button. ----
    await raidShow('raids host button', { count: 0 })
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step !== null) throw new Error('A raid started before the crews were formed')
    await quizToTeams('raids host button')
    host.emit('host:street-start')
    await waitFor(() => state.streetScramble.status === 'round', 'host button street', 12_000)
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step !== null) throw new Error('The host button worked during a game')
    host.emit('host:street-reveal')
    await waitFor(() => state.streetScramble.status === 'reveal', 'host button street reveal')
    host.emit('host:street-finish')
    await waitFor(() => state.streetScramble.completed && state.showFlow.currentSegment === 'focus', 'host button street done')
    if (state.step !== null) throw new Error('count 0 still drew a raid')
    host.emit('host:raid-start')
    await waitFor(() => raidDue(), 'the host button started a raid')
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step?.phase !== 'due') throw new Error('The host button worked while a raid was due')
    await playRaid('host raid', 'all')
    host.emit('host:test-select-segment', 'finale')
    await waitFor(() => state.showFlow.finished, 'host button finale')
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step !== null) throw new Error('The host button worked in the finale')
    await raidShow('raids host buyin', { count: 0 }, (config) => {
      config.sequence = ['quiz', 'buyin', 'wanted']
    })
    host.emit('host:test-select-segment', 'buyin')
    await waitFor(() => state.showFlow.currentSegment === 'buyin' && state.quiz.status === 'teams', 'host button buyin')
    await award('pink', 1)
    host.emit('host:buyin-start')
    await waitFor(() => state.buyIn.status === 'betting', 'the Buy-In is betting', 12_000)
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step !== null) throw new Error('The host button worked during the Buy-In')
    passed('raids: the host button starts one outside the draw, and is refused before the crews, during a game, a raid, the Buy-In and the finale')

    // ---- Off, and settings. ----
    await raidShow('raids off', { enabled: false, count: 10 })
    await quizToTeams('raids off')
    for (const segment of ['street', 'focus', 'wanted']) {
      await finishMini(segment)
      await sleep(300)
      if (state.step !== null) throw new Error('A raid struck with the feature off')
    }
    host.emit('host:raid-start')
    await sleep(150)
    if (state.step !== null) throw new Error('The host button worked with the feature off')
    passed('raids: feature off, no draw, no raid, the button is refused')

    await resetToLobby('raid settings')
    const raidSettings = await acknowledgeOnly(admin, 'admin:get-config')
    for (const [what, raids] of [
      ['a count of 11', { enabled: true, count: 11, finePoints: 100, tapSeconds: 8 }],
      ['a negative count', { enabled: true, count: -1, finePoints: 100, tapSeconds: 8 }],
      ['a fine above 1000', { enabled: true, count: 3, finePoints: 1001, tapSeconds: 8 }],
      ['2 seconds to touch', { enabled: true, count: 3, finePoints: 100, tapSeconds: 2 }],
      ['21 seconds to touch', { enabled: true, count: 3, finePoints: 100, tapSeconds: 21 }],
      ['a fractional fine', { enabled: true, count: 3, finePoints: 2.5, tapSeconds: 8 }],
      ['a flag that is text', { enabled: 'oui', count: 3, finePoints: 100, tapSeconds: 8 }],
    ]) {
      const bad = structuredClone(raidSettings.config)
      bad.raids = raids
      const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: raidSettings.config.revision })
      if (refused.ok || !refused.errors.some((error) => error.includes('raids'))) throw new Error(`The settings accepted ${what}`)
    }
    const goodRaids = structuredClone(raidSettings.config)
    goodRaids.raids = { enabled: true, count: 0, finePoints: 1000, tapSeconds: 20 }
    const savedRaids = await acknowledge(admin, 'admin:save-config', { config: goodRaids, expectedRevision: raidSettings.config.revision })
    if (!savedRaids.ok) throw new Error(`A valid raid setting was refused: ${savedRaids.errors?.join(' ')}`)
    await waitFor(() => state.settings.raids.tapSeconds === 20 && screenState.settings.raids.finePoints === 1000 && playerStates.get(0).settings.raids.count === 0, 'raid settings reached every view')
    passed('raids: settings are validated and reach the host, the TV and the phones')
  }

  {
    // ===============================================================================================
    // Side jobs: one per loyal player (everyone with no mole in play), dealt with the moles, secret
    // until the finale step that shows it. Every block saves the show it needs.
    // ===============================================================================================
    const SIDE_JOB_TITLES = ['Coup double', 'Œil de lynx', 'Bon œil', 'Sésame', 'Passe-passe', 'Oreille absolue', 'Flambeur', 'Réflexes']
    const everyoneIdx = () => [...Array(players.length).keys()]
    async function sideJobConfig(label, edit) {
      return await saveMoleConfig(label, (config) => {
        for (const key of miniGameKeys) config.games[key].mini = false
        config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
        config.moles = { ...config.moles, enabled: false }
        config.ending = { darkLedger: false, darkFrom: 'fm', nightInNumbers: false }
        config.loading = { ...config.loading, enabled: false }
        config.sideJobs = { enabled: true, points: 250 }
        edit(config)
      })
    }
    async function sjQuizToTeams(label, { expectDossiers = true } = {}) {
      host.emit('host:quiz-start')
      await waitFor(() => state.quiz.status === 'question', `${label} quiz`, 12_000)
      host.emit('host:quiz-reveal')
      await waitFor(() => state.quiz.status === 'reveal', `${label} quiz reveal`)
      host.emit('host:quiz-show-leaderboard')
      await waitFor(() => state.quiz.status === 'leaderboard', `${label} leaderboard`)
      dossiers.clear()
      dossierLog.forEach((log) => { log.length = 0 })
      host.emit('host:quiz-form-teams')
      await waitFor(() => state.quiz.status === 'teams', `${label} teams`)
      if (expectDossiers) await waitFor(() => everyoneIdx().every((index) => dossiers.get(index)), `${label} dossiers dealt`)
      else await sleep(300)
    }
    function sideJobDetail() {
      return state.sideJobs.detail ?? []
    }
    function entryFor(playerId) {
      return sideJobDetail().find((entry) => entry.playerId === playerId)
    }

    // ---- The deal: one per loyal player, none for a mole, types only from games in the order. ----
    await saveMoleConfig('side jobs deal with moles', (config) => {
      config.sequence = ['quiz', 'focus', 'price', 'safe', 'dye', 'fm']
      for (const key of miniGameKeys) config.games[key].mini = false
      config.games.quiz.questions = config.games.quiz.questions.slice(0, 1)
      config.moles = { ...config.moles, enabled: true, accusationBefore: 'fm', voteAfter: [] }
      // Dark from Vice FM, so the finale has a take: the side jobs come before it.
      config.ending = { darkLedger: true, darkFrom: 'fm', nightInNumbers: false }
      config.sideJobs = { enabled: true, points: 250 }
      // bar, wanted, wanted-right, dye and switch/alibi are not in this order: their types must not be dealt.
    })
    await sjQuizToTeams('side jobs deal with moles')
    const molePlayerIds = new Set(moleEntries().map((entry) => entry.playerId))
    const loyalCount = everyoneIdx().filter((index) => !molePlayerIds.has(playerIds[index])).length
    if (sideJobDetail().length !== loyalCount) throw new Error(`Expected one side job per loyal player (${loyalCount}), got ${sideJobDetail().length}`)
    if (sideJobDetail().some((entry) => molePlayerIds.has(entry.playerId))) throw new Error('A mole was dealt a side job')
    const dealtTitles = new Set(sideJobDetail().map((entry) => entry.job.title))
    if (dealtTitles.has('Œil de lynx')) throw new Error('Wanted is not in this order: Œil de lynx must not be dealt')
    if (dealtTitles.has('Flambeur')) throw new Error('No duel game in this order: Flambeur must not be dealt')
    for (const index of everyoneIdx()) {
      const dossier = dossiers.get(index)
      const dealt = entryFor(playerIds[index])
      if (molePlayerIds.has(playerIds[index])) {
        if (dossier.sideJob) throw new Error('A mole dossier carries a side job field')
      } else if (dealt) {
        if (!dossier.sideJob || dossier.sideJob.title !== dealt.job.title || dossier.sideJobPoints !== 250) {
          throw new Error(`Loyal phone ${index + 1} did not get its side job: ${JSON.stringify(dossier)}`)
        }
      }
    }
    assertMolesHidden('side jobs dealt with moles')
    // With moles in play the step comes after they are unmasked and billed, and before the take: a list of
    // who had a side job shows who had none.
    const beforeFinalePick = state.updatedAt
    host.emit('host:test-select-segment', 'finale')
    await waitFor(() => state.updatedAt !== beforeFinalePick && state.showFlow.finished && state.finale.status === 'ready', 'side jobs finale with moles')
    const stepsWithMoles = ['ready', 'accusePink', 'molePink', 'accuseCyan', 'moleCyan', 'bill', 'sideJobs', 'take', 'winner']
    if (JSON.stringify(state.finale.steps) !== JSON.stringify(stepsWithMoles) || JSON.stringify(screenState.finale.steps) !== JSON.stringify(stepsWithMoles)) {
      throw new Error(`Finale steps with moles and side jobs: ${state.finale.steps.join(', ')}`)
    }
    if (screenState.finale.sideJobs.length !== 0) throw new Error('The side jobs reached the TV before their step')
    passed('side jobs: one side job per player who is not a mole; types only from games in the order; with moles the finale step sits after the bill and before the take')

    // ---- No mole in play at all: everybody gets one. ----
    await sideJobConfig('side jobs no moles', (config) => {
      config.sequence = ['quiz', 'focus', 'price', 'safe']
    })
    await sjQuizToTeams('side jobs no moles')
    if (sideJobDetail().length !== players.length) throw new Error(`Expected a side job for everyone (${players.length}), got ${sideJobDetail().length}`)
    for (const index of everyoneIdx()) {
      const dossier = dossiers.get(index)
      if (dossier.role !== 'loyal' || !dossier.sideJob) throw new Error(`Phone ${index + 1} did not get a side job with no mole in play`)
    }
    passed('side jobs: all players when no mole is in play')

    // ---- Feature off: nobody is dealt one, and no dossier exists where nothing else would show one. ----
    await sideJobConfig('side jobs off', (config) => {
      config.sequence = ['quiz', 'focus', 'price']
      config.sideJobs = { enabled: false, points: 250 }
      config.moles = { ...config.moles, enabled: false }
    })
    await sjQuizToTeams('side jobs off', { expectDossiers: false })
    if (sideJobDetail().length !== 0) throw new Error('A side job was dealt with the feature off')
    if (everyoneIdx().some((index) => dossiers.get(index) !== undefined && dossiers.get(index) !== null)) {
      throw new Error('A loyal dossier exists with side jobs off and no moles')
    }
    passed('side jobs: none with the feature off')

    // ---- Each type completes at its goal; a short attempt does not; another player's events do nothing. ----
    await sideJobConfig('side jobs types', (config) => {
      config.sequence = ['quiz', 'focus', 'price', 'safe', 'dye']
      for (const [key, rounds] of [['focus', 2], ['price', 2], ['safe', 1]]) { config.games[key].mini = true; config.games[key].miniRounds = rounds }
      config.games.dye.mini = true
      config.games.dye.miniRounds = 1
      config.games.dye.minDurationMs = 60_000
      config.games.dye.maxDurationMs = 60_000
    })
    await sjQuizToTeams('side jobs types')
    const ownerOf = (title) => {
      const entry = sideJobDetail().find((candidate) => candidate.job.title === title)
      // Four types for two crews of four: every type has an owner on every draw. A check that ran only
      // when somebody had the type would be skipped in silence the day a title changes.
      if (!entry) throw new Error(`Nobody was dealt ${title}: ${sideJobDetail().map((candidate) => candidate.job.title).join(', ')}`)
      return indexOfPlayer(entry.playerId)
    }
    const otherLoyalThan = (index) => everyoneIdx().find((candidate) => candidate !== index)

    // Coup double: buzze juste, deux fois, dans un jeu de buzzer (Vice Focus here).
    const gachette = ownerOf('Coup double')
    if (gachette !== null) {
      host.emit('host:focus-start')
      for (let round = 0; round < 2; round += 1) {
        await waitFor(() => state.focus.status === 'round' && state.focus.roundIndex === round, `side jobs focus ${round + 1}`)
        const other = otherLoyalThan(gachette)
        // One wrong buzz by another player first: it must not count toward Gâchette.
        const wrongBuzz = await acknowledgeOnly(players[other], 'player:focus-buzz')
        if (wrongBuzz.ok) {
          await waitFor(() => state.focus.status === 'buzzed', 'side jobs focus wrong buzzed')
          host.emit('host:focus-wrong')
          await waitFor(() => state.focus.status === 'round' && state.focus.lockedPlayerIds.includes(playerIds[other]), 'side jobs focus wrong resolved')
        }
        const buzz = await acknowledgeOnly(players[gachette], 'player:focus-buzz')
        if (!buzz.ok) throw new Error('Gâchette buzz failed')
        await waitFor(() => state.focus.status === 'buzzed', 'side jobs focus buzzed')
        host.emit('host:focus-correct')
        await waitFor(() => state.focus.status === 'reveal', `side jobs focus reveal ${round + 1}`)
        if (round === 0) host.emit('host:focus-next')
      }
      if (entryFor(playerIds[gachette]).job.progress !== 2 || !entryFor(playerIds[gachette]).job.done) {
        throw new Error(`Gâchette did not complete at its goal: ${JSON.stringify(entryFor(playerIds[gachette]))}`)
      }
      host.emit('host:focus-finish')
      await waitFor(() => state.focus.completed, 'side jobs focus finish')
    }

    // Bon œil: marque dans deux manches de Vice Price.
    const bonOeil = ownerOf('Bon œil')
    if (bonOeil !== null) {
      host.emit('host:price-start')
      for (let round = 0; round < 2; round += 1) {
        await waitFor(() => state.vicePrice.status === 'round' && state.vicePrice.roundIndex === round, `side jobs price ${round + 1}`)
        await Promise.all(players.map((socket, index) => acknowledge(socket, 'player:price-guess', index === bonOeil ? '1' : '999999')))
        await waitFor(() => state.vicePrice.status === 'reveal', `side jobs price reveal ${round + 1}`)
        if (round === 0) host.emit('host:price-next')
      }
      if (!entryFor(playerIds[bonOeil]).job.done) throw new Error('Bon œil did not complete after scoring in two rounds')
      const another = otherLoyalThan(bonOeil)
      if (entryFor(playerIds[another])?.job.title === 'Bon œil' && entryFor(playerIds[another]).job.progress > 0) {
        throw new Error('A guess by the owner credited another player\u2019s Bon œil')
      }
      host.emit('host:price-finish')
      await waitFor(() => state.vicePrice.completed, 'side jobs price finish')
    }

    // Sésame: tape le code qui ouvre un coffre dans Safe Cracker.
    const perceur = ownerOf('Sésame')
    if (perceur !== null) {
      host.emit('host:safe-start')
      await waitFor(() => state.safeCracker.status === 'round', 'side jobs safe round', 12_000)
      const team = teamOfIndex(perceur)
      const rival = everyoneIdx().find((index) => teamOfIndex(index) !== team)
      // The rival crew opens its own safe first: that open must never credit Perceur's owner.
      if (rival !== undefined) await acknowledge(players[rival], 'player:safe-code', state.safeCracker.hostCodes[teamOfIndex(rival)])
      if (entryFor(playerIds[perceur]).job.progress > 0) throw new Error('A rival crew\u2019s opened safe credited Perceur')
      const open = await acknowledge(players[perceur], 'player:safe-code', state.safeCracker.hostCodes[team])
      if (!open.ok || !open.opened) throw new Error('Perceur could not open the safe')
      if (!entryFor(playerIds[perceur]).job.done) throw new Error('Perceur did not complete after opening a safe')
      await waitFor(() => state.safeCracker.status === 'reveal', 'side jobs safe reveal', 12_000)
      host.emit('host:safe-finish')
      await waitFor(() => state.safeCracker.completed, 'side jobs safe finish')
    }

    // Passe-passe: passe le sac trois fois dans Dye Pack.
    const passePasse = ownerOf('Passe-passe')
    if (passePasse !== null) {
      host.emit('host:dye-start')
      await waitFor(() => state.dyePack.status === 'ready', 'side jobs dye ready')
      host.emit('host:dye-launch')
      await waitFor(() => state.dyePack.status === 'live', 'side jobs dye live')
      // Force the bag to the owner, then pass it from them three times.
      for (let guard = 0; guard < 16 && indexOfPlayer(state.dyePack.holderId) !== passePasse; guard += 1) {
        const before = state.dyePack.passCount
        host.emit('host:dye-accept')
        await waitFor(() => state.dyePack.passCount === before + 1, 'side jobs dye pass to owner')
      }
      if (indexOfPlayer(state.dyePack.holderId) !== passePasse) throw new Error('Could not steer the bag to Passe-passe\u2019s owner')
      for (let pass = 0; pass < 3; pass += 1) {
        const before = state.dyePack.passCount
        host.emit('host:dye-accept')
        await waitFor(() => state.dyePack.passCount === before + 1, `side jobs dye pass ${pass + 1}`)
        // Steer it straight back to the owner so every one of the three passes is theirs.
        while (indexOfPlayer(state.dyePack.holderId) !== passePasse && pass < 2) {
          const again = state.dyePack.passCount
          host.emit('host:dye-accept')
          await waitFor(() => state.dyePack.passCount === again + 1, 'side jobs dye pass steer')
        }
      }
      if (entryFor(playerIds[passePasse]).job.progress < 3 || !entryFor(playerIds[passePasse]).job.done) {
        throw new Error(`Passe-passe did not complete after three passes: ${JSON.stringify(entryFor(playerIds[passePasse]))}`)
      }
      host.emit('host:dye-explode')
      await waitFor(() => state.dyePack.status === 'boom', 'side jobs dye boom')
      host.emit('host:dye-finish')
      await waitFor(() => state.dyePack.completed, 'side jobs dye finish')
    }
    passed('side jobs: each type completes at its goal, one short does not, another player\u2019s events do nothing')

    // ---- Secrecy: before the finale step, nothing public and no other phone carries a side job. ----
    function assertSideJobsHidden(label) {
      for (const [name, view] of [['TV', screenState], ...everyoneIdx().map((index) => [`phone ${index + 1}`, playerStates.get(index)])]) {
        if (view.sideJobs.detail !== null) throw new Error(`${label}: the ${name} got the side job detail`)
        if (view.finale.sideJobs.length > 0) throw new Error(`${label}: the ${name} got the side job reveals before the finale step`)
        const serialized = JSON.stringify({ ...view, sideJobs: null, settings: { ...view.settings, loading: null } })
        for (const title of SIDE_JOB_TITLES) {
          if (serialized.includes(title)) throw new Error(`${label}: "${title}" reached the ${name}`)
        }
      }
      // Each phone's own dossier carries only its own side job, never another player's.
      for (const index of everyoneIdx()) {
        const dossier = dossiers.get(index)
        const mine = entryFor(playerIds[index])
        if (dossier?.sideJob && mine && dossier.sideJob.title !== mine.job.title) {
          throw new Error(`${label}: phone ${index + 1} got a side job that is not its own`)
        }
      }
    }
    assertSideJobsHidden('side jobs before the finale')
    passed('side jobs: before the finale step, no public state and no other player\u2019s private message carries a side job, a title or a progress')

    // ---- The dossier comes back after a reconnection. ----
    const anyOwner = sideJobDetail()[0]
    if (anyOwner) {
      const ownerIndex = indexOfPlayer(anyOwner.playerId)
      const reconnected = io(playerUrl)
      sockets.push(reconnected)
      let reconnectedDossier = null
      reconnected.on('player:dossier', (payload) => { reconnectedDossier = payload })
      await waitFor(() => reconnected.connected, 'side jobs reconnect connect')
      const rejoined = await acknowledge(reconnected, 'player:join', {
        roomCode: 'VICE27',
        nickname: `Joueur ${ownerIndex + 1}`,
        avatar: 'sunset',
        playerId: playerIds[ownerIndex],
        resumeToken: playerSessions[ownerIndex].resumeToken,
      })
      if (!rejoined.ok || !rejoined.currentDossier?.sideJob) throw new Error('A reconnecting player did not get its side job back')
      await waitFor(() => reconnectedDossier?.sideJob, 'side jobs dossier event after reconnection')
      reconnected.disconnect()
    }
    passed('side jobs: the dossier shows the job and its progress to its owner, and comes back after a reconnection')

    // ---- The finale: after the night in numbers (no moles here), done jobs pay the exact amount. ----
    host.emit('host:dye-finish')
    await sleep(50)
    for (const segment of ['dye', 'safe', 'price', 'focus']) {
      if (state.showFlow.currentSegment === segment && !state.showFlow.finished) {
        host.emit('host:test-select-segment', 'finale')
        break
      }
    }
    if (!state.showFlow.finished) {
      host.emit('host:test-select-segment', 'finale')
    }
    await waitFor(() => state.finale.status === 'ready' && state.showFlow.finished, 'side jobs finale ready', 12_000)
    if (!state.finale.steps.includes('sideJobs')) throw new Error(`The finale has no sideJobs step: ${state.finale.steps.join(', ')}`)
    const beforeFinaleBill = new Map(state.players.map((player) => [player.id, player.teamScore]))
    // Advance to just before sideJobs.
    while (state.finale.status !== 'sideJobs') {
      const index = state.finale.steps.indexOf(state.finale.status)
      if (index < 0 || index + 1 >= state.finale.steps.length) throw new Error('Could not reach the sideJobs finale step')
      host.emit('host:finale-next')
      await waitFor(() => state.finale.status === state.finale.steps[index + 1], 'side jobs finale advance', 8_000)
    }
    if (state.finale.sideJobs.length !== sideJobDetail().length) throw new Error('The sideJobs step did not show every dealt job')
    for (const reveal of state.finale.sideJobs) {
      const dealt = entryFor(reveal.playerId)
      if (!dealt) throw new Error('A side job reveal has no matching deal')
      const expectedMoved = dealt.job.done ? 250 : 0
      if (reveal.done !== dealt.job.done || reveal.moved !== expectedMoved) {
        throw new Error(`Side job reveal wrong for ${reveal.nickname}: ${JSON.stringify(reveal)}`)
      }
    }
    for (const player of state.players) {
      const dealt = entryFor(player.id)
      const expected = (beforeFinaleBill.get(player.id) ?? 0) + (dealt?.job.done ? 250 : 0)
      if (player.teamScore !== expected) throw new Error(`${player.nickname} has ${player.teamScore}, expected ${expected} after the side jobs step`)
    }
    if (screenState.finale.sideJobs.length !== state.finale.sideJobs.length) throw new Error('The TV did not get the side job reveals at this step')
    passed('side jobs: the finale sits after the night in numbers (no moles here), pays the exact amount, and nothing else moves')

    // ---- Settings: validation, and the fill of old saved configs. ----
    await resetToLobby('side jobs settings')
    const sjSettings = await acknowledgeOnly(admin, 'admin:get-config')
    for (const [what, sideJobs] of [
      ['a negative points value', { enabled: true, points: -1 }],
      ['points above 2000', { enabled: true, points: 2001 }],
      ['a fractional points value', { enabled: true, points: 12.5 }],
      ['a flag that is text', { enabled: 'oui', points: 250 }],
    ]) {
      const bad = structuredClone(sjSettings.config)
      bad.sideJobs = sideJobs
      const refused = await acknowledge(admin, 'admin:save-config', { config: bad, expectedRevision: sjSettings.config.revision })
      if (refused.ok || !refused.errors.some((error) => error.includes('sideJobs'))) throw new Error(`The settings accepted ${what}`)
    }
    const goodSj = structuredClone(sjSettings.config)
    goodSj.sideJobs = { enabled: true, points: 300 }
    const savedSj = await acknowledge(admin, 'admin:save-config', { config: goodSj, expectedRevision: sjSettings.config.revision })
    if (!savedSj.ok) throw new Error(`A valid side jobs setting was refused: ${savedSj.errors?.join(' ')}`)
    await waitFor(() => state.settings.sideJobs.points === 300 && screenState.settings.sideJobs.points === 300 && playerStates.get(0).settings.sideJobs.points === 300, 'side jobs settings reached every view')
    // Migration: an old saved show without the sideJobs block gets the defaults filled in.
    const legacy = structuredClone(goodSj)
    delete legacy.sideJobs
    legacy.revision = state.settings.revision
    const legacySaved = await acknowledge(admin, 'admin:save-config', { config: legacy, expectedRevision: legacy.revision })
    if (legacySaved.ok) throw new Error('A config missing the sideJobs block should fail validation on save, not silently pass')
    passed('side jobs: settings are validated and reach the host, the TV and the phones')
  }

  // ---- Not enough players: no moles, and the host console says why. ----
  await saveMoleConfig('too few players', (config) => {
    config.sequence = ['quiz', 'street', 'focus', 'wanted', 'fm']
    config.moles = { ...config.moles, enabled: true, accusationBefore: 'fm', voteAfter: ['street', 'focus'] }
    config.ending = { darkLedger: true, darkFrom: 'fm', nightInNumbers: true }
  })
  for (const index of [5, 6, 7]) {
    host.emit('host:remove-player', playerIds[index])
    await waitFor(() => !state.players.some((player) => player.id === playerIds[index]), `player ${index + 1} removed`)
  }
  dossiers.clear()
  const beforeSmall = state.updatedAt
  // The first game after the quiz, whatever show the block above left in place.
  host.emit('host:test-select-segment', state.settings.sequence[1])
  await waitFor(() => state.updatedAt !== beforeSmall && state.quiz.status === 'teams', 'picker with five players')
  await sleep(150)
  if (state.moles.inPlay || state.moles.detail !== null || !state.moles.reason?.includes('trois joueurs')) {
    throw new Error(`A crew under three players still got a mole: ${JSON.stringify(state.moles)}`)
  }
  if ([0, 1, 2, 3, 4].some((index) => dossiers.get(index))) throw new Error('A phone got a dossier while no mole was dealt')
  if (screenState.moles.inPlay || playerStates.get(0).moles.inPlay) throw new Error('The TV or a phone was told that moles are in play')
  passed('moles: a crew under three players gives none, and the host console says why')

  // ---- A player without a crew cannot bet, and does not count among those who may. ----
  await crowdConfig('crowd crewless', (config) => {
    config.sequence = ['quiz', 'alibi']
    config.games.alibi.turns = 1
    config.games.alibi.questionsPerTurn = 1
  })
  await pickGame('alibi', 'crowd crewless')
  host.emit('host:alibi-start')
  await waitFor(() => state.alibi.status === 'setup', 'crowd crewless alibi setup', 12_000)
  const crewlessSocket = io(playerUrl)
  sockets.push(crewlessSocket)
  await waitFor(() => crewlessSocket.connected, 'crewless player connect')
  const crewlessJoin = await acknowledge(crewlessSocket, 'player:join', { roomCode: 'VICE27', nickname: 'Invité', avatar: 'sunset' })
  if (!crewlessJoin.ok) throw new Error(`The crewless player could not join: ${crewlessJoin.error}`)
  await waitFor(() => state.players.some((player) => player.id === crewlessJoin.playerId && player.team === null), 'crewless player in the room')
  host.emit('host:alibi-start-prep')
  await waitFor(() => state.alibi.status === 'prep' && state.crowdBet.phase === 'open', 'crowd crewless bets open')
  const crewlessBet = await acknowledge(crewlessSocket, 'player:crowd-bet', 'holds')
  if (crewlessBet.ok || !/crew/i.test(crewlessBet.error)) throw new Error(`A player without a crew could bet, or the refusal is unclear: ${JSON.stringify(crewlessBet)}`)
  if (state.crowdBet.of !== 3 || state.crowdBet.placed !== 0) throw new Error(`The player without a crew counts among those who may bet: ${JSON.stringify(state.crowdBet)}`)
  await resetToLobby('crowd crewless')
  host.emit('host:remove-player', crewlessJoin.playerId)
  await waitFor(() => !state.players.some((player) => player.id === crewlessJoin.playerId), 'crewless player removed')
  passed('crowd bets: a player without a crew is refused and not counted')

  // ---- A raid: a player without a crew cannot touch, and is not counted. ----
  await crowdConfig('raid crewless', (config) => {
    config.sequence = ['quiz', 'alibi']
    config.raids = { enabled: true, count: 0, finePoints: 100, tapSeconds: 5 }
  })
  await pickGame('alibi', 'raid crewless')
  const raidStray = io(playerUrl)
  sockets.push(raidStray)
  await waitFor(() => raidStray.connected, 'raid crewless connect')
  const strayJoin = await acknowledge(raidStray, 'player:join', { roomCode: 'VICE27', nickname: 'Invité', avatar: 'sunset' })
  if (!strayJoin.ok) throw new Error(`The crewless player could not join: ${strayJoin.error}`)
  await waitFor(() => state.players.some((player) => player.id === strayJoin.playerId && player.team === null), 'raid crewless in the room')
  host.emit('host:raid-start')
  await waitFor(() => state.step?.kind === 'raid' && state.step.phase === 'on', 'the raid is on', 9_000)
  const strayTap = await acknowledgeOnly(raidStray, 'player:raid-tap')
  if (strayTap.ok) throw new Error('A player without a crew touched during a raid')
  if (state.step.voted.pink.of + state.step.voted.cyan.of !== 5) throw new Error('The player without a crew is counted in a raid')
  host.emit('host:step-skip')
  await waitFor(() => state.step === null, 'the raid is cancelled')
  await resetToLobby('raid crewless')
  host.emit('host:remove-player', strayJoin.playerId)
  await waitFor(() => !state.players.some((player) => player.id === strayJoin.playerId), 'raid crewless removed')
  passed('raids: a player without a crew cannot touch and is not counted')

  console.log('\nPASS: complete show rehearsal')
} finally {
  for (const socket of sockets) socket.disconnect()
  child.kill('SIGTERM')
  await sleep(150)
  rmSync(configDataDirectory, { recursive: true, force: true })
}
