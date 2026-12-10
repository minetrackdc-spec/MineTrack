/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { authAPI } from '../api';
import { setOfflineAccount, getQueue, removeFromQueue } from '../utils/offlineQueue';
import { savedPushToken, storePushToken } from '../utils/iosPush';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const sessionVersion = useRef(0);

  useEffect(() => {
    let active = true;
    let retryOnReconnect = true;

    const restoreSession = async () => {
      if (!retryOnReconnect) return;
      if (!navigator.onLine) {
        setLoading(false);
        return;
      }
      retryOnReconnect = false;
      const version = sessionVersion.current;
      try {
        const { data } = await authAPI.me();
        if (!active || version !== sessionVersion.current) return;
        setOfflineAccount(data.sub);
        setUser(data);
      } catch (error) {
        if (active && version === sessionVersion.current) {
          retryOnReconnect = error.code === 'ERR_NETWORK';
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    window.addEventListener('online', restoreSession);
    restoreSession();
    return () => {
      active = false;
      window.removeEventListener('online', restoreSession);
    };
  }, []);

  const login = async (credentials) => {
    const res = await authAPI.login(credentials);
    sessionVersion.current++;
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
    // La session locale est fermée même si le réseau ou l'API échoue :
    // sinon, sur le terrain sans connexion, le bouton « Déconnexion » ne fait rien.
    try {
      const token = user && savedPushToken(user.sub);
      if (token) {
        await authAPI.removePushDevice(token);
        storePushToken(user.sub, null);
      }
    } catch { /* l'appareil sera purgé par APNs (410) ou au prochain enregistrement */ }
    try {
      await authAPI.logout();
    } catch { /* cookie expiré ou réseau indisponible : la session locale est fermée quand même */ }
    sessionVersion.current++;
    setOfflineAccount(null);
    setUser(null);
  };

  // Suppression definitive du compte (exigence App Store). En cas d'echec, l'erreur
  // remonte a l'ecran et la session reste ouverte.
  const deleteAccount = async () => {
    const account = user?.sub;
    await authAPI.deleteAccount();
    if (account) {
      storePushToken(account, null);
      // Les saisies hors ligne de ce compte ne pourront plus etre envoyees : on les efface.
      try {
        for (const entry of await getQueue(account)) await removeFromQueue(entry.id);
      } catch { /* IndexedDB indisponible : rien a nettoyer */ }
    }
    sessionVersion.current++;
    setOfflineAccount(null);
    setUser(null);
  };

  const updateProfilePhoto = async (photo) => {
    const account = user?.sub;
    const { data } = await authAPI.updateProfilePhoto(photo);
    setUser(current => current && current.sub === account ? { ...current, profile_photo: data.profile_photo } : current);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, deleteAccount, updateProfilePhoto }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
