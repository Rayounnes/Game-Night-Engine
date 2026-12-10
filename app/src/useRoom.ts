import { useEffect, useMemo, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { RoomState } from './types'

const emptyState: RoomState = {
  roomCode: '',
  roomOpen: false,
  showView: 'lobby',
  guestUrl: '',
  players: [],
  updatedAt: 0,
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
