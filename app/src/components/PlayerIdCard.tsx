import type { CSSProperties } from 'react'
import type { AvatarId } from '../types'
import { PlayerAvatar } from './PlayerAvatar'

export type CrewStamp = {
  word: string
  name: string
  team: 'pink' | 'cyan'
}

type PlayerIdCardProps = {
  // Set once crews are formed. The stamp is drawn over the card, so the card never changes size.
  crew?: CrewStamp | null
  avatar: AvatarId
  compact?: boolean
  connected?: boolean
  date: string
  nickname: string
  playerId?: string
}

export function PlayerIdCard({
  crew = null,
  avatar,
  compact = false,
  connected = true,
  date,
  nickname,
  playerId,
}: PlayerIdCardProps) {
  const displayName = nickname.trim() || 'TON NOM'
  const licenseNumber = makeLicenseNumber(playerId || displayName)
  // Ten letters fit the name line of the TV's cards at full size. There a longer first name is set smaller
  // instead of being cut. Only the TV's styles read this value: a phone's card has the room.
  const nameFit = Math.max(0.6, Math.min(1, 10 / [...displayName].length))

  return (
    <article className={`vice-id-card ${compact ? 'vice-id-card-compact' : ''} ${connected ? '' : 'is-offline'}`}>
      <div className="vice-id-pattern" aria-hidden="true" />
      <header className="vice-id-header">
        <div>
          <span>STATE OF</span>
          <strong>VICE COUNTY</strong>
        </div>
        <div>
          <b>PARTY ID</b>
          <small>VICE CITY / USA</small>
        </div>
      </header>

      <div className="vice-id-body">
        <div className="vice-id-photo">
          <PlayerAvatar avatar={avatar} size="large" />
          <span aria-hidden="true">VC</span>
        </div>

        <dl className="vice-id-details">
          <div className="vice-id-number">
            <dt>ID NO.</dt>
            <dd>{licenseNumber}</dd>
          </div>
          <div className="vice-id-class">
            <dt>CLASS</dt>
            <dd>G</dd>
          </div>
          <div className="vice-id-name">
            <dt>NAME</dt>
            <dd style={{ '--name-fit': nameFit } as CSSProperties}>{displayName}</dd>
          </div>
          <div className="vice-id-city">
            <dt>CITY</dt>
            <dd>VICE CITY</dd>
          </div>
        </dl>

        <div className="vice-id-seal" aria-hidden="true">
          <PlayerAvatar avatar={avatar} size="small" />
          <span>{licenseNumber}</span>
        </div>
      </div>

      {crew && (
        <div className={`vice-id-stamp vice-id-stamp-${crew.team}`} aria-label={`${crew.word} ${crew.name}`}>
          <span>{crew.word}</span>
          <strong>{crew.name}</strong>
        </div>
      )}

      <footer className="vice-id-footer">
        <span>GAME NIGHT · NOT VALID FOR DRIVING</span>
        <b>{formatCardDate(date)}</b>
      </footer>
    </article>
  )
}

function makeLicenseNumber(source: string) {
  let hash = 0
  for (const character of source) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  }
  return `VC ${String((hash % 9000) + 1000)}`
}

function formatCardDate(date: string) {
  const [year, month, day] = date.split('-')
  if (!year || !month || !day) return '01.01.27'
  return `${day}.${month}.${year.slice(-2)}`
}
