// Checks the pure rule that picks a loading tip. No server, no sockets.
import assert from 'node:assert/strict'
import { defaultLoadingTips, pickLoadingTip } from '../server/loadingTips.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}

// A seeded generator keeps the checks repeatable.
function seeded(seed) {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}

check('the shipped list has 26 tips and each fits the limit', () => {
  assert.equal(defaultLoadingTips.length, 26)
  for (const tip of defaultLoadingTips) assert.ok(tip.length >= 1 && tip.length <= 160, tip)
})

check('{joueur} becomes one of the names given', () => {
  const used = new Set()
  for (let index = 0; index < 20; index += 1) {
    const tip = pickLoadingTip(['Bravo {joueur} !'], used, ['Léa', 'Max'], seeded(index + 1))
    assert.ok(tip === 'Bravo Léa !' || tip === 'Bravo Max !', tip)
    used.clear()
  }
})

check('no tip comes back before the whole list has been used', () => {
  const tips = ['a', 'b', 'c', 'd']
  const used = new Set()
  const random = seeded(7)
  for (let cycle = 0; cycle < 5; cycle += 1) {
    const round = Array.from({ length: 4 }, () => pickLoadingTip(tips, used, [], random))
    assert.deepEqual([...round].sort(), tips, `cycle ${cycle}: ${round}`)
  }
})

check('without a player, a tip with {joueur} is never picked', () => {
  const used = new Set()
  const tips = ['Salut {joueur}', 'Sans nom']
  for (let index = 0; index < 10; index += 1) assert.equal(pickLoadingTip(tips, used, [], seeded(index + 3)), 'Sans nom')
  assert.equal(pickLoadingTip(['Salut {joueur}'], new Set(), [], seeded(1)), null)
})

check('an empty list gives no tip', () => {
  assert.equal(pickLoadingTip([], new Set(), ['Léa']), null)
})

console.log(`PASS: loading tips (${passed} checks)`)
