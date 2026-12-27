import axios from 'axios';
import { enqueueRequest, getOfflineAccount } from './utils/offlineQueue';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000, // réseau figé au fond de la mine : la saisie part alors en file d'attente
});

const MUTATING_METHODS = ['post', 'put', 'patch', 'delete'];
const ONLINE_ONLY_ENDPOINT = /^\/(?:auth|assistant|supervisor\/users)(?:\/|\?|$)/;

api.interceptors.request.use((config) => {
  if (!config.offlineReplay && MUTATING_METHODS.includes(config.method)
      && !ONLINE_ONLY_ENDPOINT.test(config.url || '')) {
    config.offlineAccount = getOfflineAccount();
    if (config.offlineAccount) {
      config.headers.set('X-MineTrack-Account', config.offlineAccount);
      // Même identifiant à chaque renvoi : le serveur n'enregistre la saisie qu'une fois.
      const key = config.method === 'post' && crypto.randomUUID?.();
      if (key) config.headers.set('Idempotency-Key', key);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {};
    const isNetworkFailure = !error.response && ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error.code);

    // Session expirée (24 h) : retour à la connexion ; la saisie est gardée et partira après.
    const sessionExpired = error.response?.status === 401 && !(config.url || '').startsWith('/auth');
    if (sessionExpired) window.dispatchEvent(new CustomEvent('minetrack:session-expired'));

    if ((isNetworkFailure || sessionExpired) && config.offlineAccount && !config.offlineReplay) {
      try {
        const data = config.data ? JSON.parse(config.data) : {};
        const entry = await enqueueRequest({ account: config.offlineAccount, method: config.method, url: config.url, data, key: config.headers.get('Idempotency-Key') });
        window.dispatchEvent(new CustomEvent('minetrack:offline-queued'));
        // On résout comme si la requête avait réussi : l'écran ne bloque pas le mineur/géologue
        // sur le terrain. La synchronisation réelle se fait dès que la connexion revient.
        return Promise.resolve({
          data: { ...data, id: `offline-${entry.id}`, _offline_queued: true },
          status: 202,
          statusText: 'Queued Offline',
          headers: {},
          config,
        });
      } catch {
        return Promise.reject(error);
      }
    }
    return Promise.reject(error);
  }
);

export default api;

// ─── Auth ────────────────────────────────────────────────────────────────
export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  deleteAccount: () => api.delete('/auth/me'),
  updateProfilePhoto: (photo) => api.put('/auth/profile-photo', { photo }),
  pushStatus: () => api.get('/auth/push/status'),
  savePushDevice: (token) => api.put('/auth/push/device', { token }),
  removePushDevice: (token) => api.delete('/auth/push/device', { data: { token } }),
};

// ─── Dashboard ───────────────────────────────────────────────────────────
export const dashboardAPI = {
  stats: () => api.get('/dashboard/stats'),
  charts: () => api.get('/dashboard/charts'),
};

// ─── Module factories ─────────────────────────────────────────────────────
const makeModule = (path) => ({
  // Sans période : les 200 dernières saisies. Avec { date_from, date_to } : la période complète.
  list: (params) => api.get(`/${path}`, { params }),
  create: (data) => api.post(`/${path}`, data),
  get: (id) => api.get(`/${path}/${id}`),
  update: (id, data) => api.put(`/${path}/${id}`, data),
  delete: (id) => api.delete(`/${path}/${id}`),
});

export const pegsAPI = {
  list: () => api.get('/pegs'),
  create: (data) => api.post('/pegs', data),
  get: (id) => api.get(`/pegs/${id}`),
  update: (id, data) => api.put(`/pegs/${id}`, data),
  delete: (id) => api.delete(`/pegs/${id}`),
};

export const workProgressAPI   = makeModule('work-progress');
export const drillingAPI       = makeModule('drilling');
export const blastingAPI       = makeModule('blasting');
export const productionAPI     = makeModule('production');
export const equipmentAPI      = makeModule('equipment');
export const laborAPI          = makeModule('labor');
export const hseAPI            = makeModule('hse');
export const geologyAPI        = makeModule('geology');
export const supportAPI        = makeModule('support');
export const financialAPI      = makeModule('financial');

export const reportsAPI = {
  summary: () => api.get('/reports/summary'),
};

// ─── New 3-Apps API Modules ───────────────────────────────────────────────
export const pegAdvancesAPI    = makeModule('peg-advances');
export const incidentsAPI      = makeModule('incidents');
export const hseChecklistsAPI  = makeModule('hse-checklists');
export const equipmentPannesAPI= makeModule('equipment-pannes');
export const miniReportsAPI    = makeModule('mini-reports');
export const ptoAPI            = makeModule('pto');
export const faceExaminationsAPI = makeModule('face-examinations');
export const groundSupportAPI  = makeModule('ground-support');

export const supervisorAPI = {
  alerts: () => api.get('/supervisor/alerts'),
};

