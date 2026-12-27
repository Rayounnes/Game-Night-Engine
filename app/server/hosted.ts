import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

// ---------------------------------------------------------------------------------------------
// Hosted mode: the game runs on a host on the internet instead of on the Mac. On the Mac the host
// console, the television, the admin and the test mode are safe because they only answer on the
// Mac itself. Online that is gone, so they sit behind one password, held in HOST_PASSWORD on the
// host. Players need no password. No state here but the open sessions and the failed tries.
// ---------------------------------------------------------------------------------------------

export const SESSION_COOKIE = 'gn_host'
export const HOST_SOCKET_PATH = '/host-io'
export const MIN_PASSWORD_LENGTH = 12
const SESSION_MS = 24 * 60 * 60 * 1000
const MAX_SESSIONS = 50
const MAX_FAILURES = 5
const LOCK_MS = 60 * 1000
const MAX_TRACKED_CLIENTS = 5000

// Why hosted mode cannot start, or null. The server stops on a reason: it never runs open.
export function hostedConfigProblem(password: string | undefined): string | null {
  if (!password) return 'HOSTED=1 needs HOST_PASSWORD. The host console must not be open to everyone.'
  if (password.length < MIN_PASSWORD_LENGTH) return `HOST_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters.`
  return null
}

const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest()

export function createHostGate(password: string, now: () => number = Date.now) {
  const expected = digest(password)
  const sessions = new Map<string, number>()
  const failures = new Map<string, { count: number; until: number }>()

  function prune() {
    const time = now()
    for (const [token, expires] of sessions) if (expires <= time) sessions.delete(token)
    for (const [client, entry] of failures) if (entry.until <= time && entry.count < MAX_FAILURES) failures.delete(client)
  }

  // Seconds a client still has to wait after too many wrong passwords, or 0.
  function lockedFor(client: string): number {
    const entry = failures.get(client)
    if (!entry || entry.count < MAX_FAILURES) return 0
    const left = entry.until - now()
    if (left <= 0) {
      failures.delete(client)
      return 0
    }
    return Math.ceil(left / 1000)
  }

  // A session token for the right password, null for a wrong one or a client that must wait.
  function signIn(client: string, attempt: unknown): string | null {
    prune()
    if (lockedFor(client) > 0) return null
    const right = typeof attempt === 'string' && attempt.length <= 200 && timingSafeEqual(digest(attempt), expected)
    if (!right) {
      const entry = failures.get(client) ?? { count: 0, until: 0 }
      entry.count += 1
      entry.until = now() + LOCK_MS
      // A flood of made-up addresses must not grow this map without end.
      if (failures.size >= MAX_TRACKED_CLIENTS && !failures.has(client)) failures.delete(failures.keys().next().value!)
      failures.set(client, entry)
      return null
    }
    failures.delete(client)
    if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value!)
    const token = randomBytes(32).toString('hex')
    sessions.set(token, now() + SESSION_MS)
    return token
  }

  function isSignedIn(cookieHeader: string | undefined): boolean {
    const token = readCookie(cookieHeader, SESSION_COOKIE)
    if (!token) return false
    const expires = sessions.get(token)
    if (expires === undefined) return false
    if (expires <= now()) {
      sessions.delete(token)
      return false
    }
    return true
  }

  function signOut(cookieHeader: string | undefined) {
    const token = readCookie(cookieHeader, SESSION_COOKIE)
    if (token) sessions.delete(token)
  }

  return { signIn, isSignedIn, signOut, lockedFor }
}

export type HostGate = ReturnType<typeof createHostGate>

export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null
  }
  return null
}

// Kept from scripts (HttpOnly), sent over HTTPS only (Secure), never sent from another site (Strict).
export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_MS / 1000}`
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
}

// A browser names the page a request comes from. It must be this site: another site must not be
// able to open a socket here with the visitor's session. A request with no Origin is not a page.
export function isSameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (origin === undefined) return true
  if (!host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

// The address guests open, from what the host tells us about itself. Empty when it does not.
export function publicUrlFromEnv(env: Record<string, string | undefined>): string {
  const explicit = env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL
  if (explicit) return explicit.replace(/\/+$/, '')
  if (env.RAILWAY_PUBLIC_DOMAIN) return `https://${env.RAILWAY_PUBLIC_DOMAIN}`
  if (env.FLY_APP_NAME) return `https://${env.FLY_APP_NAME}.fly.dev`
  return ''
}

// Only the pages behind the password may be asked for after signing in.
export const GATED_PAGES = ['/host', '/screen', '/admin', '/test'] as const

export function safeNextPage(next: unknown): string {
  return typeof next === 'string' && (GATED_PAGES as readonly string[]).includes(next) ? next : '/host'
}

export function loginPage(options: { next: string; error?: string }): string {
  const error = options.error ? `<p class="error" role="alert">${escapeHtml(options.error)}</p>` : ''
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex, nofollow" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<title>Console hôte</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #14101c; color: #fff; font-family: system-ui, sans-serif; }
  form { width: min(360px, calc(100vw - 48px)); padding: 28px; border: 1px solid rgba(255,255,255,.2); border-radius: 18px; background: rgba(27,22,36,.9); }
  h1 { margin: 0 0 18px; font-size: 1.5rem; }
  label { display: block; margin-bottom: 8px; font-size: .8rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  input { width: 100%; box-sizing: border-box; padding: 14px; border: 1px solid rgba(255,255,255,.3); border-radius: 10px; background: #0d0a13; color: #fff; font-size: 1rem; }
  button { width: 100%; margin-top: 16px; padding: 14px; border: 0; border-radius: 10px; background: #d95a86; color: #fff; font-size: 1rem; font-weight: 800; cursor: pointer; }
  .error { margin: 0 0 14px; color: #ffb3a7; }
  a { display: block; margin-top: 18px; color: rgba(255,255,255,.7); font-size: .9rem; text-align: center; }
</style>
</head>
<body>
<form method="post" action="/login">
  <h1>Console hôte</h1>
  ${error}
  <input type="hidden" name="next" value="${escapeHtml(options.next)}" />
  <label for="password">Mot de passe</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required autofocus />
  <button type="submit">Entrer</button>
  <a href="/play">Je suis un joueur</a>
</form>
</body>
</html>`
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
}
