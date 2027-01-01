// Checks the show configuration migration (schema version 1 -> 2).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultShowConfig } from '../server/showConfig.ts'

const cwd = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const newGames = ['safe', 'dye', 'alibi', 'buyin']
const expectedV2Order = [
  'quiz', 'emoji-films', 'street', 'emoji-places', 'price', 'bar', 'emoji-people', 'wanted',
  'focus', 'emoji-songs', 'buyin', 'heist', 'safe', 'dye', 'alibi', 'switch', 'fm',
]

function version1Config() {
  const legacy = structuredClone(defaultShowConfig)
  legacy.schemaVersion = 1
  legacy.event.title = 'Soirée du propriétaire'
  legacy.sequence = expectedV2Order.filter((segment) => !['buyin', 'safe', 'dye', 'alibi'].includes(segment))
  for (const key of newGames) delete legacy.games[key]
  return legacy
}

function probe(mode, config, extraEnv = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'vice-city-migration-'))
  try {
    writeFileSync(join(directory, 'show.json'), JSON.stringify(config))
    const result = spawnSync('node', ['--import', 'tsx', 'scripts/migration-probe.mjs', mode], {
      cwd,
      env: { ...process.env, SHOW_CONFIG_DATA_DIR: directory, ...extraEnv },
      encoding: 'utf8',
    })
    if (result.status !== 0 || result.stderr.includes('Invalid show configuration')) throw new Error(`probe ${mode} failed: ${result.stderr || result.stdout}`)
    return JSON.parse(result.stdout.trim().split('\n').at(-1))
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

function assert(condition, message) {
  if (!condition) {
    console.error(`✗ ${message}`)
    process.exit(1)
  }
}

// (a) A version 1 file without the new games gets all four, placed once.
const upgraded = probe('load', version1Config())
assert(upgraded.title === 'Soirée du propriétaire', 'version 1 file was replaced by defaults instead of upgraded')
assert(upgraded.schemaVersion === 2, 'version 1 file was not marked as version 2')
assert(newGames.every((key) => upgraded.games.includes(key)), 'version 1 file is missing a new game block')
assert(JSON.stringify(upgraded.sequence) === JSON.stringify(expectedV2Order), `version 1 sequence upgraded wrongly: ${upgraded.sequence.join(',')}`)
console.log('✓ version 1 file upgrades to version 2 with all four games placed')

// (a2) Without The Heist the new segments go before Vice FM.
const noHeist = version1Config()
noHeist.sequence = noHeist.sequence.filter((segment) => segment !== 'heist')
const noHeistResult = probe('load', noHeist)
assert(
  JSON.stringify(noHeistResult.sequence) === JSON.stringify([
    'quiz', 'emoji-films', 'street', 'emoji-places', 'price', 'bar', 'emoji-people', 'wanted',
    'focus', 'emoji-songs', 'switch', 'buyin', 'safe', 'dye', 'alibi', 'fm',
  ]),
  `upgrade without heist placed segments wrongly: ${noHeistResult.sequence.join(',')}`,
)
console.log('✓ upgrade without The Heist inserts the segments before Vice FM')

// (b) A version 2 file that omits segments keeps omitting them.
const trimmed = structuredClone(defaultShowConfig)
trimmed.event.title = 'Soirée du propriétaire'
trimmed.sequence = expectedV2Order.filter((segment) => !['dye', 'buyin', 'switch'].includes(segment))
const kept = probe('load', trimmed)
assert(kept.title === 'Soirée du propriétaire', 'version 2 file was replaced by defaults')
assert(JSON.stringify(kept.sequence) === JSON.stringify(trimmed.sequence), `version 2 sequence changed on reload: ${kept.sequence.join(',')}`)
console.log('✓ version 2 file keeps the segments the owner removed')

// (b2) Saved files without the mini fields get them, field by field, whatever the schema version.
const miniDefaults = { emoji: [true, 2], street: [true, 2], price: [false, 2], bar: [false, 2], wanted: [false, 2], focus: [true, 2], safe: [true, 2], dye: [true, 2], fm: [false, 2] }
const withoutMini = structuredClone(defaultShowConfig)
for (const key of Object.keys(miniDefaults)) {
  delete withoutMini.games[key].mini
  delete withoutMini.games[key].miniRounds
}
withoutMini.games.price.mini = true
withoutMini.games.bar.miniRounds = 5
const filled = probe('load', withoutMini)
const expectedMini = { ...miniDefaults, price: [true, 2], bar: [false, 5] }
assert(JSON.stringify(filled.mini) === JSON.stringify(expectedMini), `mini fields were not filled field by field: ${JSON.stringify(filled.mini)}`)
const legacyWithoutMini = version1Config()
for (const key of Object.keys(miniDefaults)) {
  if (legacyWithoutMini.games[key]) {
    delete legacyWithoutMini.games[key].mini
    delete legacyWithoutMini.games[key].miniRounds
  }
}
assert(JSON.stringify(probe('load', legacyWithoutMini).mini) === JSON.stringify(miniDefaults), 'a version 1 file did not get the mini defaults')
console.log('✓ saved files without mini fields load with the defaults')

// (b3) A saved Street Scramble list that still carries accepted answers keeps loading.
const withAccepted = structuredClone(defaultShowConfig)
withAccepted.games.street.rounds.forEach((round) => { round.acceptedAnswers = [round.answer.toLowerCase()] })
assert(probe('load', withAccepted).title === defaultShowConfig.event.title, 'a config with Street Scramble accepted answers was rejected')
console.log('✓ old Street Scramble accepted answers still load')

// (b4) Saved files without a sound block, or with half of one, get the sound defaults field by field.
const withoutSound = structuredClone(defaultShowConfig)
delete withoutSound.sound
assert(JSON.stringify(probe('load', withoutSound).sound) === JSON.stringify(defaultShowConfig.sound), 'a file without sound did not get the sound defaults')
const halfSound = structuredClone(defaultShowConfig)
halfSound.sound = { volume: 0.2, tickFrom: 4 }
assert(
  JSON.stringify(probe('load', halfSound).sound) === JSON.stringify({ ...defaultShowConfig.sound, volume: 0.2, tickFrom: 4 }),
  'a partial sound block was not filled field by field',
)
assert(JSON.stringify(probe('load', version1Config()).sound) === JSON.stringify(defaultShowConfig.sound), 'a version 1 file did not get the sound defaults')
console.log('✓ saved files without sound settings load with the defaults')

// (b5) Saved files without labels or beats get the defaults, field by field.
const expectedBeats = {
  quiz: 'Recruitment', emoji: 'Intel Drop', street: 'Crack the Cipher', price: 'The Fence', bar: 'Go or No-Go',
  wanted: 'The Mark', focus: 'Surveillance', heist: 'Vault Breach', safe: 'Vault Door', dye: 'Rigged Bag',
  alibi: 'Cover Story', buyin: 'The Bet', switch: 'The Split', fm: 'The Getaway',
}
const expectedTopicBeats = {
  films: 'Intel Drop · Codenames', places: 'Intel Drop · Locations', people: 'Intel Drop · Persons',
  songs: 'Intel Drop · Frequencies', memes: 'Intel Drop · Memes',
}
const expectedLabels = { dark: 'Dark ledger', crew: 'Crew', ledger: 'Crew ledger', fund: 'Heist Fund', take: 'Final Take', topCrew: 'Top crew' }
const withoutTheme = structuredClone(defaultShowConfig)
delete withoutTheme.labels
for (const game of Object.values(withoutTheme.games)) delete game.beat
for (const topic of Object.values(withoutTheme.games.emoji.topics)) delete topic.beat
const themed = probe('load', withoutTheme)
assert(JSON.stringify(themed.labels) === JSON.stringify(expectedLabels), `labels were not defaulted: ${JSON.stringify(themed.labels)}`)
assert(JSON.stringify(themed.beats) === JSON.stringify(expectedBeats), `beats were not defaulted: ${JSON.stringify(themed.beats)}`)
assert(JSON.stringify(themed.topicBeats) === JSON.stringify(expectedTopicBeats), `topic beats were not defaulted: ${JSON.stringify(themed.topicBeats)}`)
const customised = structuredClone(withoutTheme)
customised.labels = { crew: 'Gang', ledger: 5 }
customised.games.quiz.beat = ''
customised.games.emoji.topics.songs.beat = 'Ondes'
const kept2 = probe('load', customised)
assert(JSON.stringify(kept2.labels) === JSON.stringify({ ...expectedLabels, crew: 'Gang' }), `partial labels were not filled field by field: ${JSON.stringify(kept2.labels)}`)
assert(kept2.beats.quiz === '' && kept2.beats.heist === 'Vault Breach', 'an empty beat was replaced or a missing one was not filled')
assert(kept2.topicBeats.songs === 'Ondes' && kept2.topicBeats.films === expectedTopicBeats.films, 'topic beats were not filled field by field')
assert(JSON.stringify(probe('load', version1Config()).labels) === JSON.stringify(expectedLabels), 'a version 1 file did not get the label defaults')
console.log('✓ saved files without labels or beats load with the defaults')

// (b6) Saved files without the ending settings get the defaults, field by field.
const expectedEnding = { darkLedger: true, darkFrom: 'fm', nightInNumbers: true }
const withoutEnding = structuredClone(defaultShowConfig)
delete withoutEnding.ending
delete withoutEnding.labels.dark
const endingLoaded = probe('load', withoutEnding)
assert(JSON.stringify(endingLoaded.ending) === JSON.stringify(expectedEnding), `ending was not defaulted: ${JSON.stringify(endingLoaded.ending)}`)
assert(endingLoaded.labels.dark === 'Dark ledger', 'labels.dark was not defaulted')
const halfEnding = structuredClone(defaultShowConfig)
halfEnding.ending = { darkLedger: false }
const halfLoaded = probe('load', halfEnding)
assert(JSON.stringify(halfLoaded.ending) === JSON.stringify({ ...expectedEnding, darkLedger: false }), `partial ending was not filled field by field: ${JSON.stringify(halfLoaded.ending)}`)
const noFm = structuredClone(defaultShowConfig)
noFm.sequence = noFm.sequence.filter((segment) => segment !== 'fm')
delete noFm.ending
delete noFm.moles
assert(probe('load', noFm).title === defaultShowConfig.event.title, 'a saved show without Vice FM was rejected by the ending defaults')
console.log('✓ saved files without ending settings load with the defaults')

// (b7) Saved files without the moles settings get the defaults, field by field.
const expectedMoles = { enabled: true, contractPoints: 500, bonusPoints: 500, blackoutSeconds: 5, voteAfter: ['street', 'focus'], voteSeconds: 30, accusationPoints: 1000, missionPoints: 500, missionGoal: 2, accusationBefore: 'fm' }
const withoutMoles = structuredClone(defaultShowConfig)
delete withoutMoles.moles
const molesLoaded = probe('load', withoutMoles)
assert(JSON.stringify(molesLoaded.moles) === JSON.stringify(expectedMoles), `moles were not defaulted: ${JSON.stringify(molesLoaded.moles)}`)
const halfMoles = structuredClone(defaultShowConfig)
halfMoles.moles = { enabled: false, blackoutSeconds: 8 }
const halfMolesLoaded = probe('load', halfMoles)
assert(JSON.stringify(halfMolesLoaded.moles) === JSON.stringify({ ...expectedMoles, enabled: false, blackoutSeconds: 8 }), `partial moles were not filled field by field: ${JSON.stringify(halfMolesLoaded.moles)}`)
const noFmMoles = structuredClone(defaultShowConfig)
noFmMoles.sequence = noFmMoles.sequence.filter((segment) => segment !== 'fm')
noFmMoles.ending.darkLedger = false
delete noFmMoles.moles
assert(probe('load', noFmMoles).moles.accusationBefore === noFmMoles.sequence.at(-1), 'a saved show without Vice FM did not get a valid accusation game')
// A default vote point is dropped when the saved order cannot hold it: the game is not played, or it is
// played at or after the accusation game. Otherwise the saved show would not load.
const earlyAccusation = structuredClone(defaultShowConfig)
earlyAccusation.moles = { accusationBefore: 'price' }
const earlyLoaded = probe('load', earlyAccusation)
assert(JSON.stringify(earlyLoaded.moles.voteAfter) === JSON.stringify(['focus']), `a vote point after the accusation game was kept: ${JSON.stringify(earlyLoaded.moles.voteAfter)}`)
const noStreet = structuredClone(defaultShowConfig)
noStreet.sequence = noStreet.sequence.filter((segment) => segment !== 'street')
delete noStreet.moles
const noStreetLoaded = probe('load', noStreet)
assert(JSON.stringify(noStreetLoaded.moles.voteAfter) === JSON.stringify(['focus']), `a vote point on a game that is not played was kept: ${JSON.stringify(noStreetLoaded.moles.voteAfter)}`)
console.log('✓ saved files without moles settings load with the defaults')

// (b8) Saved files without the crowd bets settings get the defaults, field by field.
const withoutBets = structuredClone(defaultShowConfig)
delete withoutBets.crowdBets
assert(JSON.stringify(probe('load', withoutBets).crowdBets) === JSON.stringify({ enabled: true, stakePoints: 50 }), 'crowd bets were not defaulted')
const halfBets = structuredClone(defaultShowConfig)
halfBets.crowdBets = { stakePoints: 200 }
assert(JSON.stringify(probe('load', halfBets).crowdBets) === JSON.stringify({ enabled: true, stakePoints: 200 }), 'partial crowd bets were not filled field by field')
const offBets = structuredClone(defaultShowConfig)
offBets.crowdBets = { enabled: false }
assert(JSON.stringify(probe('load', offBets).crowdBets) === JSON.stringify({ enabled: false, stakePoints: 50 }), 'a saved off switch was not kept')
console.log('✓ saved files without crowd bets settings load with the defaults')

// (b9) Saved files without the loading settings get the defaults, field by field.
const withoutLoading = structuredClone(defaultShowConfig)
delete withoutLoading.loading
const loadingLoaded = probe('load', withoutLoading).loading
assert(loadingLoaded.enabled === true && loadingLoaded.tips.length === 26 && loadingLoaded.tips[0].startsWith('Appuyer plus fort'), 'loading was not defaulted')
const halfLoading = structuredClone(defaultShowConfig)
halfLoading.loading = { enabled: false }
const halfLoadingLoaded = probe('load', halfLoading).loading
assert(halfLoadingLoaded.enabled === false && halfLoadingLoaded.tips.length === 26, 'partial loading settings were not filled field by field')
const emptyLoading = structuredClone(defaultShowConfig)
emptyLoading.loading = { tips: [] }
assert(probe('load', emptyLoading).loading.tips.length === 0, 'a saved empty tip list was replaced by the defaults')
console.log('✓ saved files without loading settings load with the defaults')

// (b10) Saved files without the raids settings get the defaults, field by field.
const withoutRaids = structuredClone(defaultShowConfig)
delete withoutRaids.raids
assert(JSON.stringify(probe('load', withoutRaids).raids) === JSON.stringify({ enabled: true, count: 3, finePoints: 100, tapSeconds: 8 }), 'raids were not defaulted')
const halfRaids = structuredClone(defaultShowConfig)
halfRaids.raids = { enabled: false, count: 5 }
assert(JSON.stringify(probe('load', halfRaids).raids) === JSON.stringify({ enabled: false, count: 5, finePoints: 100, tapSeconds: 8 }), 'partial raids were not filled field by field')
console.log('✓ saved files without raids settings load with the defaults')

// (b11) Saved files without the side job settings get the defaults, field by field.
const withoutSideJobs = structuredClone(defaultShowConfig)
delete withoutSideJobs.sideJobs
assert(JSON.stringify(probe('load', withoutSideJobs).sideJobs) === JSON.stringify({ enabled: true, points: 250 }), 'side jobs were not defaulted')
const halfSideJobs = structuredClone(defaultShowConfig)
halfSideJobs.sideJobs = { enabled: false }
assert(JSON.stringify(probe('load', halfSideJobs).sideJobs) === JSON.stringify({ enabled: false, points: 250 }), 'partial side job settings were not filled field by field')
console.log('✓ saved files without side job settings load with the defaults')

// (b12) Vice FM rounds saved before covers load with no cover and no palette.
const withoutCovers = structuredClone(defaultShowConfig)
for (const round of withoutCovers.games.fm.rounds) {
  delete round.coverUrl
  delete round.palette
}
const coverResult = probe('load', withoutCovers)
assert(coverResult.title === withoutCovers.event.title, 'a show without Vice FM covers was replaced by defaults')
assert(coverResult.fmCovers.length === withoutCovers.games.fm.rounds.length
  && coverResult.fmCovers.every(([cover, palette]) => cover === null && palette === null), 'old Vice FM rounds did not get null cover and palette')
console.log('✓ Vice FM rounds without covers load with no cover and no palette')

// (b13) A Vice FM song saved without Mode, Consigne, Indice and Réponses acceptées loads and gets neutral values.
const slimSong = structuredClone(defaultShowConfig)
for (const round of slimSong.games.fm.rounds) {
  delete round.modeLabel
  delete round.prompt
  if (round.audioUrl) delete round.clueText
  delete round.acceptedAnswers
}
const slimResult = probe('load', slimSong)
assert(slimResult.title === slimSong.event.title, 'a show with slim Vice FM songs was replaced by defaults')
assert(slimResult.fmOld.length === slimSong.games.fm.rounds.length
  && slimResult.fmOld.every(([mode, prompt, clue, answers, title]) => typeof mode === 'string' && typeof prompt === 'string' && (clue === null || typeof clue === 'string') && answers.length === 1 && answers[0] === title), 'slim Vice FM songs did not get neutral values')
console.log('✓ Vice FM songs without mode, prompt, clue and accepted answers load')

// (b14) A show saved before intros loads with the default intros; saved intros stay as saved.
const noIntros = structuredClone(defaultShowConfig)
delete noIntros.intros
const introResult = probe('load', noIntros)
assert(introResult.title === noIntros.event.title, 'a show without intros was replaced by defaults')
assert(introResult.intros.chapters.length === 4 && Object.keys(introResult.intros.gameIntros).length === 14
  && introResult.intros.chapterIntros.casse.length >= 1, 'a show without intros did not get the default intros')
const ownIntros = structuredClone(defaultShowConfig)
ownIntros.intros.gameIntros.quiz = [{ kind: 'title', title: 'Mien', line: '' }, { kind: 'rule', title: 'Règle', line: 'Texte du propriétaire.' }]
const ownResult = probe('load', ownIntros)
assert(ownResult.title === ownIntros.event.title, 'a show with its own intros was replaced by defaults')
assert(ownResult.intros.gameIntros.quiz[0].title === 'Mien', 'saved intros were replaced')
console.log('✓ shows without intros load with the default intros')

// (b15) A show saved with the first intro shape (cards without kind) loads in the new shape.
const oldShape = structuredClone(defaultShowConfig)
oldShape.intros.chapterIntros.casse = [
  { title: 'Le casse', line: 'Le plan est prêt.', icon: '💼' },
  { title: 'Le coffre', line: 'Chaque équipe veut l’ouvrir.', icon: '🔐' },
]
oldShape.intros.gameIntros.wanted = [{ title: 'Most Wanted', line: 'Qui se cache dessous ?', icon: '🕵' }, { title: 'Buzze', line: 'La première main répond.' }]
oldShape.intros.gameIntros.dye = [{ title: 'Dye Pack', line: 'Le sac va exploser.' }, { title: 'Vite', line: 'Passe-le.' }]
const oldResult = probe('load', oldShape)
assert(oldResult.title === oldShape.event.title, 'a show with the first intro shape was replaced by defaults')
assert(JSON.stringify(oldResult.intros.chapterIntros.casse) === JSON.stringify([{ kind: 'title', title: 'Le casse', line: '' }]), 'an old chapter intro did not become one title card')
assert(oldResult.intros.gameIntros.wanted.map((card) => card.kind).join() === 'title,rule,rule'
  && oldResult.intros.gameIntros.wanted[1].line === 'Qui se cache dessous ?', 'an old game intro did not become title then rules')
assert(oldResult.intros.gameIntros.dye.map((card) => card.kind).join() === 'title,rule', 'an old mini intro kept more than one rule')
console.log('✓ shows saved with the first intro shape load as title, story and rule cards')

// (c) Backup restore still works, for version 2 and version 1 backups.
const restored = probe('restore', structuredClone(defaultShowConfig), { LEGACY_CONFIG: JSON.stringify(version1Config()) })
assert(restored.title === defaultShowConfig.event.title, 'restoring a version 2 backup did not bring back the saved version')
assert(restored.legacy.schemaVersion === 2 && JSON.stringify(restored.legacy.sequence) === JSON.stringify(expectedV2Order), 'restoring a version 1 backup did not upgrade it')
console.log('✓ backup restore works for version 2 and upgrades version 1 backups')

console.log('PASS: configuration migration')
