import { io } from 'socket.io-client';
import { TOKEN_KEY } from './client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

/**
 * Creates a Socket.IO client authenticated with the Owner JWT token.
 */
export function createOwnerSocket() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  return io(SOCKET_URL, {
    auth: { token },
    autoConnect: true
  });
}
