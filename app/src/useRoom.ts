import { useEffect, useMemo, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { RoomState } from './types'

const emptyState: RoomState = {
  roomCode: '',
  roomOpen: false,
  showView: 'lobby',
  guestUrl: '',
  players: [],
  quiz: {
    status: 'idle',
    runId: null,
    questionIndex: 0,
    totalQuestions: 12,
    question: null,
    startedAt: null,
    durationMs: 20_000,
    correctIndex: null,
    answerCount: 0,
    optionCounts: [0, 0, 0, 0],
    ranking: [],
  },
  updatedAt: 0,
  serverNow: 0,
}

export function useRoom() {
  const socket = useMemo<Socket>(() => io({ autoConnect: false }), [])
  const [state, setState] = useState<RoomState>(emptyState)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    const onConnect = () => setConnected(true)
    const onDisconnect = () => setConnected(false)
    const onState = (nextState: RoomState) => setState(nextState)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:state', onState)
    socket.connect()

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:state', onState)
      socket.disconnect()
    }
  }, [socket])

  return { socket, state, connected }
}
