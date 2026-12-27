// Checks hosted mode on this machine (loopback only): what is open, what the password guards, and
// that the server refuses to start without one. Needs a build in DIST_DIR.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io } from 'socket.io-client'

const PORT = 7173
const BASE = `http://127.0.0.1:${PORT}`
const PASSWORD = 'correct-horse-battery'
const DIST = process.env.DIST_DIR ?? '/tmp/vice-city-hosted-dist'
const dataDirectory = mkdtempSync(join(tmpdir(), 'vice-city-hosted-'))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let passed = 0
const ok = (label) => { passed += 1; console.log(`✓ ${label}`) }

function start(extra) {
  return spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, HOSTED: '1', HOSTED_BIND: '127.0.0.1', PORT: String(PORT), DIST_DIR: DIST, SHOW_CONFIG_DATA_DIR: dataDirectory, PUBLIC_URL: '', ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}
const exitCode = (child) => new Promise((resolve) => child.on('exit', resolve))
const get = (path, headers = {}) => fetch(`${BASE}${path}`, { headers, redirect: 'manual' })
const signIn = (password, next) => fetch(`${BASE}/login`, {
  method: 'POST',
  redirect: 'manual',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ password, ...(next ? { next } : {}) }),
})
// A socket that either connects or reports why it could not.
function connect(options) {
  return new Promise((resolve) => {
    const socket = io(BASE, { reconnection: false, timeout: 4000, ...options })
    const state = { socket, connected: false, room: null }
    socket.on('room:state', (room) => { state.room = room })
    socket.on('connect', () => { state.connected = true; setTimeout(() => resolve(state), 300) })
    socket.on('connect_error', () => resolve(state))
  })
}
const ack = (socket, event, value) => new Promise((resolve) => {
  socket.timeout(1500).emit(event, ...(value === undefined ? [] : [value]), (error, result) => resolve(error ? null : result))
})

