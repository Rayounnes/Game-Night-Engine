// Checks the pure rule that picks a loading tip. No server, no sockets.
import assert from 'node:assert/strict'
import { defaultLoadingTips, fillTip, pickLoadingTip } from '../server/loadingTips.ts'
import { deName } from '../src/french.ts'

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

check('« de » and « que » lose their e before a name that starts with a vowel sound', () => {
  const excuses = 'Chargement des excuses de {joueur}…'
  assert.equal(fillTip(excuses, 'Alexandra'), 'Chargement des excuses d’Alexandra…')
  assert.equal(fillTip(excuses, 'Élisabeth'), 'Chargement des excuses d’Élisabeth…')
  assert.equal(fillTip(excuses, 'Sébastien'), 'Chargement des excuses de Sébastien…')
  // A y before a consonant is a vowel sound, a y before a vowel is not. An h is left alone.
  assert.equal(fillTip(excuses, 'Yves'), 'Chargement des excuses d’Yves…')
  assert.equal(fillTip(excuses, 'Yanis'), 'Chargement des excuses de Yanis…')
  assert.equal(fillTip(excuses, 'Hugo'), 'Chargement des excuses de Hugo…')
  assert.equal(fillTip('On dit que {joueur} bluffe. De {joueur}, on attend tout.', 'Ali'), 'On dit qu’Ali bluffe. D’Ali, on attend tout.')
  assert.equal(fillTip('On dit que {joueur} bluffe.', 'Max'), 'On dit que Max bluffe.')
  // Nothing else is touched: a name inside a sentence, and a word that only ends like « de ».
  assert.equal(fillTip('{joueur} vérifie. Désolé, {joueur}.', 'Eva'), 'Eva vérifie. Désolé, Eva.')
  assert.equal(fillTip('Le monde {joueur}', 'Eva'), 'Le monde Eva')
  // The picked tip goes through the same rule.
  assert.equal(pickLoadingTip([excuses], new Set(), ['Inès'], seeded(1)), 'Chargement des excuses d’Inès…')
  assert.equal(deName('Alexandra et Sébastien'), 'd’Alexandra et Sébastien')
  assert.equal(deName('Sébastien et Alexandra'), 'de Sébastien et Alexandra')
  // The shipped tips that put « de » before the name are the ones this rule is for.
  assert.equal(defaultLoadingTips.filter((tip) => /\bde \{joueur\}/.test(tip)).length, 2)
})

console.log(`PASS: loading tips (${passed} checks)`)
