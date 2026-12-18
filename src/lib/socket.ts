import { io, type Socket } from 'socket.io-client';
import { auth } from './firebase';

let socketInstance: Socket | null = null;

export async function connectSkylinkSocket(status = 'online'): Promise<Socket> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Cannot connect socket without authenticated user');
  }
  const token = await user.getIdToken();

  if (socketInstance) {
    if (socketInstance.connected) return socketInstance;
    socketInstance.auth = { token, status };
    socketInstance.connect();
    return socketInstance;
  }

  socketInstance = io({
    auth: { token, status },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 10,
  });

  return socketInstance;
}

export function getSkylinkSocket(): Socket | null {
  return socketInstance;
}

export function disconnectSkylinkSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
