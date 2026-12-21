// French elision before a first name: « de Alexandra » is wrong, « d’Alexandra » is right.
// A vowel starts a vowel sound, and so does a y followed by a consonant (« Yves », not « Yanis »).
// An h is left alone: it is silent in « Hugo » and not in « Harry », and « de Hugo » does not jar.
const VOWEL_SOUND = /^(?:[aàâäeéèêëiîïoôöuùûüœæ]|y(?![aeiouyàâäéèêëîïôöûü]))/i

export function startsWithVowelSound(name: string): boolean {
  return VOWEL_SOUND.test(name.trim())
}

// « de Sébastien », « d’Alexandra ».
export function deName(name: string): string {
  return startsWithVowelSound(name) ? `d’${name.trim()}` : `de ${name}`
}
