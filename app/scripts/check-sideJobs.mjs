// Checks the pure side job rules: which types qualify, the draw. No server.
import assert from 'node:assert/strict'
import { availableSideJobTypes, drawSideJob, SIDE_JOB_TYPES } from '../server/moles.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}
// Matches the `(max) => int in [0, max)` contract of node:crypto randomInt, which drawSideJob uses.
function seeded(seed) {
  let value = seed
  return (max) => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return Math.floor((value / 4294967296) * max)
  }
}
const names = {
  wanted: 'Most Wanted', price: 'Vice Price', safe: 'Safe Cracker', dye: 'Dye Pack', bar: 'Bar ou pas Bar', fm: 'Vice FM',
}
const sequence = ['quiz', 'emoji-films', 'street', 'wanted', 'safe', 'buyin', 'heist', 'fm']

check('only types whose game is played tonight qualify, in any game after the quiz', () => {
  const kinds = availableSideJobTypes(sequence, { crowdBetsOn: false, raidsOn: false }).map((type) => type.kind)
  assert.ok(kinds.includes('wanted-right'))
  assert.ok(kinds.includes('buzzer-right'))
  assert.ok(kinds.includes('safe-opened'))
  assert.ok(kinds.includes('fm-right'), 'a side job has the whole night: the game of the accusation counts too')
  assert.ok(!kinds.includes('price-scored'), 'price is not in this sequence')
  assert.ok(!kinds.includes('dye-passed'), 'dye is not in this sequence')
})

check('Flambeur needs crowd bets on, Réflexes needs raids on, regardless of the window', () => {
  // switch goes before the accusation game (fm) so it falls inside the window.
  const withSwitch = ['quiz', 'emoji-films', 'street', 'wanted', 'safe', 'buyin', 'heist', 'switch', 'fm']
  const off = availableSideJobTypes(withSwitch, { crowdBetsOn: false, raidsOn: false }).map((type) => type.kind)
  const on = availableSideJobTypes(withSwitch, { crowdBetsOn: true, raidsOn: true }).map((type) => type.kind)
  assert.ok(!off.includes('crowd-bet-won') && !off.includes('raid-fastest'))
  assert.ok(on.includes('crowd-bet-won') && on.includes('raid-fastest'))
})

check('no duel game in the order: Flambeur never qualifies even with crowd bets on', () => {
  const kinds = availableSideJobTypes(sequence, { crowdBetsOn: true, raidsOn: true }).map((type) => type.kind)
  assert.ok(!kinds.includes('crowd-bet-won'), 'no switch or alibi in this sequence')
})

check('the draw avoids a type already taken by the crew when another is free', () => {
  const pool = SIDE_JOB_TYPES.slice(0, 3)
  const taken = new Set([pool[0].kind, pool[1].kind])
  for (let seed = 1; seed < 30; seed += 1) {
    const job = drawSideJob('p1', pool, taken, names, seeded(seed))
    assert.equal(job.kind, pool[2].kind, 'the only free type is drawn every time')
  }
})

check('every type in the pool already taken: a type is drawn anyway (no job is better than none, this never happens for 8 types and 2 crews of any size, but the engine must not throw)', () => {
  const pool = SIDE_JOB_TYPES.slice(0, 2)
  const taken = new Set(pool.map((type) => type.kind))
  const job = drawSideJob('p1', pool, taken, names, seeded(1))
  assert.ok(pool.some((type) => type.kind === job.kind))
})

check('an empty pool draws nothing', () => {
  assert.equal(drawSideJob('p1', [], new Set(), names, seeded(1)), null)
})

check('a drawn job starts at zero progress, not done, with the type\'s title, text and goal', () => {
  const pool = [SIDE_JOB_TYPES.find((type) => type.kind === 'wanted-right')]
  const job = drawSideJob('p1', pool, new Set(), names, seeded(1))
  assert.equal(job.title, 'Œil de lynx')
  assert.equal(job.goal, 3)
  assert.equal(job.progress, 0)
  assert.equal(job.done, false)
  assert.ok(job.text.includes('Most Wanted'))
})

check('a job that one round moves once is not dealt when its game plays fewer rounds than its goal', () => {
  const night = ['quiz', 'focus', 'wanted', 'price', 'dye', 'switch', 'fm']
  const flags = { crowdBetsOn: true, raidsOn: true }
  const kindsWith = (rounds) => availableSideJobTypes(night, flags, (segment) => rounds[segment] ?? 0).map((type) => type.kind)
  const full = kindsWith({ focus: 8, wanted: 8, price: 6, dye: 2, fm: 10 })
  for (const kind of ['wanted-right', 'price-scored', 'fm-right', 'buzzer-right', 'dye-passed', 'crowd-bet-won', 'raid-fastest']) {
    assert.ok(full.includes(kind), `${kind} is dealt on a full night`)
  }
  // Each of the three as a mini event of fewer rounds than its goal: three targets, two prices, two songs.
  const short = kindsWith({ focus: 1, wanted: 2, price: 1, dye: 1, fm: 1 })
  assert.ok(!short.includes('wanted-right'), 'three targets cannot be found in two rounds')
  assert.ok(!short.includes('price-scored'), 'two rounds cannot be scored in one')
  assert.ok(!short.includes('fm-right'), 'two right answers cannot be given in one round')
  // A buzz can be judged right more than once (the free buzzer), a bag is passed many times in a round, a
  // bet and a raid are not rounds: the rounds played do not rule them out.
  for (const kind of ['buzzer-right', 'dye-passed', 'crowd-bet-won', 'raid-fastest']) {
    assert.ok(short.includes(kind), `${kind} does not depend on the rounds played`)
  }
  // Exactly as many rounds as the goal is enough.
  const exact = kindsWith({ focus: 1, wanted: 3, price: 2, dye: 1, fm: 2 })
  assert.ok(exact.includes('wanted-right') && exact.includes('price-scored') && exact.includes('fm-right'))
  // Every goal is checked against a number here, so a goal raised later is caught by this list.
  const goals = Object.fromEntries(SIDE_JOB_TYPES.map((type) => [type.kind, type.goal]))
  assert.deepEqual([goals['wanted-right'], goals['price-scored'], goals['fm-right']], [3, 2, 2])
})

check('without the rounds nothing is left out (the order alone decides)', () => {
  const night = ['quiz', 'wanted', 'price', 'fm']
  const kinds = availableSideJobTypes(night, { crowdBetsOn: false, raidsOn: false }).map((type) => type.kind)
  assert.deepEqual(kinds.sort(), ['fm-right', 'price-scored', 'wanted-right'])
})

check('every type can be drawn (no type unreachable)', () => {
  const seen = new Set()
  const random = seeded(7)
  // One long-lived generator, many draws: a fresh one-shot LCG per seed has weak low-bit spread.
  for (let draw = 0; draw < 4_000; draw += 1) {
    const job = drawSideJob('p1', SIDE_JOB_TYPES, new Set(), names, random)
    seen.add(job.kind)
  }
  assert.equal(seen.size, SIDE_JOB_TYPES.length, 'every type was drawn at least once across many draws')
})

console.log(`PASS: side jobs (${passed} checks)`)
