import { io, Socket } from 'socket.io-client';
import { AgentEvent } from './types';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:4000';

let socket: Socket | null = null;

function getSocket(): Socket {
  if (!socket) {
    socket = io(`${WS_URL}/agent-monitor`, { transports: ['websocket'], autoConnect: true });
  }
  return socket;
}

/** Subscribes to a production run's live agent feed. Returns an unsubscribe fn. */
export function watchRun(runId: string, onEvent: (event: AgentEvent) => void): () => void {
  const s = getSocket();
  s.emit('subscribe', runId);
  s.on('agent-event', onEvent);

  return () => {
    s.emit('unsubscribe', runId);
    s.off('agent-event', onEvent);
  };
}
