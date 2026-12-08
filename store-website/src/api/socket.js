import { io } from 'socket.io-client';
import { TOKEN_KEY } from './client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function createStoreSocket() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  return io(SOCKET_URL, {
    auth: { token },
    autoConnect: true
  });
}
