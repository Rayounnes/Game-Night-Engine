// Pure rules of the moles, part 2: who is accused, the verdict, and the money. No server involved.
import assert from 'node:assert/strict'
import { accusedOf, availableContractTypes, computeBill, CONTRACT_TYPES, drawContracts, dueStep, settleMole, verdictFor } from '../server/moles.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}

check('the accused is the player with strictly the most ballots', () => {
  const members = ['a', 'b', 'c', 'd']
  assert.equal(accusedOf([{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'b', to: 'a' }], members), 'b')
  assert.equal(accusedOf([{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }], members), null, 'a tie is no arrest')
  assert.equal(accusedOf([], members), null, 'no ballot is no arrest')
  assert.equal(accusedOf([{ from: 'a', to: 'z' }], members), null, 'a ballot for somebody outside the crew counts for nothing')
})

check('verdicts: right, wrong, none, and none when the mole left', () => {
  assert.equal(verdictFor('m', 'm'), 'right')
  assert.equal(verdictFor('l', 'm'), 'wrong')
  assert.equal(verdictFor(null, 'm'), 'none')
  assert.equal(verdictFor('l', null), 'none', 'the mole left the room')
})

check('a step is due after the listed games, the accusation wins, nothing without moles or after the quiz', () => {
  const rules = { sequence: ['quiz', 'street', 'focus', 'wanted', 'fm'], accusationBefore: 'fm', voteAfter: ['street', 'focus'] }
  assert.equal(dueStep('street', 'focus', rules, true), 'vote')
  assert.equal(dueStep('focus', 'wanted', rules, true), 'vote')
  assert.equal(dueStep('wanted', 'fm', rules, true), 'accusation')
  assert.equal(dueStep('focus', 'fm', rules, true), 'accusation', 'only the accusation when both are due')
  assert.equal(dueStep('street', 'focus', rules, false), null)
  assert.equal(dueStep('quiz', 'street', rules, true), null)
  assert.equal(dueStep('wanted', undefined, rules, true), null)
})

const settlement = (hidIn, realCrew, moved) => ({ playerId: hidIn, hidIn, realCrew, doneCount: 0, bonus: false, moved })
const none = { pink: 'none', cyan: 'none' }
const noMission = { pink: false, cyan: false }
const sum = (bill) => bill.pink.net + bill.cyan.net

check('money: every row of the table, with exact amounts, and both crews always add up to zero', () => {
  // Contracts: from the crew the mole hid in to the mole's real crew.
  const contracts = computeBill([settlement('pink', 'cyan', 1000), settlement('cyan', 'pink', 500)], none, noMission, 1000, 500)
  assert.deepEqual(contracts.pink, { contracts: -500, accusation: 0, mission: 0, net: -500 })
  assert.deepEqual(contracts.cyan, { contracts: 500, accusation: 0, mission: 0, net: 500 })
  // A right accusation: from the mole's real crew to the crew that caught them.
  const right = computeBill([], { pink: 'right', cyan: 'none' }, noMission, 1000, 500)
  assert.deepEqual([right.pink.accusation, right.cyan.accusation], [1000, -1000])
  // Burned Agent done: part of it goes back to the mole's real crew.
  const burned = computeBill([], { pink: 'right', cyan: 'none' }, { pink: true, cyan: false }, 1000, 500)
  assert.deepEqual([burned.pink.mission, burned.cyan.mission, burned.pink.net, burned.cyan.net], [-500, 500, 500, -500])
  // A wrong accusation: from the accusing crew to the mole's real crew.
  const wrong = computeBill([], { pink: 'none', cyan: 'wrong' }, noMission, 1000, 500)
  assert.deepEqual([wrong.cyan.accusation, wrong.pink.accusation], [-1000, 1000])
  // Prove Yourself done: part of it comes back to the accusing crew.
  const prove = computeBill([], { pink: 'none', cyan: 'wrong' }, { pink: false, cyan: true }, 1000, 500)
  assert.deepEqual([prove.cyan.mission, prove.pink.mission, prove.cyan.net, prove.pink.net], [500, -500, -500, 500])
  // No arrest: nothing moves, even when a mission flag is set.
  const nothing = computeBill([], none, { pink: true, cyan: true }, 1000, 500)
  assert.deepEqual(nothing.pink, { contracts: 0, accusation: 0, mission: 0, net: 0 })
  // Everything at once.
  const all = computeBill([settlement('pink', 'cyan', 2000)], { pink: 'right', cyan: 'wrong' }, { pink: true, cyan: true }, 1000, 500)
  assert.equal(sum(all), 0)
  assert.deepEqual(all.pink, { contracts: -2000, accusation: 2000, mission: -500 + -500, net: -1000 })
})

