import { createContext, useContext, useEffect, useState } from 'react';
import apiClient, {
  TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  clearAuthStorage
} from '../api/client';
import { createOwnerSocket } from '../api/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    const handleExpired = () => {
      clearAuthStorage();
      setUser(null);
      setUnreadNotifications(0);
    };
    window.addEventListener('auth:session-expired', handleExpired);
    return () => window.removeEventListener('auth:session-expired', handleExpired);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }

    apiClient
      .get('/api/v1/auth/me')
      .then((res) => {
        const fetchedUser = res.data?.data?.user;
        if (fetchedUser && fetchedUser.role === 'OWNER') {
          setUser(fetchedUser);
        } else {
          clearAuthStorage();
          setUser(null);
        }
      })
      .catch(() => {
        clearAuthStorage();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  // Connect Socket.IO and fetch initial unread notification count when OWNER is signed in
  useEffect(() => {
    if (!user) return undefined;

    apiClient
      .get('/api/v1/notifications', { params: { limit: 1 } })
      .then((res) => {
        setUnreadNotifications(res.data?.data?.unreadCount || 0);
      })
      .catch(() => {});

    const socket = createOwnerSocket();
    if (!socket) return undefined;

    socket.on('notification:new', () => {
      setUnreadNotifications((prev) => prev + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  async function login({ identifier, password }) {
    const res = await apiClient.post('/api/v1/auth/login', {
      identifier,
      password,
      portal: 'OWNER'
    });
    const { token, refreshToken, user: loggedInUser } = res.data.data;
    localStorage.setItem(TOKEN_KEY, token);
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
    setUser(loggedInUser);
    return loggedInUser;
  }

  async function logout() {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    try {
      await apiClient.post('/api/v1/auth/logout', { refreshToken });
    } catch (_err) {
      // Clear local session even if backend logout call fails
    } finally {
      clearAuthStorage();
      setUser(null);
      setUnreadNotifications(0);
    }
  }

  function updateUser(nextUser) {
    setUser(nextUser);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user && user.role === 'OWNER'),
        unreadNotifications,
        setUnreadNotifications,
        login,
        logout,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
