/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { authAPI } from '../api';
import { setOfflineAccount, getQueue, getRejected, removeFromQueue } from '../utils/offlineQueue';
import { savedPushToken, storePushToken } from '../utils/iosPush';

const AuthContext = createContext(null);

// Identité (sans jeton ni mot de passe) gardée pour rouvrir l'app sans réseau.
const SESSION_KEY = 'minetrack_session';
const LOGOUT_KEY = 'minetrack_logout_pending';
const store = (key, value) => {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* navigation privée */ }
};
const load = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const isOffline = (error) => !error?.response;
const saveSession = ({ sub, role, name, email }) => store(SESSION_KEY, { sub, role, name, email });

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const sessionVersion = useRef(0);

  useEffect(() => {
    let active = true;
    let retryOnReconnect = true;

    const openSession = (data) => {
      setOfflineAccount(data?.sub);
      setUser(data);
    };
    const expireSession = () => {
      store(SESSION_KEY, null);
      openSession(null);
    };

    const restoreSession = async () => {
      if (!retryOnReconnect) return;
      if (!navigator.onLine) {
        openSession(load(SESSION_KEY));
        setLoading(false);
        return;
      }
      retryOnReconnect = false;
      const version = sessionVersion.current;
      try {
        // Déconnexion faite sans réseau : on ferme d'abord la session côté serveur.
        if (load(LOGOUT_KEY)) {
          await authAPI.logout();
          store(LOGOUT_KEY, null);
        }
        const { data } = await authAPI.me();
        if (!active || version !== sessionVersion.current) return;
        openSession(data);
        saveSession(data);
      } catch (error) {
        if (active && version === sessionVersion.current) {
          // Seul un refus du serveur (401) ferme la session ; une panne passagère la garde.
          retryOnReconnect = error.response?.status !== 401;
          if (retryOnReconnect) openSession(load(SESSION_KEY));
          else expireSession();
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    window.addEventListener('online', restoreSession);
    window.addEventListener('minetrack:session-expired', expireSession);
    restoreSession();
    return () => {
      active = false;
      window.removeEventListener('online', restoreSession);
      window.removeEventListener('minetrack:session-expired', expireSession);
    };
  }, []);

  const login = async (credentials) => {
    const res = await authAPI.login(credentials);
    sessionVersion.current++;
    setOfflineAccount(res.data.sub);
    setUser(res.data);
    saveSession(res.data);
    store(LOGOUT_KEY, null);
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
    } catch (error) {
      // La session locale est fermée quand même ; sans réseau, le cookie sera effacé au retour.
      if (isOffline(error)) store(LOGOUT_KEY, true);
    }
    store(SESSION_KEY, null);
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
        for (const entry of [...await getQueue(account), ...await getRejected(account)]) await removeFromQueue(entry.id);
      } catch { /* IndexedDB indisponible : rien a nettoyer */ }
    }
    store(SESSION_KEY, null);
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