let server = null
try {
  // ---- The server never runs open.
  assert.equal(await exitCode(start({ HOST_PASSWORD: '' })), 1)
  assert.equal(await exitCode(start({ HOST_PASSWORD: 'short' })), 1)
  ok('no password, or a short one: the server refuses to start')

  server = start({ HOST_PASSWORD: PASSWORD })
  let log = ''
  server.stdout.on('data', (chunk) => { log += chunk })
  server.stderr.on('data', (chunk) => { log += chunk })
  for (let tries = 0; tries < 80; tries += 1) {
    try { if ((await get('/health')).status === 200) break } catch { /* not up yet */ }
    await sleep(250)
  }
  assert.equal((await get('/health')).status, 200, `the server did not start:\n${log}`)

  // ---- Open to everyone: the player page and its files. Nothing else.
  const play = await get('/play')
  assert.equal(play.status, 200)
  assert.match(await play.text(), /<meta name="gn-host-io" content="\/host-io" \/>/)
  assert.equal((await get('/favicon.svg')).status, 200)
  assert.equal((await get('/world/vice-night.jpg')).status, 200)
  for (const page of ['/host', '/screen', '/admin', '/test']) {
    const response = await get(page)
    assert.equal(response.status, 302, page)
    assert.equal(response.headers.get('location'), `/login?next=${encodeURIComponent(page)}`)
  }
  assert.equal((await get('/session')).status, 401)
  for (const path of ['/index.html', '/data/show.json', '/server/index.ts', '/.env', '/nothing']) assert.equal((await get(path)).status, 404, path)
  // The test mode frames the television: the site may frame itself, no other site may.
  assert.equal(play.headers.get('x-frame-options'), 'SAMEORIGIN')
  assert.equal(play.headers.get('content-security-policy'), "frame-ancestors 'self'")
  ok('without the password: the player page answers, the host pages send to the sign-in, the rest is 404')

  // ---- Sockets without a session.
  const noCookie = await connect({ path: '/host-io', auth: { role: 'host' } })
  assert.equal(noCookie.connected, false, 'a host socket connected without a session')
  const forged = await connect({ path: '/host-io', auth: { role: 'admin' }, extraHeaders: { cookie: 'gn_host=' + 'a'.repeat(64) } })
  assert.equal(forged.connected, false, 'a host socket connected with a made-up session')
  const player = await connect({ auth: { role: 'host' } })
  assert.equal(player.connected, true, 'a player socket could not connect')
  assert.equal(await ack(player.socket, 'admin:get-config'), null, 'a player socket read the show')
  player.socket.emit('host:quiz-start')
  player.socket.emit('host:set-room-open', false)
  await sleep(500)
  assert.equal(player.room.quiz.status, 'idle', 'a player socket started the quiz')
  assert.equal(player.room.roomOpen, true, 'a player socket closed the room')
  assert.equal(player.room.guestUrl, '', 'the guest address was set before any sign-in')
  const joined = await ack(player.socket, 'player:join', { roomCode: player.room.roomCode, nickname: 'Léa', avatar: 'sunset' })
  assert.equal(joined?.ok, true, 'a player could not join')
  ok('without the password: no host socket; a player socket joins and cannot run the show')

  // ---- Signing in.
  const wrong = await signIn('not-the-password')
  assert.equal(wrong.status, 401)
  assert.equal(wrong.headers.get('set-cookie'), null)
  const right = await signIn(PASSWORD, '/admin')
  assert.equal(right.status, 303)
  assert.equal(right.headers.get('location'), '/admin')
  const setCookie = right.headers.get('set-cookie')
  assert.match(setCookie, /^gn_host=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400$/)
  const cookie = setCookie.split(';')[0]
  assert.equal((await signIn(PASSWORD, 'https://evil.example/')).headers.get('location'), '/host', 'the sign-in sent to another site')
  assert.equal((await get('/host', { cookie })).status, 200)
  assert.equal((await get('/session', { cookie })).status, 204)
  ok('the right password opens a session; a wrong one does not')

  // ---- Sockets with the session.
  const host = await connect({ path: '/host-io', auth: { role: 'host' }, extraHeaders: { cookie } })
  assert.equal(host.connected, true, 'the signed-in host could not connect')
  assert.equal(host.room.guestUrl, `http://127.0.0.1:${PORT}/play`, 'the guest address did not come from the sign-in')
  assert.equal(host.room.players.length, 1)
  const admin = await connect({ path: '/host-io', auth: { role: 'admin' }, extraHeaders: { cookie } })
  assert.equal((await ack(admin.socket, 'admin:get-config'))?.ok, true, 'the signed-in admin could not read the show')
  assert.equal(await ack(host.socket, 'admin:get-config'), null, 'the host role read the show as an admin')
  host.socket.emit('host:quiz-start')
  await sleep(600)
  assert.notEqual(player.room.quiz.status, 'idle', 'the host could not start the quiz')
  assert.equal(player.room.guestUrl, host.room.guestUrl)
  const otherSite = await connect({ path: '/host-io', auth: { role: 'host' }, extraHeaders: { cookie, origin: 'https://evil.example' } })
  assert.equal(otherSite.connected, false, 'a page of another site opened a host socket with the session')
  const otherSitePlayer = await connect({ extraHeaders: { origin: 'https://evil.example' } })
  assert.equal(otherSitePlayer.connected, false, 'a page of another site opened a player socket')
  ok('with the session: host and admin sockets work; another site cannot use the session')

  // ---- Signing out, then too many wrong passwords.
  const out = await fetch(`${BASE}/logout`, { method: 'POST', redirect: 'manual', headers: { cookie } })
  assert.equal(out.status, 303)
  assert.equal((await get('/host', { cookie })).status, 302)
  assert.equal((await connect({ path: '/host-io', auth: { role: 'host' }, extraHeaders: { cookie } })).connected, false)
  for (let tries = 0; tries < 4; tries += 1) assert.equal((await signIn(`wrong-${tries}`)).status, 401)
  assert.equal((await signIn('wrong-again')).status, 429)
  assert.equal((await signIn(PASSWORD)).status, 429, 'the right password passed during the wait')
  ok('signing out ends the session; five wrong passwords make that visitor wait')

  for (const entry of [noCookie, forged, player, host, admin, otherSite, otherSitePlayer]) entry.socket.close()
  console.log(`PASS: hosted mode (${passed} checks)`)
} finally {
  if (server) server.kill()
  rmSync(dataDirectory, { recursive: true, force: true })
}
process.exit(0)
