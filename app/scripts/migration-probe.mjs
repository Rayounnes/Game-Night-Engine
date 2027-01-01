// Child process used by check-migration.mjs. SHOW_CONFIG_DATA_DIR points at a scratch directory.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getShowConfig, restoreShowConfigBackup, saveShowConfig, listShowConfigBackups } from '../server/showConfig.ts'

const mode = process.argv[2]
const config = getShowConfig()
const summary = () => ({
  title: config.event.title,
  schemaVersion: config.schemaVersion,
  sound: config.sound,
  labels: config.labels,
  ending: config.ending,
  moles: config.moles,
  crowdBets: config.crowdBets,
  loading: config.loading,
  raids: config.raids,
  sideJobs: config.sideJobs,
  intros: config.intros,
  fmOld: config.games.fm.rounds.map((round) => [round.modeLabel, round.prompt, round.clueText, round.acceptedAnswers, round.title]),
  fmCovers: config.games.fm.rounds.map((round) => [round.coverUrl, round.palette]),
  beats: Object.fromEntries(['quiz', 'emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'heist', 'safe', 'dye', 'alibi', 'buyin', 'switch', 'fm']
    .map((key) => [key, config.games[key].beat])),
  topicBeats: Object.fromEntries(Object.entries(config.games.emoji.topics).map(([id, topic]) => [id, topic.beat])),
  sequence: config.sequence,
  games: ['safe', 'dye', 'alibi', 'buyin'].filter((key) => config.games[key]),
  mini: Object.fromEntries(['emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'safe', 'dye', 'fm']
    .map((key) => [key, [config.games[key].mini, config.games[key].miniRounds]])),
})

if (mode === 'load') {
  console.log(JSON.stringify(summary()))
} else if (mode === 'restore') {
  // A saved version 2 config can be restored from its own backup.
  const edited = structuredClone(config)
  edited.event.title = 'Probe edited'
  const saved = saveShowConfig(edited, config.revision)
  if (!saved.ok) throw new Error(saved.errors.join(' '))
  const [backup] = listShowConfigBackups()
  const restored = restoreShowConfigBackup(backup.id, saved.config.revision)
  if (!restored.ok) throw new Error(restored.errors.join(' '))
  // A version 1 backup is upgraded once when restored.
  const legacy = JSON.parse(process.env.LEGACY_CONFIG)
  const legacyId = 'show-1-1700000000000-abc123.json'
  mkdirSync(join(process.env.SHOW_CONFIG_DATA_DIR, 'backups'), { recursive: true })
  writeFileSync(join(process.env.SHOW_CONFIG_DATA_DIR, 'backups', legacyId), JSON.stringify(legacy))
  const legacyRestored = restoreShowConfigBackup(legacyId, restored.config.revision)
  if (!legacyRestored.ok) throw new Error(legacyRestored.errors.join(' '))
  console.log(JSON.stringify({
    title: restored.config.event.title,
    legacy: { schemaVersion: legacyRestored.config.schemaVersion, sequence: legacyRestored.config.sequence, games: ['safe', 'dye', 'alibi', 'buyin'].filter((key) => legacyRestored.config.games[key]) },
  }))
}
