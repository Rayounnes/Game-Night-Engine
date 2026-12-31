// Brute-force check of the default Safe Cracker digit safes over 0000-9999.
// Word safes are skipped: their clues are not machine-checkable.
// Every safe must have exactly one solution, and dropping any single clue
// must leave more than one. Run with: npm run verify-safes
import { safeCrackerRounds } from '../server/safeCrackerRounds.ts'

const ab = (d) => d[0] * 10 + d[1]
const cd = (d) => d[2] * 10 + d[3]
const sum = (d) => d[0] + d[1] + d[2] + d[3]

const predicates = new Map([
  ['Le premier chiffre est le double du deuxième.', (d) => d[0] === 2 * d[1]],
  ['Le troisième chiffre est un 5.', (d) => d[2] === 5],
  ['Le dernier chiffre est pair et plus grand que 6.', (d) => d[3] % 2 === 0 && d[3] > 6],
  ['La somme des quatre chiffres fait 19.', (d) => sum(d) === 19],
  ['Le deuxième chiffre est le triple du premier.', (d) => d[1] === 3 * d[0]],
  ['Le dernier chiffre est un 4.', (d) => d[3] === 4],
  ['Le troisième chiffre est impair et plus petit que 2.', (d) => d[2] % 2 === 1 && d[2] < 2],
  ['La somme des quatre chiffres fait 13.', (d) => sum(d) === 13],
  ['Le dernier chiffre est plus petit que 6.', (d) => d[3] < 6],
  ['Le premier et le dernier chiffre font 10 à eux deux.', (d) => d[0] + d[3] === 10],
  ['Le deuxième chiffre vaut le premier plus 3.', (d) => d[1] === d[0] + 3],
  ['Le troisième chiffre est la moitié du deuxième.', (d) => d[1] === 2 * d[2]],
  ['Le dernier chiffre est plus grand que 5 et plus petit que 9.', (d) => d[3] > 5 && d[3] < 9],
  ['Le premier et le dernier chiffre font 9 à eux deux.', (d) => d[0] + d[3] === 9],
  ['Le deuxième chiffre vaut le premier plus 4.', (d) => d[1] === d[0] + 4],
  ['Les quatre chiffres sont tous différents.', (d) => new Set(d).size === 4],
  ['Le nombre des deux premiers chiffres et celui des deux derniers font 124 à eux deux.', (d) => ab(d) + cd(d) === 124],
  ['Le nombre des deux premiers chiffres et celui des deux derniers font 48 à eux deux.', (d) => ab(d) + cd(d) === 48],
  ['Le premier et le dernier chiffre font autant que les deux du milieu.', (d) => d[0] + d[3] === d[1] + d[2]],
  ['Le nombre des deux premiers chiffres est plus grand que celui des deux derniers.', (d) => ab(d) > cd(d)],
])

const everyCode = Array.from({ length: 10_000 }, (_, index) => String(index).padStart(4, '0').split('').map(Number))
let failures = 0

for (const round of safeCrackerRounds) {
  for (const team of ['pink', 'cyan']) {
    const safe = round[team]
    if (safe.kind === 'word') {
      console.log(`- ${round.id} ${team} (${safe.code}): word safe, skipped`)
      continue
    }
    const label = `${round.id} ${team} (${safe.code})`
    const tests = safe.clues.map((clue) => {
      const test = predicates.get(clue)
      if (!test) throw new Error(`${label}: no predicate for clue "${clue}"`)
      return test
    })
    const solutions = (active) => everyCode
      .filter((digits) => active.every((test) => test(digits)))
      .map((digits) => digits.join(''))
    const all = solutions(tests)
    const problems = []
    if (all.length !== 1 || all[0] !== safe.code) problems.push(`solutions with all clues: ${all.slice(0, 5).join(', ')} (${all.length})`)
    tests.forEach((_, skipped) => {
      const without = solutions(tests.filter((__, index) => index !== skipped))
      if (without.length <= 1) problems.push(`clue ${skipped + 1} is redundant`)
    })
    if (problems.length > 0) {
      failures += 1
      console.error(`✗ ${label}: ${problems.join('; ')}`)
    } else {
      console.log(`✓ ${label}: one solution, every clue needed`)
    }
  }
}

if (failures > 0) {
  console.error(`FAIL: ${failures} safe(s) are broken`)
  process.exit(1)
}
console.log('PASS: all default safes verified')
