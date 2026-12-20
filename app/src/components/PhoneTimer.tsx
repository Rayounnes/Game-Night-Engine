import type { CSSProperties } from 'react'

/** Seconds number plus its progress bar, the phone timer pattern used by the quiz. */
export function PhoneTimer({ remainingMs, durationMs }: { remainingMs: number; durationMs: number }) {
  const seconds = Math.ceil(remainingMs / 1000)
  const progress = durationMs ? Math.max(0, Math.min(1, remainingMs / durationMs)) : 0
  const tone = seconds <= 5 ? 'is-urgent' : seconds <= 10 ? 'is-warning' : ''
  return (
    <div
      aria-label={`${seconds} secondes restantes`}
      className={`phone-timer quiz-phone-timer ${tone}`}
      role="timer"
      style={{ '--timer-progress': progress } as CSSProperties}
    >
      <strong>{seconds}</strong>
      <i aria-hidden="true"><b style={{ transform: `scaleX(${progress})` }} /></i>
    </div>
  )
}