check('a contract settlement is unchanged by part 2', () => {
  const record = { playerId: 'm', hidIn: 'pink', realCrew: 'cyan', blackout: { state: 'ready', evidence: null }, locked: false, jobs: [1, 2, 3].map((n) => ({ done: true, id: String(n) })) }
  assert.equal(settleMole(record, 500, 500).moved, 2000)
})

check('a contract that one round moves once is not dealt when its game plays fewer rounds than its goal', () => {
  const night = ['quiz', 'focus', 'wanted', 'price', 'bar', 'safe', 'dye', 'fm']
  const kindsWith = (rounds) => availableContractTypes(night, 'fm', (segment) => rounds[segment] ?? 0).map((type) => type.kind)
  const full = kindsWith({ focus: 8, wanted: 8, price: 6, bar: 12, safe: 3, dye: 2 })
  assert.equal(full.length, CONTRACT_TYPES.length, 'every contract is dealt on a full night')
  // Three targets, two prices and three votes each need that many rounds of their game.
  const short = kindsWith({ focus: 1, wanted: 2, price: 1, bar: 2, safe: 1, dye: 1 })
  assert.deepEqual(short.sort(), ['booby-bag', 'false-combo', 'false-start'])
  // A buzz can be judged wrong more than once (the free buzzer), so one round of a buzzer game is enough.
  assert.ok(short.includes('false-start'))
  const exact = kindsWith({ focus: 1, wanted: 3, price: 2, bar: 3, safe: 1, dye: 1 })
  assert.equal(exact.length, CONTRACT_TYPES.length, 'as many rounds as the goal is enough')
  const goals = Object.fromEntries(CONTRACT_TYPES.map((type) => [type.kind, type.goal]))
  assert.deepEqual([goals['wrong-track'], goals['too-expensive'], goals['bad-bet']], [3, 2, 3])
  // Without the rounds the order alone decides, as before.
  assert.equal(availableContractTypes(night, 'fm').length, CONTRACT_TYPES.length)
})

check('a mole is never dealt a contract it cannot finish, and gets fewer rather than an impossible one', () => {
  const night = ['quiz', 'focus', 'wanted', 'price', 'safe', 'fm']
  const names = { wanted: 'Most Wanted', price: 'Vice Price', safe: 'Safe Cracker', dye: 'Dye Pack', bar: 'Bar ou pas Bar' }
  const rounds = { focus: 2, wanted: 2, price: 2, safe: 1 }
  let seed = 11
  const random = (max) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return Math.floor((seed / 4294967296) * max) }
  for (let draw = 0; draw < 200; draw += 1) {
    const jobs = drawContracts('m', night, 'fm', names, random, (segment) => rounds[segment] ?? 0)
    assert.equal(jobs.length, 3, 'three contracts are left: the buzzer, the price, the safe')
    assert.ok(!jobs.some((job) => job.kind === 'wrong-track'), 'three targets in two rounds is never dealt')
  }
  const two = drawContracts('m', ['quiz', 'wanted', 'safe', 'dye', 'fm'], 'fm', names, random, (segment) => ({ wanted: 1, safe: 1, dye: 1 })[segment] ?? 0)
  assert.deepEqual(two.map((job) => job.kind).sort(), ['booby-bag', 'false-combo'])
})

console.log(`PASS: mole rules (${passed} checks)`)
