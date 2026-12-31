// Pure buzz-order list shared by every buzzer game.
// The first entry is the first buzz; each player appears at most once.

export type BuzzEntry<Team extends string = string> = {
  playerId: string
  team: Team | null
  at: number
}

export function recordBuzz<Team extends string>(
  order: readonly BuzzEntry<Team>[],
  playerId: string,
  team: Team | null,
  at: number,
): BuzzEntry<Team>[] {
  if (order.some((entry) => entry.playerId === playerId)) return [...order]
  return [...order, { playerId, team, at }]
}

// The earliest buzz from a crew other than `team`, skipping `excluded` players.
export function pickFastestOpposing<Team extends string>(
  order: readonly BuzzEntry<Team>[],
  team: Team | null,
  excluded: readonly string[] = [],
): BuzzEntry<Team> | null {
  return order.find(
    (entry) => entry.team !== null && entry.team !== team && !excluded.includes(entry.playerId),
  ) ?? null
}
