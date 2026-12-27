import type { Socket } from 'socket.io-client'

// On the Mac the host pages and the phones talk to different ports, each with its own socket server.
// Hosted online there is one address: the server writes the host socket's path into the page, and the
// host console, the television, the admin and the test mode use it. Phones keep the default path.
function hostSocketPath(): string | null {
  return document.querySelector('meta[name="gn-host-io"]')?.getAttribute('content') ?? null
}

// True when the game runs online behind the host password, false on the Mac.
export function isHostedOnline(): boolean {
  return hostSocketPath() !== null
}

export function socketPathFor(role: 'host' | 'screen' | 'player' | 'admin'): { path?: string } {
  const path = hostSocketPath()
  return role !== 'player' && path ? { path } : {}
}

// Hosted online, a host socket is refused once the session is gone (the server restarted, or a day
// passed). The page then goes back to the sign-in instead of staying on « disconnected » for ever.
export function returnToSignInWhenSignedOut(socket: Socket, role: 'host' | 'screen' | 'player' | 'admin'): () => void {
  if (role === 'player' || !hostSocketPath()) return () => {}
  let asking = false
  const onError = () => {
    if (asking) return
    asking = true
    fetch('/session', { cache: 'no-store' })
      .then((response) => {
        if (response.status === 401) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`)
      })
      .catch(() => {})
      .finally(() => { asking = false })
  }
  socket.on('connect_error', onError)
  return () => { socket.off('connect_error', onError) }
}
