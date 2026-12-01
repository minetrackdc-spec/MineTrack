/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../api';
import { setOfflineAccount } from '../utils/offlineQueue';
import { savedPushToken, storePushToken } from '../utils/iosPush';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    authAPI.me()
      .then((res) => {
        setOfflineAccount(res.data.sub);
        setUser(res.data);
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (credentials) => {
    const res = await authAPI.login(credentials);
    setOfflineAccount(res.data.sub);
    setUser(res.data);
    return res.data;
  };

  // Demande de compte : creee « en attente », aucune session ouverte.
  const register = async (userData) => {
    const res = await authAPI.register(userData);
    return res.data;
  };

  const logout = async () => {
    const token = user && savedPushToken(user.sub);
    if (token) {
      await authAPI.removePushDevice(token);
      storePushToken(user.sub, null);
    }
    await authAPI.logout();
    setOfflineAccount(null);
    setUser(null);
  };

  const updateProfilePhoto = async (photo) => {
    const account = user?.sub;
    const { data } = await authAPI.updateProfilePhoto(photo);
    setUser(current => current && current.sub === account ? { ...current, profile_photo: data.profile_photo } : current);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfilePhoto }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
