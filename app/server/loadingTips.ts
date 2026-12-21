// The tips of the loading screen, and the pure rule that picks one. No state, no sockets.
import { startsWithVowelSound } from '../src/french.ts'

export const defaultLoadingTips: string[] = [
  `Appuyer plus fort sur le buzzer ne le rend pas plus rapide. {joueur} vérifie quand même.`,
  `{joueur} a lu les règles. C’est faux, mais ça rassure tout le monde.`,
  `En cas de doute, accuse {joueur}. Ça ne coûte rien et ça soulage.`,
  `{joueur} est en délulu total sur ses chances de gagner. On respecte.`,
  `Un crew qui crie n’a pas forcément raison. Mais il a l’air sûr de lui.`,
  `{joueur} dit « je le savais » après chaque réponse. Jamais avant.`,
  `Tricher, c’est mal. Se faire prendre, c’est pire.`,
  `La taupe aussi a soif. Surveille qui se ressert.`,
  `{joueur} vient de perdre 500 points d’aura. C’est irréversible.`,
  `Red flag : {joueur} choisit toujours la réponse C.`,
  `Chargement des excuses de {joueur}…`,
  `Le bluff marche mieux quand on ne rigole pas. Désolé, {joueur}.`,
  `Ton crew compte sur toi. Enfin, il compte. C’est déjà ça.`,
  `{joueur} a ghosté son propre crew pendant la dernière manche.`,
  `La caisse ne se remplit pas toute seule. Le verre de {joueur}, si.`,
  `Si tu ne connais pas la réponse, parle fort. Ça marche en réunion.`,
  `{joueur} est en mode personnage principal. Le reste du crew fait de la figuration.`,
  `Aucun joueur n’a été maltraité pendant ce chargement. {joueur} se plaint quand même.`,
  `La confiance, c’est comme le Wi-Fi. Avec {joueur}, ça coupe souvent.`,
  `L’argent ne fait pas le bonheur. Mais il fait le classement.`,
  `{joueur} a déjà préparé son discours de victoire. C’est mignon.`,
  `Regarder le téléphone du voisin s’appelle de la veille concurrentielle.`,
  `POV : ton crew te regarde rater une question facile.`,
  `{joueur} n’est pas la taupe. C’est exactement ce que dirait la taupe.`,
  `{joueur} joue comme un PNJ. Un PNJ très sûr de lui.`,
  `Garde ton téléphone à portée de main. La police de Vice City aime les surprises.`,
]

export const TIP_PLACEHOLDER = '{joueur}'

// Picks one tip. `used` holds the tips already shown in this cycle: nothing comes back before every tip
// that can be shown has been used. A tip with {joueur} needs a name. Returns null when nothing can be shown.
export function pickLoadingTip(
  tips: string[],
  used: Set<string>,
  names: string[],
  random: () => number = Math.random,
): string | null {
  const shown = (tip: string) => names.length > 0 || !tip.includes(TIP_PLACEHOLDER)
  let candidates = tips.filter((tip) => shown(tip) && !used.has(tip))
  if (candidates.length === 0) {
    used.clear()
    candidates = tips.filter(shown)
  }
  if (candidates.length === 0) return null
  const tip = candidates[Math.floor(random() * candidates.length)]!
  used.add(tip)
  if (!tip.includes(TIP_PLACEHOLDER)) return tip
  const name = names[Math.floor(random() * names.length)]!
  return fillTip(tip, name)
}

// The name takes the place of {joueur}. Before a name that starts with a vowel sound, « de » and « que »
// lose their e: « les excuses d’Alexandra », not « de Alexandra ». A tip the owner writes gets it too.
export function fillTip(tip: string, name: string): string {
  const elided = startsWithVowelSound(name)
  return tip
    .replace(/\b(d|qu)e \{joueur\}/gi, (match, stem: string) => (elided ? `${stem}’${name}` : match))
    .split(TIP_PLACEHOLDER)
    .join(name)
}
