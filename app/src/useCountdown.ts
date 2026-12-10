import { useEffect, useState } from 'react'

type CountdownSnapshot = {
  startedAt: number | null
  remainingMs: number
}

export function useCountdown(
  startedAt: number | null,
  durationMs: number,
  running: boolean,
  serverNow: number,
) {
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>({
    startedAt,
    remainingMs: durationMs,
  })

  useEffect(() => {
    if (!running || !startedAt) return

    const clockOffsetMs = serverNow - Date.now()
    const update = () => {
      const estimatedServerNow = Date.now() + clockOffsetMs
      setSnapshot({
        startedAt,
        remainingMs: Math.max(0, durationMs - (estimatedServerNow - startedAt)),
      })
    }
    const firstUpdate = window.setTimeout(update, 0)
    const interval = window.setInterval(update, 100)
    return () => {
      window.clearTimeout(firstUpdate)
      window.clearInterval(interval)
    }
  }, [durationMs, running, serverNow, startedAt])

  if (!running || !startedAt) return 0
  return snapshot.startedAt === startedAt ? snapshot.remainingMs : durationMs
}
