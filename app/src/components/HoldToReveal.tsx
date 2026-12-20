import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Hides its children until the user presses and holds, and hides them again on release.
 * The children are always laid out (hidden, not removed), so nothing jumps when they appear.
 * Any pointer holding the area keeps it open, so a second finger can tap a button inside.
 */
export function HoldToReveal({
  children,
  className = '',
  hint,
}: {
  children: ReactNode
  className?: string
  hint: string
}) {
  const [held, setHeld] = useState(false)
  const pointers = useRef(new Set<number>())

  useEffect(() => {
    const release = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)
      if (pointers.current.size === 0) setHeld(false)
    }
    const cancel = () => {
      pointers.current.clear()
      setHeld(false)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [])

  return (
    <div
      aria-label={hint}
      className={`hold-reveal ${held ? 'is-held' : ''} ${className}`}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault()
          setHeld(true)
        }
      }}
      onKeyUp={() => setHeld(false)}
      onPointerDown={(event) => {
        pointers.current.add(event.pointerId)
        setHeld(true)
      }}
      role="group"
      tabIndex={0}
    >
      <div aria-hidden={!held} className="hold-reveal-content">{children}</div>
      <p aria-hidden={held} className="hold-reveal-hint">{hint}</p>
    </div>
  )
}
